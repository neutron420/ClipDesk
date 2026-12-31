import { BrowserWindow, clipboard, dialog, ipcMain } from 'electron'
import { execFile, spawn } from 'child_process'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { readStore } from '../store'
import { agents, configureAgent, connections, decide, disconnect, installed, messages, questions, startBridge, stopBridge } from '../agentBridge'
import { appendLines, newSession, type AgentActivity, type AgentKind, type AgentSnapshot, type Session } from '../agentSessions'

const enabled = () => readStore().settings.showAgentActivity !== false
const ask = () => {
  const { askAgents, hiddenViews } = readStore().settings
  return enabled() && askAgents === true && !(Array.isArray(hiddenViews) && hiddenViews.includes('agents'))
}
const recent = 3 * 86400000
const maxRead = 32 * 1024 * 1024
const cache = new Map<string, { file: string; offset: number; size: number; mtime: number }>()
const sessions = new Map<string, Session>()
const resuming = new Set<string>()
let snapshot: AgentSnapshot = { sessions: [], installed: [] }
let serialized = ''
let timer: NodeJS.Timeout | undefined
let scanning = false
let lastScan = 0
const executables: Partial<Record<AgentKind, string>> = {}

function findCli(...names: string[]) {
  const dirs = [
    path.join(os.homedir(), '.local', 'bin'),
    process.env.APPDATA ? path.join(process.env.APPDATA, 'npm') : '',
    ...(process.env.PATH || '').split(path.delimiter),
  ].filter(Boolean)
  for (const dir of dirs) {
    if (!/^[A-Z]:[\\/]/i.test(dir) || path.resolve(dir) === process.cwd()) continue
    for (const name of names) {
      const candidate = path.join(dir, name)
      if (fs.existsSync(candidate)) return candidate
    }
  }
  return undefined
}

async function entries(dir: string) {
  return fs.promises.readdir(dir, { withFileTypes: true }).catch(() => [])
}

interface Source { kind: AgentKind; sid: string; file: string; mtime: number; size: number; sessionDir?: string }

function grokRoot(home: string) {
  return path.join(process.env.GROK_HOME || path.join(home, '.grok'), 'sessions')
}

function devinRoots(home: string) {
  const list = [path.join(process.env.DEVIN_HOME || path.join(home, '.devin'), 'cli', 'sessions')]
  if (process.env.APPDATA) list.push(path.join(process.env.APPDATA, 'devin', 'cli', 'sessions'))
  return [...new Set(list)]
}

async function discover() {
  const home = os.homedir()
  const found: Source[] = []
  async function add(kind: AgentKind, sid: string, file: string, sessionDir?: string) {
    if (!/^[\w-]{1,128}$/.test(sid)) return
    const stat = await fs.promises.lstat(file).catch(() => null)
    if (stat?.isFile() && stat.mtimeMs >= Date.now() - recent) found.push({ kind, sid, file, mtime: stat.mtimeMs, size: stat.size, sessionDir })
  }
  // Resumed sessions can live under an older creation date.
  async function logs(kind: AgentKind, dir: string, depth: number): Promise<void> {
    const list = await entries(dir)
    await Promise.all(list.map(async e => {
      const file = path.join(dir, e.name)
      if (depth && e.isDirectory()) await logs(kind, file, depth - 1)
      if (!depth && e.isFile()) {
        const id = kind === 'codex' ? e.name.match(/([a-f0-9]{8}-[a-f0-9-]{27})\.jsonl$/i)?.[1]
          : e.name.match(/^([\w-]+)\.jsonl$/)?.[1]
        if (id) await add(kind, id, file)
      }
    }))
  }
  async function scanGrok() {
    const workspaces = await entries(grokRoot(home))
    await Promise.all(workspaces.filter(d => d.isDirectory()).map(async ws => {
      const wsDir = path.join(grokRoot(home), ws.name)
      const dirs = await entries(wsDir)
      await Promise.all(dirs.filter(d => d.isDirectory()).map(async d => {
        const sDir = path.join(wsDir, d.name)
        const updates = path.join(sDir, 'updates.jsonl')
        const chat = path.join(sDir, 'chat_history.jsonl')
        const target = fs.existsSync(updates) ? updates : chat
        await add('grok', d.name, target, sDir)
      }))
    }))
  }
  async function scanDevin() {
    await Promise.all(devinRoots(home).map(async root => {
      const dirs = await entries(root)
      await Promise.all(dirs.filter(d => d.isDirectory()).map(d => {
        const sDir = path.join(root, d.name)
        return add('devin', d.name, path.join(sDir, 'log.jsonl'), sDir)
      }))
    }))
  }
  await Promise.all([
    logs('codex', path.join(process.env.CODEX_HOME || path.join(home, '.codex'), 'sessions'), 3),
    logs('claude', path.join(process.env.CLAUDE_CONFIG_DIR || path.join(home, '.claude'), 'projects'), 1),
    ...['antigravity', 'antigravity-cli', 'antigravity-ide'].map(async source => {
      const root = path.join(home, '.gemini', source, 'brain')
      await Promise.all((await entries(root)).filter(d => d.isDirectory()).map(d =>
        add('antigravity', d.name, path.join(root, d.name, '.system_generated', 'logs', 'transcript.jsonl'))))
    }),
    scanGrok(),
    scanDevin(),
  ])
  found.sort((a, b) => b.mtime - a.mtime)
  const unique = new Map<string, Source>()
  for (const f of found) {
    const key = f.kind + ':' + f.sid
    if (!unique.has(key) && (unique.size < 16 || messages.has(key))) unique.set(key, f)
  }
  return unique
}

function readSidecarJson(file: string, metaTag: string): string | null {
  try {
    if (!fs.existsSync(file)) return null
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'))
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return JSON.stringify({ ...parsed, _meta: metaTag })
    }
  } catch {}
  return null
}

function sidecarRecords(src: Source): { pre: string[]; post: string[] } {
  const dir = src.sessionDir || path.dirname(src.file)
  if (src.kind === 'grok') {
    const pre: string[] = []
    const post: string[] = []
    const sum = readSidecarJson(path.join(dir, 'summary.json'), 'grok-summary')
    if (sum) pre.push(sum)
    const sig = readSidecarJson(path.join(dir, 'signals.json'), 'grok-signals')
    if (sig) post.push(sig)
    return { pre, post }
  }
  if (src.kind === 'devin') {
    const meta = readSidecarJson(path.join(dir, 'meta.json'), 'devin-meta')
    return { pre: meta ? [meta] : [], post: [] }
  }
  return { pre: [], post: [] }
}

async function update(id: string, src: Source) {
  const { file, mtime, size, kind, sid } = src
  const prev = cache.get(id)
  if (prev?.file === file && prev.size === size && prev.mtime === mtime) return
  const resume = prev?.file === file && size > prev.size && size - prev.offset <= maxRead
  const from = resume ? prev.offset : Math.max(0, size - maxRead)
  const handle = await fs.promises.open(file, 'r')
  try {
    const data = Buffer.alloc(size - from)
    const { bytesRead } = await handle.read(data, 0, data.length, from)
    if (bytesRead !== data.length || !timer || !enabled()) return
    let end = data.lastIndexOf(10) + 1
    if (end < data.length) {
      // Some writers flush the final record before its newline.
      try { JSON.parse(data.toString('utf8', end)); end = data.length } catch { /* retry incomplete record */ }
    }
    const old = sessions.get(id)
    const s = resume && old ? old : newSession(kind, sid, mtime)
    if (!resume && old) s.cwd = old.cwd
    // Skip large attachments, command output and old turns before parsing JSON.
    const sidecars = sidecarRecords(src)
    const records: string[] = [...sidecars.pre]
    let cursor = !resume && from ? data.indexOf(10) + 1 : 0
    while (cursor < end) {
      const newline = data.indexOf(10, cursor)
      const next = newline < 0 ? end : newline
      const head = data.toString('utf8', cursor, Math.min(next, cursor + 240))
      if (kind === 'codex' && /"type":\s*"task_started"/.test(head)) {
        if (records.length && records[0].includes('"session_meta"')) records.length = 1
        else records.length = 0
      }
      if (next - cursor < 1048576 || /"type":\s*"(UserMessage|user_message|USER_INPUT|user)"/.test(head)) {
        records.push(data.toString('utf8', cursor, next))
      }
      cursor = next + 1
    }
    records.push(...sidecars.post)
    appendLines(s, records, mtime)
    if (!s.cwd) s.cwd = connections.get(id) || ''
    s.project = path.basename(s.cwd)
    sessions.set(id, s)
    cache.set(id, { file, size, mtime, offset: from + end })
  } finally { await handle.close() }
}

function publish() {
  const now = Date.now()
  const visible: AgentActivity[] = []
  if (enabled()) for (const [id, session] of sessions) {
    const { sessionId, cwd, turnId, ...item } = session
    const q = [...questions.values()].find(q => q.session.id === id)
    if (q) {
      item.status = 'waiting'
      item.question = q.question
    } else if (item.status === 'working' && now - item.updatedAt > 600000) item.status = 'stopped'
    const queued = messages.get(id)
    if (queued) {
      if (queued.expires <= now || queued.turnId !== turnId) {
        messages.delete(id)
        session.notice = item.notice = 'Message expired before delivery. Open the agent to retry.'
      } else item.pending = queued.text
    }
    item.connected = connections.has(id)
    const antigravityCli = item.agent === 'antigravity' && cache.get(id)?.file.includes(path.sep + 'antigravity-cli' + path.sep)
    const resumableKind =
      item.agent === 'claude' ||
      item.agent === 'codex' ||
      item.agent === 'grok' ||
      item.agent === 'devin' ||
      antigravityCli
    item.canResume = Boolean(
      resumableKind &&
      executables[item.agent] &&
      cwd &&
      /^[\w-]{1,128}$/.test(sessionId) &&
      item.status !== 'working' &&
      (item.agent !== 'claude' && item.agent !== 'grok' && item.agent !== 'antigravity' || snapshot.installed.includes(item.agent)),
    )
    if (resuming.has(id) && !q) { item.status = 'working'; item.canResume = false }
    if (q || item.prompt || item.actions.length || item.answer || item.commentary || item.pending) visible.push(item)
  }
  const rank = { waiting: 0, working: 1, completed: 2, stopped: 2 }
  visible.sort((a, b) => rank[a.status] - rank[b.status] || b.updatedAt - a.updatedAt)
  const next = { ...snapshot, sessions: visible }
  const json = JSON.stringify(next)
  if (json === serialized) return
  serialized = json
  snapshot = next
  for (const win of BrowserWindow.getAllWindows()) if (!win.isDestroyed()) win.webContents.send('agent:sessions', next)
}

async function poll() {
  if (scanning || !timer) return
  scanning = true
  try {
    if (!ask()) for (const q of questions.values()) q.reply()
    if (!enabled()) {
      unwatchLogs()
      for (const kind of agents) disconnect(kind)
      cache.clear()
      sessions.clear()
      lastScan = 0
    } else if (Date.now() - lastScan > 30000) {
      watchLogs()
      const sources = await discover()
      lastScan = Date.now()
      if (!timer) return
      for (const [id, s] of sessions) {
        if (sources.has(id) || messages.has(id) || resuming.has(id) || [...questions.values()].some(q => q.session.id === id)) continue
        if (!cache.has(id) && Date.now() - s.updatedAt < 60000) continue
        cache.delete(id)
        connections.delete(id)
        sessions.delete(id)
      }
      for (const [id, src] of sources) await update(id, src).catch(() => {})
    } else {
      await Promise.allSettled([...cache].map(async ([id, entry]) => {
        const s = sessions.get(id)
        if (!s) return
        const stat = await fs.promises.stat(entry.file)
        await update(id, { kind: s.agent, sid: s.sessionId, file: entry.file, size: stat.size, mtime: stat.mtimeMs, sessionDir: path.dirname(entry.file) })
      }))
    }
    publish()
  } catch (error) {
    console.warn('[Agents] Log scan failed', (error as NodeJS.ErrnoException).code)
  } finally { scanning = false }
}

const watchers = new Map<string, fs.FSWatcher>()
function watchLogs() {
  if (!enabled()) return
  const home = os.homedir()
  for (const root of [
    path.join(process.env.CODEX_HOME || path.join(home, '.codex'), 'sessions'),
    path.join(process.env.CLAUDE_CONFIG_DIR || path.join(home, '.claude'), 'projects'),
    ...['antigravity', 'antigravity-cli', 'antigravity-ide'].map(folder => path.join(home, '.gemini', folder, 'brain')),
    grokRoot(home),
    ...devinRoots(home),
  ]) {
    if (watchers.has(root)) continue
    try {
      const watcher = fs.watch(root, { recursive: true }, (_, name) => {
        if (!name?.endsWith('.jsonl') && !name?.endsWith('.json')) return
        const file = path.join(root, name)
        if (![...cache.values()].some(c => c.file === file)) lastScan = 0
      })
      watcher.on('error', () => { watcher.close(); watchers.delete(root) })
      watchers.set(root, watcher)
    } catch { /* Not installed yet. Periodic discovery remains available. */ }
  }
}

function unwatchLogs() {
  for (const watcher of watchers.values()) watcher.close()
  watchers.clear()
}

const AGENT_OWN_PROCESSES: Record<AgentKind, string[]> = {
  antigravity: ['Antigravity IDE', 'Antigravity', 'agy'],
  claude: ['claude'],
  codex: ['Codex', 'codex'],
  grok: ['grok'],
  devin: ['Devin', 'devin'],
}

const HOST_PROCESSES = [
  'Antigravity IDE',
  'Antigravity',
  'Code',
  'Code - Insiders',
  'Cursor',
  'Windsurf',
  'WindowsTerminal',
  'powershell',
  'pwsh',
  'cmd',
  'wezterm-gui',
  'alacritty',
  'conhost',
  'Warp',
  'mintty',
]

export function agentWindowTargets(kind: AgentKind) {
  return {
    ownProcesses: AGENT_OWN_PROCESSES[kind] ?? [kind],
    hostProcesses: [...new Set([...(AGENT_OWN_PROCESSES[kind] ?? [kind]), ...HOST_PROCESSES])],
  }
}

const FOCUS_WINDOW_PS = [
  "$ProgressPreference = 'SilentlyContinue'",
  "Add-Type -TypeDefinition '",
  'using System;',
  'using System.Runtime.InteropServices;',
  'public class ClipFocus {',
  '  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);',
  '  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int n);',
  '  [DllImport("user32.dll")] public static extern bool BringWindowToTop(IntPtr h);',
  '  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);',
  '  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();',
  '  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, IntPtr p);',
  '  [DllImport("user32.dll")] public static extern bool AttachThreadInput(uint idAttach, uint idAttachTo, bool fAttach);',
  '  [DllImport("kernel32.dll")] public static extern uint GetCurrentThreadId();',
  '}',
  "'",
  '$name = $env:CLIP_AGENT',
  '$label = $env:CLIP_LABEL',
  '$project = $env:CLIP_PROJECT',
  "$own = @($env:CLIP_OWN -split '\\|' | Where-Object { $_ })",
  "$hosts = @($env:CLIP_HOSTS -split '\\|' | Where-Object { $_ })",
  '$all = Get-Process | Where-Object { $_.MainWindowHandle -ne 0 }',
  '$ownWins = $all | Where-Object { $_.ProcessName -in $own }',
  '$hostWins = $all | Where-Object { $_.ProcessName -in $hosts }',
  '$p = $null',
  'if ($project) {',
  '  $reProj = [regex]::Escape($project)',
  '  $p = $ownWins | Where-Object { $_.MainWindowTitle -match $reProj } | Select-Object -First 1',
  '  if (!$p) { $p = $hostWins | Where-Object { $_.MainWindowTitle -match $reProj } | Select-Object -First 1 }',
  '}',
  'if (!$p) { $p = $ownWins | Select-Object -First 1 }',
  'if (!$p -and $label) {',
  '  $reLabel = [regex]::Escape($label)',
  '  $p = $hostWins | Where-Object { $_.MainWindowTitle -match $reLabel } | Select-Object -First 1',
  '}',
  'if (!$p -and $name) {',
  '  $reName = [regex]::Escape($name)',
  '  $p = $hostWins | Where-Object { $_.MainWindowTitle -match $reName } | Select-Object -First 1',
  '}',
  'if (!$p) { exit 1 }',
  '$h = $p.MainWindowHandle',
  'if ([ClipFocus]::IsIconic($h)) { [void][ClipFocus]::ShowWindow($h, 9) }',
  '$ok = [ClipFocus]::SetForegroundWindow($h)',
  'if (!$ok) {',
  '  $fg = [ClipFocus]::GetForegroundWindow()',
  '  $fgThread = if ($fg -ne [IntPtr]::Zero) { [ClipFocus]::GetWindowThreadProcessId($fg, [IntPtr]::Zero) } else { [uint32]0 }',
  '  $curThread = [ClipFocus]::GetCurrentThreadId()',
  '  if ($fgThread -and $fgThread -ne $curThread) {',
  '    [void][ClipFocus]::AttachThreadInput($curThread, $fgThread, $true)',
  '    [void][ClipFocus]::BringWindowToTop($h)',
  '    $ok = [ClipFocus]::SetForegroundWindow($h)',
  '    [void][ClipFocus]::AttachThreadInput($curThread, $fgThread, $false)',
  '  } else {',
  '    [void][ClipFocus]::BringWindowToTop($h)',
  '    $ok = [ClipFocus]::SetForegroundWindow($h)',
  '  }',
  '}',
  'if (!$ok) { exit 1 }',
].join('\n')

// Pass window names and titles via env, never interpolated into PowerShell code.
function openWindow(s: Session) {
  const { ownProcesses, hostProcesses } = agentWindowTargets(s.agent)
  const encoded = Buffer.from(FOCUS_WINDOW_PS, 'utf16le').toString('base64')
  return new Promise<void>((resolve, reject) => execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded],
    {
      windowsHide: true,
      timeout: 7000,
      env: {
        ...process.env,
        CLIP_AGENT: s.agent,
        CLIP_LABEL: s.label,
        CLIP_PROJECT: s.project || '',
        CLIP_OWN: ownProcesses.join('|'),
        CLIP_HOSTS: hostProcesses.join('|'),
      },
    },
    error => error ? reject(new Error('Could not focus a matching ' + s.label + ' window.')) : resolve()))
}

function spawnCli(cli: string, args: string[], cwd: string) {
  if (/\.cmd$/i.test(cli)) {
    const shell = process.env.ComSpec || 'cmd.exe'
    return spawn(shell, ['/d', '/c', cli, ...args], { cwd, windowsHide: true, stdio: ['pipe', 'ignore', 'ignore'] })
  }
  return spawn(cli, args, { cwd, windowsHide: true, stdio: ['pipe', 'ignore', 'ignore'] })
}

export function resumeCliArgs(agent: AgentKind, sessionId: string, text: string): { args: string[]; stdin?: string } {
  if (agent === 'claude') return { args: ['--resume', sessionId, '-p'], stdin: text }
  if (agent === 'codex') return { args: ['exec', 'resume', sessionId, '-'], stdin: text }
  if (agent === 'grok') return { args: ['--resume', sessionId, '-p'], stdin: text }
  if (agent === 'devin') return { args: ['--resume', sessionId, '-p'], stdin: text }
  return { args: ['--conversation', sessionId, '--disable-slash-commands', '--print=' + text] }
}

function resumeCli(s: Session, text: string) {
  const cli = executables[s.agent]
  if (!cli || !/^[A-Z]:[\\/]/i.test(s.cwd) || !fs.existsSync(s.cwd)) throw new Error('Open ' + s.label + ' to reply.')
  const { args, stdin } = resumeCliArgs(s.agent, s.sessionId, text)
  const child = spawnCli(cli, args, s.cwd)
  resuming.add(s.id)
  const finish = (failed: boolean) => {
    if (!resuming.delete(s.id)) return
    if (failed) s.notice = 'Could not resume. Continue in ' + s.label + '.'
    publish()
  }
  child.on('error', () => finish(true))
  child.on('close', code => finish(code !== 0))
  child.stdin.on('error', () => finish(true))
  if (stdin !== undefined) child.stdin.end(stdin)
  else child.stdin.end()
}

export function registerAgentActivityIpc() {
  snapshot.installed = agents.filter(installed)
  for (const kind of snapshot.installed) {
    try { configureAgent(kind, true) } catch { /* Keep startup resilient if a user config file is locked. */ }
  }
  executables.claude = findCli('claude.exe', 'claude.cmd')
  executables.codex = findCli('codex.exe', 'codex.cmd')
  executables.grok = findCli('grok.exe', 'grok.cmd')
  executables.devin = findCli('devin.exe', 'devin.cmd')
  executables.antigravity = findCli('agy.exe', 'agy.cmd')
  startBridge((kind, sid, cwd) => {
    if (!enabled() || !snapshot.installed.includes(kind)) return
    const s = sessions.get(kind + ':' + sid) ?? newSession(kind, sid, Date.now())
    if (cwd) { s.cwd = cwd; s.project = path.basename(cwd) }
    sessions.set(s.id, s)
    if (!cache.has(s.id)) lastScan = 0
    return s
  }, ask, publish)
  ipcMain.handle('agent:get', () => snapshot)
  ipcMain.handle('agent:configure', (_, kind: AgentKind, on: boolean) => {
    configureAgent(kind, on)
    if (!on) disconnect(kind)
    snapshot.installed = agents.filter(installed)
    publish()
    return snapshot.installed
  })
  ipcMain.handle('agent:decide', async (_, id: string, choice: string) => {
    if (!ask()) throw new Error('Notch approvals are disabled.')
    if (choice === 'always') {
      const q = questions.get(id)
      if (!q?.question.rule) throw new Error('This rule is unavailable.')
      const result = await dialog.showMessageBox({
        type: 'question', buttons: ['Cancel', 'Always allow'], defaultId: 0, cancelId: 0,
        message: 'Allow this Claude Code rule for this project?',
        detail: q.session.cwd + '\n\n' + q.question.rule,
      })
      if (result.response !== 1) return
    }
    decide(id, choice)
  })
  ipcMain.handle('agent:action', async (_, id: string, action: string, text?: string, startedAt?: number) => {
    const s = sessions.get(id)
    const item = snapshot.sessions.find(x => x.id === id)
    if (!enabled() || !s || !item) throw new Error('Session unavailable.')
    if (action === 'open') return openWindow(s)
    if (action === 'cancel') { messages.delete(id); publish(); return }
    if (action !== 'send' || typeof text !== 'string' || !text.trim() || text.length > 8000) throw new Error('Invalid message.')
    const trimmed = text.trim()
    if (s.startedAt !== startedAt || messages.has(id) || resuming.has(id)) throw new Error('Session changed. Check your message.')
    s.notice = undefined
    if (item.status === 'working' && connections.has(id)) {
      messages.set(id, { text: trimmed, expires: Date.now() + 1800000, turnId: s.turnId })
    } else if (item.canResume) {
      resumeCli(s, trimmed)
    } else {
      clipboard.writeText(trimmed)
      s.notice = 'Copied reply to clipboard. Press Ctrl+V in ' + s.label + '.'
      publish()
      try {
        await openWindow(s)
      } catch {
        s.notice = 'Copied reply to clipboard. Open ' + s.label + ' and press Ctrl+V.'
        publish()
      }
      return undefined
    }
    publish()
    return undefined
  })
  timer = setInterval(() => void poll(), 1000)
  void poll()
}

export function stopAgentActivityIpc() {
  clearInterval(timer)
  unwatchLogs()
  timer = undefined
  stopBridge()
  cache.clear()
  sessions.clear()
}
