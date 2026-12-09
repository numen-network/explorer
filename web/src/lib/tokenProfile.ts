export interface TokenLinks {
    website?: string
    whitePaper?: string
    email?: string
    github?: string
    x?: string
    telegram?: string
    discord?: string
    medium?: string
    reddit?: string
    facebook?: string
    youtube?: string
}

export interface TokenProfile {
    logo?: string
    description?: string
    links?: TokenLinks
}

export type TokenLinkKey = keyof TokenLinks

export interface ResolvedTokenLink {
    key: TokenLinkKey
    label: string
    href: string
    display: string
}

export const TOKEN_LINKS_TIP = "URLs of the project's website, white paper, and social media accounts"
export const PROJECT_WEBSITE_TIP = "Click to view the project's official website"
export const OFFICIAL_WEBSITE_TIP = 'The Official Website of the Project'
export const PUBLIC_NAME_TIP = 'Public Name'

const LINK_CHANNELS: readonly [key: TokenLinkKey, label: string][] = [
    ['website', 'Official Website'],
    ['whitePaper', 'White Paper'],
    ['email', 'Official Email'],
    ['github', 'GitHub'],
    ['x', 'X'],
    ['telegram', 'Telegram'],
    ['discord', 'Discord'],
    ['medium', 'Medium'],
    ['reddit', 'Reddit'],
    ['facebook', 'Facebook'],
    ['youtube', 'YouTube'],
]

export const TOKEN_LINK_KEYS: readonly TokenLinkKey[] = LINK_CHANNELS.map(([key]) => key)

const EMAIL_RE = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/
const SCHEME_RE = /^[a-zA-Z][a-zA-Z\d+.-]*:/

export function safeWebUrl(raw: string | undefined): string | null {
    if (!raw) return null
    const trimmed = raw.trim()
    if (!trimmed || trimmed.startsWith('/')) return null
    try {
        const url = new URL(SCHEME_RE.test(trimmed) ? trimmed : `https://${trimmed}`)
        return (url.protocol === 'http:' || url.protocol === 'https:') && url.hostname.includes('.') ? url.href : null
    } catch {
        return null
    }
}

function safeEmail(raw: string | undefined): {href: string; display: string} | null {
    if (!raw) return null
    const addr = raw.trim().replace(/^mailto:/i, '')
    return EMAIL_RE.test(addr) ? {href: `mailto:${addr}`, display: addr} : null
}

function displayUrl(href: string): string {
    return href.replace(/^https?:\/\//i, '').replace(/\/$/, '')
}

export function resolveTokenLinks(links: TokenLinks | undefined): ResolvedTokenLink[] {
    if (!links) return []
    const out: ResolvedTokenLink[] = []
    for (const [key, label] of LINK_CHANNELS) {
        const raw = links[key]
        if (!raw) continue
        if (key === 'email') {
            const email = safeEmail(raw)
            if (email) out.push({key, label, href: email.href, display: email.display})
            continue
        }
        const href = safeWebUrl(raw)
        if (href) out.push({key, label, href, display: displayUrl(href)})
    }
    return out
}

export function hasTokenLinks(links: TokenLinks | undefined): boolean {
    return resolveTokenLinks(links).length > 0
}
