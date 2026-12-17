import { useEffect, useId, useRef, useState } from 'react'
import { Check, X } from 'lucide-react'
import { SUPPORT_EMAIL } from '../lib/sponsorConfig'
import { useDialogModal } from '../lib/useDialogModal'

export function SponsorSuccessModal() {
  const titleId = useId()
  const dialogRef = useRef(null)
  const [isOpen, setIsOpen] = useState(false)

  useDialogModal(dialogRef, {
    isOpen,
    onClose: () => setIsOpen(false),
  })

  useEffect(() => {
    if (typeof window === 'undefined') return
    const params = new URLSearchParams(window.location.search)
    if (params.get('sponsor_success') === 'true') {
      setIsOpen(true)
      const url = new URL(window.location.href)
      url.searchParams.delete('sponsor_success')
      url.searchParams.delete('session_id')
      url.searchParams.delete('payment_id')
      url.searchParams.delete('status')
      window.history.replaceState({}, '', url.pathname + (url.hash || ''))
    }
  }, [])

  return (
    <dialog
      ref={dialogRef}
      className="sponsor-dialog sponsor-dialog--compact"
      closedby="any"
      aria-labelledby={titleId}
    >
      <div className="sponsor-modal-card sponsor-success-card">
        <button
          type="button"
          className="sponsor-modal-close sponsor-success-close"
          onClick={() => setIsOpen(false)}
          aria-label="Close confirmation"
        >
          <X size={16} strokeWidth={2.2} aria-hidden="true" />
        </button>

        <div className="sponsor-success-badge" aria-hidden="true">
          <img src="/logo.png" alt="" width="48" height="48" />
          <span className="sponsor-success-check">
            <Check size={12} strokeWidth={3} />
          </span>
        </div>

        <h1 id={titleId} className="sponsor-success-title">
          We received your details!
        </h1>

        <p className="sponsor-success-body">
          Thank you for supporting Clipdesk. Your sponsor card will be live shortly.
        </p>

        <p className="sponsor-success-support">
          Questions or need support?{' '}
          <a href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent('Sponsor Support - Clipdesk')}`}>
            {SUPPORT_EMAIL}
          </a>
        </p>

        <button
          type="button"
          autoFocus
          className="sponsor-submit-btn sponsor-success-btn"
          onClick={() => setIsOpen(false)}
        >
          Got it
        </button>
      </div>
    </dialog>
  )
}
