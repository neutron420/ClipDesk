import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { createMainHarness } from './helpers.mjs'

test('Store seeds welcome tasks on first launch and recovers cleanly from corrupt JSON', async () => {
  const h1 = createMainHarness()
  try {
    const store1 = await h1.load('main/store.ts')
    const first = store1.readStore()
    assert.equal(first.todos.length, 3, 'First launch should seed 3 welcome tasks')
    assert.equal(first.bookmarkFolders.length, 3, 'Should seed 3 default bookmark folders')
    assert.equal(first.notepad, '')
  } finally {
    h1.cleanup()
  }

  const h2 = createMainHarness()
  try {
    fs.writeFileSync(path.join(h2.state.userData, 'clipdesk-store.json'), '{broken json!!!', 'utf8')
    const store2 = await h2.load('main/store.ts')
    const recovered = store2.readStore()
    assert.deepEqual(recovered.todos, [], 'Corrupt JSON should reset cleanly without re-seeding welcome tasks')
  } finally {
    h2.cleanup()
  }
})

test('Store IPC syncs updates across windows without echoing back to sender', async () => {
  const h = createMainHarness()
  try {
    h.addWindow(2)
    const store = await h.load('main/store.ts')
    const { registerStoreIpc } = await h.load('main/ipc/store.ts')
    // Mock transitive handlers imported by ipc/store.ts (display/fullscreen/system) via readStore
    registerStoreIpc()

    const initial = await h.invoke('store:get', 1, 'notepad')
    assert.equal(initial, '')

    await h.invoke('store:set', 1, 'notepad', 'Launch checklist ready')
    assert.equal(store.readStore().notepad, 'Launch checklist ready')
    assert.equal(h.state.broadcastLog.length, 1)
    assert.equal(h.state.broadcastLog[0].windowId, 2, 'Broadcast should go only to secondary window')
    assert.equal(h.state.broadcastLog[0].channel, 'store:changed')
    assert.deepEqual(h.state.broadcastLog[0].args, ['notepad', 'Launch checklist ready'])

    // Setting an identical value should short-circuit without re-broadcasting
    const countBefore = h.state.broadcastLog.length
    await h.invoke('store:set', 2, 'notepad', 'Launch checklist ready')
    assert.equal(h.state.broadcastLog.length, countBefore)

    // Verify flushed to disk
    const disk = JSON.parse(fs.readFileSync(path.join(h.state.userData, 'clipdesk-store.json'), 'utf8'))
    assert.equal(disk.notepad, 'Launch checklist ready')
  } finally {
    h.cleanup()
  }
})

test('Store schema migration upgrades legacy stores non-destructively without losing user data', async () => {
  const h = createMainHarness()
  try {
    fs.writeFileSync(
      path.join(h.state.userData, 'clipdesk-store.json'),
      JSON.stringify({
        todos: [{ id: 't1', label: 'Existing task', done: false }],
        bookmarks: [{ id: 'b1', url: 'https://github.com', host: 'github.com', title: 'GitHub', favicon: null, folderId: 'work', tags: ['dev'], createdAt: 1 }],
        notepad: 'Important notes survive update',
        reminders: [{ id: 'r1', at: Date.now() + 60_000, message: 'Standup' }],
        settings: { notchStyle: 'translucent', focusMinutes: 25 },
      }),
      'utf8',
    )
    const store = await h.load('main/store.ts')
    const migrated = store.readStore()
    assert.equal(migrated.schemaVersion, store.CURRENT_SCHEMA_VERSION)
    assert.equal(migrated.todos.length, 1)
    assert.equal(migrated.todos[0].label, 'Existing task')
    assert.equal(migrated.bookmarks.length, 1)
    assert.equal(migrated.notepad, 'Important notes survive update')
    assert.equal(migrated.reminders.length, 1)
    assert.equal(migrated.settings.notchStyle, 'glass')
    assert.equal(migrated.settings.focusMinutes, 25)
  } finally {
    h.cleanup()
  }
})
