import { useEffect, useId, useRef, useState } from 'react'
import { ArrowRight, Check, CheckCircle2, ImagePlus, Loader2, Upload, X } from 'lucide-react'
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
  const [loadingStep, setLoadingStep] = useState(null) // 'uploading' | 'checkout' | null

  const busy = loadingStep !== null
  const priceLabel = formatSponsorPrice(priceCents, currency)

  useDialogModal(dialogRef, { isOpen, onClose, disabled: busy })

  // Clean up local object URL previews on change or unmount
  useEffect(() => {
    return () => {
      if (logoPreviewUrl) URL.revokeObjectURL(logoPreviewUrl)
    }
  }, [logoPreviewUrl])

  function validateLogoSelection(file) {
    if (!file) return 'Please upload your product logo.'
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
      setFieldErrors((prev) => ({ ...prev, logo: err }))
      setSubmitError(err)
      return
    }

    if (logoPreviewUrl) URL.revokeObjectURL(logoPreviewUrl)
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

      if (nextErrors.brandName) brandRef.current?.focus()
      else if (nextErrors.productUrl) urlRef.current?.focus()
      else if (nextErrors.description) descRef.current?.focus()
      else if (nextErrors.email) emailRef.current?.focus()

      setSubmitError(Object.values(nextErrors)[0])
      return
    }

    try {
      let logoMeta = uploadedLogo
      if (!logoMeta && logoFile) {
        setLoadingStep('uploading')
        const upRes = await fetch(getApiUrl('/api/sponsor/upload'), {
          method: 'POST',
          headers: {
            'Content-Type': logoFile.type || 'application/octet-stream',
            'X-Logo-Type': logoFile.type || '',
          },
          body: logoFile,
        })
        const upData = await upRes.json().catch(() => ({}))
        if (!upRes.ok) {
          const uploadErr = upData.error || 'Logo upload failed. Check your R2 storage setup.'
          setFieldErrors((prev) => ({ ...prev, logo: uploadErr }))
          throw new Error(uploadErr)
        }
        logoMeta = { logoUrl: upData.logoUrl, logoKey: upData.logoKey }
        setUploadedLogo(logoMeta)
      }

      setLoadingStep('checkout')
      const res = await fetch(getApiUrl('/api/sponsor/checkout'), {
        method: 'POST',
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
      if (!res.ok) {
        throw new Error(data.error || 'Failed to create Dodo Payments checkout session.')
      }

      if (!data.checkoutUrl) {
        throw new Error('No checkout URL returned from the payment server.')
      }

      window.location.href = data.checkoutUrl
    } catch (err) {
      setSubmitError(err?.message || 'Something went wrong. Please try again.')
      setLoadingStep(null)
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="sponsor-dialog"
      closedby="any"
      aria-labelledby={titleId}
    >
      <div className="sponsor-modal-card">
        <div className="sponsor-modal-head">
          <div>
            <h1 id={titleId} className="sponsor-modal-title">
              <span>Become a Sponsor</span>
              <span className="sponsor-modal-price">({priceLabel})</span>
              <img src="/logo.png" alt="" width="28" height="28" className="sponsor-modal-mascot" />
            </h1>
            <p className="sponsor-modal-sub">
              Tell us about your brand and pay on the next page. Get featured in our Sponsor section soon.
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

        <form id={formId} method="post" onSubmit={handleSubmit} noValidate className="sponsor-form">
          <div
            role="status"
            aria-live="polite"
            id={errorId}
            className={'sponsor-form-error' + (submitError ? ' is-visible' : '')}
          >
            {submitError || ''}
          </div>

          <div className="sponsor-field">
            <div className="sponsor-label-row">
              <label htmlFor={logoInputId}>Logo <span className="req" aria-hidden="true">*</span></label>
              <span className="sponsor-hint">PNG, JPG, WebP, SVG · max 2 MB</span>
            </div>

            <label
              htmlFor={logoInputId}
              className={
                'sponsor-dropzone' +
                (isDragging ? ' is-dragging' : '') +
                (loadingStep === 'uploading' ? ' is-uploading' : '') +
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
                {loadingStep === 'uploading' && (
                  <span className="sponsor-logo-spinner" aria-hidden="true">
                    <Loader2 size={16} strokeWidth={2.2} className="sponsor-spin" />
                  </span>
                )}
              </span>
              <span className="sponsor-drop-copy">
                <strong>{logoFile ? logoFile.name : 'Upload brand logo'}</strong>
                <span>
                  {loadingStep === 'uploading' ? (
                    <>
                      <Loader2 size={11} className="sponsor-spin" aria-hidden="true" />
                      Uploading logo to storage...
                    </>
                  ) : uploadedLogo ? (
                    <>
                      <CheckCircle2 size={11} className="sponsor-icon-ok" aria-hidden="true" />
                      Logo uploaded · ready for checkout
                    </>
                  ) : logoFile ? (
                    <>
                      <Check size={11} className="sponsor-icon-ready" aria-hidden="true" />
                      {formatFileSize(logoFile.size)} · Ready to upload
                    </>
                  ) : (
                    <>
                      <Upload size={11} aria-hidden="true" />
                      Square icon · max 2 MB
                    </>
                  )}
                </span>
              </span>
              {loadingStep === 'uploading' ? (
                <span className="sponsor-drop-pill sponsor-drop-pill--loading">
                  <Loader2 size={11} className="sponsor-spin" aria-hidden="true" />
                  Uploading
                </span>
              ) : uploadedLogo ? (
                <span className="sponsor-drop-pill sponsor-drop-pill--done">
                  <Check size={11} strokeWidth={2.4} aria-hidden="true" />
                  Saved
                </span>
              ) : logoFile ? (
                <span className="sponsor-drop-pill">Change</span>
              ) : null}
            </label>

            <input
              id={logoInputId}
              name="logo"
              type="file"
              disabled={busy}
              accept="image/png,image/jpeg,image/webp,image/svg+xml"
              className="visually-hidden"
              onChange={(e) => {
                const file = e.target.files?.[0]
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
              autoFocus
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
              <span className="sponsor-hint">{description.length}/200 characters</span>
            </div>
            <textarea
              ref={descRef}
              id={descInputId}
              name="description"
              required
              rows={3}
              maxLength={200}
              enterKeyHint="next"
              placeholder="Short description highlighting what your product does."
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

          <button type="submit" disabled={busy} className="sponsor-submit-btn">
            {busy ? (
              <>
                <Loader2 size={16} className="sponsor-spin" aria-hidden="true" />
                <span>
                  {loadingStep === 'uploading'
                    ? 'Uploading logo to R2...'
                    : 'Opening Dodo Payments...'}
                </span>
              </>
            ) : (
              <>
                <span>Continue to payment ({priceLabel})</span>
                <ArrowRight size={15} strokeWidth={2} aria-hidden="true" />
              </>
            )}
          </button>
        </form>
      </div>
    </dialog>
  )
}
