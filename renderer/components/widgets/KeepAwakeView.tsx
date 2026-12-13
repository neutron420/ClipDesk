import React, { useRef, useState } from 'react'
import { motion } from 'motion/react'
import { ArrowUpRight, Coffee, Laptop, ShieldCheck, Sun, Timer } from '@phosphor-icons/react'
import { useCountdown, type KeepAwake } from '../../hooks/useKeepAwake'
import type { AwakeState } from '../../../main/keepAwake'

const spring = { type: 'spring' as const, stiffness: 540, damping: 35 }
const pad = (value: number) => String(value).padStart(2, '0')
const hoursMinutes = (minutes: number) => Math.floor(minutes / 60) + ':' + pad(minutes % 60)

export function AwakePill({ state, onOpen }: { state: AwakeState; onOpen: () => void }) {
  const seconds = useCountdown(state.until)
  const time = seconds === null ? '∞' : hoursMinutes(Math.ceil(seconds / 60))
  return (
    <button
      type="button"
      className="flex h-[30px] flex-1 items-center justify-between text-[13px] font-semibold text-white"
      onClick={onOpen}
      aria-label={`Keep Awake, ${time} remaining`}
    >
      <Coffee weight="fill" size={17} />
      <span>{time}</span>
    </button>
  )
}

const MIN = 15
const MAX = 720
const FOREVER = MAX + 15
const PX_PER_MINUTE = 2.6

function Ruler({ minutes, change, locked }: { minutes: number; change: (value: number) => void; locked: boolean }) {
  const value = minutes || FOREVER
  const drag = useRef<{ x: number; base: number } | null>(null)
  const [dragging, setDragging] = useState(false)
  const select = (next: number) => {
    if (locked) return
    const rounded = Math.round(next / 5) * 5
    change(rounded > MAX ? 0 : Math.max(MIN, rounded))
  }
  const center = Math.round(value / 5)
  return (
    <div
      role="slider"
      tabIndex={locked ? -1 : 0}
      aria-label="Keep awake duration"
      aria-disabled={locked}
      aria-valuemin={MIN}
      aria-valuemax={FOREVER}
      aria-valuenow={value}
      aria-valuetext={minutes ? hoursMinutes(minutes) : 'Indefinitely'}
      className={`relative h-[60px] touch-none overflow-hidden rounded-lg outline-offset-[-2px] ${locked ? '' : 'cursor-grab active:cursor-grabbing'}`}
      style={{ maskImage: 'linear-gradient(to right,transparent,black 15%,black 85%,transparent)' }}
      onWheel={(event) => {
        event.stopPropagation()
        const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY
        if (delta) select(value + Math.sign(delta) * (value === FOREVER ? 15 : 5))
      }}
      onKeyDown={(event) => {
        const targets: Record<string, number> = {
          ArrowRight: value + 5, ArrowUp: value + 5, ArrowLeft: value - 5, ArrowDown: value - 5,
          PageUp: value + 15, PageDown: value - 15, Home: MIN, End: FOREVER,
        }
        if (event.key in targets) {
          event.preventDefault()
          if (value === FOREVER && targets[event.key] === value - 5) return select(MAX)
          select(targets[event.key])
        }
      }}
      onPointerDown={(event) => {
        if (locked || event.button !== 0) return
        event.currentTarget.setPointerCapture(event.pointerId)
        drag.current = { x: event.clientX, base: value }
        setDragging(true)
      }}
      onPointerMove={(event) => {
        if (drag.current) select(drag.current.base + (drag.current.x - event.clientX) / PX_PER_MINUTE)
      }}
      onPointerUp={(event) => {
        if (drag.current && Math.abs(event.clientX - drag.current.x) < 3) {
          const rect = event.currentTarget.getBoundingClientRect()
          select(drag.current.base + (event.clientX - rect.left - rect.width / 2) / PX_PER_MINUTE)
        }
      }}
      onLostPointerCapture={() => {
        drag.current = null
        setDragging(false)
      }}
    >
      <motion.div
        className="pointer-events-none absolute left-1/2 top-0"
        initial={false}
        animate={{ x: -value * PX_PER_MINUTE }}
        transition={dragging ? { duration: 0 } : spring}
      >
        {Array.from({ length: 33 }, (_, index) => (center + index - 16) * 5).map((tick) => {
          if (tick < MIN || tick > FOREVER || (tick > MAX && tick !== FOREVER)) return null
          const major = tick % 15 === 0
          const selected = tick === value
          return (
            <div key={tick} className="absolute top-0 flex flex-col items-center" style={{ left: tick * PX_PER_MINUTE }}>
              {major && (
                <span className={`absolute top-[7px] text-[10.5px] ${selected ? 'font-bold' : 'font-medium opacity-65'}`}>
                  {tick === FOREVER ? '∞' : hoursMinutes(tick)}
                </span>
              )}
              <span className={`absolute bottom-[-45px] w-[1.5px] rounded-full bg-current ${selected ? 'h-5' : major ? 'h-[14px] opacity-55' : 'h-2 opacity-35'}`} />
            </div>
          )
        })}
      </motion.div>
      <span className="absolute bottom-[6px] left-1/2 -translate-x-1/2 border-x-[5px] border-b-[5px] border-x-transparent" />
    </div>
  )
}

function SwitchRow({ icon, label, checked, disabled, toggle }: {
  icon: React.ReactNode
  label: string
  checked: boolean
  disabled?: boolean
  toggle: () => void
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      className="flex h-[33px] w-full items-center gap-2 border-b border-black/[0.055] text-left text-[12px] font-medium last:border-0 enabled:hover:bg-white/10 disabled:cursor-default"
      onClick={toggle}
    >
      {icon}
      <span className="flex-1">{label}</span>
      <span className={`flex h-[19px] w-[35px] items-center rounded-full p-[1.5px] transition-colors ${checked ? 'bg-[#373440]' : 'bg-black/[0.14]'}`}>
        <motion.span
          className="block size-4 rounded-full bg-white shadow-sm"
          animate={{ x: checked ? 16 : 0 }}
          initial={false}
          transition={spring}
        />
      </span>
    </button>
  )
}

export function KeepAwakeView({ awake, pluggedIn }: { awake: KeepAwake; pluggedIn: boolean }) {
  const { state, send, lid, setLid, minutes, setMinutes } = awake
  const [help, setHelp] = useState(false)
  const seconds = useCountdown(state.until)
  const shown = state.active ? seconds : minutes ? minutes * 60 : null
  const time = shown === null ? '∞' : hoursMinutes(Math.floor(shown / 60)) + ':' + pad(shown % 60)
  const showLid = state.active ? state.lid : lid
  const needsPower = showLid && !pluggedIn && !state.active
  const status = state.busy ? 'Updating power settings…'
    : !state.active ? 'Windows sleeps as usual'
    : !state.manual ? 'During focus session'
    : state.until ? 'Until ' + new Date(state.until).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
    : 'Until turned off'

  return (
    <section
      aria-label="Keep Awake"
      className="relative h-full overflow-hidden rounded-[14px] bg-[linear-gradient(118deg,#bcb4cd,#ada6c3_56%,#bcb6cf)] px-[13px] py-3 text-[#211e2b] shadow-[inset_0_1px_1px_#ffffff42]"
      onClick={(event) => event.stopPropagation()}
    >
      <div className="flex h-[50px] items-center gap-3">
        <div className={`grid size-[49px] place-items-center rounded-full transition-colors ${state.active ? 'bg-[#514b62]/70 text-white' : 'bg-black/[0.09]'}`}>
          <Coffee size={26} weight={state.active ? 'fill' : 'regular'} />
        </div>
        <div className="flex-1">
          <div className="text-[26px] font-semibold leading-[29px] tracking-[-0.035em] tabular-nums">{time}</div>
          <div className="text-[11.5px] font-medium text-black/60" role="status">{status}</div>
        </div>
        <button
          type="button"
          className="h-6 rounded-full bg-[#474255]/80 px-3 text-[11.5px] font-semibold text-white transition hover:bg-[#363141] active:scale-95 disabled:opacity-45"
          disabled={state.busy || needsPower}
          onClick={() => void send(state.active ? { type: 'stop' } : { type: 'start', minutes, lid })}
        >
          {state.active ? 'Turn Off' : 'Start'}
        </button>
      </div>
      <Ruler minutes={minutes} change={setMinutes} locked={state.active || state.busy} />
      <div className="mt-1 rounded-[12px] bg-white/[0.17] px-[11px]">
        <SwitchRow icon={<Timer size={16} />} label="During focus sessions" checked={state.focus} disabled={state.busy}
          toggle={() => void send({ type: 'focus', enabled: !state.focus })} />
        <SwitchRow icon={<Laptop size={16} />} label="With the lid closed" checked={showLid} disabled={state.active || state.busy}
          toggle={() => setLid(!lid)} />
        <SwitchRow icon={<Sun size={16} />} label="Keep the screen on" checked={state.screen} disabled={state.busy}
          toggle={() => void send({ type: 'screen', enabled: !state.screen })} />
      </div>
      <div className="mt-[9px] flex items-start gap-[7px] px-1 text-[10.5px] leading-[15px]">
        <ShieldCheck size={13} className="mt-[1px] shrink-0" />
        <span className="flex-1 text-black/70" role="status">
          {state.error || (needsPower ? 'Connect your charger to keep Windows awake with the lid closed.'
            : showLid ? 'Plugged in only. Keep your laptop ventilated and out of a bag.'
            : 'Closing the lid follows Windows settings. Stops at 15% on battery.')}
        </span>
        <button type="button" onClick={() => setHelp(true)} className="flex items-center gap-0.5 font-semibold hover:underline">
          Learn More <ArrowUpRight size={11} weight="bold" />
        </button>
      </div>
      {help && (
        <div className="absolute inset-0 flex flex-col justify-center gap-3 bg-[#c2bbd3] px-6 text-[12px] leading-[17px]">
          <h2 className="flex items-center gap-2 text-[16px] font-semibold"><Coffee size={20} /> Keep Awake</h2>
          <p>Drag or scroll the ruler to choose a duration. Move past 12 hours for ∞. Turn off the screen option to let the display rest while work continues.</p>
          <p>Starting with the lid option temporarily sets the plugged-in lid action to Do nothing. Stopping, quitting or unplugging restores it. Keep vents clear.</p>
          <p>Focus sessions prevent idle sleep automatically when enabled. Only a manual session changes the lid action.</p>
          <button type="button" className="self-start rounded-full bg-[#474255] px-4 py-1 text-white" onClick={() => setHelp(false)}>Got it</button>
        </div>
      )}
    </section>
  )
}
