const FOURBYTE = process.env.FOURBYTE_URL ?? 'https://api.4byte.sourcify.dev'

const TIMEOUT_MS = 3_000
const HIT_TTL_MS = 24 * 60 * 60 * 1000
const MISS_TTL_MS = 10 * 60 * 1000
const MAX_CACHE_ENTRIES = 1_000

interface RawEntry {
    name?: string
    filtered?: boolean
    hasVerifiedContract?: boolean
}

interface LookupResponse {
    ok?: boolean
    result?: {
        function?: Record<string, RawEntry[]>
        event?: Record<string, RawEntry[]>
    }
}

export interface FourByteResult {
    functions: Record<string, string[]>
    events: Record<string, string[]>
}

interface CacheEntry {
    signatures: string[]
    expiresAt: number
}

const fnCache = new Map<string, CacheEntry>()
const evCache = new Map<string, CacheEntry>()

export function clearFourByteCache() {
    fnCache.clear()
    evCache.clear()
}

function putCache(cache: Map<string, CacheEntry>, key: string, signatures: string[]) {
    cache.delete(key)
    if (cache.size >= MAX_CACHE_ENTRIES) {
        const oldest = cache.keys().next().value
        if (oldest !== undefined) cache.delete(oldest)
    }
    cache.set(key, {signatures, expiresAt: Date.now() + (signatures.length > 0 ? HIT_TTL_MS : MISS_TTL_MS)})
}

function rankSignatures(entries: RawEntry[] | undefined): string[] {
    if (!Array.isArray(entries)) return []
    const clean = entries.filter((e): e is RawEntry & {name: string} => typeof e.name === 'string' && e.name.length > 0 && e.filtered !== true)
    const verified = clean.filter(e => e.hasVerifiedContract === true)
    const unverified = clean.filter(e => e.hasVerifiedContract !== true)
    return [...new Set([...verified, ...unverified].map(e => e.name))]
}

function splitCached(keys: string[] | undefined, cache: Map<string, CacheEntry>) {
    const out: Record<string, string[]> = {}
    const missing: string[] = []
    const now = Date.now()
    for (const raw of keys ?? []) {
        const key = raw.toLowerCase()
        if (key in out) continue
        const hit = cache.get(key)
        if (hit && hit.expiresAt > now) out[key] = hit.signatures
        else {
            out[key] = []
            missing.push(key)
        }
    }
    return {out, missing}
}

export async function lookupFourByte(req: {functions?: string[]; events?: string[]}): Promise<FourByteResult> {
    const fn = splitCached(req.functions, fnCache)
    const ev = splitCached(req.events, evCache)
    if (fn.missing.length === 0 && ev.missing.length === 0) return {functions: fn.out, events: ev.out}

    const params = new URLSearchParams({filter: 'true'})
    if (fn.missing.length > 0) params.set('function', fn.missing.join(','))
    if (ev.missing.length > 0) params.set('event', ev.missing.join(','))

    const res = await fetch(`${FOURBYTE}/signature-database/v1/lookup?${params}`, {
        cache: 'no-store',
        signal: AbortSignal.timeout(TIMEOUT_MS),
    }).catch(() => null)
    if (!res || !res.ok) return {functions: fn.out, events: ev.out}

    const body = (await res.json().catch(() => null)) as LookupResponse | null
    if (!body?.ok || !body.result) return {functions: fn.out, events: ev.out}

    for (const key of fn.missing) {
        const sigs = rankSignatures(body.result.function?.[key])
        fn.out[key] = sigs
        putCache(fnCache, key, sigs)
    }
    for (const key of ev.missing) {
        const sigs = rankSignatures(body.result.event?.[key])
        ev.out[key] = sigs
        putCache(evCache, key, sigs)
    }
    return {functions: fn.out, events: ev.out}
}
