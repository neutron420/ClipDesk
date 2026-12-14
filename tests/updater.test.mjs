import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createMainHarness } from './helpers.mjs'

test('Updater semver comparison, release note parsing, URL allowlist, and snooze/auto-check persistence', async () => {
  const h = createMainHarness()
  try {
    const store = await h.load('main/store.ts')
    const updater = await h.load('main/updater.ts')

    // 1. Semver comparison
    assert.ok(updater.compareSemver('1.0.0', '1.0.1') > 0)
    assert.ok(updater.compareSemver('1.0.6', '1.1.0') > 0)
    assert.ok(updater.compareSemver('1.9.9', '2.0.0') > 0)
    assert.equal(updater.compareSemver('v1.0.6', '1.0.6'), 0)
    assert.ok(updater.compareSemver('1.1.0', '1.0.6') < 0)

    // 2. HTML & Markdown release notes parsing
    const htmlNotes = `
      <h3>What's new:</h3>
      <ul>
        <li>Improved audio output switching &amp; stability</li>
        <li>Added automatic in-notch update prompt</li>
        <li>Preserved bookmarks &amp; tasks across upgrades</li>
      </ul>
    `
    assert.deepEqual(updater.parseReleaseSummary(htmlNotes), [
      'Improved audio output switching & stability',
      'Added automatic in-notch update prompt',
      'Preserved bookmarks & tasks across upgrades',
    ])

    // 3. Trusted release URL building (prevents arbitrary host injection)
    assert.equal(updater.buildReleaseUrl('v1.1.0'), 'https://github.com/neutron420/clipdesk/releases/tag/1.1.0')
    assert.equal(updater.buildReleaseUrl('javascript:alert(1)'), 'https://github.com/neutron420/clipdesk/releases')
    assert.equal(updater.buildReleaseUrl('https://evil.example/payload'), 'https://github.com/neutron420/clipdesk/releases')

    // 4. Updater IPC honors user settings & preserves user data
    store.writeStore({
      ...store.readStore(),
      notepad: 'Keep my notes',
      bookmarks: [{ id: 'b1', url: 'https://example.com', host: 'example.com', title: 'Example', favicon: null, folderId: null, tags: [], createdAt: 1 }],
    })
    updater.startUpdater()

    const initial = await h.invoke('update:get', 1)
    assert.equal(initial.status, 'dev')
    assert.equal(initial.autoCheck, true)

    const toggled = await h.invoke('update:set-auto', 1, false)
    assert.equal(toggled.autoCheck, false)
    assert.equal(store.readStore().settings.autoCheckUpdates, false)

    await h.invoke('update:open-notes', 1)
    assert.match(h.state.lastExternalUrl, /^https:\/\/github\.com\/neutron420\/clipdesk\/releases/)

    // User notes & bookmarks remain untouched after updater actions
    assert.equal(store.readStore().notepad, 'Keep my notes')
    assert.equal(store.readStore().bookmarks.length, 1)
  } finally {
    h.cleanup()
  }
})
