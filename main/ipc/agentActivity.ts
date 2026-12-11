/**
 * Live coding-agent activity monitor for Codex, Claude Code, and Antigravity.
 *
 * Reads only the newest session transcript tails from each tool's local logs
 * (~/.codex/sessions, ~/.claude/projects, ~/.gemini/antigravity/brain) whenever
 * file metadata changes, so idle polling stays near-zero overhead.
 */
import { BrowserWindow, ipcMain } from 'electron'
import fs from 'fs'
import os from 'os'
import path from 'path'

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

interface ParsedTurn {
  id: string
  agent: AgentKind
  label: string
  shortLabel: string
  status: AgentStatus
  headline: string
  actions: AgentAction[]
  updatedAt: number
}

const POLL_MS = 1000
const TAIL_BYTES = 48 * 1024
const RECENT_FILE_MS = 10 * 60_000
const STALE_WORKING_MS = 90_000
const COMPLETED_HOLD_MS = 8_000
const FRESH_COMPLETE_MS = 10_000

let timer: ReturnType<typeof setInterval> | null = null
let current: AgentActivity | null = null
let scanning = false

const fileCache = new Map<string, { mtimeMs: number; size: number; parsed: ParsedTurn | null }>()
const seenWorking = new Set<string>()
const completedUntil = new Map<string, number>()

const compactPath = (raw: unknown): string => {
  if (typeof raw !== 'string' || !raw.trim()) return ''
  const parts = raw.trim().replace(/\\/g, '/').split('/').filter(Boolean)
  return parts.length >= 2 ? `${parts[parts.length - 2]}/${parts[parts.length - 1]}` : (parts[0] ?? raw.trim())
}

const compactCmd = (raw: unknown): string => {
  if (typeof raw !== 'string') return ''
  const oneLine = raw.replace(/\s+/g, ' ').trim().replace(/^["']+|["']+$/g, '')
  return oneLine.length > 32 ? `${oneLine.slice(0, 31)}…` : oneLine
}

const dedupeActions = (actions: AgentAction[], limit = 2): AgentAction[] => {
  const out: AgentAction[] = []
  for (let i = actions.length - 1; i >= 0 && out.length < limit; i--) {
    const a = actions[i]
    if (!a.verb || !a.target) continue
    if (out.some((x) => x.verb === a.verb && x.target === a.target)) continue
    out.unshift(a)
  }
  return out
}

const mapToolAction = (name: string, args: Record<string, any>): AgentAction | null => {
  const lower = name.toLowerCase()
  const fileArg =
    args.Path ?? args.path ?? args.file_path ?? args.target_file ?? args.TargetFile ?? args.file ?? args.filepath

  if (/read|view|open/.test(lower) && fileArg) {
    return { verb: 'Reading', target: compactPath(fileArg) }
  }
  if (/edit|replace|multi_edit|patch/.test(lower) && fileArg) {
    return { verb: 'Editing', target: compactPath(fileArg) }
  }
  if (/write|create/.test(lower) && fileArg) {
    return { verb: 'Writing', target: compactPath(fileArg) }
  }
  if (/apply_patch/.test(lower)) {
    const patchText = String(args.patch ?? args.input ?? '')
    const m = patchText.match(/\*\*\*\s+(?:Update|Add|Delete)\s+File:\s+(.+)/)
    return { verb: 'Editing', target: m ? compactPath(m[1]) : 'files' }
  }
  if (/run_command|bash|exec_command|shell/.test(lower)) {
    const summary = args.toolSummary ?? args.Description ?? args.description
    const cmd = args.CommandLine ?? args.command ?? args.cmd
    const label = compactCmd(summary || cmd || 'command')
    return label ? { verb: 'Running', target: label } : null
  }
  if (lower === 'exec' && typeof args.rawInput === 'string') {
    if (args.rawInput.includes('web__run')) return { verb: 'Searching', target: 'web' }
    return { verb: 'Running', target: compactCmd(args.rawInput) }
  }
  if (/grep|glob|find|search|web/.test(lower)) {
    const target = args.query ?? args.Query ?? args.pattern ?? args.Pattern ?? args.SearchPath ?? 'codebase'
    return { verb: 'Searching', target: compactCmd(String(target)) }
  }
  if (/subagent|task|agent/.test(lower)) {
    const role = args.Role ?? args.description ?? 'subagent'
    return { verb: 'Delegating', target: compactCmd(String(role)) }
  }
  return null
}

async function readTailLines(filePath: string, size: number): Promise<string[]> {
  const start = Math.max(0, size - TAIL_BYTES)
  const len = size - start
  if (len <= 0) return []
  const fh = await fs.promises.open(filePath, 'r')
  try {
    const buf = Buffer.allocUnsafe(len)
    const { bytesRead } = await fh.read(buf, 0, len, start)
    const text = buf.subarray(0, bytesRead).toString('utf8')
    const lines = text.split(/\r?\n/)
    if (start > 0) lines.shift()
    return lines.filter((l) => l.trim().length > 0)
  } finally {
    await fh.close()
  }
}

export function parseCodexLines(lines: string[], fileKey: string, mtimeMs: number): ParsedTurn | null {
  let lastStartIdx = -1
  let lastEndIdx = -1
  let turnId = ''
  const entries: any[] = []

  for (let i = 0; i < lines.length; i++) {
    try {
      const obj = JSON.parse(lines[i])
      entries.push(obj)
      if (obj.type === 'event_msg' && obj.payload?.type === 'task_started') {
        lastStartIdx = i
        turnId = String(obj.payload.turn_id ?? i)
      } else if (
        obj.type === 'event_msg' &&
        (obj.payload?.type === 'task_complete' || obj.payload?.type === 'turn_aborted')
      ) {
        lastEndIdx = i
        turnId = String(obj.payload.turn_id ?? turnId ?? i)
      }
    } catch {}
  }

  if (entries.length === 0) return null

  const startSlice = lastEndIdx > lastStartIdx ? Math.max(0, lastStartIdx) : Math.max(0, lastStartIdx)
  const actions: AgentAction[] = []
  let hasActivityAfterEnd = false

  for (let i = startSlice; i < entries.length; i++) {
    const obj = entries[i]
    if (i > lastEndIdx && obj.type === 'response_item') {
      if (obj.payload?.type === 'reasoning' || obj.payload?.type === 'function_call' || obj.payload?.type === 'custom_tool_call') {
        hasActivityAfterEnd = true
      }
    }
    if (obj.type === 'response_item' && (obj.payload?.type === 'function_call' || obj.payload?.type === 'custom_tool_call')) {
      let args: Record<string, any> = {}
      if (typeof obj.payload.arguments === 'string') {
        try {
          args = JSON.parse(obj.payload.arguments)
        } catch {}
      } else if (typeof obj.payload.input === 'string') {
        args = { rawInput: obj.payload.input }
      }
      const action = mapToolAction(String(obj.payload.name ?? ''), args)
      if (action) actions.push(action)
    }
  }

  const completed = lastEndIdx >= 0 && lastEndIdx >= lastStartIdx && !hasActivityAfterEnd
  const id = `codex:${path.basename(fileKey)}:${turnId || entries.length}`
  if (!completed && lastStartIdx < 0 && !hasActivityAfterEnd) return null

  const deduped = dedupeActions(actions)
  return {
    id,
    agent: 'codex',
    label: 'Codex',
    shortLabel: 'Codex',
    status: completed ? 'completed' : 'working',
    headline: completed ? 'Task complete' : deduped.length ? 'Working...' : 'Thinking...',
    actions: deduped,
    updatedAt: mtimeMs,
  }
}

export function parseClaudeLines(lines: string[], fileKey: string, mtimeMs: number): ParsedTurn | null {
  let lastTurnStartIdx = -1
  let lastEndIdx = -1
  let turnId = ''
  const entries: any[] = []

  for (let i = 0; i < lines.length; i++) {
    try {
      const obj = JSON.parse(lines[i])
      entries.push(obj)
      const isUserPrompt =
        obj.type === 'user' &&
        !obj.isMeta &&
        !obj.toolUseResult &&
        !(Array.isArray(obj.message?.content) && obj.message.content.every((c: any) => c?.type === 'tool_result'))
      if (isUserPrompt) {
        lastTurnStartIdx = i
        turnId = String(obj.promptId ?? obj.uuid ?? i)
      } else if (
        (obj.type === 'system' && obj.subtype === 'turn_duration') ||
        (obj.type === 'assistant' && obj.message?.stop_reason === 'end_turn')
      ) {
        lastEndIdx = i
      }
    } catch {}
  }

  if (entries.length === 0) return null
  const sliceFrom = Math.max(0, lastTurnStartIdx)
  const actions: AgentAction[] = []
  let activeAfterEnd = false

  for (let i = sliceFrom; i < entries.length; i++) {
    const obj = entries[i]
    if (obj.type === 'assistant' && Array.isArray(obj.message?.content)) {
      if (i > lastEndIdx) activeAfterEnd = true
      for (const block of obj.message.content) {
        if (block?.type === 'tool_use') {
          const action = mapToolAction(String(block.name ?? ''), block.input ?? {})
          if (action) actions.push(action)
        }
      }
    } else if (i > lastEndIdx && obj.type === 'user') {
      activeAfterEnd = true
    }
  }

  const completed = lastEndIdx >= 0 && lastEndIdx >= lastTurnStartIdx && !activeAfterEnd
  if (!completed && !activeAfterEnd && lastTurnStartIdx < 0) return null

  const deduped = dedupeActions(actions)
  return {
    id: `claude:${path.basename(fileKey)}:${turnId || entries.length}`,
    agent: 'claude',
    label: 'Claude Code',
    shortLabel: 'Claude',
    status: completed ? 'completed' : 'working',
    headline: completed ? 'Task complete' : deduped.length ? 'Working...' : 'Thinking...',
    actions: deduped,
    updatedAt: mtimeMs,
  }
}

export function parseAntigravityLines(lines: string[], fileKey: string, mtimeMs: number): ParsedTurn | null {
  let lastUserIdx = -1
  let turnKey = ''
  const entries: any[] = []

  for (let i = 0; i < lines.length; i++) {
    try {
      const obj = JSON.parse(lines[i])
      entries.push(obj)
      if (obj.type === 'USER_INPUT') {
        lastUserIdx = i
        turnKey = String(obj.step_index ?? i)
      }
    } catch {}
  }

  if (entries.length === 0) return null
  const start = Math.max(0, lastUserIdx)
  const actions: AgentAction[] = []
  let running = false

  for (let i = start; i < entries.length; i++) {
    const obj = entries[i]
    if (obj.status === 'RUNNING') running = true
    if (Array.isArray(obj.tool_calls)) {
      for (const tc of obj.tool_calls) {
        const name = String(tc?.name ?? '')
        if (name === 'update_steps' || name === 'update_focus') continue
        const action = mapToolAction(name, tc?.args ?? {})
        if (action) actions.push(action)
      }
    }
  }

  const last = entries[entries.length - 1]
  const lastIsFinalAnswer =
    last?.source === 'MODEL' &&
    last?.type === 'PLANNER_RESPONSE' &&
    last?.status === 'DONE' &&
    !(Array.isArray(last?.tool_calls) && last.tool_calls.length > 0) &&
    typeof last?.content === 'string' &&
    last.content.trim().length > 0

  const completed = lastIsFinalAnswer && !running
  const deduped = dedupeActions(actions)

  return {
    id: `antigravity:${fileKey}:${turnKey || 'turn'}`,
    agent: 'antigravity',
    label: 'Antigravity',
    shortLabel: 'Antigravity',
    status: completed ? 'completed' : 'working',
    headline: completed ? 'Task complete' : deduped.length ? 'Working...' : 'Thinking...',
    actions: deduped,
    updatedAt: mtimeMs,
  }
}

async function readCachedTurn(
  filePath: string,
  parser: (lines: string[], fileKey: string, mtimeMs: number) => ParsedTurn | null,
  fileKey = filePath,
): Promise<ParsedTurn | null> {
  try {
    const st = await fs.promises.stat(filePath)
    if (Date.now() - st.mtimeMs > RECENT_FILE_MS) return null
    const cached = fileCache.get(filePath)
    if (cached && cached.mtimeMs === st.mtimeMs && cached.size === st.size) {
      return cached.parsed
    }
    const lines = await readTailLines(filePath, st.size)
    const parsed = parser(lines, fileKey, st.mtimeMs)
    fileCache.set(filePath, { mtimeMs: st.mtimeMs, size: st.size, parsed })
    return parsed
  } catch {
    return null
  }
}

async function newestCodexFile(home: string): Promise<string | null> {
  const root = path.join(home, '.codex', 'sessions')
  let bestPath: string | null = null
  let bestMtime = 0
  const now = Date.now()

  for (const offsetDays of [0, 1]) {
    const d = new Date(now - offsetDays * 86_400_000)
    const dir = path.join(
      root,
      String(d.getFullYear()),
      String(d.getMonth() + 1).padStart(2, '0'),
      String(d.getDate()).padStart(2, '0'),
    )
    try {
      const files = await fs.promises.readdir(dir)
      for (const name of files) {
        if (!name.endsWith('.jsonl')) continue
        const full = path.join(dir, name)
        const st = await fs.promises.stat(full)
        if (st.mtimeMs > bestMtime && now - st.mtimeMs <= RECENT_FILE_MS) {
          bestMtime = st.mtimeMs
          bestPath = full
        }
      }
    } catch {}
  }
  return bestPath
}

async function newestClaudeFile(home: string): Promise<string | null> {
  const root = path.join(home, '.claude', 'projects')
  let bestPath: string | null = null
  let bestMtime = 0
  const now = Date.now()
  try {
    const projects = await fs.promises.readdir(root, { withFileTypes: true })
    for (const proj of projects) {
      if (!proj.isDirectory()) continue
      const pdir = path.join(root, proj.name)
      const pst = await fs.promises.stat(pdir)
      if (now - pst.mtimeMs > RECENT_FILE_MS * 3) continue
      const files = await fs.promises.readdir(pdir)
      for (const name of files) {
        if (!name.endsWith('.jsonl')) continue
        const full = path.join(pdir, name)
        const st = await fs.promises.stat(full)
        if (st.mtimeMs > bestMtime && now - st.mtimeMs <= RECENT_FILE_MS) {
          bestMtime = st.mtimeMs
          bestPath = full
        }
      }
    }
  } catch {}
  return bestPath
}

async function newestAntigravityFile(home: string): Promise<{ filePath: string; convId: string } | null> {
  const root = path.join(home, '.gemini', 'antigravity', 'brain')
  let best: { filePath: string; convId: string } | null = null
  let bestMtime = 0
  const now = Date.now()
  try {
    const dirs = await fs.promises.readdir(root, { withFileTypes: true })
    for (const dir of dirs) {
      if (!dir.isDirectory()) continue
      const transcript = path.join(root, dir.name, '.system_generated', 'logs', 'transcript.jsonl')
      try {
        const st = await fs.promises.stat(transcript)
        if (st.mtimeMs > bestMtime && now - st.mtimeMs <= RECENT_FILE_MS) {
          bestMtime = st.mtimeMs
          best = { filePath: transcript, convId: dir.name }
        }
      } catch {}
    }
  } catch {}
  return best
}

function resolveLifecycle(candidates: ParsedTurn[]): AgentActivity | null {
  const now = Date.now()
  const liveWorking: AgentActivity[] = []
  const liveCompleted: AgentActivity[] = []

  for (const c of candidates) {
    if (c.status === 'working') {
      if (now - c.updatedAt <= STALE_WORKING_MS) {
        seenWorking.add(c.id)
        completedUntil.delete(c.id)
        liveWorking.push(c)
      }
      continue
    }

    // Completed: trigger celebratory green-check hold once when transitioning or freshly finished.
    let expires = completedUntil.get(c.id)
    if (expires === undefined) {
      const wasActive = seenWorking.has(c.id)
      const isBrandNew = now - c.updatedAt <= FRESH_COMPLETE_MS
      if (wasActive || isBrandNew) {
        expires = now + COMPLETED_HOLD_MS
        completedUntil.set(c.id, expires)
      } else {
        completedUntil.set(c.id, 0)
        expires = 0
      }
    }
    if (expires > now) {
      liveCompleted.push(c)
    }
  }

  completedUntil.forEach((exp, id) => {
    if (exp > 0 && exp <= now && now - exp > 60_000) {
      completedUntil.delete(id)
      seenWorking.delete(id)
    }
  })

  liveWorking.sort((a, b) => b.updatedAt - a.updatedAt)
  liveCompleted.sort((a, b) => b.updatedAt - a.updatedAt)

  const latestCompleted = liveCompleted[0] ?? null
  const latestWorking = liveWorking[0] ?? null

  if (latestCompleted && (!latestWorking || latestCompleted.updatedAt >= latestWorking.updatedAt - 1000)) {
    return latestCompleted
  }
  return latestWorking
}

async function pollOnce() {
  if (scanning) return
  scanning = true
  try {
    const home = os.homedir()
    const [codexFile, claudeFile, agy] = await Promise.all([
      newestCodexFile(home),
      newestClaudeFile(home),
      newestAntigravityFile(home),
    ])

    const parsed = await Promise.all([
      codexFile ? readCachedTurn(codexFile, parseCodexLines) : Promise.resolve(null),
      claudeFile ? readCachedTurn(claudeFile, parseClaudeLines) : Promise.resolve(null),
      agy ? readCachedTurn(agy.filePath, parseAntigravityLines, agy.convId) : Promise.resolve(null),
    ])

    const next = resolveLifecycle(parsed.filter((x): x is ParsedTurn => Boolean(x)))
    if (JSON.stringify(next) !== JSON.stringify(current)) {
      current = next
      for (const win of BrowserWindow.getAllWindows()) {
        win.webContents.send('agent:activity', current)
      }
    }
  } finally {
    scanning = false
  }
}

export function registerAgentActivityIpc() {
  ipcMain.handle('agent:get', async () => {
    await pollOnce()
    return current
  })

  if (!timer) {
    timer = setInterval(() => void pollOnce(), POLL_MS)
    void pollOnce()
  }
}

export function stopAgentActivityIpc() {
  if (timer) {
    clearInterval(timer)
    timer = null
  }
  fileCache.clear()
  seenWorking.clear()
  completedUntil.clear()
}
