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
    abi: unknown[] | null
    proxyResolution: {isProxy: boolean; proxyType: string | null; implementations: {address: string; name?: string}[]} | null
}

export type SourcifyLookup = {status: 'verified'; contract: SourcifyContract} | {status: 'unverified'} | {status: 'unavailable'; reason: string}

// a 404 is Sourcify's answer for a contract nobody verified, any other failure leaves the question open
export async function sourcifyContract(chainId: number, address: string): Promise<SourcifyLookup> {
    const url = `${SOURCIFY}/v2/contract/${chainId}/${address}?fields=compilation,sources,abi,proxyResolution`
    const res = await fetch(url, {cache: 'no-store', signal: AbortSignal.timeout(10_000)}).catch((e: Error) => e)
    if (res instanceof Error) return {status: 'unavailable', reason: res.message}
    if (res.status === 404) return {status: 'unverified'}
    if (!res.ok) return {status: 'unavailable', reason: (await res.json().catch(() => null))?.message ?? `HTTP ${res.status}`}
    return {status: 'verified', contract: await res.json()}
}

export const sourcifyRepoUrl = (chainId: number, address: string) => `https://repo.sourcify.dev/${chainId}/${address}`

const ABI_TIMEOUT_MS = 3_000
const VERIFIED_TTL_MS = 60 * 60 * 1000
const UNVERIFIED_TTL_MS = 5 * 60 * 1000
const MAX_CACHE_ENTRIES = 500

interface CachedAbi {
    abi: unknown[] | null
    implementations: string[]
    expiresAt: number
}

const abiCache = new Map<string, CachedAbi>()

export function clearSourcifyAbiCache() {
    abiCache.clear()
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
