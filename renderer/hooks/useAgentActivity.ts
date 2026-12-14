import { useEffect, useState } from 'react'
import type { AgentSnapshot } from '../../main/agentSessions'
export type { AgentActivity, AgentKind, AgentSnapshot } from '../../main/agentSessions'

export function useAgentActivity() {
  const [state, setState] = useState<AgentSnapshot>({ sessions: [], installed: [] })
  useEffect(() => {
    let live = true
    const off = window.bridge?.on<AgentSnapshot>('agent:sessions', next => { live = false; setState(next) })
    void window.bridge?.invoke<AgentSnapshot>('agent:get').then(result => {
      if (live && result) setState(result)
    }).catch(() => {})
    return () => { live = false; off?.() }
  }, [])
  const first = state.sessions[0]
  const [expired, setExpired] = useState(0)
  useEffect(() => {
    if (first?.status !== 'completed') return
    const timeout = setTimeout(() => setExpired(first.updatedAt), Math.max(0, first.updatedAt + 8000 - Date.now()))
    return () => clearTimeout(timeout)
  }, [first?.updatedAt, first?.status])
  const active = first && (first.status === 'working' || first.status === 'waiting' ||
    (first.status === 'completed' && first.updatedAt !== expired && Date.now() - first.updatedAt < 8000)) ? first : null
  return { ...state, active }
}
