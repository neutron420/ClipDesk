import { siClaude } from 'simple-icons'
import type { AgentKind } from '../../hooks/useAgentActivity'

export const accents = { claude: '#e48c6b', antigravity: '#92c3ff', codex: '#96e5d1' }

export function AgentMark({
  kind,
  size = 20,
  tone = 'dark',
}: {
  kind: AgentKind
  size?: number
  tone?: 'dark' | 'light'
}) {
  if (kind === 'claude') {
    return (
      <svg aria-hidden width={size} height={size} viewBox="0 0 24 24" fill="#D97757" className="shrink-0">
        <path d={siClaude.path} />
      </svg>
    )
  }

  if (kind === 'codex') {
    return (
      <img
        src="/agents/codex.png"
        alt=""
        width={size}
        height={size}
        draggable={false}
        style={{ width: size, height: size }}
        className={`shrink-0 object-contain ${tone === 'light' ? 'invert' : ''}`}
      />
    )
  }

  return (
    <img
      src="/agents/antigravity.png"
      alt=""
      width={size}
      height={size}
      draggable={false}
      style={{ width: size, height: size }}
      className="shrink-0 object-contain"
    />
  )
}
