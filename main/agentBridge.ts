import { app } from 'electron'
import { execFile, execFileSync } from 'child_process'
import { randomUUID } from 'crypto'
import fs from 'fs'
import net from 'net'
import os from 'os'
import path from 'path'
import type { AgentActivity, AgentKind, Session } from './agentSessions'

/** Agents whose local configs support Clipdesk lifecycle hooks. Devin is discovered via CLI session logs. */
export const agents: AgentKind[] = ['claude', 'codex', 'antigravity', 'grok']
const VALID_PTY_AGENTS = new Set<AgentKind>(['claude', 'codex', 'antigravity', 'grok', 'devin'])
const exe = 'ClipdeskAgentHook.exe'
const cliExe = 'ClipdeskCli.exe'
const name = 'clipdesk-agents'
const ptyPipePrefix = 'clipdesk-pty'
const configPath = (kind: AgentKind) => {
  const home = os.homedir()
  if (kind === 'codex') return path.join(process.env.CODEX_HOME || path.join(home, '.codex'), 'hooks.json')
  if (kind === 'claude') return path.join(process.env.CLAUDE_CONFIG_DIR || path.join(home, '.claude'), 'settings.json')
  if (kind === 'grok') return path.join(process.env.GROK_HOME || path.join(home, '.grok'), 'hooks', 'clipdesk.json')
  return path.join(home, '.gemini', 'config', 'hooks.json')
}
const pipeName = (prefix = name) => {
  const file = path.join(app.getPath('userData'), 'agent-channel')
  if (!fs.existsSync(file)) fs.writeFileSync(file, randomUUID(), { flag: 'wx' })
  const key = fs.readFileSync(file, 'utf8').trim()
  if (!/^[a-f0-9-]{36}$/.test(key)) throw new Error('Invalid local channel')
  return prefix + '-' + key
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
export interface CliPtyEntry {
  ptyId: string
  agent: AgentKind
  cwd: string
  pid: number
  startedAt: number
  socket: net.Socket
}

const ANCESTOR_EXES: Record<AgentKind, Set<string>> = {
  antigravity: new Set(['agy.exe', 'agy']),
  claude: new Set(['claude.exe', 'claude', 'node.exe']),
  codex: new Set(['codex.exe', 'codex']),
  grok: new Set(['grok.exe', 'grok', 'node.exe', 'bun.exe']),
  devin: new Set(['devin.exe', 'devin']),
}

export function pickCliAncestors(kind: AgentKind, rawPids: string): number[] {
  const allowed = ANCESTOR_EXES[kind]
  if (!allowed || !rawPids) return []
  const result: number[] = []
  for (const part of rawPids.split(',')) {
    const colon = part.indexOf(':')
    if (colon <= 0) continue
    const pid = Number.parseInt(part.slice(0, colon), 10)
    const exeName = part.slice(colon + 1).trim().toLowerCase()
    if (Number.isInteger(pid) && pid > 0 && allowed.has(exeName) && !result.includes(pid)) result.push(pid)
  }
  return result
}

export function pickCliAncestor(kind: AgentKind, rawPids: string): number | undefined {
  return pickCliAncestors(kind, rawPids)[0]
}

export const questions = new Map<string, Pending>()
export const messages = new Map<string, { text: string; expires: number; turnId: string }>()
export const connections = new Map<string, string>()
export const sessionPids = new Map<string, number>()
export const ptys = new Map<string, CliPtyEntry>()
export const ptyToSession = new Map<string, string>()
export const sessionToPty = new Map<string, string>()
let server: net.Server | undefined
let ptyServer: net.Server | undefined
const clients = new Set<net.Socket>()
const ptyClients = new Set<net.Socket>()
const stopTimers = new Set<NodeJS.Timeout>()

function unlinkPty(ptyId: string) {
  const sid = ptyToSession.get(ptyId)
  ptyToSession.delete(ptyId)
  if (sid && sessionToPty.get(sid) === ptyId) sessionToPty.delete(sid)
}

function linkPty(ptyId: string, sessionId: string) {
  const oldSession = ptyToSession.get(ptyId)
  if (oldSession && oldSession !== sessionId && sessionToPty.get(oldSession) === ptyId) {
    sessionToPty.delete(oldSession)
  }
  const oldPty = sessionToPty.get(sessionId)
  if (oldPty && oldPty !== ptyId && ptyToSession.get(oldPty) === sessionId) {
    ptyToSession.delete(oldPty)
  }
  ptyToSession.set(ptyId, sessionId)
  sessionToPty.set(sessionId, ptyId)
}

export function sendToPty(ptyId: string, text: string): boolean {
  const entry = ptys.get(ptyId)
  if (!entry || entry.socket.destroyed || !entry.socket.writable) return false
  entry.socket.write(JSON.stringify({ type: 'input', text }) + '\n')
  return true
}

export function resolveCliHelperExe(): string | undefined {
  return app.isPackaged
    ? path.join(process.resourcesPath, 'cli', cliExe)
    : [app.getAppPath(), process.cwd()].map(base => path.join(base, 'native', 'cli', cliExe)).find(p => fs.existsSync(p))
}

export function probeConsolePids(pids: number[]): Promise<Map<number, string>> {
  const unique = [...new Set(pids.filter(pid => Number.isInteger(pid) && pid > 0))]
  if (process.platform !== 'win32' || !unique.length) return Promise.resolve(new Map())
  const helper = resolveCliHelperExe()
  if (!helper || !fs.existsSync(helper)) return Promise.resolve(new Map())
  return new Promise<Map<number, string>>(resolve => {
    execFile(helper, ['--probe-consoles', ...unique.map(String)], { windowsHide: true, timeout: 4000 }, (error, stdout) => {
      if (error || !stdout) return resolve(new Map())
      const valid = new Map<number, string>()
      for (const rawLine of stdout.split(/\r?\n/)) {
        const line = rawLine.trim()
        if (!line) continue
        const sep = line.indexOf('|')
        const pid = Number.parseInt(sep > 0 ? line.slice(0, sep) : line, 10)
        const cwd = sep > 0 ? line.slice(sep + 1).trim() : ''
        if (Number.isInteger(pid) && pid > 0) valid.set(pid, cwd)
      }
      resolve(valid)
    })
  })
}

export function injectConsoleInput(pid: number, text: string): Promise<boolean> {
  if (process.platform !== 'win32' || !Number.isInteger(pid) || pid <= 0 || !text) return Promise.resolve(false)
  const helper = resolveCliHelperExe()
  if (!helper || !fs.existsSync(helper)) return Promise.resolve(false)
  return new Promise<boolean>(resolve => {
    const child = execFile(helper, ['--inject', String(pid)], { windowsHide: true, timeout: 6000 }, error => {
      resolve(!error)
    })
    child.stdin?.on('error', () => resolve(false))
    child.stdin?.end(text, 'utf8')
  })
}

/**
 * Installs `clipdesk.exe` (Windows ConPTY wrapper) to `%LOCALAPPDATA%\Clipdesk\bin`
 * and ensures that folder is on the user's HKCU PATH when running inside Electron.
 */
export function ensureCliWrapperInstalled() {
  if (process.platform !== 'win32' || !process.versions.electron) return
  try {
    const source = app.isPackaged
      ? path.join(process.resourcesPath, 'cli', cliExe)
      : [app.getAppPath(), process.cwd()].map(base => path.join(base, 'native', 'cli', cliExe)).find(p => fs.existsSync(p))
    if (!source) return
    const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local')
    const binDir = path.join(localAppData, 'Clipdesk', 'bin')
    const dest = path.join(binDir, 'clipdesk.exe')
    fs.mkdirSync(binDir, { recursive: true })
    if (!fs.existsSync(dest) || !fs.readFileSync(source).equals(fs.readFileSync(dest))) {
      fs.copyFileSync(source, dest)
    }
    const script = [
      '$dir = $env:CLIP_BIN_DIR',
      "$cur = [Environment]::GetEnvironmentVariable('Path', 'User')",
      "$parts = @($cur -split ';' | Where-Object { $_ -and $_.Trim() })",
      "if (-not ($parts | Where-Object { $_.TrimEnd('\\') -ieq $dir.TrimEnd('\\') })) {",
      "  $next = if ($cur) { $cur.TrimEnd(';') + ';' + $dir } else { $dir }",
      "  [Environment]::SetEnvironmentVariable('Path', $next, 'User')",
      '}',
    ].join('\n')
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {
      windowsHide: true,
      timeout: 5000,
      env: { ...process.env, CLIP_BIN_DIR: binDir },
    }, () => {})
  } catch { /* Never block startup if a running terminal holds a lock on clipdesk.exe. */ }
}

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
  for (const map of [messages, connections, sessionPids]) {
    for (const id of map.keys()) if (id.startsWith(kind + ':')) map.delete(id)
  }
}

export function startBridge(
  get: (kind: AgentKind, id: string, cwd: string) => Session | undefined,
  ask: () => boolean,
  changed: () => void,
  resume: (session: Session, text: string) => boolean,
  findPid?: (session: Session) => number | undefined,
) {
  if (server) return
  server = net.createServer(socket => {
    clients.add(socket)
    const request = randomUUID()
    let finished = false
    let handling = false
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
    socket.on('data', async chunk => {
      if (finished || handling || questions.has(request)) return
      buffer += chunk
      if (buffer.length > 4194400) return finish()
      if (!buffer.includes('\0')) return
      try {
        const split = buffer.indexOf('\n')
        const kind = buffer.slice(0, split) as AgentKind
        let payload = buffer.slice(split + 1, buffer.indexOf('\0'))
        let hookPtyId = ''
        let hookPids = ''
        while (payload.startsWith('pty:') || payload.startsWith('pids:')) {
          const nextNl = payload.indexOf('\n')
          if (nextNl < 0) break
          const line = payload.slice(0, nextNl)
          payload = payload.slice(nextNl + 1)
          if (line.startsWith('pty:')) hookPtyId = line.slice(4).trim()
          else if (line.startsWith('pids:')) hookPids = line.slice(5).trim()
        }
        const input = JSON.parse(payload)
        buffer = ''
        const sid = input.session_id ?? input.sessionId ?? input.conversationId
        if (!agents.includes(kind) || typeof sid !== 'string' || !/^[\w-]{1,128}$/.test(sid)) return finish()
        if (input.agent_id || (input.rootConversationId && input.rootConversationId !== sid)) return finish()
        const event = input.hook_event_name ?? input.hookEventName
        const session = get(kind, sid, typeof input.cwd === 'string' ? input.cwd : '')
        if (!session) return finish()
        const id = session.id
        connections.set(id, session.cwd)
        if (hookPtyId && /^[a-f0-9-]{8,64}$/i.test(hookPtyId)) linkPty(hookPtyId, id)
        const hookCandidates = pickCliAncestors(kind, hookPids)
        if (hookCandidates.length) {
          void probeConsolePids(hookCandidates).then(valid => {
            const matched = hookCandidates.find(pid => valid.has(pid))
            if (matched) {
              if (sessionPids.get(id) !== matched) {
                sessionPids.set(id, matched)
                changed()
              }
              return
            }
            const existing = sessionPids.get(id)
            if (existing && hookCandidates.includes(existing)) {
              sessionPids.delete(id)
              changed()
            }
          })
        }
        const queued = messages.get(id)
        if (event === 'UserPromptSubmit' || event === 'SessionStart') messages.delete(id)
        // A Stop hook is the one point where the CLI is about to return to its
        // input prompt. Queue the follow-up into that console before releasing
        // the hook so it appears as a real user turn in the same terminal.
        if (queued && event === 'Stop') {
          if (queued.expires <= Date.now() || (queued.turnId && input.turn_id && queued.turnId !== input.turn_id)) {
            messages.delete(id)
            session.notice = 'Queued message expired before it reached the terminal. Send it again from the notch.'
            changed()
            return finish()
          }
          const applyOutcome = (delivered: boolean) => {
            if (delivered) {
              messages.delete(id)
              session.notice = 'Prompt sent to the live ' + session.label + ' terminal.'
            } else if (resume(session, queued.text)) {
              messages.delete(id)
              session.notice = 'Terminal input was unavailable. Continued this prompt in a resumed ' + session.label + ' session.'
            } else {
              session.notice = 'Could not deliver the queued message or resume the session. It is still queued; cancel it and send again.'
            }
          }
          handling = true
          socket.setTimeout(10000)
          const ptyId = sessionToPty.get(id)
          const ptyDelivered = Boolean(ptyId && sendToPty(ptyId, queued.text))
          let pid = sessionPids.get(id) ?? findPid?.(session)
          if (!ptyDelivered && !pid && hookCandidates.length) {
            const probed = await probeConsolePids(hookCandidates)
            pid = hookCandidates.find(candidate => probed.has(candidate))
            if (pid) sessionPids.set(id, pid)
          }
          session.status = 'completed'
          session.updatedAt = Date.now()
          if (!ptyDelivered && pid) {
            // Release Stop first so the CLI returns to its live prompt before key events arrive.
            finish()
            const targetPid = pid
            const deliveryTimer = setTimeout(() => {
              stopTimers.delete(deliveryTimer)
              if (messages.get(id) !== queued) return
              void injectConsoleInput(targetPid, queued.text).then(delivered => {
                if (messages.get(id) !== queued) return
                if (!delivered && sessionPids.get(id) === targetPid) sessionPids.delete(id)
                applyOutcome(delivered)
                session.updatedAt = Date.now()
                changed()
              })
            }, 220)
            stopTimers.add(deliveryTimer)
            return
          }
          applyOutcome(ptyDelivered)
          changed()
          return finish()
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

  if (ptyServer) return
  ptyServer = net.createServer(socket => {
    ptyClients.add(socket)
    let buf = ''
    let registeredPtyId = ''
    socket.setEncoding('utf8')
    const cleanup = () => {
      ptyClients.delete(socket)
      if (registeredPtyId && ptys.get(registeredPtyId)?.socket === socket) {
        ptys.delete(registeredPtyId)
        unlinkPty(registeredPtyId)
        changed()
      }
    }
    socket.on('error', () => { socket.destroy(); cleanup() })
    socket.on('close', cleanup)
    socket.on('data', chunk => {
      buf += chunk
      if (buf.length > 65536) { socket.destroy(); return }
      let nl: number
      while ((nl = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, nl).trim()
        buf = buf.slice(nl + 1)
        if (!line) continue
        try {
          const msg = JSON.parse(line)
          if (msg?.type === 'hello' && VALID_PTY_AGENTS.has(msg.agent) && typeof msg.ptyId === 'string' && /^[a-f0-9-]{8,64}$/i.test(msg.ptyId)) {
            const old = ptys.get(msg.ptyId)
            if (old && old.socket !== socket) old.socket.destroy()
            registeredPtyId = msg.ptyId
            ptys.set(msg.ptyId, {
              ptyId: msg.ptyId,
              agent: msg.agent,
              cwd: typeof msg.cwd === 'string' ? msg.cwd : '',
              pid: typeof msg.pid === 'number' ? msg.pid : 0,
              startedAt: Date.now(),
              socket,
            })
            changed()
          }
        } catch { /* Ignore malformed control frame */ }
      }
    })
  })
  ptyServer.on('error', () => { ptyServer = undefined; changed() })
  ptyServer.listen('\\\\.\\pipe\\' + pipeName(ptyPipePrefix))
}

export function stopBridge() {
  for (const t of stopTimers) clearTimeout(t)
  stopTimers.clear()
  for (const kind of agents) disconnect(kind)
  for (const client of clients) client.destroy()
  for (const client of ptyClients) client.destroy()
  ptys.clear()
  ptyToSession.clear()
  sessionToPty.clear()
  sessionPids.clear()
  server?.close()
  server = undefined
  ptyServer?.close()
  ptyServer = undefined
}
