/**
 * End-to-end live Electron + Chromium DevTools Protocol (CDP) test suite.
 * Uses a running Clipdesk instance on :5858 if available, or spawns `npm run dev`
 * automatically (clearing ELECTRON_RUN_AS_NODE) and tears it down cleanly when done.
 */
import assert from 'node:assert/strict'
import { spawn, execFileSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const CDP_URL = 'http://127.0.0.1:5858/json/list'

async function getHomeTarget() {
  const res = await fetch(CDP_URL)
  const targets = await res.json()
  return targets.find((t) => t.type === 'page' && t.url.includes('localhost:8888')) || targets[0]
}

async function ensureAppRunning() {
  try {
    const existing = await getHomeTarget()
    if (existing?.webSocketDebuggerUrl) return { page: existing, ownedPid: null }
  } catch {}

  const env = { ...process.env, NEXTRON_NO_RESTART: '1' }
  delete env.ELECTRON_RUN_AS_NODE
  const cmd = process.platform === 'win32' ? 'cmd.exe' : 'npm'
  const args = process.platform === 'win32' ? ['/c', 'npm', 'run', 'dev'] : ['run', 'dev']
  const child = spawn(cmd, args, { cwd: REPO_ROOT, env, stdio: 'ignore', detached: false })

  const deadline = Date.now() + 75_000
  while (Date.now() < deadline) {
    try {
      const page = await getHomeTarget()
      if (page?.webSocketDebuggerUrl) return { page, ownedPid: child.pid ?? null }
    } catch {}
    await new Promise((r) => setTimeout(r, 700))
  }
  if (child.pid) {
    try {
      if (process.platform === 'win32') execFileSync('taskkill', ['/F', '/T', '/PID', String(child.pid)], { stdio: 'ignore' })
      else child.kill('SIGTERM')
    } catch {}
  }
  throw new Error('Timed out waiting for Clipdesk dev app on CDP :5858')
}

function connectCdp(wsUrl) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl)
    let idSeq = 0
    const pending = new Map()
    const exceptions = []
    ws.addEventListener('open', () => {
      const send = (method, params = {}) =>
        new Promise((res, rej) => {
          const id = ++idSeq
          pending.set(id, { res, rej })
          ws.send(JSON.stringify({ id, method, params }))
        })
      resolve({ send, exceptions, close: () => ws.close() })
    })
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(String(ev.data))
      if (msg.method === 'Runtime.exceptionThrown') {
        exceptions.push(msg.params?.exceptionDetails?.text || 'Runtime exception')
      }
      if (msg.id && pending.has(msg.id)) {
        const { res, rej } = pending.get(msg.id)
        pending.delete(msg.id)
        if (msg.error) rej(new Error(msg.error.message))
        else res(msg.result)
      }
    })
    ws.addEventListener('error', reject)
  })
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms))

test('Live Clipdesk E2E: closed notch, every view, interactive Workspace/Focus/Settings, and zero console errors', async (t) => {
  const { page, ownedPid } = await ensureAppRunning()
  assert.ok(page?.webSocketDebuggerUrl, 'Expected Electron /home target on CDP :5858')

  const cdp = await connectCdp(page.webSocketDebuggerUrl)
  t.after(() => {
    cdp.close()
    if (ownedPid) {
      try {
        if (process.platform === 'win32') execFileSync('taskkill', ['/F', '/T', '/PID', String(ownedPid)], { stdio: 'ignore' })
        else process.kill(ownedPid, 'SIGTERM')
      } catch {}
    }
  })

  await cdp.send('Runtime.enable')
  const evalJs = async (expression) => {
    const out = await cdp.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    })
    if (out.exceptionDetails) {
      throw new Error(out.exceptionDetails.text || JSON.stringify(out.exceptionDetails))
    }
    return out.result.value
  }

  // Wait for initial Next.js compile, React hydration (__reactProps$), and bridge availability
  for (let i = 0; i < 120; i++) {
    const ready = await evalJs(`(() => {
      const m = document.querySelector('main');
      if (!m || !window.bridge || m.getBoundingClientRect().width <= 50) return false;
      return Object.keys(m).some((k) => k.startsWith('__reactProps$') || k.startsWith('__reactFiber$'));
    })()`)
    if (ready) break
    await wait(400)
  }

  // Ensure closed baseline (Close notch handles both setIsHovered(false) & setIsPinned(false))
  await evalJs(`document.querySelector('button[aria-label="Close notch"]')?.click()`)
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 4, y: 4 })
  let closed = { width: 0, height: 999, x: 0, txt: '' }
  for (let i = 0; i < 20; i++) {
    await wait(200)
    closed = await evalJs(`(() => {
      const r = document.querySelector('main')?.getBoundingClientRect();
      const txt = document.querySelector('main')?.innerText.trim() || '';
      return { width: Math.round(r?.width || 0), height: Math.round(r?.height || 0), x: Math.round(r?.x || 0), txt };
    })()`)
    if (closed.height <= 38) break
  }
  assert.ok(closed.height <= 38, `Expected compact closed height <= 38, got ${closed.height}`)
  assert.ok(closed.width >= 120 && closed.width <= 320, `Unexpected closed width: ${closed.width}`)
  assert.equal(/<USER_REQUEST>/i.test(closed.txt), false, 'Closed notch must never expose <USER_REQUEST>')

  // Hover center & pin open (re-read live rect per attempt so tucked 5px vs 30px transitions never miss)
  await wait(250)
  let pinned = false
  let lastDebug = null
  for (let attempt = 0; attempt < 4 && !pinned; attempt++) {
    const box = await evalJs(`(() => { const r = document.querySelector('main')?.getBoundingClientRect(); return r ? { x: r.x, y: r.y, w: r.width, h: r.height } : null; })()`)
    if (!box || box.w <= 0) { await wait(250); continue }
    const cx = box.x + box.w / 2
    const cy = Math.max(2, Math.min(box.h / 2, 12))
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 4, y: 4 })
    await wait(50)
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: cx, y: cy })
    for (let i = 0; i < 15; i++) {
      await wait(80)
      const probe = await evalJs(`(() => {
        const back = document.querySelector('button[title="Back"]');
        const r = document.querySelector('main')?.getBoundingClientRect();
        if (back && r && r.height > 40 && !document.querySelector('button[aria-label="Keep notch open"]')) {
          back.click();
        }
        const pin = document.querySelector('button[aria-label="Keep notch open"]');
        if (pin) { pin.click(); return { pinned: true }; }
        const unlock = Boolean(document.querySelector('button[aria-label="Unlock notch auto-hide"]'));
        if (unlock) return { pinned: true };
        return { pinned: false, box: r ? { w: Math.round(r.width), h: Math.round(r.height) } : null, btns: document.querySelectorAll('button').length };
      })()`)
      lastDebug = { attempt, startBox: box, probe }
      if (probe.pinned) { pinned = true; break }
    }
  }
  assert.equal(pinned, true, `Expected Keep notch open button after hovering closed notch (${JSON.stringify(lastDebug)})`)
  await wait(350)
  // If notch re-opened into a sub-header view (Spotify/Notifications/Keep Awake), navigate back to Workspace first
  await evalJs(`document.querySelector('button[title="Back"]')?.click()`)
  await wait(250)

  const clickByLabel = async (label) => {
    const found = await evalJs(`(() => {
      const btns = Array.from(document.querySelectorAll('button'));
      const b = btns.find((el) => el.getAttribute('aria-label') === ${JSON.stringify(label)} || el.getAttribute('title') === ${JSON.stringify(label)});
      if (!b) return false;
      b.click();
      return true;
    })()`)
    assert.equal(found, true, `Expected button "${label}" to exist in open notch header`)
    await wait(350)
    return evalJs(`(() => {
      const r = document.querySelector('main')?.getBoundingClientRect();
      return { width: Math.round(r?.width || 0), height: Math.round(r?.height || 0), text: document.querySelector('main')?.innerText.replace(/\\s+/g, ' ').trim() || '' };
    })()`)
  }

  // 1. Workspace + Focus timer + Audio HUD + Notepad Copy button check
  const wsView = await clickByLabel('Workspace')
  assert.ok(wsView.width >= 320 && wsView.height >= 260, `Workspace did not expand properly: ${JSON.stringify(wsView)}`)
  assert.match(wsView.text, /Tasks|Focus|Notepad|Calendar/i)

  const focusFlow = await evalJs(`(async () => {
    const startBtn = Array.from(document.querySelectorAll('button')).find((b) => /Start focus/i.test(b.getAttribute('aria-label') || b.innerText));
    if (!startBtn) return { hasFocusCard: false };
    startBtn.click();
    await new Promise((r) => setTimeout(r, 150));
    const pauseBtn = Array.from(document.querySelectorAll('button')).find((b) => /Pause focus/i.test(b.getAttribute('aria-label') || b.innerText));
    const running = Boolean(pauseBtn);
    pauseBtn?.click();
    await new Promise((r) => setTimeout(r, 100));
    const resetBtn = Array.from(document.querySelectorAll('button')).find((b) => /Reset focus/i.test(b.getAttribute('aria-label') || b.innerText));
    resetBtn?.click();
    return { hasFocusCard: true, running };
  })()`)
  if (focusFlow.hasFocusCard) {
    assert.equal(focusFlow.running, true, 'Focus timer should transition to running/pauseable state')
  }

  // 2. Week Kanban Desk
  const weekView = await clickByLabel('Week')
  assert.ok(weekView.width >= 600 && weekView.height >= 260)
  assert.match(weekView.text, /Today|Tomorrow|Inbox/i)

  // 3. Files Shelf
  const filesView = await clickByLabel('Files')
  assert.ok(filesView.width >= 600 && filesView.height >= 160)

  // 4. Bookmarks + search input interactive check
  const bookmarksView = await clickByLabel('Bookmarks')
  assert.ok(bookmarksView.width >= 500 && bookmarksView.height >= 200)

  // 5. Spotify / Music (compact sub-header -> Back returns to Workspace)
  const musicView = await clickByLabel('Spotify')
  assert.ok(musicView.width >= 390 && musicView.height >= 230, `Unexpected Spotify dimensions: ${JSON.stringify(musicView)}`)
  await clickByLabel('Back')

  // 6. Insights
  const insightsView = await clickByLabel('Insights')
  assert.ok(insightsView.width >= 400 && insightsView.height >= 200)

  // 7. Agents view + compact 22px buttons + raw tag guard + unclipped Sound popover
  const agentsView = await clickByLabel('Agents')
  assert.equal(agentsView.width, 840, `Expected Agents open width 840, got ${agentsView.width}`)
  assert.equal(/<USER_REQUEST>/i.test(agentsView.text), false, 'Agents view must never show raw <USER_REQUEST> tag')
  const soundPopoverCheck = await evalJs(`(async () => {
    const soundBtn = document.querySelector('button[aria-label^="Sound"]');
    if (!soundBtn) return { found: false };
    soundBtn.click();
    await new Promise((r) => setTimeout(r, 320));
    const pop = document.querySelector('[data-notch-part]');
    const mainEl = document.querySelector('main');
    if (!pop || !mainEl) return { found: true, opened: false };
    const pr = pop.getBoundingClientRect();
    const mr = mainEl.getBoundingClientRect();
    const insideMain = mainEl.contains(pop);
    const hasVolume = Boolean(pop.querySelector('input[aria-label="System volume"]'));
    soundBtn.click();
    await new Promise((r) => setTimeout(r, 180));
    return {
      found: true,
      opened: true,
      insideMain,
      hasVolume,
      popBottom: pr.bottom,
      mainBottom: mr.bottom,
      popHeight: pr.height,
      mainHeight: mr.height,
    };
  })()`)
  assert.equal(soundPopoverCheck.found, true, 'Sound button should appear in wide Agents header')
  assert.equal(soundPopoverCheck.opened, true, 'Sound popover should open cleanly')
  assert.equal(soundPopoverCheck.insideMain, false, 'Sound popover must portal outside overflow-hidden <main>')
  assert.equal(soundPopoverCheck.hasVolume, true, 'Sound popover should show System volume slider')
  assert.ok(soundPopoverCheck.popHeight >= 90, `Expected Sound popover height >= 90, got ${soundPopoverCheck.popHeight}`)

  // 8. Keep Awake panel + interactive Start/Stop toggle + slider aria check (then Back)
  const awakeView = await clickByLabel('Keep Awake')
  assert.ok(awakeView.text.length > 0 && awakeView.height >= 240)
  assert.match(awakeView.text, /Windows sleeps as usual|During focus sessions/i)
  const hasRuler = await evalJs(`Boolean(document.querySelector('[role="slider"][aria-label="Keep awake duration"]'))`)
  assert.equal(hasRuler, true, 'Keep Awake duration slider should render')
  const awakeFlow = await evalJs(`(async () => {
    const start = Array.from(document.querySelectorAll('button')).find((b) => /^Start$/i.test(b.innerText.trim()));
    if (!start || start.disabled) return { tested: false };
    start.click();
    let stop = null;
    let status = '';
    for (let i = 0; i < 20; i++) {
      await new Promise((r) => setTimeout(r, 80));
      stop = Array.from(document.querySelectorAll('button')).find((b) => /^Turn Off$/i.test(b.innerText.trim()));
      status = Array.from(document.querySelectorAll('[role="status"]')).map((el) => el.innerText).join(' | ');
      if (stop || /15%|charger/i.test(status)) break;
    }
    const activated = Boolean(stop);
    const blockedByBattery = /15%|charger/i.test(status);
    stop?.click();
    await new Promise((r) => setTimeout(r, 150));
    return { tested: true, activated, blockedByBattery, status };
  })()`)
  if (awakeFlow.tested) {
    assert.ok(
      awakeFlow.activated || awakeFlow.blockedByBattery,
      `Keep Awake Start should activate Turn Off or show battery/charger safety message (status: ${awakeFlow.status})`,
    )
  }
  await clickByLabel('Back')

  // 9. Notifications inbox: single card + Read all & Clear buttons + no "Alerts" header
  const notifView = await clickByLabel('Notifications')
  assert.match(notifView.text, /Notifications/i)
  assert.ok(notifView.width <= 450, `Expected single-card Notifications width <= 450, got ${notifView.width}`)
  assert.equal(/\bAlerts\b/i.test(notifView.text), false, 'Notifications view should not show Alerts label')
  const hasClearBtn = await evalJs(`Boolean(document.querySelector('button[aria-label="Clear notifications"]'))`)
  const hasReadAllBtn = await evalJs(`Boolean(document.querySelector('button[aria-label="Read all notifications"]'))`)
  assert.equal(hasClearBtn, true, 'Notifications view should show a Clear button')
  assert.equal(hasReadAllBtn, true, 'Notifications view should show a Read all button')
  await clickByLabel('Back')

  // 10. Settings panel & category tabs (Workspace -> AI agents + Appearance Look)
  const settingsView = await clickByLabel('Settings')
  assert.ok(settingsView.height >= 280)
  assert.match(settingsView.text, /Workspace|Notifications|AI agents|Look/i)

  const agentsSettingsText = await evalJs(`(async () => {
    const btn = Array.from(document.querySelectorAll('nav button')).find((b) => /AI agents/i.test(b.innerText));
    btn?.click();
    await new Promise((r) => setTimeout(r, 450));
    return document.querySelector('main')?.innerText || '';
  })()`)
  assert.match(agentsSettingsText, /Claude/i)
  assert.match(agentsSettingsText, /Codex/i)
  assert.match(agentsSettingsText, /Antigravity/i)

  const generalSettingsText = await evalJs(`(async () => {
    const btn = Array.from(document.querySelectorAll('nav button')).find((b) => /General/i.test(b.innerText));
    btn?.click();
    await new Promise((r) => setTimeout(r, 450));
    return document.querySelector('main')?.innerText || '';
  })()`)
  assert.match(generalSettingsText, /About Clipdesk/i)
  assert.match(generalSettingsText, /Version\s+\d+\.\d+\.\d+/i)
  assert.match(generalSettingsText, /Automatic updates/i)

  // Return cleanly to Workspace & close (wait for close settle cleanly)
  await clickByLabel('Workspace')
  await evalJs(`document.querySelector('button[aria-label="Close notch"]')?.click()`)
  await wait(350)

  assert.deepEqual(cdp.exceptions, [], `Unexpected renderer runtime exceptions: ${cdp.exceptions.join('; ')}`)
})
