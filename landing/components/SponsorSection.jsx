import { useEffect, useId, useRef, useState } from 'react'
import { Mail, Plus } from 'lucide-react'
import {
  DEFAULT_SPONSOR_CURRENCY,
  DEFAULT_SPONSOR_PRICE_CENTS,
  DEFAULT_TOTAL_SPONSOR_SLOTS,
  SUPPORT_EMAIL,
  SUPPORT_X_URL,
  formatSponsorPrice,
  getApiUrl,
} from '../lib/sponsorConfig'
import { SponsorModal } from './SponsorModal'

function SponsorTip({ id, label, sublabel }) {
  return (
    <span id={id} role="tooltip" className="sponsor-tip">
      <strong className="sponsor-tip-title">{label}</strong>
      {sublabel && <span className="sponsor-tip-sub">{sublabel}</span>}
      <span className="sponsor-tip-arrow" aria-hidden="true" />
    </span>
  )
}

function SponsorTile({ sponsor, index, inView }) {
  const tipId = useId()
  return (
    <li
      className={'sponsor-slot' + (inView ? ' is-shown' : '')}
      style={{ '--slot-delay': `${240 + index * 55}ms` }}
    >
      <a
        href={sponsor.productUrl}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`${sponsor.brandName} — Sponsor`}
        aria-describedby={tipId}
        className="sponsor-tile-trigger"
      >
        <span
          className="sponsor-squircle sponsor-squircle--filled"
          style={{ backgroundColor: sponsor.bgColor || '#ffffff' }}
        >
          <img src={sponsor.logoUrl} alt={sponsor.brandName} draggable={false} />
        </span>
        <span className="sponsor-slot-label">{sponsor.brandName}</span>
        <SponsorTip
          id={tipId}
          label={sponsor.brandName}
          sublabel={sponsor.description || 'Sponsor'}
        />
      </a>
    </li>
  )
}

function EmptySlotTile({ index, inView, priceLabel, onOpenModal }) {
  const tipId = useId()
  return (
    <li
      className={'sponsor-slot' + (inView ? ' is-shown' : '')}
      style={{ '--slot-delay': `${240 + index * 55}ms` }}
    >
      <button
        type="button"
        onClick={onOpenModal}
        aria-label="Empty sponsor slot — Click to sponsor Clipdesk"
        aria-describedby={tipId}
        className="sponsor-tile-trigger sponsor-tile-trigger--empty"
      >
        <span className="sponsor-squircle sponsor-squircle--empty">
          <Plus size={26} strokeWidth={2.2} className="sponsor-plus" aria-hidden="true" />
        </span>
        <span className="sponsor-slot-label sponsor-slot-label--empty">Add yours</span>
        <SponsorTip id={tipId} label="Your brand here" sublabel={priceLabel} />
      </button>
    </li>
  )
}

export function SponsorSection({
  initialSponsors = [],
  initialTotalSlots = DEFAULT_TOTAL_SPONSOR_SLOTS,
  initialPriceCents = DEFAULT_SPONSOR_PRICE_CENTS,
  initialCurrency = DEFAULT_SPONSOR_CURRENCY,
}) {
  const sectionRef = useRef(null)
  const [inView, setInView] = useState(false)
  const [modalOpen, setModalOpen] = useState(false)
  const [mascotTurns, setMascotTurns] = useState(0)

  const [sponsors, setSponsors] = useState(initialSponsors)
  const [totalSlots, setTotalSlots] = useState(initialTotalSlots)
  const [priceCents, setPriceCents] = useState(initialPriceCents)
  const [currency, setCurrency] = useState(initialCurrency)

  useEffect(() => {
    const el = sectionRef.current
    if (!el || typeof IntersectionObserver === 'undefined') {
      setInView(true)
      return
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setInView(true)
          io.disconnect()
        }
      },
      { threshold: 0.08, rootMargin: '120px 0px 40px 0px' },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    fetch(getApiUrl('/api/sponsors'), { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data) return
        if (Array.isArray(data.sponsors)) setSponsors(data.sponsors)
        if (Number.isInteger(data.totalSlots) && data.totalSlots > 0) setTotalSlots(data.totalSlots)
        if (Number.isInteger(data.priceCents) && data.priceCents > 0) setPriceCents(data.priceCents)
        if (typeof data.currency === 'string' && data.currency.trim()) setCurrency(data.currency)
      })
      .catch(() => {})
    return () => controller.abort()
  }, [])

  const priceLabel = formatSponsorPrice(priceCents, currency)
  const openSlotCount = Math.max(0, totalSlots - sponsors.length)
  const slotStatusText =
    openSlotCount === 0
      ? `All ${totalSlots} sponsor slots are currently filled`
      : sponsors.length === 0
        ? 'Slots are open — click any slot to add your logo'
        : `${openSlotCount} of ${totalSlots} slots left — click any empty slot to add your logo`

  return (
    <>
      <section ref={sectionRef} id="sponsor" className="band sponsor-band">
        <div className="sponsor-inner">
          <h2 className={'sponsor-heading' + (inView ? ' is-shown' : '')}>
            <span>Sponsors.</span>
            <button
              type="button"
              className="sponsor-mascot-btn"
              aria-label="Spin Clipdesk mascot"
              style={{ transform: `rotate(${mascotTurns * 360 - 8}deg)` }}
              onClick={() => setMascotTurns((t) => t + 1)}
            >
              <img src="/logo.png" alt="" width="44" height="44" />
            </button>
          </h2>

          <p className={'sponsor-pitch' + (inView ? ' is-shown' : '')}>
            Get lifetime brand exposure for just <strong>{priceLabel}</strong>.
            <br />
            Showcase your product on Clipdesk and get a dedicated{' '}
            <a href={SUPPORT_X_URL} target="_blank" rel="noopener noreferrer">
              shoutout on X
            </a>
            .
          </p>

          <p className={'sponsor-slots-note' + (inView ? ' is-shown' : '')}>
            {slotStatusText}
          </p>

          <ul className="sponsor-grid">
            {sponsors.map((sponsor, index) => (
              <SponsorTile
                key={sponsor.id || sponsor.brandName}
                sponsor={sponsor}
                index={index}
                inView={inView}
              />
            ))}
            {Array.from({ length: openSlotCount }).map((_, i) => (
              <EmptySlotTile
                key={'empty-' + i}
                index={sponsors.length + i}
                inView={inView}
                priceLabel={priceLabel}
                onOpenModal={() => setModalOpen(true)}
              />
            ))}
          </ul>

          <div className={'sponsor-questions' + (inView ? ' is-shown' : '')}>
            <p>Have questions?</p>
            <div className="sponsor-question-links">
              <a href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent('Sponsorship Inquiry - Clipdesk')}`}>
                <Mail size={14} strokeWidth={2} aria-hidden="true" />
                <span>Email</span>
              </a>
              <a href={SUPPORT_X_URL} target="_blank" rel="noopener noreferrer">
                <svg aria-hidden="true" viewBox="0 0 24 24" width="13" height="13" fill="currentColor">
                  <path d="M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.64 7.584H.47l8.6-9.835L0 1.154h7.594l5.243 6.932 6.064-6.933ZM17.61 20.644h2.039L6.486 3.24H4.298L17.61 20.644Z" />
                </svg>
                <span>X / Twitter</span>
              </a>
            </div>
          </div>
        </div>
      </section>

      <SponsorModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        priceCents={priceCents}
        currency={currency}
      />
    </>
  )
}
