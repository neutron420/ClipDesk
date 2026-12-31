import path from 'path'

export type AgentKind = 'codex' | 'claude' | 'antigravity' | 'grok' | 'devin'
export interface AgentAction { verb: string; target: string; at: number }
export interface AgentTurn { role: 'user' | 'agent'; text: string; at: number }
export interface AgentActivity {
  id: string
  agent: AgentKind
  label: string
  shortLabel: string
  status: 'working' | 'completed' | 'stopped' | 'waiting'
  prompt: string
  answer: string
  commentary?: string
  turns?: AgentTurn[]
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
  pty?: boolean
}

export interface AgentSnapshot { sessions: AgentActivity[]; installed: AgentKind[] }

export interface Session extends AgentActivity {
  cwd: string
  sessionId: string
  turnId: string
}

const labels: Record<AgentKind, string> = {
  claude: 'Claude Code',
  codex: 'Codex',
  antigravity: 'Antigravity',
  grok: 'Grok Build',
  devin: 'Devin',
}
const shortLabels: Record<AgentKind, string> = {
  claude: 'Claude',
  codex: 'Codex',
  antigravity: 'Antigravity',
  grok: 'Grok',
  devin: 'Devin',
}
const string = (value: unknown) => typeof value === 'string' ? value : ''
const compact = (value: unknown, limit = 360) => string(value).trim().replace(/\s+/g, ' ').slice(0, limit)
const cleanPrompt = (raw: string) => {
  const noMeta = raw.replace(/<ADDITIONAL_METADATA>[\s\S]*?(?:<\/ADDITIONAL_METADATA>|$)/gi, '')
  const matched = noMeta.match(/<USER_REQUEST>([\s\S]*?)(?:<\/USER_REQUEST>|$)/i)
  return (matched ? matched[1] : noMeta).replace(/<\/?USER_REQUEST>/gi, '')
}
const userPrompt = (value: unknown) => compact(cleanPrompt(string(value)).split(/^## My request:\s*/m).pop())
const lines = (value: string) => value ? value.replace(/\r?\n$/, '').split('\n').length : 0
const content = (value: any): string => {
  if (Array.isArray(value)) {
    return value
      .map(item => typeof item === 'string' ? item : (/^(text|output_text|input_text)$/i.test(item?.type) || !item?.type ? string(item?.text ?? item?.content) : ''))
      .filter(Boolean)
      .join(' ')
  }
  if (value && typeof value === 'object' && typeof value.text === 'string') return value.text
  return string(value)
}

export function newSession(agent: AgentKind, sessionId: string, time: number): Session {
  return {
    id: agent + ':' + sessionId,
    sessionId,
    agent,
    label: labels[agent],
    shortLabel: shortLabels[agent],
    startedAt: time,
    updatedAt: time,
    status: 'working',
    prompt: '',
    answer: '',
    turns: [],
    actions: [],
    cwd: '',
    turnId: '',
  }
}

function pushTurn(s: Session, role: 'user' | 'agent', rawText: unknown, at: number) {
  const text = compact(rawText, 320)
  if (!text) return
  const list = s.turns ??= []
  const last = list[list.length - 1]
  if (last && last.role === role) {
    if (last.text === text) return
    if (role === 'agent' && (text.startsWith(last.text) || Math.abs(at - last.at) < 1500)) {
      last.text = text
      last.at = at
      return
    }
  }
  list.push({ role, text, at })
  if (list.length > 12) list.shift()
}

function start(s: Session, at: number, prompt: string, turn: string) {
  s.startedAt = at
  s.turnId = turn
  s.prompt = userPrompt(prompt)
  s.notice = undefined
  s.commentary = undefined
  s.status = 'working'
  s.actions = []
  s.answer = ''
  s.added = s.removed = s.plan = undefined
  pushTurn(s, 'user', s.prompt, at)
}

function diff(s: Session, change: any) {
  if (!change) return
  if (typeof change.insertions === 'number' || typeof change.deletions === 'number') {
    s.added = (s.added ?? 0) + Math.max(0, Number(change.insertions ?? 0))
    s.removed = (s.removed ?? 0) + Math.max(0, Number(change.deletions ?? 0))
    return
  }
  if (typeof change.added === 'number' || typeof change.removed === 'number') {
    s.added = (s.added ?? 0) + Math.max(0, Number(change.added ?? 0))
    s.removed = (s.removed ?? 0) + Math.max(0, Number(change.removed ?? 0))
    return
  }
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
    let items = args.plan ?? args.todos ?? args.steps ?? args.entries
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
  if (/read|view|open|edit|patch|write|replace|change|str_replace|file_edit/.test(tool)) {
    verb = /read|view|open/.test(tool) ? 'Read' : 'Edit'
    target = string(file).split(/[\\/]/).slice(-2).join('/') || 'files'
  } else if (/grep|glob|search|find|web/.test(tool)) {
    verb = 'Search'
    target = args.query ?? args.pattern ?? 'project'
  } else if (/exec|bash|shell|run_command|powershell|command|terminal/.test(tool)) {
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
      s.commentary = undefined
      if (p.last_agent_message) {
        s.answer = string(p.last_agent_message).slice(0, 16000)
        pushTurn(s, 'agent', s.answer, at)
      }
    } else if (p.type === 'token_count' && p.info) {
      s.tokens = p.info.last_token_usage?.total_tokens ?? s.tokens
      s.context = p.info.model_context_window ?? s.context
    } else if (p.type === 'user_message') {
      s.prompt = userPrompt(p.message)
      pushTurn(s, 'user', s.prompt, at)
    } else if (p.type === 'item_completed') {
      if (item?.type === 'UserMessage') {
        s.prompt = userPrompt(content(item.content))
        pushTurn(s, 'user', s.prompt, at)
      }
      if (item?.type === 'AgentMessage') {
        const text = content(item.content)
        if (item.phase === 'commentary') {
          if (text) {
            s.commentary = compact(text, 240)
            pushTurn(s, 'agent', s.commentary, at)
          }
        } else if (text) {
          s.commentary = undefined
          s.answer = text.slice(0, 16000)
          pushTurn(s, 'agent', s.answer, at)
        }
      }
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
    if (prompt && !/^<(environment_context|permissions|instructions|app-context)/.test(prompt) && !s.prompt) {
      s.prompt = userPrompt(prompt)
      pushTurn(s, 'user', s.prompt, at)
    }
  } else if (p.type === 'message' && p.role === 'assistant') {
    const text = content(p.content)
    if (p.phase === 'commentary') {
      if (text) {
        s.commentary = compact(text, 240)
        pushTurn(s, 'agent', s.commentary, at)
      }
    } else if (text) {
      s.commentary = undefined
      s.answer = text.slice(0, 16000)
      pushTurn(s, 'agent', s.answer, at)
    }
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
    const hasTool = Array.isArray(blocks) && blocks.some(b => b.type === 'tool_use')
    for (const block of Array.isArray(blocks) ? blocks : []) {
      if (block.type === 'tool_use') step(s, string(block.name), block.input, at)
    }
    const answer = content(blocks)
    if (answer) {
      if (hasTool && row.message?.stop_reason !== 'end_turn') {
        s.commentary = compact(answer, 240)
        pushTurn(s, 'agent', s.commentary, at)
      } else {
        s.commentary = undefined
        s.answer = answer.slice(0, 16000)
        pushTurn(s, 'agent', s.answer, at)
      }
    }
    if (row.message?.stop_reason === 'end_turn') {
      s.commentary = undefined
      s.status = 'completed'
    }
  }
  if (row.type === 'system' && row.subtype === 'turn_duration') {
    s.commentary = undefined
    s.status = 'completed'
  }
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
  const text = content(row.content)
  if (text && row.source === 'MODEL' && !(row.status === 'DONE' && !row.tool_calls?.length)) {
    s.commentary = compact(text, 240)
    pushTurn(s, 'agent', s.commentary, at)
  }
  if (row.status === 'DONE' && !row.tool_calls?.length && text && row.source === 'MODEL') {
    s.commentary = undefined
    s.answer = text.slice(0, 16000)
    pushTurn(s, 'agent', s.answer, at)
    s.status = 'completed'
  }
}

function grok(s: Session, row: any, at: number) {
  if (row._meta === 'grok-summary') {
    if (typeof row.cwd === 'string' && row.cwd) s.cwd = row.cwd
    if (!s.prompt && row.title) s.prompt = userPrompt(row.title)
    if (row.status === 'completed' || row.status === 'done') s.status = 'completed'
    return
  }
  if (row._meta === 'grok-signals') {
    const total = row.total_tokens ?? row.tokens ??
      ((typeof row.input_tokens === 'number' || typeof row.output_tokens === 'number')
        ? Number(row.input_tokens ?? 0) + Number(row.output_tokens ?? 0)
        : undefined)
    if (typeof total === 'number' && total > 0) s.tokens = total
    if (typeof row.context_window === 'number') s.context = row.context_window
    if (typeof row.lines_added === 'number') s.added = row.lines_added
    if (typeof row.lines_removed === 'number') s.removed = row.lines_removed
    return
  }
  if (row._meta === 'grok-hunk') {
    diff(s, row)
    return
  }
  const u = row.update && typeof row.update === 'object' ? row.update : row
  if (typeof u.cwd === 'string' && u.cwd) s.cwd = u.cwd
  else if (typeof row.cwd === 'string' && row.cwd) s.cwd = row.cwd
  const kind = string(u.sessionUpdate ?? row.type ?? row.event ?? row.hook_event_name ?? row.hookEventName)
  const role = string(row.role ?? u.role)
  const usage = row.usage ?? u.usage
  if (usage && typeof usage === 'object') {
    s.tokens = usage.total_tokens ?? ((usage.input_tokens ?? 0) + (usage.output_tokens ?? 0) || s.tokens)
  }

  if (/^(user|user_message|user_message_chunk|user_input|UserPromptSubmit)$/i.test(kind) || (role === 'user' && !row.tool_call_id)) {
    const text = content(u.prompt ?? u.message ?? u.content ?? row.message ?? row.content)
    if (text) start(s, at, text, string(u.turn_id ?? u.turnId ?? row.id ?? at))
    return
  }
  if (/^plan$/i.test(kind) && Array.isArray(u.entries ?? row.entries)) {
    step(s, 'update_plan', { plan: u.entries ?? row.entries }, at)
    return
  }
  if (/^(tool_call|tool_call_update|tool_use|PreToolUse|PostToolUse)$/i.test(kind) || Array.isArray(u.tool_calls)) {
    if (Array.isArray(u.tool_calls)) {
      for (const tc of u.tool_calls) step(s, string(tc.name ?? tc.tool ?? 'tool'), tc.args ?? tc.input ?? tc, at)
    } else {
      const toolName = string(u.tool_name ?? u.toolName ?? u.name ?? u.title ?? u.kind ?? 'tool')
      step(s, toolName, u.tool_input ?? u.toolInput ?? u.rawInput ?? u.args ?? u.input, at)
      if (u.diff || u.patch || u.structuredPatch) diff(s, u)
    }
    return
  }
  if (/^(error|turn_aborted|stopped)$/i.test(kind)) {
    s.status = 'stopped'
    return
  }
  if (/^(agent_message|agent_message_chunk|assistant|assistant_message|turn_complete|Stop)$/i.test(kind) || role === 'assistant') {
    const text = content(u.text ?? u.message ?? u.content ?? row.text ?? row.content)
    const isChunk = /chunk$/i.test(kind)
    const isPartial = Boolean(u.partial || u.streaming || u.phase === 'commentary')
    if (text) {
      if (isPartial) {
        s.commentary = compact(text, 240)
        pushTurn(s, 'agent', s.commentary, at)
      } else {
        s.answer = (isChunk ? s.answer + text : text).slice(0, 16000)
        if (!isChunk) {
          s.commentary = undefined
          pushTurn(s, 'agent', s.answer, at)
        }
      }
    }
    if (row.done || row.status === 'completed' || u.status === 'completed' || /^(turn_complete|Stop)$/i.test(kind) || row.stop_reason === 'end_turn') {
      s.commentary = undefined
      s.status = 'completed'
      if (s.answer) pushTurn(s, 'agent', s.answer, at)
    }
  }
}

function devin(s: Session, row: any, at: number) {
  if (row._meta === 'devin-meta') {
    const wd = string(row.working_directory ?? row.cwd)
    if (wd) s.cwd = wd
    if (!s.prompt && row.title) s.prompt = userPrompt(row.title)
    if (row.status === 'completed' || row.status === 'done') s.status = 'completed'
    return
  }
  const node = row.node && typeof row.node === 'object' ? row.node : row
  const wd = string(row.working_directory ?? node.working_directory ?? row.cwd ?? node.cwd)
  if (wd) s.cwd = wd
  const kind = string(row.type ?? node.type ?? row.kind ?? node.kind)
  const role = string(row.role ?? node.role)
  const usage = row.usage ?? node.usage
  if (usage && typeof usage === 'object') {
    s.tokens = usage.total_tokens ?? ((usage.input_tokens ?? 0) + (usage.output_tokens ?? 0) || s.tokens)
  }

  if (role === 'user' || /^(user|user_message|user_input)$/i.test(kind)) {
    const text = content(node.content ?? node.text ?? node.message ?? row.content ?? row.message)
    if (text) start(s, at, text, string(row.id ?? node.id ?? at))
    return
  }
  if (row.tool_call_state || row.tool_call_update || /^(tool_call|tool_call_state|tool_call_update|tool_use)$/i.test(kind)) {
    const payload = row.tool_call_state ?? row.tool_call_update ?? node
    const toolName = string(payload.tool_name ?? payload.name ?? payload.tool ?? node.tool_name ?? node.name ?? 'tool')
    const args = payload.tool_input ?? payload.args ?? payload.input ?? node.tool_input ?? node.args
    step(s, toolName, args, at)
    if (payload.diff || payload.unified_diff) diff(s, payload)
    return
  }
  if (/^(error|turn_aborted|stopped)$/i.test(kind)) {
    s.status = 'stopped'
    return
  }
  if (role === 'assistant' || /^(assistant|assistant_message|agent_message|turn_complete|final_answer)$/i.test(kind)) {
    const text = content(node.content ?? node.text ?? node.message ?? row.content ?? row.text)
    const done = Boolean(row.final || node.final || row.status === 'completed' || node.status === 'completed' || /^(turn_complete|final_answer)$/i.test(kind) || row.stop_reason === 'end_turn')
    if (text) {
      if (done) {
        s.commentary = undefined
        s.answer = text.slice(0, 16000)
        pushTurn(s, 'agent', s.answer, at)
      } else {
        s.commentary = compact(text, 240)
        pushTurn(s, 'agent', s.commentary, at)
      }
    }
    if (done) s.status = 'completed'
  }
}

// Store only public turn details. A malformed JSONL record should not hide later steps.
export function appendLines(s: Session, records: string[], modified: number) {
  for (const line of records) {
    if (!line) continue
    try {
      const row = JSON.parse(line)
      const at = Date.parse(row.timestamp ?? row.created_at ?? row.updated_at) || modified
      if (s.agent === 'codex') codex(s, row, at)
      else if (s.agent === 'claude') claude(s, row, at)
      else if (s.agent === 'grok') grok(s, row, at)
      else if (s.agent === 'devin') devin(s, row, at)
      else antigravity(s, row, at)
    } catch { continue }
  }
  s.project = path.basename(s.cwd)
  s.updatedAt = modified
  return s
}
