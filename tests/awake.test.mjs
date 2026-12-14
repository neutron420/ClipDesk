import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createMainHarness } from './helpers.mjs'

test('Keep Awake manages display blockers, focus timers, duration bounds, and low-battery guardrails', async () => {
  const h = createMainHarness({ onBattery: false })
  let awake
  try {
    const store = await h.load('main/store.ts')
    awake = await h.load('main/keepAwake.ts')
    awake.registerAwake()

    const initial = await h.invoke('awake:get', 1)
    assert.equal(initial.active, false)
    assert.equal(initial.screen, true)
    assert.equal(initial.focus, false)

    // Invalid minutes under 15 should be ignored
    const tooShort = await h.invoke('awake:action', 1, { type: 'start', minutes: 5, lid: false })
    assert.equal(tooShort.active, false)
    assert.equal(h.state.powerBlockers.size, 0)

    // Valid 15-minute run acquires prevent-display-sleep blocker
    const started = await h.invoke('awake:action', 1, { type: 'start', minutes: 15, lid: false })
    assert.equal(started.active, true)
    assert.equal(started.manual, true)
    assert.equal(h.state.powerBlockers.size, 1)
    assert.equal([...h.state.powerBlockers.values()][0], 'prevent-display-sleep')

    // Disabling screen wake downgrades blocker to prevent-app-suspension & persists preference
    const appOnly = await h.invoke('awake:action', 1, { type: 'screen', enabled: false })
    assert.equal(appOnly.screen, false)
    assert.equal([...h.state.powerBlockers.values()][0], 'prevent-app-suspension')
    assert.equal(store.readStore().awake.screen, false)

    // Stopping releases all powerSaveBlockers
    const stopped = await h.invoke('awake:action', 1, { type: 'stop' })
    assert.equal(stopped.active, false)
    assert.equal(stopped.manual, false)
    assert.equal(h.state.powerBlockers.size, 0)

    // Focus-timer isolation per window
    h.addWindow(2)
    await h.invoke('awake:action', 1, { type: 'focus', enabled: true })
    await h.invoke('awake:action', 1, { type: 'timer', until: Date.now() + 60_000 })
    assert.equal((await h.invoke('awake:get', 1)).active, true)
    await h.invoke('awake:action', 2, { type: 'timer', until: Date.now() + 120_000 })
    // Stopping window 1 timer keeps window 2's focus session active
    await h.invoke('awake:action', 1, { type: 'timer', until: null })
    assert.equal((await h.invoke('awake:get', 1)).active, true)

    // Low battery on battery power shuts Keep Awake down cleanly
    h.state.onBattery = true
    awake.updateAwakeBattery(0.15, true)
    const lowBatt = await h.invoke('awake:get', 1)
    assert.equal(lowBatt.active, false)
    assert.match(lowBatt.error, /15%/)
    assert.equal(h.state.powerBlockers.size, 0)
  } finally {
    awake?.stopAwake()
    h.cleanup()
  }
})
