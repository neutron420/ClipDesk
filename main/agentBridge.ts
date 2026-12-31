import { app } from 'electron'
import { execFileSync } from 'child_process'
import { randomUUID } from 'crypto'
import fs from 'fs'
import net from 'net'
import os from 'os'
import path from 'path'
import type { AgentActivity, AgentKind, Session } from './agentSessions'

/** Agents whose local configs support Clipdesk lifecycle hooks. Devin is discovered via CLI session logs. */
export const agents: AgentKind[] = ['claude', 'codex', 'antigravity', 'grok']
const exe = 'ClipdeskAgentHook.exe'
const name = 'clipdesk-agents'
const configPath = (kind: AgentKind) => {
  const home = os.homedir()
  if (kind === 'codex') return path.join(process.env.CODEX_HOME || path.join(home, '.codex'), 'hooks.json')
  if (kind === 'claude') return path.join(process.env.CLAUDE_CONFIG_DIR || path.join(home, '.claude'), 'settings.json')
  if (kind === 'grok') return path.join(process.env.GROK_HOME || path.join(home, '.grok'), 'hooks', 'clipdesk.json')
  return path.join(home, '.gemini', 'config', 'hooks.json')
}
const pipeName = () => {
  const file = path.join(app.getPath('userData'), 'agent-channel')
  if (!fs.existsSync(file)) fs.writeFileSync(file, randomUUID(), { flag: 'wx' })
  const key = fs.readFileSync(file, 'utf8')
  if (!/^[a-f0-9-]{36}$/.test(key)) throw new Error('Invalid local channel')
  return name + '-' + key
}

function readConfig(file: string) {
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '{}'
}

function isOurs(entry: any) {
  return typeof entry?.command === 'string' && /[\\/]ClipdeskAgentHook\.exe(?:"|\s)+clipdesk-agents-/i.test(entry.command)
}

/**
 * Formats the hook executable path without quotes whenever possible.
 * Go-based Windows runners (such as `agy`) invoke hooks via `cmd /c` and escape `"`,
 * which breaks quoted paths containing spaces unless resolved to an 8.3 short path.
 */
export function hookExecutableArg(target: string): string {
  const normalized = target.replace(/\\/g, '/')
  if (!/\s/.test(normalized)) return normalized
  if (process.platform === 'win32') {
    try {
      const dir = path.dirname(target)
      const shortDir = execFileSync('cmd.exe', ['/d', '/c', 'for %I in (.) do @echo %~sI'], {
        cwd: dir,
        encoding: 'utf8',
        windowsHide: true,
        timeout: 3000,
      }).trim()
      if (shortDir && !/\s/.test(shortDir) && fs.existsSync(shortDir)) {
        const candidate = path.join(shortDir, path.basename(target)).replace(/\\/g, '/')
        if (!/\s/.test(candidate)) return candidate
      }
    } catch { /* Fall back to quoted path when 8.3 names are disabled. */ }
  }
  return '"' + normalized + '"'
}

// Only touch our own entries. Keep the user's matchers, handlers and settings.
export function configureAgent(kind: AgentKind, enabled: boolean) {
  if (!agents.includes(kind) || typeof enabled !== 'boolean') throw new Error('Unknown agent')
  const file = configPath(kind)
  const raw = readConfig(file)
  const data = JSON.parse(raw.replace(/^\uFEFF/, ''))
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Invalid agent configuration')
  const target = path.join(app.getPath('userData'), exe)
  if (enabled) {
    const source = app.isPackaged ? path.join(process.resourcesPath, 'agents', exe)
      : [app.getAppPath(), process.cwd()].map(base => path.join(base, 'native', 'agents', exe)).find(p => fs.existsSync(p))
    if (!source) throw new Error('Build the Clipdesk agent helper first')
    if (!fs.existsSync(target) || !fs.readFileSync(source).equals(fs.readFileSync(target))) fs.copyFileSync(source, target)
  }
  const command = hookExecutableArg(target) + ' ' + pipeName() + ' ' + kind
  const handler = { type: 'command', command, timeout: 310 }
  if (kind === 'antigravity') {
    if (data[name] && !isOurs(data[name]?.Stop?.[0])) throw new Error('Another hook uses this name')
    if (enabled) data[name] = { Stop: [handler], SessionStart: [handler] }
    else delete data[name]
  } else {
    const hooks = data.hooks ??= {}
    if (Array.isArray(hooks) || typeof hooks !== 'object') throw new Error('Invalid hooks')
    const events = ['PermissionRequest', 'Stop', 'SessionStart', 'UserPromptSubmit']
    if (kind === 'claude') events.push('PostToolUse')
    if (kind === 'grok') events.push('PreToolUse', 'PostToolUse')
    for (const event of events) {
      const groups = hooks[event] ?? []
      if (!Array.isArray(groups)) throw new Error('Invalid hook list')
      const kept = groups.flatMap((group: any) => {
        if (!Array.isArray(group.hooks) || !group.hooks.some(isOurs)) return [group]
        const rest = group.hooks.filter((h: any) => !isOurs(h))
        return rest.length ? [{ ...group, hooks: rest }] : []
      })
      if (enabled) kept.push({ hooks: [handler] })
      if (kept.length) hooks[event] = kept
      else delete hooks[event]
    }
  }
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const temp = file + '.' + randomUUID() + '.tmp'
  try {
    fs.writeFileSync(temp, JSON.stringify(data, null, 2) + '\n', { flag: 'wx' })
    if (readConfig(file) !== raw) throw new Error('Configuration changed. Retry.')
    fs.renameSync(temp, file)
  } finally {
    if (fs.existsSync(temp)) fs.unlinkSync(temp)
  }
}

export function installed(kind: AgentKind) {
  if (!agents.includes(kind)) return false
  try {
    const config = JSON.parse(readConfig(configPath(kind)).replace(/^\uFEFF/, ''))
    return Boolean(kind === 'antigravity' ? isOurs(config[name]?.Stop?.[0])
      : config.hooks?.Stop?.some((g: any) => g.hooks?.some(isOurs)))
  } catch { return false }
}

interface Pending {
  session: Session
  question: NonNullable<AgentActivity['question']>
  eventName: string
  suggestion?: unknown
  reply: (answer?: object) => void
}
export const questions = new Map<string, Pending>()
export const messages = new Map<string, { text: string; expires: number; turnId: string }>()
export const connections = new Map<string, string>()
let server: net.Server | undefined
const clients = new Set<net.Socket>()

export function decide(id: string, choice: string) {
  const q = questions.get(id)
  if (!q || q.question.expires <= Date.now()) throw new Error('This request has expired.')
  if (choice === 'defer') return q.reply()
  if (choice !== 'allow' && choice !== 'deny' && choice !== 'always') throw new Error('Invalid choice')
  if (choice === 'always' && !q.suggestion) throw new Error('No project rule offered.')
  if (q.eventName === 'PreToolUse') {
    q.reply({
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: choice === 'deny' ? 'deny' : 'allow',
      },
    })
    return
  }
  const decision = choice === 'always' ? { behavior: 'allow', updatedPermissions: [q.suggestion] } : { behavior: choice }
  q.reply({ hookSpecificOutput: { hookEventName: 'PermissionRequest', decision } })
}

export function disconnect(kind: AgentKind) {
  for (const q of questions.values()) if (q.session.agent === kind) q.reply()
  for (const map of [messages, connections]) {
    for (const id of map.keys()) if (id.startsWith(kind + ':')) map.delete(id)
  }
}

export function startBridge(
  get: (kind: AgentKind, id: string, cwd: string) => Session | undefined,
  ask: () => boolean,
  changed: () => void,
) {
  if (server) return
  server = net.createServer(socket => {
    clients.add(socket)
    const request = randomUUID()
    let finished = false
    let buffer = ''
    function finish(result?: object) {
      if (finished) return
      finished = true
      const removed = questions.delete(request)
      if (!socket.destroyed) socket.end(result ? JSON.stringify(result) + '\n' : '\n')
      if (removed) changed()
    }
    socket.on('error', () => socket.destroy())
    socket.on('close', () => { clients.delete(socket); finish() })
    socket.setTimeout(5000, () => finish())
    socket.setEncoding('utf8')
    socket.on('data', chunk => {
      if (finished || questions.has(request)) return
      buffer += chunk
      if (buffer.length > 4194400) return finish()
      if (!buffer.includes('\0')) return
      try {
        const split = buffer.indexOf('\n')
        const kind = buffer.slice(0, split) as AgentKind
        const input = JSON.parse(buffer.slice(split + 1, buffer.indexOf('\0')))
        buffer = ''
        const sid = input.session_id ?? input.sessionId ?? input.conversationId
        if (!agents.includes(kind) || typeof sid !== 'string' || !/^[\w-]{1,128}$/.test(sid)) return finish()
        if (input.agent_id || (input.rootConversationId && input.rootConversationId !== sid)) return finish()
        const event = input.hook_event_name ?? input.hookEventName
        const session = get(kind, sid, typeof input.cwd === 'string' ? input.cwd : '')
        if (!session) return finish()
        const id = session.id
        connections.set(id, session.cwd)
        const queued = messages.get(id)
        if (event === 'UserPromptSubmit' || event === 'SessionStart') messages.delete(id)
        if (queued && (event === 'Stop' || ((kind === 'claude' || kind === 'grok') && event === 'PostToolUse'))) {
          messages.delete(id)
          if (queued.expires > Date.now() && (!queued.turnId || !input.turn_id || queued.turnId === input.turn_id)) {
            changed()
            if (event === 'PostToolUse') return finish({ hookSpecificOutput: { hookEventName: event, additionalContext: queued.text } })
            return finish({ decision: kind === 'antigravity' ? 'continue' : 'block', reason: queued.text })
          }
        }
        changed()
        const isApproval = event === 'PermissionRequest' || (kind === 'grok' && event === 'PreToolUse')
        if (!isApproval || !ask() || kind === 'antigravity') return finish()
        const tool = input.tool_name ?? input.toolName
        if (!['Bash', 'PowerShell', 'Edit', 'Write', 'MultiEdit', 'apply_patch', 'shell', 'edit', 'write'].includes(tool)) return finish()
        const params = input.tool_input ?? input.toolInput
        if (!params || typeof params !== 'object') return finish()
        const command = ['Bash', 'PowerShell', 'shell'].includes(tool)
        const detail = command ? (params.command ?? params.cmd) : JSON.stringify(params, null, 2)
        if (typeof detail !== 'string' || !detail.trim() || detail.length > 16000) return finish()
        const suggestion = kind === 'claude' && session.cwd && Array.isArray(input.permission_suggestions)
          ? input.permission_suggestions.find((s: any) => s.type === 'addRules' && s.behavior === 'allow'
            && s.destination === 'localSettings' && s.rules?.length === 1 && s.rules[0].toolName === tool
            && typeof s.rules[0].ruleContent === 'string' && s.rules[0].ruleContent.trim() && s.rules[0].ruleContent !== '*')
          : undefined
        const question = {
          id: request, title: command ? 'Run this command?' : 'Allow this edit?', detail,
          description: typeof params.description === 'string' ? params.description.slice(0, 200) : undefined,
          rule: suggestion ? tool + '(' + suggestion.rules[0].ruleContent + ')' : undefined,
          expires: Date.now() + 300000,
        }
        questions.set(request, { session, question, eventName: event, suggestion, reply: finish })
        socket.setTimeout(300000)
        changed()
      } catch { finish() }
    })
  })
  server.on('error', () => { server = undefined; changed() })
  server.listen('\\\\.\\pipe\\' + pipeName())
}

export function stopBridge() {
  for (const kind of agents) disconnect(kind)
  for (const client of clients) client.destroy()
  server?.close()
  server = undefined
}
