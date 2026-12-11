import { useEffect, useState } from 'react'

export type AgentKind = 'antigravity' | 'codex' | 'claude'
export type AgentStatus = 'working' | 'completed'

export interface AgentAction {
  verb: string
  target: string
}

export interface AgentActivity {
  id: string
  agent: AgentKind
  label: string
  shortLabel: string
  status: AgentStatus
  headline: string
  actions: AgentAction[]
  updatedAt: number
}

/**
 * Live coding-agent status (Codex, Claude Code, Antigravity) pushed from main process.
 */
export function useAgentActivity(enabled = true): AgentActivity | null {
  const [activity, setActivity] = useState<AgentActivity | null>(null)

  useEffect(() => {
    if (!enabled) {
      setActivity(null)
      return
    }
    void window.bridge
      ?.invoke<AgentActivity | null>('agent:get')
      .then((res) => setActivity(res ?? null))
      .catch(() => setActivity(null))

    return window.bridge?.on<AgentActivity | null>('agent:activity', (next) => {
      setActivity(next ?? null)
    })
  }, [enabled])

  return activity
}
