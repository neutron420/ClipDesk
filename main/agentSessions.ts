import path from 'path'

export type AgentKind = 'codex' | 'claude' | 'antigravity'
export interface AgentAction { verb: string; target: string; at: number }
export interface AgentActivity {
  id: string
  agent: AgentKind
  label: string
  shortLabel: string
  status: 'working' | 'completed' | 'stopped' | 'waiting'
  prompt: string
  answer: string
  actions: AgentAction[]
  updatedAt: number
  startedAt: number
  tokens?: number
  context?: number
  added?: number
  removed?: number
  plan?: string
  project?: string
  question?: { id: string; title: string; detail: string; description?: string; rule?: string; expires: number }
  pending?: string
  notice?: string
  connected?: boolean
  canResume?: boolean
}

export interface AgentSnapshot { sessions: AgentActivity[]; installed: AgentKind[] }

export interface Session extends AgentActivity {
  cwd: string
  sessionId: string
  turnId: string
}

const labels = { claude: 'Claude Code', codex: 'Codex', antigravity: 'Antigravity' }
const string = (value: unknown) => typeof value === 'string' ? value : ''
const compact = (value: unknown) => string(value).trim().replace(/\s+/g, ' ').slice(0, 360)
const cleanPrompt = (raw: string) => {
  const noMeta = raw.replace(/<ADDITIONAL_METADATA>[\s\S]*?(?:<\/ADDITIONAL_METADATA>|$)/gi, '')
  const matched = noMeta.match(/<USER_REQUEST>([\s\S]*?)(?:<\/USER_REQUEST>|$)/i)
  return (matched ? matched[1] : noMeta).replace(/<\/?USER_REQUEST>/gi, '')
}
const userPrompt = (value: unknown) => compact(cleanPrompt(string(value)).split(/^## My request:\s*/m).pop())
const lines = (value: string) => value ? value.replace(/\r?\n$/, '').split('\n').length : 0
const content = (value: any) => Array.isArray(value)
  ? value.filter(item => /^(text|output_text|input_text)$/i.test(item?.type)).map(item => item.text).join(' ')
  : string(value)

export function newSession(agent: AgentKind, sessionId: string, time: number): Session {
  return {
    id: agent + ':' + sessionId, sessionId, agent, label: labels[agent], shortLabel: agent === 'claude' ? 'Claude' : labels[agent],
    startedAt: time, updatedAt: time, status: 'working', prompt: '', answer: '', actions: [], cwd: '', turnId: '',
  }
}

function start(s: Session, at: number, prompt: string, turn: string) {
  s.startedAt = at
  s.turnId = turn
  s.prompt = userPrompt(prompt)
  s.notice = undefined
  s.status = 'working'
  s.actions = []
  s.answer = ''
  s.added = s.removed = s.plan = undefined
}

function diff(s: Session, change: any) {
  if (!change) return
  const patch = change.unified_diff ?? change.diff ?? change.lines
  let plus = 0, minus = 0
  if (typeof patch === 'string' || Array.isArray(patch)) {
    for (const line of Array.isArray(patch) ? patch : patch.split('\n')) {
      if (/^\+(?!\+\+ )/.test(line)) plus++
      if (/^-(?!-- )/.test(line)) minus++
    }
  } else if (change.type === 'add' || change.type === 'create') plus = lines(string(change.content))
  else if (change.type === 'delete') minus = lines(string(change.content))
  else return
  s.added = (s.added ?? 0) + plus
  s.removed = (s.removed ?? 0) + minus
}

function step(s: Session, name: string, args: any, at: number) {
  if (typeof args === 'string') {
    try { args = JSON.parse(args) } catch { args = { input: args } }
  }
  if (!args || typeof args !== 'object') args = {}
  const tool = name.toLowerCase()
  if (/update_plan|todowrite|update_steps/.test(tool)) {
    let items = args.plan ?? args.todos ?? args.steps
    if (typeof items === 'string') {
      try { items = JSON.parse(items) } catch { return }
    }
    if (Array.isArray(items) && items.length) {
      const total = items.length
      const done = items.filter(t => /^(done|completed)$/i.test(t?.status)).length
      const active = items.findIndex(t => /^(in.progress|running|active)$/i.test(t?.status))
      s.plan = (active >= 0 ? active + 1 : Math.min(total, done + 1)) + '/' + total
    }
    return
  }
  if (/^(wait|write_stdin|update_focus)$/.test(tool)) return
  let verb = 'Using'
  let target = name
  const file = args.Path ?? args.path ?? args.file_path ?? args.AbsolutePath ?? args.TargetFile ?? args.file
    ?? string(args.input).match(/\*\*\* (?:Update|Add|Delete) File: (.+)/)?.[1]
  if (/read|view|open|edit|patch|write|replace|change/.test(tool)) {
    verb = /read|view|open/.test(tool) ? 'Read' : 'Edit'
    target = string(file).split(/[\\/]/).slice(-2).join('/') || 'files'
  } else if (/grep|glob|search|find|web/.test(tool)) {
    verb = 'Search'
    target = args.query ?? args.pattern ?? 'project'
  } else if (/exec|bash|shell|run_command|powershell/.test(tool)) {
    verb = 'Run'
    target = args.command ?? args.CommandLine ?? args.cmd ?? args.toolSummary ?? 'command'
    if (Array.isArray(target)) target = target.join(' ')
    if (tool === 'exec' && args.input) {
      target = string(args.input).match(/cmd:\s*["'\x60]([^"'\x60]+)/)?.[1] ?? 'tool'
    }
  }
  s.actions.push({ verb, target: compact(target) || name, at })
  if (s.actions.length > 80) s.actions.shift()
  s.status = 'working'
}

function codex(s: Session, row: any, at: number) {
  const p = row.payload
  if (!p) return
  if (row.type === 'session_meta') s.cwd = string(p.cwd)
  if (row.type === 'event_msg') {
    const item = p.item
    if (p.type === 'task_started') {
      start(s, at, '', string(p.turn_id))
      s.context = p.model_context_window ?? s.context
    } else if (p.type === 'task_complete' || p.type === 'turn_aborted') {
      s.status = p.type === 'task_complete' ? 'completed' : 'stopped'
      if (p.last_agent_message) s.answer = string(p.last_agent_message).slice(0, 16000)
    } else if (p.type === 'token_count' && p.info) {
      s.tokens = p.info.last_token_usage?.total_tokens ?? s.tokens
      s.context = p.info.model_context_window ?? s.context
    } else if (p.type === 'user_message') s.prompt = userPrompt(p.message)
    else if (p.type === 'item_completed') {
      if (item?.type === 'UserMessage') s.prompt = userPrompt(content(item.content))
      if (item?.type === 'AgentMessage' && item.phase === 'final_answer') s.answer = content(item.content).slice(0, 16000)
      if (item?.type === 'CommandExecution') {
        if (!s.cwd) s.cwd = string(item.cwd)
        step(s, 'exec_command', item, at)
      }
      if (item?.type === 'FileChange' && item.status === 'completed') {
        for (const [file, change] of Object.entries(item.changes ?? {})) {
          step(s, 'edit', { file }, at)
          diff(s, change)
        }
      }
    } else if (p.type === 'patch_apply_end' && p.success) {
      for (const change of Object.values(p.changes ?? {})) diff(s, change)
    }
  }
  if (row.type !== 'response_item') return
  if (p.type === 'message' && p.role === 'user') {
    const prompt = content(p.content).trim()
    if (prompt && !/^<(environment_context|permissions|instructions|app-context)/.test(prompt) && !s.prompt)
      s.prompt = userPrompt(prompt)
  } else if (p.type === 'message' && p.role === 'assistant' && p.phase !== 'commentary') {
    s.answer = content(p.content).slice(0, 16000)
  } else if (p.type === 'function_call' || p.type === 'custom_tool_call') {
    step(s, string(p.name), p.arguments ?? { input: p.input }, at)
  }
}

function claude(s: Session, row: any, at: number) {
  if (row.isSidechain) return
  if (row.cwd) s.cwd = string(row.cwd)
  const blocks = row.message?.content
  if (row.type === 'user' && !row.isMeta) {
    if (row.toolUseResult || (Array.isArray(blocks) && blocks.some(b => b.type === 'tool_result'))) {
      const result = row.toolUseResult
      if (Array.isArray(result?.structuredPatch) && result.structuredPatch.length) {
        for (const hunk of result.structuredPatch) diff(s, hunk)
      } else if (result?.type === 'create') diff(s, result)
    } else if (content(blocks)) start(s, at, content(blocks), string(row.promptId ?? row.uuid))
  }
  if (row.type === 'assistant') {
    const usage = row.message?.usage
    if (usage) s.tokens = (usage.input_tokens ?? 0) + (usage.cache_read_input_tokens ?? 0)
      + (usage.cache_creation_input_tokens ?? 0) + (usage.output_tokens ?? 0)
    for (const block of Array.isArray(blocks) ? blocks : []) {
      if (block.type === 'tool_use') step(s, string(block.name), block.input, at)
    }
    const answer = content(blocks)
    if (answer) s.answer = answer.slice(0, 16000)
    if (row.message?.stop_reason === 'end_turn') s.status = 'completed'
  }
  if (row.type === 'system' && row.subtype === 'turn_duration') s.status = 'completed'
}

function antigravity(s: Session, row: any, at: number) {
  if (row.type === 'USER_INPUT') start(s, at, content(row.content), String(row.step_index ?? at))
  if (row.type === 'ERROR_MESSAGE') s.status = 'stopped'
  if ((row.type === 'CODE_ACTION' || row.type === 'GENERIC') && row.status === 'DONE' && !row.error) {
    const output = string(row.content)
    if (/^@@ .*@@/m.test(output) || /^\+\+\+ /m.test(output)) diff(s, { diff: output })
  }
  if (row.type !== 'PLANNER_RESPONSE') return
  if (typeof row.input_tokens === 'number') {
    s.tokens = row.input_tokens + (row.cache_read_tokens ?? 0) + (row.output_tokens ?? 0)
  }
  for (const call of row.tool_calls ?? []) {
    if (call.args?.Cwd) s.cwd = string(call.args.Cwd)
    step(s, string(call.name), call.args, at)
  }
  if (row.status === 'DONE' && !row.tool_calls?.length && row.content && row.source === 'MODEL') {
    s.answer = content(row.content).slice(0, 16000)
    s.status = 'completed'
  }
}

// Store only public turn details. A malformed JSONL record should not hide later steps.
export function appendLines(s: Session, records: string[], modified: number) {
  for (const line of records) {
    if (!line) continue
    try {
      const row = JSON.parse(line)
      const at = Date.parse(row.timestamp ?? row.created_at) || modified
      if (s.agent === 'codex') codex(s, row, at)
      else if (s.agent === 'claude') claude(s, row, at)
      else antigravity(s, row, at)
    } catch { continue }
  }
  s.project = path.basename(s.cwd)
  s.updatedAt = modified
  return s
}
