import React, { useState } from 'react'
import { BellRing } from 'lucide-react'
import {
  siAnthropic,
  siBluesky,
  siBrave,
  siClaude,
  siDiscord,
  siDuckduckgo,
  siEpicgames,
  siFacebook,
  siFirefox,
  siGithub,
  siInstagram,
  siLine,
  siLinear,
  siMastodon,
  siMedium,
  siMessenger,
  siNotion,
  siNvidia,
  siOpera,
  siPatreon,
  siPinterest,
  siQuora,
  siReddit,
  siSignal,
  siSnapchat,
  siSpotify,
  siSteam,
  siSubstack,
  siTelegram,
  siThreads,
  siTiktok,
  siTumblr,
  siTwitch,
  siViber,
  siVivaldi,
  siVk,
  siWechat,
  siWhatsapp,
  siX,
  siYoutube,
  siZoom,
  type SimpleIcon,
} from 'simple-icons'

export interface AppBrandIconProps {
  sourceAppId: string
  sourceName: string
  sourceIcon?: string
  size?: number
  tone?: 'dark' | 'light'
  className?: string
}

type BrandTier = 'social' | 'app'
type IconTone = 'dark' | 'light'

interface BrandDefinition {
  key: string
  tier: BrandTier
  match: (id: string, name: string) => boolean
  render: (size: number, tone: IconTone) => React.ReactNode
}

const hasWord = (text: string, word: string) => new RegExp(`(^|[^a-z0-9])${word}([^a-z0-9]|$)`).test(text)

const SimplePath: React.FC<{ icon: SimpleIcon; fill: string; size: number }> = ({
  icon,
  fill,
  size,
}) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill={fill} className="shrink-0" aria-hidden>
    <path d={icon.path} />
  </svg>
)

const makeSimpleBrand = (
  key: string,
  tier: BrandTier,
  icon: SimpleIcon,
  match: (id: string, name: string) => boolean,
  options?: { color?: string; monochromeDark?: boolean },
): BrandDefinition => ({
  key,
  tier,
  match,
  render: (size, tone) => {
    const fill = options?.monochromeDark
      ? tone === 'light'
        ? '#141715'
        : '#FFFFFF'
      : (options?.color ?? `#${icon.hex}`)
    return <SimplePath icon={icon} fill={fill} size={size} />
  },
})

const BRANDS: BrandDefinition[] = [
  // Primary social, community & messaging channels (transparent full-color official logos, zero boxes)
  makeSimpleBrand('whatsapp', 'social', siWhatsapp, (id, name) => id.includes('whatsapp') || name.includes('whatsapp'), {
    color: '#25D366',
  }),
  makeSimpleBrand('discord', 'social', siDiscord, (id, name) => id.includes('discord') || name.includes('discord'), {
    color: '#5865F2',
  }),
  makeSimpleBrand(
    'x',
    'social',
    siX,
    (id, name) =>
      id.includes('twitter') ||
      name.includes('twitter') ||
      id.includes('tweetdeck') ||
      id.includes('x.com') ||
      name === 'x' ||
      name.startsWith('x ·') ||
      name.includes('(x)'),
    { monochromeDark: true },
  ),
  makeSimpleBrand('telegram', 'social', siTelegram, (id, name) => id.includes('telegram') || name.includes('telegram'), {
    color: '#26A5E4',
  }),
  {
    key: 'instagram',
    tier: 'social',
    match: (id, name) => id.includes('instagram') || name.includes('instagram'),
    render: (size) => (
      <svg viewBox="0 0 24 24" width={size} height={size} className="shrink-0" aria-hidden>
        <defs>
          <linearGradient id="cd-ig-grad" x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#F58529" />
            <stop offset="52%" stopColor="#DD2A7B" />
            <stop offset="100%" stopColor="#8134AF" />
          </linearGradient>
        </defs>
        <path d={siInstagram.path} fill="url(#cd-ig-grad)" />
      </svg>
    ),
  },
  {
    key: 'messenger',
    tier: 'social',
    match: (id, name) => id.includes('messenger') || name.includes('messenger'),
    render: (size) => (
      <svg viewBox="0 0 24 24" width={size} height={size} className="shrink-0" aria-hidden>
        <defs>
          <linearGradient id="cd-msgr-grad" x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#0099FF" />
            <stop offset="60%" stopColor="#A033FF" />
            <stop offset="100%" stopColor="#FF5280" />
          </linearGradient>
        </defs>
        <path d={siMessenger.path} fill="url(#cd-msgr-grad)" />
      </svg>
    ),
  },
  makeSimpleBrand('facebook', 'social', siFacebook, (id, name) => id.includes('facebook') || name.includes('facebook'), {
    color: '#0866FF',
  }),
  {
    key: 'snapchat',
    tier: 'social',
    match: (id, name) => id.includes('snapchat') || name.includes('snapchat'),
    render: (size) => (
      <svg viewBox="0 0 24 24" width={size} height={size} className="shrink-0" aria-hidden>
        <path d={siSnapchat.path} fill="#FFFFFF" stroke="#141715" strokeWidth="1.35" strokeLinejoin="round" />
      </svg>
    ),
  },
  {
    key: 'tiktok',
    tier: 'social',
    match: (id, name) => id.includes('tiktok') || name.includes('tiktok'),
    render: (size, tone) => (
      <svg viewBox="0 0 24 24" width={size} height={size} className="shrink-0" aria-hidden>
        <g transform="translate(-0.75,-0.55)">
          <path d={siTiktok.path} fill="#25F4EE" />
        </g>
        <g transform="translate(0.75,0.55)">
          <path d={siTiktok.path} fill="#FE2C55" />
        </g>
        <path d={siTiktok.path} fill={tone === 'light' ? '#141715' : '#FFFFFF'} />
      </svg>
    ),
  },
  makeSimpleBrand('youtube', 'social', siYoutube, (id, name) => id.includes('youtube') || name.includes('youtube'), {
    color: '#FF0000',
  }),
  makeSimpleBrand('reddit', 'social', siReddit, (id, name) => id.includes('reddit') || name.includes('reddit'), {
    color: '#FF4500',
  }),
  makeSimpleBrand('threads', 'social', siThreads, (id, name) => id.includes('threads') || name.includes('threads'), {
    monochromeDark: true,
  }),
  makeSimpleBrand('twitch', 'social', siTwitch, (id, name) => id.includes('twitch') || name.includes('twitch'), {
    color: '#9146FF',
  }),
  makeSimpleBrand('pinterest', 'social', siPinterest, (id, name) => id.includes('pinterest') || name.includes('pinterest'), {
    color: '#E60023',
  }),
  makeSimpleBrand('bluesky', 'social', siBluesky, (id, name) => id.includes('bluesky') || id.includes('bsky') || name.includes('bluesky'), {
    color: '#0285FF',
  }),
  makeSimpleBrand('mastodon', 'social', siMastodon, (id, name) => id.includes('mastodon') || name.includes('mastodon'), {
    color: '#6364FF',
  }),
  makeSimpleBrand('signal', 'social', siSignal, (id, name) => id.includes('signal') || name.includes('signal'), {
    color: '#3A76F0',
  }),
  makeSimpleBrand('wechat', 'social', siWechat, (id, name) => id.includes('wechat') || name.includes('wechat') || name.includes('weixin'), {
    color: '#07C160',
  }),
  makeSimpleBrand('line', 'social', siLine, (id, name) => hasWord(id, 'line') || name === 'line' || name.includes('line '), {
    color: '#00C300',
  }),
  makeSimpleBrand('viber', 'social', siViber, (id, name) => id.includes('viber') || name.includes('viber'), {
    color: '#7360F2',
  }),
  makeSimpleBrand('vk', 'social', siVk, (id, name) => id.includes('vk.com') || name === 'vk' || id.includes('vkontakte'), {
    color: '#0077FF',
  }),
  makeSimpleBrand('tumblr', 'social', siTumblr, (id, name) => id.includes('tumblr') || name.includes('tumblr'), {
    color: '#35465C',
  }),
  makeSimpleBrand('quora', 'social', siQuora, (id, name) => id.includes('quora') || name.includes('quora'), {
    color: '#B92B27',
  }),
  makeSimpleBrand('medium', 'social', siMedium, (id, name) => id.includes('medium') || name.includes('medium'), {
    monochromeDark: true,
  }),
  makeSimpleBrand('substack', 'social', siSubstack, (id, name) => id.includes('substack') || name.includes('substack'), {
    color: '#FF6719',
  }),
  makeSimpleBrand('patreon', 'social', siPatreon, (id, name) => id.includes('patreon') || name.includes('patreon'), {
    monochromeDark: true,
  }),
  {
    key: 'linkedin',
    tier: 'social',
    match: (id, name) => id.includes('linkedin') || name.includes('linkedin'),
    render: (size) => (
      <svg viewBox="0 0 24 24" width={size} height={size} fill="#0A66C2" className="shrink-0" aria-hidden>
        <path d="M6.94 8.5H3.56V19.5H6.94V8.5ZM5.25 3.5A1.96 1.96 0 1 0 5.25 7.42 1.96 1.96 0 0 0 5.25 3.5ZM20.44 13.02C20.44 9.88 18.76 8.22 16.16 8.22C14.37 8.22 13.48 9.21 13.02 9.93V8.5H9.65C9.7 9.48 9.65 19.5 9.65 19.5H13.02V13.36C13.02 13.02 13.05 12.69 13.15 12.45C13.42 11.78 14.03 11.09 15.07 11.09C16.41 11.09 17.06 12.11 17.06 13.6V19.5H20.44V13.02Z" />
      </svg>
    ),
  },
  {
    key: 'slack',
    tier: 'social',
    match: (id, name) => id.includes('slack') || name.includes('slack'),
    render: (size) => (
      <svg viewBox="0 0 24 24" width={size} height={size} className="shrink-0" aria-hidden>
        <path d="M6 14.4a1.8 1.8 0 1 1-1.8-1.8H6v1.8Zm.9 0a1.8 1.8 0 1 1 3.6 0v4.6a1.8 1.8 0 1 1-3.6 0v-4.6Z" fill="#E01E5A" />
        <path d="M9.6 6a1.8 1.8 0 1 1 1.8-1.8V6H9.6Zm0 .9a1.8 1.8 0 1 1 0 3.6H5a1.8 1.8 0 1 1 0-3.6h4.6Z" fill="#36C5F0" />
        <path d="M18 9.6a1.8 1.8 0 1 1 1.8 1.8H18V9.6Zm-.9 0a1.8 1.8 0 1 1-3.6 0V5a1.8 1.8 0 1 1 3.6 0v4.6Z" fill="#2EB67D" />
        <path d="M14.4 18a1.8 1.8 0 1 1-1.8 1.8V18h1.8Zm0-.9a1.8 1.8 0 1 1 0-3.6H19a1.8 1.8 0 1 1 0 3.6h-4.6Z" fill="#ECB22E" />
      </svg>
    ),
  },
  {
    key: 'teams',
    tier: 'social',
    match: (id, name) => id.includes('teams') || name.includes('teams'),
    render: (size) => (
      <svg viewBox="0 0 24 24" width={size} height={size} className="shrink-0" aria-hidden>
        <circle cx="16.5" cy="6.8" r="2.3" fill="#5059C9" />
        <rect x="4" y="6.2" width="10.2" height="11.2" rx="2.2" fill="#5059C9" />
        <path d="M6.8 9.3h4.6v1.35H9.8v4.35H8.4v-4.35H6.8V9.3Z" fill="#FFFFFF" />
        <path d="M15.4 10.4h3.3a1.6 1.6 0 0 1 1.6 1.6v3.3a2.6 2.6 0 0 1-2.6 2.6h-2.3v-7.5Z" fill="#7B83EB" />
      </svg>
    ),
  },
  {
    key: 'gmail',
    tier: 'social',
    match: (id, name) => id.includes('gmail') || name.includes('gmail') || id.includes('mail.google'),
    render: (size) => (
      <svg viewBox="0 0 24 24" width={size} height={size} className="shrink-0" aria-hidden>
        <path d="M20 18.5h-2.2V9.25L12 13.95 6.2 9.25v9.25H4V5.5h1.3L12 10.8 18.7 5.5H20v13Z" fill="#EA4335" />
        <path d="M4 5.5h1.3L12 10.8v3.15L4 7.75v-2.25Z" fill="#4285F4" />
        <path d="M20 5.5h-1.3L12 10.8v3.15l8-6.2V5.5Z" fill="#FBBC04" />
        <path d="M17.8 9.25v9.25H20V7.75l-2.2 1.5Z" fill="#34A853" />
      </svg>
    ),
  },
  makeSimpleBrand('spotify', 'social', siSpotify, (id, name) => id.includes('spotify') || name.includes('spotify'), {
    color: '#1DB954',
  }),

  // Desktop / browser / developer fallback brands (used when native Windows shell icon isn't present)
  {
    key: 'chrome',
    tier: 'app',
    match: (id, name) => id.includes('chrome') || name.includes('chrome'),
    render: (size) => (
      <svg viewBox="0 0 24 24" width={size} height={size} className="shrink-0" aria-hidden>
        <circle cx="12" cy="12" r="10.2" fill="#FBBC05" />
        <path d="M12 1.8a10.2 10.2 0 0 1 9.2 5.7H12a4.5 4.5 0 0 0-4 2.25L3.8 5.3A10.2 10.2 0 0 1 12 1.8Z" fill="#EA4335" />
        <path d="M3.8 5.3 8 9.75a4.5 4.5 0 0 0 4 6.75l-4.3 4.8A10.2 10.2 0 0 1 3.8 5.3Z" fill="#34A853" />
        <circle cx="12" cy="12" r="4.6" fill="#FFFFFF" />
        <circle cx="12" cy="12" r="3.5" fill="#4285F4" />
      </svg>
    ),
  },
  {
    key: 'edge',
    tier: 'app',
    match: (id, name) => id.includes('msedge') || id.includes('microsoftedge') || hasWord(id, 'edge') || hasWord(name, 'edge'),
    render: (size) => (
      <svg viewBox="0 0 24 24" width={size} height={size} className="shrink-0" aria-hidden>
        <path
          d="M21 12.8c0-5-4-9-9-9-4.4 0-8.1 3.1-8.9 7.3 1.6-2.4 4.8-3.2 7.7-2.2 1.8.7 3 2.4 3 4.3 0 1-.8 1.7-1.7 1.7-3.1 0-5.5 2.2-6 5 1.7 1.1 3.8 1.7 6.1 1.7 4.9 0 8.8-3.9 8.8-8.8Z"
          fill="#0078D4"
        />
      </svg>
    ),
  },
  makeSimpleBrand('firefox', 'app', siFirefox, (id, name) => id.includes('firefox') || name.includes('firefox'), {
    color: '#FF7139',
  }),
  makeSimpleBrand('brave', 'app', siBrave, (id, name) => id.includes('brave') || name.includes('brave'), {
    color: '#FB542B',
  }),
  makeSimpleBrand('opera', 'app', siOpera, (id, name) => id.includes('opera') || name.includes('opera'), {
    color: '#FF1B2D',
  }),
  makeSimpleBrand('vivaldi', 'app', siVivaldi, (id, name) => id.includes('vivaldi') || name.includes('vivaldi'), {
    color: '#EF3939',
  }),
  makeSimpleBrand('duckduckgo', 'app', siDuckduckgo, (id, name) => id.includes('duckduckgo') || name.includes('duckduckgo'), {
    color: '#DE5833',
  }),
  {
    key: 'outlook',
    tier: 'app',
    match: (id, name) => id.includes('outlook') || name.includes('outlook') || id.includes('hxmail') || name === 'mail',
    render: (size) => (
      <svg viewBox="0 0 24 24" width={size} height={size} fill="none" className="shrink-0" aria-hidden>
        <rect x="2.5" y="4.5" width="19" height="15" rx="2.5" stroke="#0078D4" strokeWidth="2.1" />
        <path d="m3.5 6.2 8.5 6.2 8.5-6.2" stroke="#0078D4" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
  },
  {
    key: 'vscode',
    tier: 'app',
    match: (id, name) => id.includes('visualstudiocode') || id.includes('vscode') || name.includes('visual studio code'),
    render: (size) => (
      <svg viewBox="0 0 24 24" width={size} height={size} fill="#007ACC" className="shrink-0" aria-hidden>
        <path d="M17.3 3.2 9.6 10.4 5.2 6.9 3.5 8.1 7.6 12l-4.1 3.9 1.7 1.2L9.6 13.6l7.7 7.2 3.2-1.5V4.7l-3.2-1.5Zm.3 4v9.6l-5.5-4.8 5.5-4.8Z" />
      </svg>
    ),
  },
  makeSimpleBrand('github', 'app', siGithub, (id, name) => id.includes('github') || name.includes('github'), {
    monochromeDark: true,
  }),
  makeSimpleBrand('notion', 'app', siNotion, (id, name) => id.includes('notion') || name.includes('notion'), {
    monochromeDark: true,
  }),
  makeSimpleBrand('linear', 'app', siLinear, (id, name) => id.includes('linear') || name.includes('linear'), {
    color: '#5E6AD2',
  }),
  makeSimpleBrand('zoom', 'app', siZoom, (id, name) => id.includes('zoom') || name.includes('zoom'), {
    color: '#0B5CFF',
  }),
  makeSimpleBrand('steam', 'app', siSteam, (id, name) => id.includes('steam') || name.includes('steam'), {
    color: '#1B2838',
  }),
  makeSimpleBrand('epic', 'app', siEpicgames, (id, name) => id.includes('epicgames') || name.includes('epic games'), {
    monochromeDark: true,
  }),
  makeSimpleBrand('claude', 'app', siClaude, (id, name) => id.includes('claude') || name.includes('claude'), {
    color: '#D97757',
  }),
  makeSimpleBrand('anthropic', 'app', siAnthropic, (id, name) => id.includes('anthropic') || name.includes('anthropic'), {
    monochromeDark: true,
  }),
  {
    key: 'chatgpt',
    tier: 'app',
    match: (id, name) => id.includes('chatgpt') || id.includes('openai') || name.includes('chatgpt') || name.includes('codex') || id.includes('codex'),
    render: (size, tone) => (
      <img
        src="/agents/codex.png"
        alt=""
        width={size}
        height={size}
        draggable={false}
        style={{ width: size, height: size }}
        className={`shrink-0 object-contain ${tone === 'light' ? 'invert' : ''}`}
      />
    ),
  },
  {
    key: 'antigravity',
    tier: 'app',
    match: (id, name) => id.includes('antigravity') || name.includes('antigravity'),
    render: (size) => (
      <img
        src="/agents/antigravity.png"
        alt=""
        width={size}
        height={size}
        draggable={false}
        style={{ width: size, height: size }}
        className="shrink-0 object-contain"
      />
    ),
  },
  makeSimpleBrand('nvidia', 'app', siNvidia, (id, name) => id.includes('nvidia') || id.includes('nvapp') || name.includes('nvidia'), {
    color: '#76B900',
  }),
  {
    key: 'adobe',
    tier: 'app',
    match: (id, name) => id.includes('adobe') || id.includes('acrobat') || name.includes('adobe') || name.includes('acrobat'),
    render: (size) => (
      <svg viewBox="0 0 24 24" width={size} height={size} fill="#FA0F00" className="shrink-0" aria-hidden>
        <path d="M14.4 4H21v16L14.4 4ZM9.6 4H3v16L9.6 4ZM12 9.9l4 10.1h-2.6l-1.2-3.2H9.2L12 9.9Z" />
      </svg>
    ),
  },
  {
    key: 'windows',
    tier: 'app',
    match: (id, name) =>
      id.includes('windows.defender') ||
      id.includes('windows.systemtoast') ||
      id.includes('microsoft.windows') ||
      name === 'windows' ||
      name.includes('windows security'),
    render: (size) => (
      <svg viewBox="0 0 24 24" width={size} height={size} fill="#0078D4" className="shrink-0" aria-hidden>
        <path d="M3 4.8 11.1 3.7v7.7H3V4.8Zm9.2-1.2L21 2.4v9h-8.8V3.6ZM3 12.6h8.1v7.7L3 19.2v-6.6Zm9.2 0H21v9l-8.8-1.2v-7.8Z" />
      </svg>
    ),
  },
]

const detectBrand = (sourceAppId: string, sourceName: string): BrandDefinition | null => {
  const id = (sourceAppId || '').toLowerCase()
  const name = (sourceName || '').toLowerCase()
  return BRANDS.find((b) => b.match(id, name)) ?? null
}

export const AppBrandIcon: React.FC<AppBrandIconProps> = ({
  sourceAppId,
  sourceName,
  sourceIcon,
  size = 28,
  tone = 'dark',
  className = '',
}) => {
  const [imgErr, setImgErr] = useState(false)
  const brand = detectBrand(sourceAppId, sourceName)
  const canUseRealShellIcon = Boolean(sourceIcon && !imgErr)

  // Social channels use crisp full-color official brand logos directly with transparent backgrounds.
  if (brand?.tier === 'social') {
    return (
      <span
        aria-hidden
        style={{ width: size, height: size }}
        className={`inline-flex shrink-0 items-center justify-center ${className}`}
      >
        {brand.render(size, tone)}
      </span>
    )
  }

  // Native Windows Shell / Store icon PNG rendered directly with natural transparency and zero box backdrop.
  if (canUseRealShellIcon) {
    return (
      <img
        src={sourceIcon}
        alt=""
        aria-hidden
        draggable={false}
        onError={() => setImgErr(true)}
        style={{ width: size, height: size }}
        className={`inline-block shrink-0 object-contain ${className}`}
      />
    )
  }

  // Fallback official brand logo without any container/badge background.
  if (brand) {
    return (
      <span
        aria-hidden
        style={{ width: size, height: size }}
        className={`inline-flex shrink-0 items-center justify-center ${className}`}
      >
        {brand.render(size, tone)}
      </span>
    )
  }

  // Bare bell icon when unknown app has no shell asset (zero background box).
  return (
    <span
      aria-hidden
      style={{ width: size, height: size }}
      className={`inline-flex shrink-0 items-center justify-center ${tone === 'light' ? 'text-[#141312]/70' : 'text-white/75'} ${className}`}
    >
      <BellRing size={Math.max(10, Math.round(size * 0.78))} strokeWidth={2} />
    </span>
  )
}
