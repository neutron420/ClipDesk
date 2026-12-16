import Link from 'next/link'
import { useEffect, useState } from 'react'
import { Menu, X } from 'lucide-react'

export const REPO_URL = 'https://github.com/neutron420/ClipDesk'
export const DOWNLOAD_URL = REPO_URL + '/releases/latest'
export const STORE_URL = 'https://apps.microsoft.com/detail/9NJRKGSLG9LQ'

export function WindowsIcon({ size = 13 }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 13 13" fill="currentColor">
      <path d="M.5.5H6V6H.5zm6.5 0h5.5V6H7zM.5 7H6v5.5H.5zM7 7h5.5v5.5H7z" />
    </svg>
  )
}

export function GithubIcon({ size = 14 }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
      <path d="M12 .5a11.8 11.8 0 0 0-3.73 23c.59.11.81-.26.81-.57v-2.21c-3.3.72-4-1.4-4-1.4-.54-1.37-1.31-1.74-1.31-1.74-1.07-.73.08-.72.08-.72 1.19.08 1.82 1.22 1.82 1.22 1.05 1.81 2.76 1.29 3.44.99.11-.76.41-1.29.75-1.59-2.63-.3-5.39-1.31-5.39-5.85 0-1.3.46-2.35 1.22-3.18-.12-.3-.53-1.51.12-3.14 0 0 1-.32 3.25 1.21a11.4 11.4 0 0 1 5.93 0c2.26-1.53 3.25-1.21 3.25-1.21.65 1.63.24 2.84.12 3.14a4.6 4.6 0 0 1 1.22 3.18c0 4.55-2.77 5.54-5.41 5.84.43.37.81 1.09.81 2.2v3.26c0 .32.21.69.82.57A11.8 11.8 0 0 0 12 .5Z" />
    </svg>
  )
}

export function NavBar({ hero = false, menuOpen, onToggleMenu, onCloseMenu }) {
  return (
    <>
      <nav aria-label="Primary" className="site-nav-inner">
        <Link className="site-brand" href="/" aria-label="Clipdesk home" onClick={onCloseMenu}>
          <img src="/logo.png" alt="" width="30" height="30" />
          <span>Clipdesk</span>
        </Link>
        <ul className="desktop-nav-links">
          <li><Link href="/#tour">Features</Link></li>
          <li><Link href="/#pricing">Pricing</Link></li>
          <li><Link href="/changelog/">Changelog</Link></li>
          <li><a href={REPO_URL} target="_blank" rel="noopener noreferrer">GitHub</a></li>
        </ul>
        <div className="nav-actions">
          <a className="nav-download" href={DOWNLOAD_URL}>
            <WindowsIcon size={12} />
            <span>Download</span>
          </a>
          <button
            type="button"
            className="mobile-menu-toggle"
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={menuOpen}
            onClick={onToggleMenu}
          >
            {menuOpen ? <X size={18} strokeWidth={2} aria-hidden="true" /> : <Menu size={18} strokeWidth={2} aria-hidden="true" />}
          </button>
        </div>
      </nav>
      {menuOpen && (
        <div className={'mobile-nav-drawer' + (hero ? ' mobile-nav-drawer--hero' : '')}>
          <nav aria-label="Mobile menu">
            <Link href="/#tour" onClick={onCloseMenu}>Features</Link>
            <Link href="/#pricing" onClick={onCloseMenu}>Pricing</Link>
            <Link href="/changelog/" onClick={onCloseMenu}>Changelog</Link>
            <Link href="/#faq" onClick={onCloseMenu}>FAQs</Link>
            <a href={REPO_URL} target="_blank" rel="noopener noreferrer" onClick={onCloseMenu}>GitHub</a>
          </nav>
        </div>
      )}
    </>
  )
}

export function SiteNav({ hero = false }) {
  const [menuOpen, setMenuOpen] = useState(false)
  useEffect(() => {
    if (!menuOpen) return
    const onKey = (e) => { if (e.key === 'Escape') setMenuOpen(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [menuOpen])
  return hero ? (
    <div className="site-nav site-nav--hero">
      <NavBar hero menuOpen={menuOpen} onToggleMenu={() => setMenuOpen((o) => !o)} onCloseMenu={() => setMenuOpen(false)} />
    </div>
  ) : (
    <header className="site-nav">
      <NavBar menuOpen={menuOpen} onToggleMenu={() => setMenuOpen((o) => !o)} onCloseMenu={() => setMenuOpen(false)} />
    </header>
  )
}

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="section-shell">
        <div className="footer-top">
          <div className="footer-brand">
            <Link href="/" aria-label="Clipdesk home">
              <img src="/logo.png" alt="Clipdesk logo" width="32" height="32" loading="lazy" />
              <span>Clipdesk</span>
            </Link>
            <p>Tasks, focus timers, notes, files, notifications, and AI coding agents at the top of your Windows screen.</p>
          </div>

          <div className="footer-columns">
            <nav aria-labelledby="footer-product">
              <p id="footer-product" className="footer-heading">Product</p>
              <ul>
                <li><Link href="/#tour">Features</Link></li>
                <li><Link href="/#features">Under the hood</Link></li>
                <li><Link href="/#pricing">Pricing</Link></li>
                <li><a href={DOWNLOAD_URL}>Download</a></li>
                <li><Link href="/changelog/">What’s new</Link></li>
              </ul>
            </nav>

            <nav aria-labelledby="footer-workspace">
              <p id="footer-workspace" className="footer-heading">Workspace</p>
              <ul>
                <li><Link href="/#tour">AI agents</Link></li>
                <li><Link href="/#tour">Keep Awake</Link></li>
                <li><Link href="/#tour">File shelf</Link></li>
                <li><Link href="/#tour">Bookmarks</Link></li>
              </ul>
            </nav>

            <nav aria-labelledby="footer-support">
              <p id="footer-support" className="footer-heading">Support</p>
              <ul>
                <li><Link href="/#faq">FAQs</Link></li>
                <li><a href={REPO_URL + '/blob/main/doc/ReleaseGuide.md'} target="_blank" rel="noopener noreferrer">Release guide</a></li>
                <li><a href={REPO_URL + '/releases'} target="_blank" rel="noopener noreferrer">All releases</a></li>
                <li><a href={REPO_URL + '/issues'} target="_blank" rel="noopener noreferrer">Report a bug</a></li>
              </ul>
            </nav>

            <nav aria-labelledby="footer-opensource">
              <p id="footer-opensource" className="footer-heading">Open source</p>
              <ul>
                <li><a href={REPO_URL} target="_blank" rel="noopener noreferrer">GitHub</a></li>
                <li><a href={REPO_URL + '/blob/main/PRIVACY.md'} target="_blank" rel="noopener noreferrer">Privacy</a></li>
                <li><a href={REPO_URL + '/blob/main/LICENSE'} target="_blank" rel="noopener noreferrer">MIT License</a></li>
                <li><a href="https://github.com/sponsors/neutron420" target="_blank" rel="noopener noreferrer">Sponsor</a></li>
              </ul>
            </nav>
          </div>
        </div>

        <nav className="footer-featured" aria-labelledby="footer-built-with">
          <p id="footer-built-with" className="footer-heading">Built for Windows</p>
          <ul>
            <li><span>Windows 10 &amp; 11</span></li>
            <li><span>Electron &amp; Next.js</span></li>
            <li><span>C# / WinRT Native</span></li>
            <li><span>MIT Open Source</span></li>
          </ul>
          <a className="footer-badge" href={STORE_URL} target="_blank" rel="noopener noreferrer">
            <svg aria-hidden="true" width="22" height="22" viewBox="0 0 21 21">
              <rect x="1" y="1" width="9" height="9" rx="1" fill="#f25022" />
              <rect x="11" y="1" width="9" height="9" rx="1" fill="#7fba00" />
              <rect x="1" y="11" width="9" height="9" rx="1" fill="#00a4ef" />
              <rect x="11" y="11" width="9" height="9" rx="1" fill="#ffb900" />
            </svg>
            <span>
              <small>Available on</small>
              <strong>Microsoft Store</strong>
            </span>
          </a>
        </nav>

        <div className="footer-bottom">
          <div className="footer-fine">
            <p>© 2026 Clipdesk. Made by <a href="https://github.com/neutron420" target="_blank" rel="noopener noreferrer">Ritesh Kumar Singh</a>.</p>
            <nav aria-label="Legal and project links" className="footer-legal">
              <a href={REPO_URL + '/blob/main/PRIVACY.md'} target="_blank" rel="noopener noreferrer">Privacy</a>
              <a href={REPO_URL + '/blob/main/LICENSE'} target="_blank" rel="noopener noreferrer">License</a>
              <Link href="/changelog/">Changelog</Link>
              <a href={REPO_URL + '/issues'} target="_blank" rel="noopener noreferrer">Contact</a>
            </nav>
          </div>

          <div className="footer-meta">
            <nav aria-label="Social links" className="footer-social">
              <a aria-label="Instagram" href="https://instagram.com" target="_blank" rel="noopener noreferrer">
                <svg aria-hidden="true" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                  <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
                  <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                  <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
                </svg>
              </a>
              <a aria-label="X (Twitter)" href="https://x.com" target="_blank" rel="noopener noreferrer">
                <svg aria-hidden="true" viewBox="0 0 24 24" width="14" height="14" fill="currentColor">
                  <path d="M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.64 7.584H.47l8.6-9.835L0 1.154h7.594l5.243 6.932 6.064-6.933ZM17.61 20.644h2.039L6.486 3.24H4.298L17.61 20.644Z" />
                </svg>
              </a>
            </nav>
            <span className="footer-lang" aria-label="Platform: Windows 10 and 11">
              <WindowsIcon size={12} />
              <span>Windows 10 &amp; 11</span>
            </span>
          </div>
        </div>

        <div className="footer-wordmark" aria-hidden="true" data-name="Clipdesk" />
      </div>
    </footer>
  )
}
