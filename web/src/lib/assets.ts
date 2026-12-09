import {isH160} from './evm'
import {TOKEN_LINK_KEYS, type TokenLinks, type TokenProfile} from './tokenProfile'

const FRESH_TTL_MS = 5 * 60 * 1000
const FAIL_TTL_MS = 30 * 1000
const FETCH_TIMEOUT_MS = 5_000
const EMPTY_PROFILES: Record<string, TokenProfile> = {}

interface CacheEntry {
    profiles: Record<string, TokenProfile>
    expiresAt: number
}

const cache = new Map<number, CacheEntry>()
const inflight = new Map<number, Promise<Record<string, TokenProfile>>>()

function defaultAssetsUrl(): string {
    const raw = typeof process !== 'undefined' ? process.env.ASSETS_URL : undefined
    return (raw && raw.trim() ? raw.trim() : 'https://assets.numen-network.org').replace(/\/$/, '')
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function resolveLogo(raw: unknown, base: URL): string | undefined {
    if (typeof raw !== 'string' || raw.length === 0) return undefined
    try {
        const url = new URL(raw, base)
        return url.origin === base.origin ? url.href : undefined
    } catch {
        return undefined
    }
}

function parseLinks(raw: unknown): TokenLinks | undefined {
    if (!isRecord(raw)) return undefined
    const links: TokenLinks = {}
    let count = 0
    for (const key of TOKEN_LINK_KEYS) {
        const val = raw[key]
        if (typeof val === 'string' && val.trim().length > 0) {
            links[key] = val.trim()
            count += 1
        }
    }
    return count > 0 ? links : undefined
}

function parseManifest(data: unknown, chainId: number, base: URL): Record<string, TokenProfile> {
    if (!isRecord(data) || data.chainId !== chainId || !isRecord(data.tokens)) return EMPTY_PROFILES
    const out: Record<string, TokenProfile> = {}
    for (const [rawAddr, entry] of Object.entries(data.tokens)) {
        const addr = rawAddr.toLowerCase()
        if (!isH160(addr) || !isRecord(entry)) continue
        const logo = resolveLogo(entry.logo, base)
        const description = typeof entry.description === 'string' && entry.description.trim().length > 0 ? entry.description.trim() : undefined
        const links = parseLinks(entry.links)
        if (!logo && !description && !links) continue
        const profile: TokenProfile = {}
        if (logo) profile.logo = logo
        if (description) profile.description = description
        if (links) profile.links = links
        out[addr] = profile
    }
    return out
}

export async function loadTokenAssets(chainId: number, baseUrl = defaultAssetsUrl()): Promise<Record<string, TokenProfile>> {
    if (chainId <= 0) return EMPTY_PROFILES
    const now = Date.now()
    const cached = cache.get(chainId)
    if (cached && now < cached.expiresAt) return cached.profiles

    const pending = inflight.get(chainId)
    if (pending) return pending

    const run = (async (): Promise<Record<string, TokenProfile>> => {
        try {
            const base = new URL(baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`)
            const res = await fetch(new URL('tokens.json', base), {
                cache: 'no-store',
                signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
            })
            if (!res.ok) throw new Error(`HTTP ${res.status}`)
            const data: unknown = await res.json()
            const profiles = parseManifest(data, chainId, base)
            cache.set(chainId, {profiles, expiresAt: Date.now() + FRESH_TTL_MS})
            return profiles
        } catch {
            const fallback = cache.get(chainId)?.profiles ?? EMPTY_PROFILES
            cache.set(chainId, {profiles: fallback, expiresAt: Date.now() + FAIL_TTL_MS})
            return fallback
        }
    })().finally(() => {
        inflight.delete(chainId)
    })

    inflight.set(chainId, run)
    return run
}

export function tokenAssets(chainId: number): Record<string, TokenProfile> {
    return cache.get(chainId)?.profiles ?? EMPTY_PROFILES
}

export function setTokenAssets(chainId: number, profiles: Record<string, TokenProfile>, ttlMs = Infinity): void {
    const normalized: Record<string, TokenProfile> = {}
    for (const [addr, profile] of Object.entries(profiles)) normalized[addr.toLowerCase()] = profile
    cache.set(chainId, {
        profiles: normalized,
        expiresAt: ttlMs === Infinity ? Infinity : Date.now() + ttlMs,
    })
}

export function clearTokenAssetsCache(): void {
    cache.clear()
    inflight.clear()
}
