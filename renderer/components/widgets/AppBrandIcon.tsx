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
  className?: string
}

type BrandTier = 'social' | 'app'

interface BrandDefinition {
  key: string
  tier: BrandTier
  bg: string
  match: (id: string, name: string) => boolean
  render: (size: number) => React.ReactNode
}

const hasWord = (text: string, word: string) => new RegExp(`(^|[^a-z0-9])${word}([^a-z0-9]|$)`).test(text)

const SimplePath: React.FC<{ icon: SimpleIcon; fill?: string; scale?: string }> = ({
  icon,
  fill = '#FFFFFF',
  scale = 'h-[62%] w-[62%]',
}) => (
  <svg viewBox="0 0 24 24" className={scale} fill={fill} aria-hidden>
    <path d={icon.path} />
  </svg>
)

const makeSimpleBrand = (
  key: string,
  tier: BrandTier,
  icon: SimpleIcon,
  match: (id: string, name: string) => boolean,
  options?: { bg?: string; fill?: string; scale?: string },
): BrandDefinition => ({
  key,
  tier,
  bg: options?.bg ?? `#${icon.hex}`,
  match,
  render: () => <SimplePath icon={icon} fill={options?.fill ?? '#FFFFFF'} scale={options?.scale} />,
})

const BRANDS: BrandDefinition[] = [
  // Primary social, community & messaging channels (consistent crisp official logos)
  makeSimpleBrand('whatsapp', 'social', siWhatsapp, (id, name) => id.includes('whatsapp') || name.includes('whatsapp'), {
    bg: '#25D366',
    scale: 'h-[62%] w-[62%]',
  }),
  makeSimpleBrand('discord', 'social', siDiscord, (id, name) => id.includes('discord') || name.includes('discord'), {
    bg: '#5865F2',
    scale: 'h-[64%] w-[64%]',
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
    { bg: '#0D0E11', scale: 'h-[56%] w-[56%]' },
  ),
  makeSimpleBrand('telegram', 'social', siTelegram, (id, name) => id.includes('telegram') || name.includes('telegram'), {
    bg: '#26A5E4',
    scale: 'h-[62%] w-[62%]',
  }),
  makeSimpleBrand('instagram', 'social', siInstagram, (id, name) => id.includes('instagram') || name.includes('instagram'), {
    bg: 'linear-gradient(135deg, #F58529 0%, #DD2A7B 52%, #8134AF 100%)',
    scale: 'h-[60%] w-[60%]',
  }),
  makeSimpleBrand('messenger', 'social', siMessenger, (id, name) => id.includes('messenger') || name.includes('messenger'), {
    bg: 'linear-gradient(135deg, #0099FF 0%, #A033FF 60%, #FF5280 100%)',
    scale: 'h-[62%] w-[62%]',
  }),
  makeSimpleBrand('facebook', 'social', siFacebook, (id, name) => id.includes('facebook') || name.includes('facebook'), {
    bg: '#0866FF',
    scale: 'h-[64%] w-[64%]',
  }),
  {
    key: 'snapchat',
    tier: 'social',
    bg: '#FFFC00',
    match: (id, name) => id.includes('snapchat') || name.includes('snapchat'),
    render: () => (
      <svg viewBox="0 0 24 24" className="h-[66%] w-[66%]" aria-hidden>
        <path d={siSnapchat.path} fill="#FFFFFF" stroke="#000000" strokeWidth="1.35" strokeLinejoin="round" />
      </svg>
    ),
  },
  {
    key: 'tiktok',
    tier: 'social',
    bg: '#09090D',
    match: (id, name) => id.includes('tiktok') || name.includes('tiktok'),
    render: () => (
      <svg viewBox="0 0 24 24" className="h-[60%] w-[60%]" aria-hidden>
        <g transform="translate(-0.75,-0.55)">
          <path d={siTiktok.path} fill="#25F4EE" />
        </g>
        <g transform="translate(0.75,0.55)">
          <path d={siTiktok.path} fill="#FE2C55" />
        </g>
        <path d={siTiktok.path} fill="#FFFFFF" />
      </svg>
    ),
  },
  makeSimpleBrand('youtube', 'social', siYoutube, (id, name) => id.includes('youtube') || name.includes('youtube'), {
    bg: '#FF0000',
    scale: 'h-[64%] w-[64%]',
  }),
  makeSimpleBrand('reddit', 'social', siReddit, (id, name) => id.includes('reddit') || name.includes('reddit'), {
    bg: '#FF4500',
    scale: 'h-[64%] w-[64%]',
  }),
  makeSimpleBrand('threads', 'social', siThreads, (id, name) => id.includes('threads') || name.includes('threads'), {
    bg: '#101010',
    scale: 'h-[60%] w-[60%]',
  }),
  makeSimpleBrand('twitch', 'social', siTwitch, (id, name) => id.includes('twitch') || name.includes('twitch'), {
    bg: '#9146FF',
    scale: 'h-[60%] w-[60%]',
  }),
  makeSimpleBrand('pinterest', 'social', siPinterest, (id, name) => id.includes('pinterest') || name.includes('pinterest'), {
    bg: '#E60023',
    scale: 'h-[62%] w-[62%]',
  }),
  makeSimpleBrand('bluesky', 'social', siBluesky, (id, name) => id.includes('bluesky') || id.includes('bsky') || name.includes('bluesky'), {
    bg: '#0285FF',
    scale: 'h-[60%] w-[60%]',
  }),
  makeSimpleBrand('mastodon', 'social', siMastodon, (id, name) => id.includes('mastodon') || name.includes('mastodon'), {
    bg: '#6364FF',
    scale: 'h-[60%] w-[60%]',
  }),
  makeSimpleBrand('signal', 'social', siSignal, (id, name) => id.includes('signal') || name.includes('signal'), {
    bg: '#3A76F0',
    scale: 'h-[62%] w-[62%]',
  }),
  makeSimpleBrand('wechat', 'social', siWechat, (id, name) => id.includes('wechat') || name.includes('wechat') || name.includes('weixin'), {
    bg: '#07C160',
    scale: 'h-[64%] w-[64%]',
  }),
  makeSimpleBrand('line', 'social', siLine, (id, name) => hasWord(id, 'line') || name === 'line' || name.includes('line '), {
    bg: '#00C300',
    scale: 'h-[62%] w-[62%]',
  }),
  makeSimpleBrand('viber', 'social', siViber, (id, name) => id.includes('viber') || name.includes('viber'), {
    bg: '#7360F2',
    scale: 'h-[62%] w-[62%]',
  }),
  makeSimpleBrand('vk', 'social', siVk, (id, name) => id.includes('vk.com') || name === 'vk' || id.includes('vkontakte'), {
    bg: '#0077FF',
    scale: 'h-[62%] w-[62%]',
  }),
  makeSimpleBrand('tumblr', 'social', siTumblr, (id, name) => id.includes('tumblr') || name.includes('tumblr'), {
    bg: '#35465C',
    scale: 'h-[56%] w-[56%]',
  }),
  makeSimpleBrand('quora', 'social', siQuora, (id, name) => id.includes('quora') || name.includes('quora'), {
    bg: '#B92B27',
    scale: 'h-[58%] w-[58%]',
  }),
  makeSimpleBrand('medium', 'social', siMedium, (id, name) => id.includes('medium') || name.includes('medium'), {
    bg: '#121212',
    scale: 'h-[60%] w-[60%]',
  }),
  makeSimpleBrand('substack', 'social', siSubstack, (id, name) => id.includes('substack') || name.includes('substack'), {
    bg: '#FF6719',
    scale: 'h-[56%] w-[56%]',
  }),
  makeSimpleBrand('patreon', 'social', siPatreon, (id, name) => id.includes('patreon') || name.includes('patreon'), {
    bg: '#141518',
    scale: 'h-[56%] w-[56%]',
  }),
  {
    key: 'linkedin',
    tier: 'social',
    bg: '#0A66C2',
    match: (id, name) => id.includes('linkedin') || name.includes('linkedin'),
    render: () => (
      <svg viewBox="0 0 24 24" className="h-[62%] w-[62%]" fill="#FFFFFF" aria-hidden>
        <path d="M6.94 8.5H3.56V19.5H6.94V8.5ZM5.25 3.5A1.96 1.96 0 1 0 5.25 7.42 1.96 1.96 0 0 0 5.25 3.5ZM20.44 13.02C20.44 9.88 18.76 8.22 16.16 8.22C14.37 8.22 13.48 9.21 13.02 9.93V8.5H9.65C9.7 9.48 9.65 19.5 9.65 19.5H13.02V13.36C13.02 13.02 13.05 12.69 13.15 12.45C13.42 11.78 14.03 11.09 15.07 11.09C16.41 11.09 17.06 12.11 17.06 13.6V19.5H20.44V13.02Z" />
      </svg>
    ),
  },
  {
    key: 'slack',
    tier: 'social',
    bg: '#4A154B',
    match: (id, name) => id.includes('slack') || name.includes('slack'),
    render: () => (
      <svg viewBox="0 0 24 24" className="h-[64%] w-[64%]" aria-hidden>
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
    bg: '#5059C9',
    match: (id, name) => id.includes('teams') || name.includes('teams'),
    render: () => (
      <svg viewBox="0 0 24 24" className="h-[66%] w-[66%]" fill="#FFFFFF" aria-hidden>
        <circle cx="16.5" cy="7.5" r="2.2" fillOpacity="0.9" />
        <rect x="5.5" y="7" width="9" height="10" rx="2" />
        <path d="M8 9.8h4v1.2h-1.35v3.9h-1.3V11H8V9.8Z" fill="#5059C9" />
        <path d="M15.4 10.6h2.9a1.5 1.5 0 0 1 1.5 1.5v3a2.4 2.4 0 0 1-2.4 2.4h-2v-6.9Z" fillOpacity="0.88" />
      </svg>
    ),
  },
  {
    key: 'gmail',
    tier: 'social',
    bg: '#FFFFFF',
    match: (id, name) => id.includes('gmail') || name.includes('gmail') || id.includes('mail.google'),
    render: () => (
      <svg viewBox="0 0 24 24" className="h-[68%] w-[68%]" aria-hidden>
        <path d="M20 18h-2V9.25L12 13.75 6 9.25V18H4V6h1.2l6.8 5.1L18.8 6H20v12Z" fill="#EA4335" />
        <path d="M4 6h1.2L12 11.1V13.75L4 7.75V6Z" fill="#4285F4" />
        <path d="M20 6h-1.2L12 11.1v2.65L20 7.75V6Z" fill="#FBBC04" />
        <path d="M18 9.25V18h2V7.75l-2 1.5Z" fill="#34A853" />
      </svg>
    ),
  },
  makeSimpleBrand('spotify', 'social', siSpotify, (id, name) => id.includes('spotify') || name.includes('spotify'), {
    bg: '#1ED760',
    fill: '#121212',
    scale: 'h-[66%] w-[66%]',
  }),

  // Desktop / browser / developer fallback brands (used when native Windows shell icon isn't present)
  {
    key: 'chrome',
    tier: 'app',
    bg: '#FFFFFF',
    match: (id, name) => id.includes('chrome') || name.includes('chrome'),
    render: () => (
      <svg viewBox="0 0 24 24" className="h-[74%] w-[74%]" aria-hidden>
        <circle cx="12" cy="12" r="9" fill="#FBBC05" />
        <path d="M12 3a9 9 0 0 1 8.1 5H12a4 4 0 0 0-3.5 2L4.8 6.1A9 9 0 0 1 12 3Z" fill="#EA4335" />
        <path d="M4.8 6.1 8.5 10a4 4 0 0 0 3.5 6l-3.8 4.2A9 9 0 0 1 4.8 6.1Z" fill="#34A853" />
        <circle cx="12" cy="12" r="4.2" fill="#FFFFFF" />
        <circle cx="12" cy="12" r="3.2" fill="#4285F4" />
      </svg>
    ),
  },
  {
    key: 'edge',
    tier: 'app',
    bg: '#0C59A4',
    match: (id, name) => id.includes('msedge') || id.includes('microsoftedge') || hasWord(id, 'edge') || hasWord(name, 'edge'),
    render: () => (
      <svg viewBox="0 0 24 24" className="h-[72%] w-[72%]" aria-hidden>
        <path
          d="M19.8 13.2c0-4.3-3.5-7.8-7.8-7.8-3.8 0-7 2.7-7.7 6.3 1.4-2.1 4.2-2.8 6.7-1.9 1.6.6 2.6 2.1 2.6 3.7 0 .9-.7 1.5-1.5 1.5-2.7 0-4.8 1.9-5.2 4.3 1.5.9 3.3 1.5 5.3 1.5 4.3 0 7.6-3.4 7.6-7.6Z"
          fill="#38BDF8"
        />
      </svg>
    ),
  },
  makeSimpleBrand('firefox', 'app', siFirefox, (id, name) => id.includes('firefox') || name.includes('firefox'), {
    bg: '#20123A',
    fill: '#FF7139',
    scale: 'h-[66%] w-[66%]',
  }),
  makeSimpleBrand('brave', 'app', siBrave, (id, name) => id.includes('brave') || name.includes('brave'), {
    bg: '#FB542B',
    scale: 'h-[64%] w-[64%]',
  }),
  makeSimpleBrand('opera', 'app', siOpera, (id, name) => id.includes('opera') || name.includes('opera'), {
    bg: '#FF1B2D',
    scale: 'h-[62%] w-[62%]',
  }),
  makeSimpleBrand('vivaldi', 'app', siVivaldi, (id, name) => id.includes('vivaldi') || name.includes('vivaldi'), {
    bg: '#EF3939',
    scale: 'h-[62%] w-[62%]',
  }),
  makeSimpleBrand('duckduckgo', 'app', siDuckduckgo, (id, name) => id.includes('duckduckgo') || name.includes('duckduckgo'), {
    bg: '#DE5833',
    scale: 'h-[64%] w-[64%]',
  }),
  {
    key: 'outlook',
    tier: 'app',
    bg: '#0078D4',
    match: (id, name) => id.includes('outlook') || name.includes('outlook') || id.includes('hxmail') || name === 'mail',
    render: () => (
      <svg viewBox="0 0 24 24" className="h-[64%] w-[64%]" fill="none" aria-hidden>
        <rect x="4" y="6" width="16" height="12" rx="2" stroke="#FFFFFF" strokeWidth="1.9" />
        <path d="m4.8 7.2 7.2 5.2 7.2-5.2" stroke="#FFFFFF" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
  },
  {
    key: 'vscode',
    tier: 'app',
    bg: '#161B22',
    match: (id, name) => id.includes('visualstudiocode') || id.includes('vscode') || name.includes('visual studio code'),
    render: () => (
      <svg viewBox="0 0 24 24" className="h-[68%] w-[68%]" fill="#007ACC" aria-hidden>
        <path d="M17.3 3.8 10 10.6 5.8 7.3 4.2 8.4 8 12l-3.8 3.6 1.6 1.1L10 13.4l7.3 6.8 3-1.4V5.2l-3-1.4Zm.3 3.7v9l-5.2-4.5 5.2-4.5Z" />
      </svg>
    ),
  },
  makeSimpleBrand('github', 'app', siGithub, (id, name) => id.includes('github') || name.includes('github'), {
    bg: '#161B22',
    scale: 'h-[66%] w-[66%]',
  }),
  makeSimpleBrand('notion', 'app', siNotion, (id, name) => id.includes('notion') || name.includes('notion'), {
    bg: '#191919',
    scale: 'h-[62%] w-[62%]',
  }),
  makeSimpleBrand('linear', 'app', siLinear, (id, name) => id.includes('linear') || name.includes('linear'), {
    bg: '#5E6AD2',
    scale: 'h-[62%] w-[62%]',
  }),
  makeSimpleBrand('zoom', 'app', siZoom, (id, name) => id.includes('zoom') || name.includes('zoom'), {
    bg: '#0B5CFF',
    scale: 'h-[64%] w-[64%]',
  }),
  makeSimpleBrand('steam', 'app', siSteam, (id, name) => id.includes('steam') || name.includes('steam'), {
    bg: '#171A21',
    fill: '#66C0F4',
    scale: 'h-[66%] w-[66%]',
  }),
  makeSimpleBrand('epic', 'app', siEpicgames, (id, name) => id.includes('epicgames') || name.includes('epic games'), {
    bg: '#2A2A2A',
    scale: 'h-[64%] w-[64%]',
  }),
  makeSimpleBrand('claude', 'app', siClaude, (id, name) => id.includes('claude') || name.includes('claude'), {
    bg: '#D97757',
    scale: 'h-[62%] w-[62%]',
  }),
  makeSimpleBrand('anthropic', 'app', siAnthropic, (id, name) => id.includes('anthropic') || name.includes('anthropic'), {
    bg: '#191919',
    scale: 'h-[60%] w-[60%]',
  }),
  {
    key: 'chatgpt',
    tier: 'app',
    bg: '#10A37F',
    match: (id, name) => id.includes('chatgpt') || id.includes('openai') || name.includes('chatgpt') || name.includes('codex'),
    render: () => (
      <svg viewBox="0 0 24 24" className="h-[66%] w-[66%]" fill="none" stroke="#FFFFFF" strokeWidth="1.8" strokeLinejoin="round" aria-hidden>
        <circle cx="12" cy="12" r="3" />
        <path d="M12 4.5v4.5M18.5 8.2l-3.9 2.3M18.5 15.8l-3.9-2.3M12 19.5V15M5.5 15.8l3.9-2.3M5.5 8.2l3.9 2.3" strokeLinecap="round" />
      </svg>
    ),
  },
  makeSimpleBrand('nvidia', 'app', siNvidia, (id, name) => id.includes('nvidia') || id.includes('nvapp') || name.includes('nvidia'), {
    bg: '#76B900',
    scale: 'h-[64%] w-[64%]',
  }),
  {
    key: 'adobe',
    tier: 'app',
    bg: '#FA0F00',
    match: (id, name) => id.includes('adobe') || id.includes('acrobat') || name.includes('adobe') || name.includes('acrobat'),
    render: () => (
      <svg viewBox="0 0 24 24" className="h-[60%] w-[60%]" fill="#FFFFFF" aria-hidden>
        <path d="M14.4 4.5H20v15L14.4 4.5ZM9.6 4.5H4v15l5.6-15ZM12 10.1l3.6 9.4h-2.4l-1.1-3H9.4L12 10.1Z" />
      </svg>
    ),
  },
  {
    key: 'windows',
    tier: 'app',
    bg: '#0078D4',
    match: (id, name) =>
      id.includes('windows.defender') ||
      id.includes('windows.systemtoast') ||
      id.includes('microsoft.windows') ||
      name === 'windows' ||
      name.includes('windows security'),
    render: () => (
      <svg viewBox="0 0 24 24" className="h-[58%] w-[58%]" fill="#FFFFFF" aria-hidden>
        <path d="M4 5.5 11.2 4.5v7H4v-6Zm8.2-1.1L20 3.3v8.2h-7.8V4.4ZM4 12.5h7.2v7L4 18.5v-6Zm8.2 0H20v8.2l-7.8-1.1v-7.1Z" />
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
  className = '',
}) => {
  const [imgErr, setImgErr] = useState(false)
  const brand = detectBrand(sourceAppId, sourceName)
  const radius = size <= 16 ? 'rounded-[4px]' : 'rounded-[8px]'
  const canUseRealShellIcon = Boolean(sourceIcon && !imgErr)

  // Social channels use crisp full-color official brand logos uniformly across web, PWA & Store builds.
  if (brand?.tier === 'social') {
    return (
      <span
        aria-hidden
        style={{ width: size, height: size, background: brand.bg }}
        className={`inline-flex shrink-0 items-center justify-center overflow-hidden shadow-[inset_0_0_0_1px_rgba(255,255,255,0.14)] ${radius} ${className}`}
      >
        {brand.render(size)}
      </span>
    )
  }

  // Native Windows Shell / Store icon PNG extracted from user's PC (NVIDIA, VS Code, Chrome, Edge, ScreenSketch, Steam, etc.).
  if (canUseRealShellIcon) {
    return (
      <span
        aria-hidden
        style={{ width: size, height: size }}
        className={`inline-flex shrink-0 items-center justify-center overflow-hidden bg-white/[0.08] p-[2px] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.12)] ${radius} ${className}`}
      >
        <img
          src={sourceIcon}
          alt=""
          onError={() => setImgErr(true)}
          className="h-full w-full rounded-[3px] object-contain"
        />
      </span>
    )
  }

  // Fallback official brand logo (e.g. Adobe Acrobat, Chrome, Firefox, NVIDIA when offline/not in AppsFolder).
  if (brand) {
    return (
      <span
        aria-hidden
        style={{ width: size, height: size, background: brand.bg }}
        className={`inline-flex shrink-0 items-center justify-center overflow-hidden shadow-[inset_0_0_0_1px_rgba(255,255,255,0.14)] ${radius} ${className}`}
      >
        {brand.render(size)}
      </span>
    )
  }

  // Never render text/letter characters as app icons; fall back to a neutral bell badge.
  return (
    <span
      aria-hidden
      style={{ width: size, height: size }}
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden bg-[#2C2C30] text-white/85 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.16)] ${radius} ${className}`}
    >
      <BellRing size={Math.max(8, Math.round(size * 0.56))} strokeWidth={2} />
    </span>
  )
}
