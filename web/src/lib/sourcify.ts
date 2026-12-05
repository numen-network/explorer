const SOURCIFY = process.env.SOURCIFY_URL ?? 'https://sourcify.dev/server'

export interface SourcifyContract {
    match: string
    verifiedAt: string
    compilation: {
        language: string
        compiler: string
        compilerVersion: string
        fullyQualifiedName: string
        compilerSettings: {optimizer?: {enabled?: boolean; runs?: number}; evmVersion?: string}
    }
    sources: Record<string, {content: string}>
    metadata?: {
        sources?: Record<string, {license?: string}>
    } | null
    abi: unknown[] | null
    proxyResolution: {isProxy: boolean; proxyType: string | null; implementations: {address: string; name?: string}[]} | null
    creationBytecode?: {
        transformationValues?: {
            constructorArguments?: string
        } | null
    } | null
}

export type SourcifyLookup = {status: 'verified'; contract: SourcifyContract} | {status: 'unverified'} | {status: 'unavailable'; reason: string}

// a 404 is Sourcify's answer for a contract nobody verified, any other failure leaves the question open
export async function sourcifyContract(chainId: number, address: string): Promise<SourcifyLookup> {
    const key = `${chainId}:${address.toLowerCase()}`
    const url = `${SOURCIFY}/v2/contract/${chainId}/${address}?fields=compilation,sources,metadata,abi,proxyResolution,creationBytecode.transformationValues`
    const res = await fetch(url, {cache: 'no-store', signal: AbortSignal.timeout(10_000)}).catch((e: Error) => e)
    if (res instanceof Error) return {status: 'unavailable', reason: res.message}
    if (res.status === 404) {
        setCachedVerified(key, {verified: false, expiresAt: Date.now() + UNVERIFIED_TTL_MS})
        return {status: 'unverified'}
    }
    if (!res.ok) return {status: 'unavailable', reason: (await res.json().catch(() => null))?.message ?? `HTTP ${res.status}`}
    const contract: SourcifyContract = await res.json()
    setCachedVerified(key, {verified: true, expiresAt: Date.now() + VERIFIED_TTL_MS})
    return {status: 'verified', contract}
}

export interface SourcifyVerifiedEntry {
    address: string
    match: string
    verifiedAt: string
    matchId: string
}

export type SourcifyVerifiedList = {status: 'ok'; entries: SourcifyVerifiedEntry[]} | {status: 'unavailable'; reason: string}

export interface SourcifyContractSummary {
    name: string | null
    fullyQualifiedName: string | null
    compiler: string | null
    compilerVersion: string | null
    license: string | null
    optimizer: {enabled?: boolean; runs?: number} | null
    hasConstructorArgs: boolean
    hasLibraries: boolean
}

export const sourcifyRepoUrl = (chainId: number, address: string) => `https://repo.sourcify.dev/${chainId}/${address}`
export const SOURCIFY_VERIFY_GUIDE = 'https://docs.sourcify.dev/docs/how-to-verify/'

const LIST_TIMEOUT_MS = 8_000
const LIST_TTL_MS = 5 * 60 * 1000
const SOURCIFY_LIST_PAGE_LIMIT = 200
const MAX_LIST_PAGES = 50
const SUMMARY_TIMEOUT_MS = 4_000
const SUMMARY_TTL_MS = 24 * 60 * 60 * 1000
const MAX_SUMMARY_ENTRIES = 1_000

const ABI_TIMEOUT_MS = 3_000
const VERIFIED_TTL_MS = 60 * 60 * 1000
const UNVERIFIED_TTL_MS = 5 * 60 * 1000
const MAX_CACHE_ENTRIES = 500

interface CachedAbi {
    abi: unknown[] | null
    implementations: string[]
    expiresAt: number
}

interface CachedVerifiedList {
    entries: SourcifyVerifiedEntry[]
    expiresAt: number
}

interface CachedSummary {
    summary: SourcifyContractSummary
    expiresAt: number
}

interface CachedVerified {
    verified: boolean
    expiresAt: number
}

const abiCache = new Map<string, CachedAbi>()
const verifiedListCache = new Map<number, CachedVerifiedList>()
const summaryCache = new Map<string, CachedSummary>()
const verifiedCache = new Map<string, CachedVerified>()

export function clearSourcifyAbiCache() {
    abiCache.clear()
    verifiedCache.clear()
}

export function clearSourcifyContractsCache() {
    verifiedListCache.clear()
    summaryCache.clear()
    verifiedCache.clear()
}

function setCachedVerified(key: string, entry: CachedVerified) {
    verifiedCache.delete(key)
    if (verifiedCache.size >= MAX_CACHE_ENTRIES) {
        const oldest = verifiedCache.keys().next().value
        if (oldest !== undefined) verifiedCache.delete(oldest)
    }
    verifiedCache.set(key, entry)
}

export async function sourcifyIsVerified(chainId: number, address: string): Promise<boolean> {
    const key = `${chainId}:${address.toLowerCase()}`
    const hit = verifiedCache.get(key)
    if (hit && hit.expiresAt > Date.now()) return hit.verified

    const url = `${SOURCIFY}/v2/contract/${chainId}/${address}`
    const res = await fetch(url, {cache: 'no-store', signal: AbortSignal.timeout(ABI_TIMEOUT_MS)}).catch(() => null)
    if (!res) return false
    if (res.status === 404) {
        setCachedVerified(key, {verified: false, expiresAt: Date.now() + UNVERIFIED_TTL_MS})
        return false
    }
    if (!res.ok) return false
    const json = (await res.json().catch(() => null)) as {match?: string | null} | null
    const verified = Boolean(json?.match)
    setCachedVerified(key, {verified, expiresAt: Date.now() + (verified ? VERIFIED_TTL_MS : UNVERIFIED_TTL_MS)})
    return verified
}

export function shortCompilerVersion(version: string | null | undefined): string | null {
    if (!version) return null
    return version.match(/\d+(?:\.\d+)*/)?.[0] ?? version
}

function setCachedSummary(key: string, entry: CachedSummary) {
    summaryCache.delete(key)
    if (summaryCache.size >= MAX_SUMMARY_ENTRIES) {
        const oldest = summaryCache.keys().next().value
        if (oldest !== undefined) summaryCache.delete(oldest)
    }
    summaryCache.set(key, entry)
}

interface RawVerifiedListResponse {
    results?: {address: string; match: string | null; verifiedAt?: string; matchId?: string}[]
    message?: string
}

export async function sourcifyVerifiedContracts(chainId: number): Promise<SourcifyVerifiedList> {
    const hit = verifiedListCache.get(chainId)
    if (hit && hit.expiresAt > Date.now()) return {status: 'ok', entries: hit.entries}

    const byAddr = new Map<string, SourcifyVerifiedEntry>()
    let afterMatchId: string | undefined

    for (let page = 0; page < MAX_LIST_PAGES; page++) {
        const qs = new URLSearchParams({sort: 'desc', limit: String(SOURCIFY_LIST_PAGE_LIMIT)})
        if (afterMatchId) qs.set('afterMatchId', afterMatchId)
        const url = `${SOURCIFY}/v2/contracts/${chainId}?${qs}`
        const res = await fetch(url, {cache: 'no-store', signal: AbortSignal.timeout(LIST_TIMEOUT_MS)}).catch((e: Error) => e)
        if (res instanceof Error) return {status: 'unavailable', reason: res.message}
        if (!res.ok) {
            const err = (await res.json().catch(() => null)) as {message?: string} | null
            return {status: 'unavailable', reason: err?.message ?? `HTTP ${res.status}`}
        }
        const json = (await res.json().catch(() => null)) as RawVerifiedListResponse | null
        const results = json?.results
        if (!Array.isArray(results)) return {status: 'unavailable', reason: 'Unexpected Sourcify response'}
        for (const item of results) {
            if (!item.address || !item.match) continue
            const addr = item.address.toLowerCase()
            if (!byAddr.has(addr)) {
                byAddr.set(addr, {
                    address: addr,
                    match: item.match,
                    verifiedAt: item.verifiedAt ?? '',
                    matchId: item.matchId ?? '',
                })
            }
        }
        if (results.length < SOURCIFY_LIST_PAGE_LIMIT) break
        const nextCursor = results[results.length - 1]?.matchId
        if (!nextCursor || nextCursor === afterMatchId) break
        afterMatchId = nextCursor
    }

    const entries = [...byAddr.values()]
    verifiedListCache.set(chainId, {entries, expiresAt: Date.now() + LIST_TTL_MS})
    return {status: 'ok', entries}
}

interface RawSummaryResponse {
    compilation?: {
        compiler?: string
        compilerVersion?: string
        name?: string
        fullyQualifiedName?: string
        compilerSettings?: {
            optimizer?: {enabled?: boolean; runs?: number}
            libraries?: Record<string, unknown>
        }
    }
    metadata?: {
        sources?: Record<string, {license?: string}>
    } | null
    creationBytecode?: {
        transformationValues?: {
            constructorArguments?: string
        }
    } | null
}

export async function sourcifyContractSummary(chainId: number, address: string, matchId = ''): Promise<SourcifyContractSummary | null> {
    const key = `${chainId}:${address.toLowerCase()}:${matchId}`
    const hit = summaryCache.get(key)
    if (hit && hit.expiresAt > Date.now()) return hit.summary

    const url = `${SOURCIFY}/v2/contract/${chainId}/${address}?fields=compilation,metadata,creationBytecode.transformationValues`
    const res = await fetch(url, {cache: 'no-store', signal: AbortSignal.timeout(SUMMARY_TIMEOUT_MS)}).catch(() => null)
    if (!res || !res.ok) return null
    const json = (await res.json().catch(() => null)) as RawSummaryResponse | null
    if (!json?.compilation) return null

    const fqn = json.compilation.fullyQualifiedName ?? null
    const colon = fqn ? fqn.lastIndexOf(':') : -1
    const target = colon > 0 ? fqn!.slice(0, colon) : null
    const name = json.compilation.name || (colon >= 0 ? fqn!.slice(colon + 1) : null) || null
    const license = (target ? json.metadata?.sources?.[target]?.license : null) ?? null
    const libs = json.compilation.compilerSettings?.libraries
    const summary: SourcifyContractSummary = {
        name,
        fullyQualifiedName: fqn,
        compiler: json.compilation.compiler ?? null,
        compilerVersion: json.compilation.compilerVersion ?? null,
        license: license || null,
        optimizer: json.compilation.compilerSettings?.optimizer ?? null,
        hasConstructorArgs: Boolean(json.creationBytecode?.transformationValues?.constructorArguments),
        hasLibraries: Boolean(libs && Object.keys(libs).length > 0),
    }
    setCachedSummary(key, {summary, expiresAt: Date.now() + SUMMARY_TTL_MS})
    return summary
}

export async function sourcifyContractSummaries(
    chainId: number,
    items: readonly {address: string; matchId?: string}[],
    concurrency = 8
): Promise<Map<string, SourcifyContractSummary>> {
    const out = new Map<string, SourcifyContractSummary>()
    if (items.length === 0) return out
    let next = 0
    const workers = Array.from({length: Math.min(concurrency, items.length)}, async () => {
        while (next < items.length) {
            const item = items[next++]
            const summary = await sourcifyContractSummary(chainId, item.address, item.matchId ?? '')
            if (summary) out.set(item.address.toLowerCase(), summary)
        }
    })
    await Promise.all(workers)
    return out
}

function setCachedAbi(key: string, entry: CachedAbi) {
    abiCache.delete(key)
    if (abiCache.size >= MAX_CACHE_ENTRIES) {
        const oldest = abiCache.keys().next().value
        if (oldest !== undefined) abiCache.delete(oldest)
    }
    abiCache.set(key, entry)
}

async function fetchOneAbi(chainId: number, address: string): Promise<{abi: unknown[] | null; implementations: string[]} | null> {
    const key = `${chainId}:${address.toLowerCase()}`
    const hit = abiCache.get(key)
    if (hit && hit.expiresAt > Date.now()) return {abi: hit.abi, implementations: hit.implementations}

    const url = `${SOURCIFY}/v2/contract/${chainId}/${address}?fields=abi,proxyResolution`
    const res = await fetch(url, {cache: 'no-store', signal: AbortSignal.timeout(ABI_TIMEOUT_MS)}).catch(() => null)
    if (!res) return null
    if (res.status === 404) {
        setCachedAbi(key, {abi: null, implementations: [], expiresAt: Date.now() + UNVERIFIED_TTL_MS})
        return {abi: null, implementations: []}
    }
    if (!res.ok) return null
    const json = (await res.json().catch(() => null)) as Pick<SourcifyContract, 'abi' | 'proxyResolution'> | null
    if (!json) return null
    const abi = Array.isArray(json.abi) ? json.abi : null
    const implementations = json.proxyResolution?.isProxy ? json.proxyResolution.implementations.map(i => i.address.toLowerCase()) : []
    setCachedAbi(key, {abi, implementations, expiresAt: Date.now() + VERIFIED_TTL_MS})
    return {abi, implementations}
}

export async function sourcifyOwnAbi(chainId: number, address: string): Promise<unknown[] | null> {
    const own = await fetchOneAbi(chainId, address)
    return own?.abi ?? null
}

export async function sourcifyAbi(chainId: number, address: string): Promise<unknown[] | null> {
    const own = await fetchOneAbi(chainId, address)
    if (!own) return null
    const impls = own.implementations.length > 0 ? await Promise.all(own.implementations.map(addr => fetchOneAbi(chainId, addr))) : []
    const merged: unknown[] = []
    for (const impl of impls) if (impl?.abi) merged.push(...impl.abi)
    if (own.abi) merged.push(...own.abi)
    return merged.length > 0 ? merged : null
}
