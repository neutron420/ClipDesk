const agents = {
  claude: ['Claude Code', '/claude-mascot.svg'],
  codex: ['Codex', '/chatgpt.png'],
  antigravity: ['Antigravity', '/antigravity.png'],
  grok: ['Grok Build', '/grok.svg'],
  devin: ['Devin', '/devin.svg'],
}

export function AgentName({ agent, suffix = '' }) {
  const [name, logo] = agents[agent]
  return (
    <span className="agent-name">
      <img className={'agent-logo agent-logo--' + agent} src={logo} width="40" height="40" alt="" />
      {name}{suffix}
    </span>
  )
}
