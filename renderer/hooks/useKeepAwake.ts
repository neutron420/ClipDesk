import { useCallback, useEffect, useState } from 'react'
import type { AwakeAction, AwakeState } from '../../main/keepAwake'

const initial: AwakeState = {
  active: false, manual: false, until: null, lid: false, screen: true, focus: false, busy: false, error: '',
}

export function useKeepAwake(deadline: number | null) {
  const [state, setState] = useState(initial)
  const [minutes, setMinutes] = useState(480)
  const [lid, setLid] = useState(false)

  const send = useCallback(async (action?: AwakeAction) => {
    try {
      const next = await window.bridge.invoke<AwakeState>(action ? 'awake:action' : 'awake:get', action)
      setState(next)
    } catch {
      setState((previous) => ({ ...previous, error: 'Could not reach Keep Awake. Try again.' }))
    }
  }, [])

  useEffect(() => {
    void send()
    return window.bridge?.on<AwakeState>('awake:changed', setState)
  }, [send])

  useEffect(() => {
    if (state.focus) void send({ type: 'timer', until: deadline })
  }, [state.focus, deadline, send])

  return { state, send, minutes, setMinutes, lid, setLid }
}

export type KeepAwake = ReturnType<typeof useKeepAwake>

export function useCountdown(end: number | null) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    if (!end) return
    setNow(Date.now())
    const tick = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(tick)
  }, [end])
  return end === null ? null : Math.max(0, Math.ceil((end - now) / 1000))
}
