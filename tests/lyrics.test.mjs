import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createMainHarness } from './helpers.mjs'

test('Lyrics helpers normalize track keys and parse multi-timestamp LRC chronologically', async () => {
  const h = createMainHarness()
  try {
    const lyrics = await h.load('main/ipc/lyrics.ts')

    assert.equal(lyrics.buildTrackKey('  The Weeknd ', ' Blinding Lights  '), 'the weeknd::blinding lights')

    const sampleLrc = [
      '[ti:Sample Track]',
      '[ar:Artist]',
      '[00:12.5][00:32.250]Chorus line',
      '[00:05.00]First line',
      '[00:20.00]♪',
      '[00:25.00]   ',
      '[00:40.00]Ending line',
      '[00:45.00]',
    ].join('\n')

    const parsed = lyrics.parseLrc(sampleLrc)
    assert.deepEqual(parsed, [
      { timeMs: 5000, text: 'First line' },
      { timeMs: 12500, text: 'Chorus line' },
      { timeMs: 20000, text: '' },
      { timeMs: 32250, text: 'Chorus line' },
      { timeMs: 40000, text: 'Ending line' },
    ])
  } finally {
    h.cleanup()
  }
})
