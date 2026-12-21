import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { Menu, X } from 'lucide-react'

export const REPO_URL = 'https://github.com/neutron420/ClipDesk'
export const DOWNLOAD_URL = REPO_URL + '/releases/latest'
export const STORE_URL = 'https://apps.microsoft.com/detail/9NJRKGSLG9LQ'
export const BMC_URL = 'https://www.buymeacoffee.com/RiteshSingh'

const BMC_CUP_PATH = 'm20.216 6.415l-.132-.666c-.119-.598-.388-1.163-1.001-1.379c-.197-.069-.42-.098-.57-.241c-.152-.143-.196-.366-.231-.572c-.065-.378-.125-.756-.192-1.133c-.057-.325-.102-.69-.25-.987c-.195-.4-.597-.634-.996-.788a6 6 0 0 0-.626-.194c-1-.263-2.05-.36-3.077-.416a26 26 0 0 0-3.7.062c-.915.083-1.88.184-2.75.5c-.318.116-.646.256-.888.501c-.297.302-.393.77-.177 1.146c.154.267.415.456.692.58c.36.162.737.284 1.123.366c1.075.238 2.189.331 3.287.37q1.829.074 3.65-.118q.449-.05.896-.119c.352-.054.578-.513.474-.834c-.124-.383-.457-.531-.834-.473c-.466.074-.96.108-1.382.146q-1.767.12-3.536.006a22 22 0 0 1-1.157-.107c-.086-.01-.18-.025-.258-.036q-.364-.055-.724-.13c-.111-.027-.111-.185 0-.212h.005q.416-.09.838-.147h.002c.131-.009.263-.032.394-.048a25 25 0 0 1 3.426-.12q1.011.029 2.017.144l.228.031q.4.06.798.145c.392.085.895.113 1.07.542c.055.137.08.288.111.431l.319 1.484a.237.237 0 0 1-.199.284h-.003l-.112.015a37 37 0 0 1-4.743.295a37 37 0 0 1-4.699-.304c-.14-.017-.293-.042-.417-.06c-.326-.048-.649-.108-.973-.161c-.393-.065-.768-.032-1.123.161c-.29.16-.527.404-.675.701c-.154.316-.199.66-.267 1c-.069.34-.176.707-.135 1.056c.087.753.613 1.365 1.37 1.502a39.7 39.7 0 0 0 11.343.376a.483.483 0 0 1 .535.53l-.071.697l-1.018 9.907c-.041.41-.047.832-.125 1.237c-.122.637-.553 1.028-1.182 1.171q-.868.197-1.756.205c-.656.004-1.31-.025-1.966-.022c-.699.004-1.556-.06-2.095-.58c-.475-.458-.54-1.174-.605-1.793l-.731-7.013l-.322-3.094c-.037-.351-.286-.695-.678-.678c-.336.015-.718.3-.678.679l.228 2.185l.949 9.112c.147 1.344 1.174 2.068 2.446 2.272c.742.12 1.503.144 2.257.156c.966.016 1.936.007 2.9-.033c1.332-.057 2.378-.973 2.585-2.296l1.019-9.923l.081-.796a1.48 1.48 0 0 0-1.32-1.634m-3.324 3.755H7.108a37 37 0 0 0-.012-.224q.01-.137.03-.274c.038-.27.126-.492.34-.582c.159-.068.347-.071.517-.042q.499.083.996.175c1.486.273 2.98.411 4.482.414q2.302.005 4.602-.295c.18-.022.36-.051.538-.088l.053.303q.007.135-.008.27z'

export function BuyMeACoffeeIcon({ size = 16, framed = true }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24">
      {framed && <rect width="24" height="24" rx="6" fill="#FFDD00" />}
      <path
        fill="#000000"
        transform={framed ? 'translate(3.4 3.4) scale(0.717)' : undefined}
        d={BMC_CUP_PATH}
      />
    </svg>
  )
}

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
          <a className="nav-bmc" href={BMC_URL} target="_blank" rel="noopener noreferrer" aria-label="Buy me a coffee" title="Buy me a coffee">
            <BuyMeACoffeeIcon size={16} framed={false} />
            <span>Buy me a coffee</span>
          </a>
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
      <div
        className={'mobile-nav-drawer' + (hero ? ' mobile-nav-drawer--hero' : '') + (menuOpen ? ' is-open' : '')}
        aria-hidden={!menuOpen}
        inert={!menuOpen}
      >
        <nav aria-label="Mobile menu">
          <Link href="/#tour" onClick={onCloseMenu}>Features</Link>
          <Link href="/#pricing" onClick={onCloseMenu}>Pricing</Link>
          <Link href="/changelog/" onClick={onCloseMenu}>Changelog</Link>
          <Link href="/#faq" onClick={onCloseMenu}>FAQs</Link>
          <a href={REPO_URL} target="_blank" rel="noopener noreferrer" onClick={onCloseMenu}>GitHub</a>
          <a className="mobile-drawer-bmc" href={BMC_URL} target="_blank" rel="noopener noreferrer" onClick={onCloseMenu}>
            <BuyMeACoffeeIcon size={18} />
            <span>Buy me a coffee</span>
          </a>
        </nav>
      </div>
    </>
  )
}

export function SiteNav({ hero = false }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const navRef = useRef(null)
  useEffect(() => {
    if (!menuOpen) return
    const onKey = (e) => { if (e.key === 'Escape') setMenuOpen(false) }
    const onPointerDown = (e) => {
      if (navRef.current && !navRef.current.contains(e.target)) setMenuOpen(false)
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('pointerdown', onPointerDown)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('pointerdown', onPointerDown)
    }
  }, [menuOpen])
  return hero ? (
    <div ref={navRef} className="site-nav site-nav--hero">
      <NavBar hero menuOpen={menuOpen} onToggleMenu={() => setMenuOpen((o) => !o)} onCloseMenu={() => setMenuOpen(false)} />
    </div>
  ) : (
    <header ref={navRef} className="site-nav">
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
                <li><Link href="/#sponsor">Sponsors</Link></li>
                <li><a href={DOWNLOAD_URL}>Download</a></li>
                <li><Link href="/changelog/">What’s new</Link></li>
              </ul>
            </nav>

            <nav aria-labelledby="footer-workspace">
              <p id="footer-workspace" className="footer-heading">Workspace</p>
              <ul>
                <li><Link href="/claude-code-notifications/">AI agents</Link></li>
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
                <li>
                  <a className="footer-bmc-link" href={BMC_URL} target="_blank" rel="noopener noreferrer">
                    <BuyMeACoffeeIcon size={15} />
                    <span>Buy me a coffee</span>
                  </a>
                </li>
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
          <div className="footer-badges">
            <a className="footer-badge footer-badge--bmc" href={BMC_URL} target="_blank" rel="noopener noreferrer">
              <BuyMeACoffeeIcon size={20} framed={false} />
              <span>
                <small>Support</small>
                <strong>Buy me a coffee</strong>
              </span>
            </a>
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
          </div>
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
