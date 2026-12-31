import { Fragment, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowUp, Check, ChevronDown, Clock3, FilePenLine, Hand, List, ListChecks, MessageSquare, Search, Settings, Terminal, X } from 'lucide-react'
import { motion } from 'motion/react'
import type { AgentActivity, AgentSnapshot } from '../../hooks/useAgentActivity'
import { accents, AgentMark } from './AgentMark'

type Props = AgentSnapshot & { onSize: (height: number) => void; settings: () => void }
const control = 'inline-flex h-[22px] shrink-0 items-center justify-center gap-1 rounded-full bg-white/[0.08] px-2 text-[11px] font-medium text-white/70 transition-colors hover:bg-white/15 hover:text-white disabled:opacity-40'
const iconBtn = 'inline-flex size-[22px] shrink-0 items-center justify-center rounded-full bg-white/[0.08] text-white/65 transition-colors hover:bg-white/15 hover:text-white disabled:opacity-40'
const pill = 'inline-flex h-[24px] items-center justify-center rounded-full bg-white/[0.14] px-3 text-[11.5px] font-semibold leading-none transition-colors hover:brightness-115 hover:bg-white/20'
const elapsed = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000))
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0')
}
const tokens = (n: number) => n >= 1000 ? (n / 1000).toFixed(1) + 'K' : n.toLocaleString()
const recent = (s: AgentActivity) => s.status === 'waiting' || s.status === 'working'

const TOKEN_RE = /(\[[^\]]+\]\((?:https?:\/\/|file:\/\/\/?)[^)]+\)|`[^`\n]+`|\*\*[^*\n]+\*\*|(?<![\w*])\*[^*\s][^*\n]*?\*(?!\w))/g

function renderInline(line: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = []
  let last = 0
  let part = 0
  for (const m of line.matchAll(TOKEN_RE)) {
    const idx = m.index ?? 0
    if (idx > last) nodes.push(line.slice(last, idx))
    const raw = m[0]
    if (raw.startsWith('[')) {
      const sep = raw.indexOf('](')
      const label = sep > 1 ? raw.slice(1, sep) : raw
      nodes.push(<span key={`${keyPrefix}-${part++}`} className="text-white underline decoration-white/30 underline-offset-2">{label}</span>)
    } else if (raw.startsWith('`')) {
      nodes.push(<code key={`${keyPrefix}-${part++}`} className="rounded bg-white/[0.1] px-1 py-px font-mono text-[11px] text-white/95">{raw.slice(1, -1)}</code>)
    } else if (raw.startsWith('**')) {
      nodes.push(<strong key={`${keyPrefix}-${part++}`} className="font-semibold text-white">{raw.slice(2, -2)}</strong>)
    } else {
      nodes.push(<em key={`${keyPrefix}-${part++}`} className="italic text-white/85">{raw.slice(1, -1)}</em>)
    }
    last = idx + raw.length
  }
  if (last < line.length) nodes.push(line.slice(last))
  return nodes
}

function renderFormattedText(raw: string, compactPreview: boolean): ReactNode {
  const lines = raw.split(/\r?\n/).filter(line => !/^\s*([-*_])\1{2,}\s*$/.test(line))
  if (compactPreview) {
    const flat = lines
      .map(line => line.replace(/^\s*#{1,6}\s+/, '').replace(/^\s*[-*]\s+/, '• ').trim())
      .filter(Boolean)
      .join(' ')
    return renderInline(flat, 'c')
  }
  return lines.map((line, i) => {
    const heading = line.match(/^\s*#{1,6}\s+(.+)$/)
    const bullet = line.match(/^\s*[-*]\s+(.+)$/)
    const content = heading ? (
      <span className="font-semibold text-white">{renderInline(heading[1], `h${i}`)}</span>
    ) : bullet ? (
      <>
        <span className="text-white/50">• </span>
        {renderInline(bullet[1], `b${i}`)}
      </>
    ) : (
      renderInline(line, `p${i}`)
    )
    return <Fragment key={i}>{i > 0 && '\n'}{content}</Fragment>
  })
}

function Answer({
  session,
  more,
  onMoreChange,
  showToggleBelow = true,
}: {
  session: AgentActivity
  more: boolean
  onMoreChange: (next: boolean) => void
  showToggleBelow?: boolean
}) {
  const [clipped, setClipped] = useState(false)
  const paragraph = useRef<HTMLParagraphElement>(null)
  const [count, setCount] = useState(0)
  const text = session.answer || session.commentary || (session.status === 'completed' ? 'Done' : 'No recent activity')
  const animate = useRef(Date.now() - session.updatedAt < 6000 && !window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const words = text.split(/(\s+)/)
  useEffect(() => {
    if (!animate.current) return
    const interval = setInterval(() => setCount(n => n + 2), 45)
    const stop = setTimeout(() => { clearInterval(interval); setCount(60) }, 1600)
    return () => { clearInterval(stop); clearInterval(interval) }
  }, [])
  const shown = animate.current && count < Math.min(words.length, 60) && !more ? words.slice(0, count + 1).join('') : text
  useLayoutEffect(() => {
    const p = paragraph.current
    if (p && !more) setClipped(p.scrollHeight > p.clientHeight + 1)
  }, [shown, more])
  return <div className="min-w-0 flex-1 text-[12.5px] leading-[18.5px] text-white/90">
    <p ref={paragraph} className={more ? 'max-h-[176px] select-text overflow-y-auto whitespace-pre-wrap break-words pr-2' : 'line-clamp-2 whitespace-pre-wrap break-words'}>
      {renderFormattedText(shown, !more)}
    </p>
    {clipped && (!more || showToggleBelow) && (
      <button type="button" className="mt-0.5 text-[11px] font-medium text-white/60 transition-colors hover:text-white" onClick={() => onMoreChange(!more)}>
        {more ? 'Show less' : 'Show more'}
      </button>
    )}
  </div>
}

function LiveStep({ session, now }: { session: AgentActivity; now: number }) {
  const step = session.actions[session.actions.length - 1]
  const Icon = step?.verb === 'Edit' ? FilePenLine : step?.verb === 'Search' ? Search : Terminal
  const color = accents[session.agent]
  return <div className="min-w-0 flex-1 text-[12.5px]">
    <div className="flex items-center gap-1.5">
      <Icon size={13.5} className="shrink-0" color={color} />
      <span className="truncate font-medium" title={step?.target}>{step ? step.verb + ' ' + step.target : 'Working…'}</span>
      <span className="shrink-0 font-mono text-[11px] text-white/45">{Math.max(0, (now - (step?.at || session.startedAt)) / 1000).toFixed(1)} seconds</span>
    </div>
    {session.commentary && (
      <p title={session.commentary} className="mt-0.5 truncate text-[11px] text-white/60">
        {session.commentary}
      </p>
    )}
    <div className="mt-1.5 h-[2px] overflow-hidden rounded-full bg-white/10">
      <motion.div style={{ background: color }} className="h-full w-[18%] rounded-full" animate={{ x: ['-100%', '560%'] }} transition={{ ease: 'easeInOut', duration: 1.9, repeat: Infinity }} />
    </div>
  </div>
}

export function AgentsView({ sessions, installed, onSize, settings }: Props) {
  const root = useRef<HTMLDivElement>(null)
  const [selected, select] = useState('')
  const [drawer, setDrawer] = useState<'none' | 'steps' | 'comments'>('none')
  const [more, setMore] = useState(false)
  const [history, setHistory] = useState(false)
  const [error, setError] = useState('')
  const [hiddenNotice, setHiddenNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [now, setNow] = useState(Date.now)
  const s = sessions.find(item => item.id === selected) || sessions[0]
  const questionId = sessions[0]?.question?.id
  useEffect(() => {
    if (questionId && !root.current?.contains(document.activeElement)) select(sessions[0].id)
  }, [questionId])
  useEffect(() => {
    setError('')
    setDrawer('none')
    setMore(false)
  }, [s?.id])
  useEffect(() => {
    setMore(false)
  }, [s?.startedAt])
  useEffect(() => {
    setHiddenNotice('')
    if (!s?.notice || s.notice.startsWith('Could not')) return
    const timer = setTimeout(() => setHiddenNotice(s.notice || ''), 7000)
    return () => clearTimeout(timer)
  }, [s?.notice])
  useEffect(() => {
    if (!s || !recent(s)) return
    const tick = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(tick)
  }, [s?.status, s?.id])
  useLayoutEffect(() => {
    const element = root.current
    if (!element) return
    const resize = () => onSize(Math.ceil(element.offsetHeight))
    const observer = new ResizeObserver(resize)
    observer.observe(element)
    resize()
    return () => observer.disconnect()
  }, [onSize])
  if (!s) return <div ref={root} className="flex items-center gap-3 px-4 py-3.5 text-white">
    <div className="flex items-center gap-2">
      <AgentMark kind="claude" size={18} />
      <AgentMark kind="codex" size={18} />
      <AgentMark kind="grok" size={18} />
      <AgentMark kind="devin" size={18} />
      <AgentMark kind="antigravity" size={18} />
    </div>
    <div className="flex-1"><h3 className="text-[13px] font-semibold">Waiting for a session</h3>
      <p className="text-[11.5px] text-white/55">Start a task in Claude Code, Codex, Grok Build, Devin or Antigravity to see it here.</p></div>
    <button className={control} onClick={settings}><Settings size={12} /> AI agents</button>
  </div>

  const color = accents[s.agent]
  const question = s.question
  const draft = drafts[s.id] ?? ''
  const setDraft = (value: string) => setDrafts(old => ({ ...old, [s.id]: value }))
  const working = s.status === 'working'
  const prompt = s.prompt || s.project || 'Session'
  const directSend = Boolean(s.pty) || (working && s.connected) || s.canResume
  const turns = s.turns ?? []
  const list = sessions.filter(item => history || recent(item) || Boolean(item.pty) || item === s)
  const run = async (action: string) => {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      if (question && action !== 'open') await window.bridge.invoke('agent:decide', question.id, action)
      else await window.bridge.invoke('agent:action', s.id, action, draft, s.startedAt)
      if (action === 'send') setDraft('')
    } catch (e) { setError(String(e).split('Error: ').pop() || 'Action unavailable') }
    finally { setBusy(false) }
  }
  const openTitle = 'Open ' + s.label + (s.project ? ' · ' + s.project : '')
  const inputPlaceholder = s.pty
    ? `Send to ${s.shortLabel} terminal`
    : directSend
      ? (working ? 'Message ' : 'Reply to ') + s.shortLabel
      : `Comment & open ${s.shortLabel}`
  return <div ref={root} className="max-h-[381px] overflow-y-auto px-4 pb-1 pt-0.5 text-[13px] text-white">
    {(list.length > 1 || history) && (
      <div className="mb-2 flex max-h-[84px] flex-wrap gap-1.5 overflow-auto">
        {list.map(item => <button key={item.id} onClick={() => { select(item.id); setHistory(false) }}
          title={item.prompt + ' · ' + new Date(item.updatedAt).toLocaleString()} aria-pressed={s === item}
          className={control + (s === item ? ' ring-1 ring-inset ring-white/30' : '')}>
          <AgentMark kind={item.agent} size={12} />
          <span className="max-w-[146px] truncate">{item.prompt || item.project || item.label}</span>
          {item.question ? <Hand size={11} color={accents[item.agent]} /> : item.status === 'completed' ? <Check size={11} color="#75dd98" /> : item.status === 'working' ? <span className="size-1.5 rounded-full" style={{ background: accents[item.agent] }} /> : null}
        </button>)}
      </div>
    )}
    <div className="flex items-center gap-1.5">
      <AgentMark kind={s.agent} size={17} />
      <b className="text-[14.5px] tracking-tight">{s.shortLabel}</b>
      <span style={{ backgroundColor: color }} className="size-1.5 shrink-0 rounded-full" />
      <span style={{ color }} title={prompt} className="min-w-0 flex-1 truncate text-[13px] font-semibold">{prompt}</span>
      <div className="flex shrink-0 items-center gap-2 whitespace-nowrap text-[11.5px] font-medium tabular-nums text-white/55">
        {s.added != null && <span title="Lines changed this turn"><span className="text-[#73da93]">+{s.added}</span> <span className="text-[#ff7476]">−{s.removed}</span></span>}
        {s.tokens != null && <span title={s.context ? s.tokens.toLocaleString() + ' of ' + s.context.toLocaleString() + ' tokens · ' + Math.round(100 * s.tokens / s.context) + '%' : s.tokens.toLocaleString() + ' tokens'}>{tokens(s.tokens)} tokens</span>}
        {s.plan && <span>Plan {s.plan}</span>}
        <span className="font-mono">{elapsed((recent(s) ? now : s.updatedAt) - s.startedAt)}</span>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        {s.actions.length > 0 && (
          <button
            className={control + (drawer === 'steps' ? ' bg-white/[0.18] text-white' : '')}
            title="Steps this turn"
            aria-expanded={drawer === 'steps'}
            onClick={() => setDrawer(d => d === 'steps' ? 'none' : 'steps')}
          >
            <List size={12} />{s.actions.length}<ChevronDown className={drawer === 'steps' ? 'rotate-180 transition-transform' : 'transition-transform'} size={11} />
          </button>
        )}
        {turns.length > 0 && (
          <button
            className={control + (drawer === 'comments' ? ' bg-white/[0.18] text-white' : '')}
            title="Comments & replies"
            aria-expanded={drawer === 'comments'}
            onClick={() => setDrawer(d => d === 'comments' ? 'none' : 'comments')}
          >
            <MessageSquare size={11.5} />{turns.length}<ChevronDown className={drawer === 'comments' ? 'rotate-180 transition-transform' : 'transition-transform'} size={11} />
          </button>
        )}
        <button className={iconBtn} title={openTitle} aria-label={openTitle} onClick={() => void run('open')}><Terminal size={11.5} /></button>
        <button
          className={iconBtn + (!history ? ' bg-white/[0.18] text-white' : '')}
          title="Live sessions"
          aria-pressed={!history}
          onClick={() => { select(''); setHistory(false) }}
        >
          <ListChecks size={12} />
        </button>
        <button
          className={iconBtn + (history ? ' bg-white/[0.18] text-white' : '')}
          title="Session history"
          aria-pressed={history}
          onClick={() => setHistory(!history)}
        >
          <Clock3 size={12} />
        </button>
        <button className={iconBtn} title={installed.includes(s.agent) || s.agent === 'devin' ? 'Agent settings' : 'Connect hooks'} aria-label="Agent settings" onClick={settings}>
          <Settings size={11.5} className={!installed.includes(s.agent) && s.agent !== 'devin' ? 'text-amber-300' : ''} />
        </button>
      </div>
    </div>
    {(() => {
      const composer = s.pending ? (
        <button title={s.pending} className={control + ' max-w-[264px] shrink-0'} onClick={() => void run('cancel')}>
          <span className="truncate">Queued · {s.pending}</span><X size={12} /> Cancel
        </button>
      ) : (
        <form className="flex h-[32px] w-[264px] shrink-0 items-center gap-1 rounded-full border border-white/[0.09] bg-[#101010] pl-3 pr-1 focus-within:border-white/25" onSubmit={event => {
          event.preventDefault()
          if (draft.trim()) void run('send')
        }}>
          <input key={s.id} data-agent-input maxLength={8000} placeholder={inputPlaceholder}
            value={draft} onChange={e => setDraft(e.target.value)} onFocus={() => select(s.id)}
            onKeyDown={e => { e.stopPropagation(); if (e.key === 'Escape') e.currentTarget.blur() }}
            className="min-w-0 flex-1 bg-transparent text-[12px] outline-none placeholder:text-white/35" />
          <button type="submit" aria-label={directSend ? 'Send comment' : 'Copy comment and open window'} disabled={!draft.trim() || busy} className="grid size-6 shrink-0 place-items-center rounded-full bg-white text-black transition-colors disabled:bg-white/[0.07] disabled:text-white/30">
            <ArrowUp size={13} strokeWidth={2.3} />
          </button>
        </form>
      )
      if (question) {
        return <div className="mt-2 flex min-h-[34px] items-center gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 text-[12.5px]"><Hand size={13} color={color} /><b>{question.title}</b>
              <span title={question.description} className="min-w-0 flex-1 truncate text-[11.5px] text-white/55">{[s.project, question.description].filter(Boolean).join(' · ')}</span>
              <button title="Answer in the agent window" className="text-[11px] text-white/55 hover:text-white" onClick={() => void run('defer')}>In app · {elapsed(question.expires - now)}</button>
            </div>
            <pre dir="ltr" style={{ color }} className="mt-0.5 max-h-[130px] select-text overflow-y-auto whitespace-pre-wrap break-all font-mono text-[12px]">{question.detail}</pre>
          </div>
          <div className="flex shrink-0 gap-1.5" key={question.id}>
            <button className={pill} disabled={busy} onClick={() => void run('deny')}>Deny</button>
            {question.rule && <button className={pill} title={question.rule} disabled={busy} onClick={() => void run('always')}>Always</button>}
            <button className={pill} style={{ backgroundColor: color, color: '#17110f' }} disabled={busy} onClick={() => void run('allow')}>Allow</button>
          </div>
        </div>
      }
      const expanded = !working && more
      return <div className={`mt-2 flex ${expanded ? 'flex-col gap-2' : 'min-h-[34px] items-center gap-4'}`}>
        {working ? <LiveStep session={s} now={now} /> : <Answer key={s.id + s.startedAt} session={s} more={more} onMoreChange={setMore} showToggleBelow={!more} />}
        <div className={expanded ? 'flex items-center justify-between gap-4' : 'shrink-0'}>
          {expanded && (
            <button type="button" className="text-[11px] font-medium text-white/60 transition-colors hover:text-white" onClick={() => setMore(false)}>
              Show less
            </button>
          )}
          {composer}
        </div>
      </div>
    })()}
    {(error || (s.notice && s.notice !== hiddenNotice)) && (
      <p className={`mt-1 text-xs ${!error && s.notice?.startsWith('Prompt sent') ? 'text-emerald-300' : 'text-orange-300'}`} role="status">{error || s.notice}</p>
    )}
    {drawer === 'steps' && <ol className="mt-2 max-h-[138px] select-text overflow-auto border-t border-white/10 py-1 text-xs">
      {s.actions.slice().reverse().map((step, index) => <li key={index} className="flex gap-3 py-1">
        <span className="font-mono text-white/40">{elapsed(step.at - s.startedAt)}</span>
        <span style={{ color }}>{step.verb}</span><span className="break-all text-white/80">{step.target}</span>
      </li>)}
    </ol>}
    {drawer === 'comments' && <ol className="mt-2 max-h-[138px] select-text overflow-auto border-t border-white/10 py-1 text-xs">
      {turns.slice().reverse().map((turn, index) => <li key={index} className="flex gap-3 py-1">
        <span className="w-[40px] shrink-0 font-semibold" style={{ color: turn.role === 'user' ? '#ffffff' : color }}>
          {turn.role === 'user' ? 'You' : s.shortLabel}
        </span>
        <span className="break-words text-white/80">{renderFormattedText(turn.text, true)}</span>
      </li>)}
    </ol>}
  </div>
}
