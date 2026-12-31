import { useCallback, useEffect, useRef, useState } from 'react'

export interface AudioDevice {
  id: string
  name: string
  isDefault: boolean
}

export interface HudState {
  volume: number
  muted: boolean
  brightness: number | null
  devices: AudioDevice[]
  activeDevice: AudioDevice | null
}

export type HudKind = 'volume' | 'brightness'

const INITIAL: HudState = {
  volume: 50,
  muted: false,
  brightness: null,
  devices: [],
  activeDevice: null,
}

export function useHud(enabled = true) {
  const [state, setState] = useState<HudState>(INITIAL)
  const [activeKind, setActiveKind] = useState<HudKind | null>(null)
  const prevRef = useRef<HudState | null>(null)
  const warmRef = useRef(false)
  const localWriteUntil = useRef<number>(0)
  const hideTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  const volTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const volPending = useRef<number | null>(null)
  const volLastSent = useRef(0)

  const briTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const briPending = useRef<number | null>(null)
  const briLastSent = useRef(0)

  const triggerHud = useCallback((kind: HudKind) => {
    setActiveKind(kind)
    clearTimeout(hideTimer.current)
    hideTimer.current = setTimeout(() => setActiveKind(null), 2200)
  }, [])

  useEffect(() => {
    const t = setTimeout(() => {
      warmRef.current = true
    }, 1500)
    return () => {
      clearTimeout(t)
      clearTimeout(hideTimer.current)
      clearTimeout(volTimer.current)
      clearTimeout(briTimer.current)
    }
  }, [])

  useEffect(() => {
    void window.bridge?.invoke<HudState>('audio:get').then((res) => {
      if (!res) return
      prevRef.current = res
      setState(res)
    })

    return window.bridge?.on<HudState>('hud:state', (next) => {
      if (!next) return
      // Avoid mid-drag jitter from a 100ms worker snapshot overwriting recent user input.
      if (Date.now() < localWriteUntil.current) return
      const prev = prevRef.current
      prevRef.current = next
      setState(next)

      if (!enabled || !warmRef.current || !prev) return
      if (next.volume !== prev.volume || next.muted !== prev.muted) {
        triggerHud('volume')
      } else if (next.brightness !== null && prev.brightness !== null && next.brightness !== prev.brightness) {
        triggerHud('brightness')
      }
    })
  }, [enabled, triggerHud])

  const sendCoalesced = (
    channel: 'audio:set-volume' | 'audio:set-brightness',
    clamped: number,
    minGapMs: number,
    pendingRef: React.MutableRefObject<number | null>,
    timerRef: React.MutableRefObject<ReturnType<typeof setTimeout> | undefined>,
    lastSentRef: React.MutableRefObject<number>,
  ) => {
    pendingRef.current = clamped
    const elapsed = Date.now() - lastSentRef.current
    const flush = () => {
      clearTimeout(timerRef.current)
      timerRef.current = undefined
      if (pendingRef.current === null) return
      const val = pendingRef.current
      pendingRef.current = null
      lastSentRef.current = Date.now()
      void window.bridge?.invoke(channel, val)
    }
    if (elapsed >= minGapMs) flush()
    else if (!timerRef.current) timerRef.current = setTimeout(flush, minGapMs - elapsed)
  }

  const setVolume = useCallback((level: number) => {
    localWriteUntil.current = Date.now() + 750
    const clamped = Math.min(100, Math.max(0, Math.round(level)))
    setState((s) => {
      const next = { ...s, volume: clamped, muted: clamped > 0 ? false : s.muted }
      prevRef.current = next
      return next
    })
    sendCoalesced('audio:set-volume', clamped, 24, volPending, volTimer, volLastSent)
  }, [])

  const toggleMute = useCallback((muted?: boolean) => {
    localWriteUntil.current = Date.now() + 650
    setState((s) => {
      const nextMuted = typeof muted === 'boolean' ? muted : !s.muted
      const next = { ...s, muted: nextMuted }
      prevRef.current = next
      return next
    })
    void window.bridge?.invoke('audio:toggle-mute', muted)
  }, [])

  const setOutput = useCallback((deviceId: string) => {
    localWriteUntil.current = Date.now() + 800
    setState((s) => {
      const devices = s.devices.map((d) => ({ ...d, isDefault: d.id === deviceId }))
      const activeDevice = devices.find((d) => d.isDefault) ?? s.activeDevice
      const next = { ...s, devices, activeDevice }
      prevRef.current = next
      return next
    })
    void window.bridge?.invoke('audio:set-output', deviceId)
  }, [])

  const setBrightness = useCallback((level: number) => {
    localWriteUntil.current = Date.now() + 850
    const clamped = Math.min(100, Math.max(0, Math.round(level)))
    setState((s) => {
      const next = { ...s, brightness: s.brightness === null ? null : clamped }
      prevRef.current = next
      return next
    })
    sendCoalesced('audio:set-brightness', clamped, 32, briPending, briTimer, briLastSent)
  }, [])

  const refresh = useCallback(() => {
    void window.bridge?.invoke<HudState>('audio:get').then((res) => {
      if (!res) return
      prevRef.current = res
      setState(res)
    })
  }, [])

  return {
    state,
    hud: enabled && activeKind ? { kind: activeKind, state } : null,
    setVolume,
    toggleMute,
    setOutput,
    setBrightness,
    refresh,
  }
}
