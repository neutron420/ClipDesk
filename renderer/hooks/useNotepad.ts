import { useEffect, useRef, useState } from 'react'
import { onStoreChange } from '../lib/store'

/** Shared persisted freeform notes synced across displays. */
export function useNotepad() {
  const [text, setText] = useState('')
  const loaded = useRef(false)

  useEffect(() => {
    window.bridge
      ?.invoke<string>('store:get', 'notepad')
      .then((stored) => setText(typeof stored === 'string' ? stored : ''))
      .catch(() => setText(''))
      .finally(() => {
        loaded.current = true
      })
  }, [])

  useEffect(() => onStoreChange<string>('notepad', (next) => setText(typeof next === 'string' ? next : '')), [])

  useEffect(() => {
    if (!loaded.current) return
    void window.bridge?.invoke('store:set', 'notepad', text)
  }, [text])

  return { text, setText }
}
