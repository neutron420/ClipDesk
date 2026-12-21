import Head from 'next/head'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight, ArrowUpRight, Bookmark, Bell, CalendarDays, Check, ChevronRight, CodeXml, Coffee, Gamepad2,
  Gauge, Hand, Inbox, Layers, ListChecks, LockKeyhole, MessageCircle, Monitor, Music2, Pause, Play, Plus, Timer,
} from 'lucide-react'
import { DOWNLOAD_URL, GithubIcon, REPO_URL, SiteFooter, SiteNav, WindowsIcon } from '../components/SiteFooter'
import { SponsorSection } from '../components/SponsorSection'
import { SponsorSuccessModal } from '../components/SponsorSuccessModal'
import { AgentName } from '../components/AgentName'
import { CHANGELOG_RELEASES } from './changelog'

const repo = REPO_URL
const download = DOWNLOAD_URL

const views = {
  workspace: ['Workspace', 'Keep today’s tasks, a focus timer, notes and your calendar together at the top of the screen.', 82],
  focus: ['Focus timer', 'Start a focus session from a task and keep the countdown beside your to-do list.', 66],
  week: ['Week', 'Drag a task from your inbox onto a day, then move it if your plans change.', 77],
  music: ['Now playing', 'Skip a track or find your favorite part of a song while the player stays in the background.', 49],
  agents: ['AI agents', 'Check the current step in Codex, Claude Code and Antigravity without switching windows.', 90],
  shelf: ['File shelf', 'Drop a screenshot here, then drag it into a message when you’re ready.', 77],
  notifications: ['Inbox', 'Find that notification you just dismissed and pin the ones you need later.', 46],
  awake: ['Keep Awake', 'Set how long Windows should stay awake while a download or build finishes.', 43],
  bookmarks: ['Bookmarks', 'Search saved pages by name, folder or tag.', 77],
  insights: ['Insights', 'Review your completed tasks and focus time for the last seven days.', 78],
}
const chapters = [
  ['workspace', 'Your daily workspace', 'Pick up to four cards. Set a timer next to your tasks and take notes while you work.'],
  ['focus', 'Start a focus session', 'Pick a task, set a duration and start the timer. Pause it when you need a break.'],
  ['agents', 'Follow your coding agents', 'Switch between Claude Code, Codex and Antigravity sessions. Expand the steps or read the latest answer.'],
  ['music', 'Control your music', 'Pause, skip or jump to a favorite part of the track. The player picks up colors from the album cover.'],
  ['week', 'Plan the week', 'Drag tasks from the inbox onto your calendar. Your focus timer stays in view as you plan.'],
  ['shelf', 'Park files on the shelf', 'Drop a file or screenshot onto the notch, then drag it into a chat, email or project.'],
  ['bookmarks', 'Save a page with Alt+B', 'Keep a useful tab without keeping it open. Add tags and folders to find it again.'],
  ['notifications', 'Catch a missed alert', 'Turn on local notification history, filter by app and pin the messages you want to come back to.'],
  ['awake', 'Keep Windows awake', 'Set a duration for long exports. On AC power, you can keep your laptop working with the lid closed.'],
  ['insights', 'Look back at your week', 'See which days you finished tasks and how much time you spent in focus sessions.'],
]
const demos = chapters.map(([id]) => id)
const features = [
  [LockKeyhole, 'Local', 'storage'], [Gamepad2, 'Hide in', 'fullscreen'], [CalendarDays, 'Weekly', 'task board'], [Music2, 'Media', 'controls'],
  [Bell, 'Notification', 'history'], [Bookmark, 'Quick save', 'with Alt+B'], [Inbox, 'Drag and drop', 'file shelf'], [Monitor, 'Multiple', 'monitors'],
  [Layers, 'Glass', 'appearance'], [Timer, 'Focus', 'sessions'], [Coffee, 'Keep', 'Awake'], [CodeXml, 'MIT', 'license'],
]
const included = [
  'Task list and weekly board', 'Media playback and volume', 'Quick notes and reminders', 'Focus timer and weekly stats',
  'File shelf and screenshot capture', 'Codex, Claude Code and Antigravity', 'Bookmarks with folders and tags',
  'Optional notification history', 'Keep Awake and lid controls', 'Multi-monitor support',
]
const faqGroups = [
  [
    'Using Clipdesk',
    [
      ['What is Clipdesk?', 'Clipdesk is a free, open-source Windows app that turns the top edge of your screen into a quiet workspace notch: Today’s tasks, Focus timer, Notepad, Calendar reminders, Week Kanban, File shelf, Bookmarks, Music player, AI coding agents, Notifications inbox, and Keep Awake.'],
      ['How do I open and pin the notch?', 'Move your pointer up to the compact pill at the top center (or left or right) of your display to expand it. Click the Pin icon inside the header to keep the notch open while you work across windows.'],
      ['How does the Focus timer work with tasks?', 'Pick a task or start a standalone Focus session from 15 to 90 minutes. When you close the notch, a subtle dot-matrix countdown stays floating beside the notch, and Insights logs completed focus time over the past seven days.'],
      ['How does Keep Awake and closed-lid mode work?', 'Open Keep Awake from the coffee icon, drag the ruler from 15 minutes up to 12 hours (or forever), and click Start. You can also auto-enable it during Focus sessions or keep an AC-plugged laptop awake with the lid closed. On battery, it turns off automatically at 15% for safety.'],
      ['Can I save links and drag files onto the notch?', 'Yes. Drop files or Snipping Tool captures onto the notch to park them on the File shelf, or drag any browser link onto the bar (or press Alt+B with a copied URL) to save it into Bookmarks with folders and tags.'],
      ['Which AI coding agents can I monitor?', 'Clipdesk tracks local session activity from Claude Code, Codex, and Antigravity. When enabled in Settings -> AI agents, you can follow active steps, inspect token counts and line diffs, send replies, and Allow or Deny permission prompts directly in the notch.'],
    ],
  ],
  [
    'Compatibility & privacy',
    [
      ['Which versions of Windows can I use?', 'Clipdesk runs on 64-bit Windows 10 and Windows 11. No physical screen notch hardware is required.'],
      ['Can I use Clipdesk while gaming or on multiple monitors?', 'Yes. Enable Hide in fullscreen in Settings so games and presentations are never interrupted, choose a single display or All displays, and align the notch to the left, center, or right.'],
      ['What stays on my computer?', <>Your tasks, notes, bookmarks, focus history, settings, and notification history stay stored locally on your Windows PC. Update checks against GitHub Releases and optional favicon or lyrics lookups only use the network when enabled. Read the <a href={repo + '/blob/main/PRIVACY.md'} target="_blank" rel="noopener noreferrer">privacy policy</a> for full details.</>],
      ['Does Clipdesk read my Windows notifications by default?', 'No. Notification history is off until you turn it on in Settings and grant Windows access. You can exclude any app and keep message previews disabled.'],
    ],
  ],
  [
    'Releases & licensing',
    [
      ['Is Clipdesk really free with no account?', 'Yes. Clipdesk is completely free, requires no account or sign-in, contains zero ads or analytics tracking, and is open source under the MIT license.'],
      ['How do I install and update Clipdesk?', <>Download the Windows installer from <a href={download}>GitHub Releases</a> or install from the Microsoft Store. Setup runs cleanly per user, adds Start Menu and Desktop shortcuts, preserves all local data across updates, and checks GitHub Releases automatically.</>],
      ['Where can I report a bug or inspect the code?', <>Open an issue or browse the source code on the <a href={repo} target="_blank" rel="noopener noreferrer">Clipdesk GitHub repository</a> under the <a href={repo + '/blob/main/LICENSE'} target="_blank" rel="noopener noreferrer">MIT license</a>.</>],
    ],
  ],
]

function Actions({ dark = false, single = false }) {
  return <div className="actions">
    <a className="button" href={download}><WindowsIcon/>Download for Windows</a>
    {!single && <a className="button github" href={repo}><GithubIcon/>{dark ? 'Star on GitHub' : 'View on GitHub'}</a>}
  </div>
}

function Hero() {
  const [selected, setSelected] = useState(0)
  const [expanded, setExpanded] = useState(false)
  const [manual, setManual] = useState(false)
  const [hover, setHover] = useState(false)
  const [visible, setVisible] = useState(false)
  const [showDemo, setShowDemo] = useState(true)
  const [playing, setPlaying] = useState(true)
  const frame = useRef(null)
  const tablist = useRef(null)
  const vid = useRef(null)
  const key = demos[selected]
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting))
    observer.observe(frame.current)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setShowDemo(false)
      setPlaying(false)
      setExpanded(true)
    }
  }, [])
  useEffect(() => {
    const el = vid.current
    if (!el) return
    if (showDemo && playing && visible) el.play().catch(() => {})
    else el.pause()
  }, [showDemo, playing, visible])
  useEffect(() => {
    if (showDemo || !visible || manual || hover) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setExpanded(true)
      return
    }
    // Change slides only after the outgoing preview has folded away.
    function unfold(advance) {
      if (advance) setSelected(n => (n + 1) % demos.length)
      setExpanded(true)
      timer = setTimeout(() => {
        setExpanded(false)
        timer = setTimeout(() => unfold(true), 950)
      }, 4900)
    }
    let timer = setTimeout(() => unfold(false), 950)
    return () => clearTimeout(timer)
  }, [showDemo, visible, manual, hover])
  useEffect(() => {
    const tabs = tablist.current
    const tab = tabs.children[selected]
    tabs.scrollLeft = tab.offsetLeft - (tabs.clientWidth - tab.clientWidth) / 2
  }, [selected, showDemo])
  function choose(n, focus = false) {
    setShowDemo(false)
    setManual(true)
    setSelected(n)
    setExpanded(true)
    if (focus) tablist.current.children[n].focus({ preventScroll: true })
  }
  function openDemo() {
    setShowDemo(true)
    setPlaying(true)
  }
  return <>
    <header id="top" className="hero">
      <div className="aurora" aria-hidden="true"/>
      <SiteNav hero/>
      <div className="intro">
        <div className="kicker">A notch for Windows</div>
        <h1>A Dynamic Island notch for Windows, one hover away</h1>
        <p>Clipdesk brings your music, tasks, files and AI agents to the top of your Windows 10 or 11 screen.</p>
        <Actions/>
        <div className="facts">
          <span className="facts-group">Free to use <i>·</i> MIT licensed <i>·</i> Windows 10 &amp; 11</span>
          <i className="facts-sep" aria-hidden="true">·</i>
          <span className="facts-group"><Link href="/changelog/">Changelog</Link> <i>·</i> <a href="#pricing">See what’s included</a></span>
        </div>
      </div>
      <div className="monitor wallpaper" ref={frame} onPointerEnter={e => {
        if(!showDemo && e.pointerType === 'mouse') { setHover(true); setExpanded(true) }
      }} onPointerLeave={() => setHover(false)}>
        {showDemo ? (
          <video
            ref={vid}
            className="hero-video"
            src="/hero.mp4"
            poster="/meadow.webp"
            width="1600"
            height="900"
            autoPlay
            loop
            muted
            playsInline
            preload="metadata"
            onClick={() => setPlaying(p => !p)}
            aria-label="Clipdesk product walkthrough"
          />
        ) : <button aria-label={expanded ? 'Collapse Clipdesk preview' : 'Expand Clipdesk preview'}
          aria-expanded={expanded} className={'preview ' + (expanded ? 'open' : '')}
          onClick={() => {setManual(true);setExpanded(!expanded)}}>
          <img src="/shots/closed.png" className="closed" alt="" fetchPriority="high"/>
          {demos.map((id, n) => <img key={id} src={'/shots/' + id + '.png'} alt={id === key ? 'Clipdesk ' + views[id][0] : ''}
            className={'screen ' + (key === id ? 'chosen' : '')}
            loading={n === 0 ? undefined : 'lazy'}
            fetchPriority={n === 0 ? 'high' : 'low'}
            style={{'--width':views[id][2] + '%'}} />)}
        </button>}
      </div>
    </header>
    <div className="wrapper">
      <section aria-label="Explore Clipdesk" className="demo">
        <div className="demo-bar">
          <button type="button" className={'demo-reel' + (showDemo ? ' active' : '')} onClick={openDemo}>
            Watch demo
          </button>
          <div ref={tablist} role="tablist" aria-label="Preview features" onKeyDown={e => {
            const n = {ArrowLeft:(selected+demos.length-1)%demos.length, ArrowRight:(selected+1)%demos.length,Home:0,End:demos.length-1}[e.key]
            if(n != null) {e.preventDefault();choose(n,true)}
          }}>
            {demos.map((id,n) => <button key={id} id={'tab-'+id} role="tab" aria-controls="description"
              aria-selected={!showDemo && selected===n} tabIndex={selected===n?0:-1} onClick={()=>choose(n)}>{views[id][0]}</button>)}
          </div>
        </div>
        <p id="description" role={showDemo ? undefined : 'tabpanel'} aria-labelledby={showDemo ? undefined : 'tab-'+key}>
          {showDemo ? 'Tasks, focus timer, AI agents, bookmarks, files and Keep Awake running at the top of your screen.' : views[key][1]}
        </p>
      </section>
    </div>
  </>
}

function Tour() {
  const ref = useRef(null)
  const [index, setIndex] = useState(0)
  useEffect(() => {
    const section = ref.current
    const update = () => {
      const sticky = section.firstElementChild
      if (getComputedStyle(sticky).position !== 'sticky') return
      const span = section.offsetHeight - sticky.offsetHeight
      const fraction = (parseFloat(getComputedStyle(sticky).top) - section.getBoundingClientRect().top) / span
      setIndex(Math.max(0,Math.min(chapters.length - 1,Math.floor(fraction * chapters.length))))
    }
    update()
    window.addEventListener('scroll', update, {passive:true})
    window.addEventListener('resize', update)
    return () => { window.removeEventListener('scroll',update);window.removeEventListener('resize',update) }
  }, [])
  function select(n) {
    const section = ref.current
    const sticky = section.firstElementChild
    const style = getComputedStyle(sticky)
    if (style.position === 'sticky') {
      const start = window.scrollY + section.getBoundingClientRect().top - parseFloat(style.top)
      window.scrollTo({top: start + (section.offsetHeight - sticky.offsetHeight) * (n + 0.5) / chapters.length, behavior:'instant'})
    }
    setIndex(n)
  }
  return <section id="tour" ref={ref}>
    <div className="tour-sticky">
      <div className="kicker">Take the tour</div>
      <h2>Your desktop,<br/>inside the notch</h2>
      <div className="tour-columns">
        <div className="chapters">
          {chapters.map(([id,title,body],n) =>
            <button className="chapter" key={id} onClick={()=>select(n)} aria-expanded={index===n} aria-controls={'copy-'+id}>
              <span className="number">{String(n + 1).padStart(2, '0')}</span>
              <span><strong>{title}</strong><span id={'copy-'+id} className="copy" aria-hidden={index!==n}><span>{body}</span></span></span>
            </button>)}
        </div>
        <div className="gallery-wrap">
          <div className="gallery wallpaper">
            {chapters.map(([id,title],n)=><img src={'/shots/'+id+'.png'} key={id} className={index===n?'current':''}
              alt={index===n?'Clipdesk · '+title:''} loading="lazy" style={{'--width':views[id][2]+'%'}}/>)}
            <div className="dots">{chapters.map(([id,title],n)=><button key={id} aria-label={'Show '+title} aria-pressed={index===n} onClick={()=>select(n)}/>)}</div>
          </div>
        </div>
      </div>
    </div>
  </section>
}

const agentHighlights = [
  [ListChecks, 'See each step as it works'],
  [Hand, 'Allow or deny from the notch'],
  [MessageCircle, 'Reply without switching apps'],
  [Gauge, 'Lines changed, tokens used'],
]

function AgentsSpotlight() {
  const wrapRef = useRef(null)
  const videoRef = useRef(null)
  const [visible, setVisible] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [shouldPlay, setShouldPlay] = useState(false)

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const sync = () => setShouldPlay(!mq.matches)
    sync()
    mq.addEventListener('change', sync)
    return () => mq.removeEventListener('change', sync)
  }, [])

  useEffect(() => {
    const el = wrapRef.current
    if (!el) return
    if (typeof IntersectionObserver === 'undefined') {
      setVisible(true)
      return
    }
    const io = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: 0.12 })
    io.observe(el)
    return () => io.disconnect()
  }, [])

  useEffect(() => {
    const v = videoRef.current
    if (!v) return
    if (visible && shouldPlay) {
      v.play().catch(() => {})
    } else {
      v.pause()
    }
  }, [visible, shouldPlay])

  function togglePlayback() {
    const video = videoRef.current
    if (!video) return
    setShouldPlay(video.paused)
    if (video.paused) video.play().catch(() => {})
    else video.pause()
  }

  return (
    <section id="ai-agents" aria-labelledby="ai-agents-title" className="spotlight-shell">
      <article className="spotlight-card" data-reveal>
        <div className="spotlight-copy">
          <p className="feature-new">New</p>
          <h2 id="ai-agents-title">
            <span className="visually-hidden">Claude Code, Codex, and Antigravity.</span>
            <span className="title-cycle" aria-hidden="true">
              <AgentName agent="claude" suffix="." />
              <AgentName agent="codex" suffix="." />
              <AgentName agent="antigravity" suffix="." />
            </span>
            <br />
            <span className="spotlight-h2-sub">Live in the notch.</span>
          </h2>
          <ul className="spotlight-points">
            {agentHighlights.map(([Icon, text]) => (
              <li key={text}>
                <Icon size={18} strokeWidth={1.85} aria-hidden="true" />
                <span>{text}</span>
              </li>
            ))}
          </ul>
          <Link href="/claude-code-notifications/" className="changelog-text-link spotlight-guide">
            <span>How it works</span>
            <ChevronRight size={15} strokeWidth={2.1} aria-hidden="true" />
          </Link>
        </div>
        <div className="spotlight-media" ref={wrapRef}>
          <div className="spotlight-shot">
            <video
              ref={videoRef}
              src="/shots/claude-code-demo.mp4?v=meadow"
              poster="/shots/claude-code-demo.webp?v=meadow"
              onPlay={() => setPlaying(true)}
              onPause={() => setPlaying(false)}
              width={1280}
              height={720}
              loop
              muted
              playsInline
              preload="none"
              loading="lazy"
              aria-label="Animated demo of Clipdesk showing Claude Code progress, command approval and a reply in the Windows notch"
            />
            <button
              type="button"
              className="video-toggle"
              aria-label={playing ? 'Pause demo video' : 'Play demo video'}
              onClick={togglePlayback}
            >
              {playing ? <Pause size={13} strokeWidth={2.4} aria-hidden="true" /> : <Play size={13} strokeWidth={2.4} aria-hidden="true" />}
            </button>
          </div>
        </div>
      </article>
    </section>
  )
}

export default function Home() {
  const latestRelease = CHANGELOG_RELEASES[0]
  const latestHighlights = latestRelease.groups.flatMap((g) => g.items).slice(0, 3)

  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) if (entry.isIntersecting) {
        entry.target.classList.add('revealed')
        observer.unobserve(entry.target)
      }
    }, {rootMargin:'0px 0px -3%'})
    document.querySelectorAll('[data-reveal]').forEach(element => observer.observe(element))
    return () => observer.disconnect()
  }, [])
  return <>
    <Head>
      <meta name="viewport" content="width=device-width, initial-scale=1, interactive-widget=resizes-content" />
      <title>Clipdesk | A Dynamic Island for Windows</title>
      <meta name="description" content="A free, open-source Windows notch for tasks, music, files, notifications and coding agents. Download Clipdesk for Windows 10 and 11."/>
      <link rel="icon" href="/logo.png"/>
      <link rel="preload" as="image" href="/meadow.webp" fetchPriority="high"/>
    </Head>
    <main>
      <Hero/>
      <AgentsSpotlight/>
      <div className="wrapper">
        <Tour/>
        <section id="features" className="band">
          <div className="kicker" data-reveal>And more</div>
          <h2 data-reveal>Under the hood</h2>
          <ul>{features.map(([Icon,a,b],i)=><li key={a} data-reveal style={{'--delay':(i%4)*55+'ms'}}><Icon size={27} strokeWidth={1.65}/>{a}<br/>{b}</li>)}</ul>
        </section>
        <section id="pricing" className="band">
          <div className="kicker" data-reveal>Open source</div>
          <h2 data-reveal>One free download.<br/>The whole app.</h2>
          <div className="license" data-reveal>
            <div className="label"><b>Clipdesk</b><span>No account · No ads · No tracking</span></div>
            <p><strong>Free</strong> for Windows · MIT licensed</p>
            <ul>{included.map(item=><li key={item}><Check size={16} strokeWidth={2.5}/>{item}</li>)}</ul>
            <Actions dark/>
          </div>
        </section>
        <SponsorSection/>
        <section id="faq" aria-labelledby="faq-title" className="band faq-section">
          <div className="faq-intro" data-reveal>
            <h2 id="faq-title">A few things<br/><span>worth knowing.</span></h2>
            <p>Compatibility, privacy, and everything included in Clipdesk.</p>
            <a className="changelog-text-link" href={repo + '/issues'} target="_blank" rel="noopener noreferrer">
              <span>Ask us on GitHub</span>
              <ArrowUpRight size={15} strokeWidth={2} aria-hidden="true"/>
            </a>
          </div>
          <div className="faq-content" data-reveal>
            {faqGroups.map(([category, items], groupIndex) => (
              <div key={category} className="faq-category">
                <h3>{category}</h3>
                {items.map(([q, a]) => (
                  <details key={q} name={'clipdesk-faq-' + groupIndex}>
                    <summary><span>{q}</span><Plus size={18} strokeWidth={1.6} aria-hidden="true"/></summary>
                    <p>{a}</p>
                  </details>
                ))}
              </div>
            ))}
          </div>
        </section>
        <section id="changelog" className="band changelog-band">
          <div className="kicker" data-reveal>What’s new</div>
          <h2 data-reveal>Changelog</h2>
          <ol className="timeline home-changelog" data-reveal>
            <li className="timeline-release home-release">
              <div className="timeline-head">
                <h3><Link href="/changelog/">{latestRelease.version}</Link></h3>
                <time dateTime={latestRelease.dateTime}>{latestRelease.date}</time>
                <span className="release-badge">Latest</span>
              </div>
              <p className="timeline-summary">{latestRelease.summary}</p>
              <ul className="home-change-list">
                {latestHighlights.map(({ Icon, title, body }) => (
                  <li key={title} className="change-card">
                    <Icon size={22} strokeWidth={1.65} className="change-icon" aria-hidden="true" />
                    <div>
                      <h4>{title}</h4>
                      <p>{body}</p>
                    </div>
                  </li>
                ))}
              </ul>
              <div className="home-changelog-more">
                <Link className="changelog-text-link" href="/changelog/">
                  <span>See all release notes</span>
                  <ArrowRight size={15} strokeWidth={2} aria-hidden="true" />
                </Link>
              </div>
            </li>
          </ol>
        </section>
      </div>
    </main>
    <SponsorSuccessModal/>
    <SiteFooter/>
  </>
}
