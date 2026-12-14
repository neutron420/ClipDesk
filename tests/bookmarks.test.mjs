import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createMainHarness } from './helpers.mjs'

test('Bookmarks normalize URLs cleanly, reject non-HTTP schemes, and prevent duplicates', async () => {
  const h = createMainHarness()
  try {
    const store = await h.load('main/store.ts')
    const bookmarks = await h.load('main/bookmarks.ts')

    assert.deepEqual(bookmarks.normalizeBookmarkUrl('github.com/neutron420/clipdesk'), {
      url: 'https://github.com/neutron420/clipdesk',
      host: 'github.com',
    })
    assert.deepEqual(bookmarks.normalizeBookmarkUrl('# comment\n  <https://www.react.dev/reference>  '), {
      url: 'https://www.react.dev/reference',
      host: 'react.dev',
    })
    assert.equal(bookmarks.normalizeBookmarkUrl('javascript:alert(1)'), null)
    assert.equal(bookmarks.normalizeBookmarkUrl('file:///C:/Windows/System32'), null)
    assert.equal(bookmarks.normalizeBookmarkUrl('not a url'), null)

    const added = await bookmarks.addBookmark({
      url: 'https://www.typescriptlang.org/docs/',
      title: 'TypeScript Docs',
      folderId: 'work',
      tags: ['#TS', 'Docs', 'ts'],
    })
    assert.ok(added, 'Expected BookmarkItem return value')
    assert.equal(added.host, 'typescriptlang.org')
    assert.equal(added.title, 'TypeScript Docs')
    assert.deepEqual(added.tags, ['ts', 'docs'])
    assert.equal(store.readStore().bookmarks.length, 1)

    // Re-adding the same URL updates existing record without inserting a second row
    const dup = await bookmarks.addBookmark({ url: 'https://www.typescriptlang.org/docs/' })
    assert.equal(dup?.id, added.id)
    assert.equal(store.readStore().bookmarks.length, 1)

    // Invalid scheme returns null cleanly
    const invalid = await bookmarks.addBookmark({ url: 'ftp://example.com' })
    assert.equal(invalid, null)
  } finally {
    h.cleanup()
  }
})
