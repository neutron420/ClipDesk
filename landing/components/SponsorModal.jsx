import { useEffect, useId, useRef, useState } from 'react'
import { ArrowRight, Check, ImagePlus, Loader2, X } from 'lucide-react'
import {
  DEFAULT_SPONSOR_CURRENCY,
  DEFAULT_SPONSOR_PRICE_CENTS,
  MAX_LOGO_BYTES,
  formatSponsorPrice,
  getApiUrl,
  validateSponsorInput,
} from '../lib/sponsorConfig'
import { useDialogModal } from '../lib/useDialogModal'

const ALLOWED_MIME = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/svg+xml',
])

function formatFileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return ''
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}

export function SponsorModal({
  isOpen,
  onClose,
  priceCents = DEFAULT_SPONSOR_PRICE_CENTS,
  currency = DEFAULT_SPONSOR_CURRENCY,
}) {
  const titleId = useId()
  const formId = useId()
  const logoInputId = useId()
  const brandInputId = useId()
  const urlInputId = useId()
  const descInputId = useId()
  const emailInputId = useId()
  const errorId = useId()

  const dialogRef = useRef(null)
  const logoRef = useRef(null)
  const brandRef = useRef(null)
  const urlRef = useRef(null)
  const descRef = useRef(null)
  const emailRef = useRef(null)

  const [brandName, setBrandName] = useState('')
  const [productUrl, setProductUrl] = useState('')
  const [description, setDescription] = useState('')
  const [email, setEmail] = useState('')

  const [logoFile, setLogoFile] = useState(null)
  const [logoPreviewUrl, setLogoPreviewUrl] = useState('')
  const [uploadedLogo, setUploadedLogo] = useState(null)
  const [isDragging, setIsDragging] = useState(false)

  const [touched, setTouched] = useState({})
  const [fieldErrors, setFieldErrors] = useState({})
  const [submitError, setSubmitError] = useState(null)
  const [loadingStep, setLoadingStep] = useState(null)

  const busy = loadingStep !== null
  const priceLabel = formatSponsorPrice(priceCents, currency)

  useDialogModal(dialogRef, { isOpen, onClose, disabled: busy })

  useEffect(() => {
    // Restoring the page with Back from checkout should unlock the form.
    const restore = (event) => {
      if (event.persisted) setLoadingStep(null)
    }
    window.addEventListener('pageshow', restore)
    return () => window.removeEventListener('pageshow', restore)
  }, [])

  // Clean up local object URL previews on change or unmount
  useEffect(() => {
    return () => {
      if (logoPreviewUrl) URL.revokeObjectURL(logoPreviewUrl)
    }
  }, [logoPreviewUrl])

  function validateLogoSelection(file) {
    if (!file || !file.size) return 'Please choose a non-empty logo file.'
    if (!ALLOWED_MIME.has(file.type)) {
      return 'Use a PNG, JPG, WebP, or SVG logo image.'
    }
    if (file.size > MAX_LOGO_BYTES) {
      return 'Logo file must be 2 MB or smaller.'
    }
    return null
  }

  function applySelectedLogo(file) {
    if (!file) return
    const err = validateLogoSelection(file)
    if (err) {
      setLogoFile(null)
      setLogoPreviewUrl('')
      setUploadedLogo(null)
      setFieldErrors((prev) => ({ ...prev, logo: err }))
      setSubmitError(err)
      return
    }

    setLogoFile(file)
    setLogoPreviewUrl(URL.createObjectURL(file))
    setUploadedLogo(null)
    setFieldErrors((prev) => {
      const next = { ...prev }
      delete next.logo
      return next
    })
    setSubmitError(null)
  }

  function validateSingleField(fieldName, overrides = {}) {
    const check = validateSponsorInput({
      brandName,
      productUrl,
      description,
      email,
      ...overrides,
    })
    setFieldErrors((prev) => {
      const next = { ...prev }
      if (check.errors[fieldName]) next[fieldName] = check.errors[fieldName]
      else delete next[fieldName]
      return next
    })
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (busy) return
    setSubmitError(null)

    const check = validateSponsorInput({
      brandName,
      productUrl,
      description,
      email,
    })

    const nextErrors = { ...check.errors }
    if (!logoFile && !uploadedLogo) {
      nextErrors.logo = 'Please choose a square logo (PNG, JPG, WebP, or SVG).'
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors)
      setTouched({
        logo: true,
        brandName: true,
        productUrl: true,
        description: true,
        email: true,
      })

      if (nextErrors.logo) logoRef.current?.focus()
      else if (nextErrors.brandName) brandRef.current?.focus()
      else if (nextErrors.productUrl) urlRef.current?.focus()
      else if (nextErrors.description) descRef.current?.focus()
      else if (nextErrors.email) emailRef.current?.focus()

      setSubmitError(nextErrors.logo || Object.values(nextErrors)[0])
      return
    }

    setLoadingStep('preparing')
    try {
      let logoMeta = uploadedLogo
      if (!logoMeta && logoFile) {
        const upRes = await fetch(getApiUrl('/api/sponsor/upload'), {
          method: 'POST',
          headers: { 'Content-Type': logoFile.type },
          body: logoFile,
          signal: AbortSignal.timeout(45000),
        })
        const upData = await upRes.json().catch(() => ({}))
        if (!upRes.ok || !upData?.logoUrl || !upData?.logoKey) {
          if (upRes.status === 400 || upRes.status === 413) {
            const message = upData?.error || 'Choose a supported logo up to 2 MB.'
            setFieldErrors((prev) => ({ ...prev, logo: message }))
            throw new Error(message)
          }
          throw new Error('We couldn’t save your logo. Please try again later.')
        }
        logoMeta = { logoUrl: upData.logoUrl, logoKey: upData.logoKey }
        setUploadedLogo(logoMeta)
      }

      const res = await fetch(getApiUrl('/api/sponsor/checkout'), {
        method: 'POST',
        signal: AbortSignal.timeout(45000),
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          brandName: check.data.brandName,
          productUrl: check.data.productUrl,
          description: check.data.description,
          email: check.data.email,
          logoUrl: logoMeta.logoUrl,
          logoKey: logoMeta.logoKey,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (res.status === 503 && data?.code === 'LIVE_PAYMENTS_DISABLED') {
        throw new Error('Sponsor payments aren’t available yet. You haven’t been charged.')
      }
      if ((res.status === 400 || res.status === 409) && data?.error) {
        throw new Error(data.error)
      }
      if (!res.ok || !data?.checkoutUrl || !URL.canParse(data.checkoutUrl) ||
          new URL(data.checkoutUrl).protocol !== 'https:') {
        throw new Error('We couldn’t open checkout. Please try again later.')
      }

      setLoadingStep('redirecting')
      window.location.assign(data.checkoutUrl)
    } catch (err) {
      setSubmitError(err?.name === 'TimeoutError' || err instanceof TypeError
        ? 'Connection interrupted. Check your internet and try again.'
        : err?.message || 'Something went wrong. Please try again.')
      setLoadingStep(null)
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="sponsor-dialog sponsor-dialog--form"
      closedby="any"
      aria-labelledby={titleId}
    >
      <div className="sponsor-modal-card">
        <div className="sponsor-modal-head">
          <div>
            <h1 id={titleId} className="sponsor-modal-title">
              <span>Become a Sponsor</span>
              <span className="sponsor-modal-price">{priceLabel}</span>
            </h1>
            <p className="sponsor-modal-sub">
              Add your brand details, then pay on the next page.
            </p>
          </div>
          <button
            type="button"
            className="sponsor-modal-close"
            onClick={onClose}
            disabled={busy}
            aria-label="Close sponsor form"
          >
            <X size={16} strokeWidth={2.2} aria-hidden="true" />
          </button>
        </div>

        <form id={formId} method="post" onSubmit={handleSubmit} onChangeCapture={() => setSubmitError(null)}
          noValidate className="sponsor-form" aria-busy={busy}>
          <div className="sponsor-field">
            <div className="sponsor-label-row">
              <label htmlFor={logoInputId}>Logo <span className="req" aria-hidden="true">*</span></label>
              <span className="sponsor-hint">PNG, JPG, WebP, SVG · 2 MB max</span>
            </div>

            <label
              htmlFor={logoInputId}
              className={
                'sponsor-dropzone' +
                (isDragging ? ' is-dragging' : '') +
                (busy ? ' is-busy' : '') +
                (uploadedLogo ? ' is-uploaded' : '') +
                (fieldErrors.logo ? ' is-invalid' : '')
              }
              onDragOver={(e) => {
                e.preventDefault()
                if (!busy && !isDragging) setIsDragging(true)
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault()
                setIsDragging(false)
                if (busy) return
                const file = e.dataTransfer?.files?.[0]
                if (file) applySelectedLogo(file)
              }}
            >
              <span className="sponsor-logo-preview">
                {logoPreviewUrl ? (
                  <img src={logoPreviewUrl} alt="Selected sponsor logo preview" />
                ) : (
                  <ImagePlus size={18} strokeWidth={1.75} aria-hidden="true" />
                )}
              </span>
              <span className="sponsor-drop-copy">
                <strong>{logoFile ? logoFile.name : 'Upload brand logo'}</strong>
                <span>
                  {logoFile ? formatFileSize(logoFile.size) : 'Square images work best'}
                  {uploadedLogo && <><Check size={12} className="sponsor-icon-ok" aria-hidden="true" /> Saved</>}
                </span>
              </span>
              {!busy && <span className="sponsor-drop-pill">{logoFile ? 'Change' : 'Choose'}</span>}
            </label>

            <input
              ref={logoRef}
              id={logoInputId}
              aria-invalid={Boolean(fieldErrors.logo)}
              aria-describedby={submitError ? errorId : undefined}
              name="logo"
              type="file"
              disabled={busy}
              accept="image/png,image/jpeg,image/webp,image/svg+xml"
              className="visually-hidden"
              onChange={(e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                if (file) applySelectedLogo(file)
              }}
            />
          </div>

          <div className="sponsor-field">
            <label htmlFor={brandInputId}>Product <span className="req" aria-hidden="true">*</span></label>
            <input
              ref={brandRef}
              id={brandInputId}
              name="brandName"
              type="text"
              readOnly={busy}
              required
              maxLength={60}
              autoComplete="organization"
              enterKeyHint="next"
              placeholder="e.g. Acme Studio"
              aria-invalid={Boolean(touched.brandName && fieldErrors.brandName)}
              aria-describedby={submitError ? errorId : undefined}
              value={brandName}
              onChange={(e) => {
                const v = e.target.value
                setBrandName(v)
                if (fieldErrors.brandName) validateSingleField('brandName', { brandName: v })
              }}
              onBlur={() => {
                setTouched((prev) => ({ ...prev, brandName: true }))
                validateSingleField('brandName')
              }}
            />
          </div>

          <div className="sponsor-field">
            <div className="sponsor-label-row">
              <label htmlFor={urlInputId}>Link <span className="req" aria-hidden="true">*</span></label>
              <span className="sponsor-hint">Where your logo links</span>
            </div>
            <input
              ref={urlRef}
              id={urlInputId}
              name="productUrl"
              readOnly={busy}
              type="text"
              inputMode="url"
              required
              autoComplete="url"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              enterKeyHint="next"
              placeholder="example.com"
              aria-invalid={Boolean(touched.productUrl && fieldErrors.productUrl)}
              aria-describedby={submitError ? errorId : undefined}
              value={productUrl}
              onChange={(e) => {
                const v = e.target.value
                setProductUrl(v)
                if (fieldErrors.productUrl) validateSingleField('productUrl', { productUrl: v })
              }}
              onBlur={() => {
                setTouched((prev) => ({ ...prev, productUrl: true }))
                validateSingleField('productUrl')
              }}
            />
          </div>

          <div className="sponsor-field">
            <div className="sponsor-label-row">
              <label htmlFor={descInputId}>Description <span className="req" aria-hidden="true">*</span></label>
              <span className="sponsor-hint">{description.length}/200</span>
            </div>
            <textarea
              ref={descRef}
              id={descInputId}
              name="description"
              readOnly={busy}
              required
              rows={2}
              maxLength={200}
              enterKeyHint="next"
              placeholder="What does your product do?"
              aria-invalid={Boolean(touched.description && fieldErrors.description)}
              aria-describedby={submitError ? errorId : undefined}
              value={description}
              onChange={(e) => {
                const v = e.target.value
                setDescription(v)
                if (fieldErrors.description) validateSingleField('description', { description: v })
              }}
              onBlur={() => {
                setTouched((prev) => ({ ...prev, description: true }))
                validateSingleField('description')
              }}
            />
          </div>

          <div className="sponsor-field">
            <div className="sponsor-label-row">
              <label htmlFor={emailInputId}>Email <span className="req" aria-hidden="true">*</span></label>
              <span className="sponsor-hint">Where we reach you</span>
            </div>
            <input
              ref={emailRef}
              id={emailInputId}
              name="email"
              readOnly={busy}
              type="email"
              required
              autoComplete="email"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              enterKeyHint="done"
              placeholder="you@example.com"
              aria-invalid={Boolean(touched.email && fieldErrors.email)}
              aria-describedby={submitError ? errorId : undefined}
              value={email}
              onChange={(e) => {
                const v = e.target.value
                setEmail(v)
                if (fieldErrors.email) validateSingleField('email', { email: v })
              }}
              onBlur={() => {
                setTouched((prev) => ({ ...prev, email: true }))
                validateSingleField('email')
              }}
            />
          </div>

        </form>
        <div className="sponsor-form-footer" aria-live="polite">
          <div id={errorId} role="alert" className="sponsor-form-error">{submitError}</div>
          <button type="submit" form={formId} disabled={busy} className="sponsor-submit-btn">
            {busy ? (
              <>
                <Loader2 size={16} className="sponsor-spin" aria-hidden="true" />
                <span>
                  {loadingStep === 'redirecting' ? 'Redirecting to payment…' : 'Preparing checkout…'}
                </span>
              </>
            ) : (
              <>
                <span>Continue to payment ({priceLabel})</span>
                <ArrowRight size={15} strokeWidth={2} aria-hidden="true" />
              </>
            )}
          </button>
        </div>
      </div>
    </dialog>
  )
}
