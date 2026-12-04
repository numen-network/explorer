import {decodeFunctionResult, encodeFunctionData, type AbiFunction, type Hex} from 'viem'

export const DEFAULT_IPFS_GATEWAY = 'https://ipfs.io/ipfs/'
export const DEFAULT_ARWEAVE_GATEWAY = 'https://arweave.net/'
export const NFT_METADATA_CONCURRENCY = 6

const RPC_TIMEOUT_MS = 8_000
const FETCH_TIMEOUT_MS = 8_000
const METADATA_MAX_BYTES = 512 * 1024
const CACHE_MAX_ENTRIES = 500

export const ERC721_TOKEN_URI_FN: AbiFunction = {
    type: 'function',
    name: 'tokenURI',
    stateMutability: 'view',
    inputs: [{name: 'tokenId', type: 'uint256'}],
    outputs: [{name: '', type: 'string'}],
}

export const ERC1155_URI_FN: AbiFunction = {
    type: 'function',
    name: 'uri',
    stateMutability: 'view',
    inputs: [{name: 'id', type: 'uint256'}],
    outputs: [{name: '', type: 'string'}],
}

export type MediaSourceKind = 'IPFS' | 'Arweave' | 'On-chain SVG' | 'On-chain' | 'HTTPS'

export interface ResolvedMedia {
    url: string
    source: MediaSourceKind
}

export interface ResolvedAnimation {
    url: string
    kind: 'video' | 'audio' | 'external'
    source: MediaSourceKind
}

export interface NftAttribute {
    traitType: string
    value: string
    displayType: string | null
}

export interface NftMetadata {
    name: string | null
    description: string | null
    image: ResolvedMedia | null
    animation: ResolvedAnimation | null
    externalUrl: string | null
    attributes: NftAttribute[]
    raw: Record<string, unknown>
}

export type NftMetadataResult =
    | {status: 'ok'; tokenUri: string; metadataUrl: string | null; source: MediaSourceKind; metadata: NftMetadata}
    | {status: 'no-rpc'}
    | {status: 'no-uri'; reason: string}
    | {status: 'error'; tokenUri: string | null; metadataUrl: string | null; reason: string}

export type ResolvedMetadataUri =
    | {kind: 'data-json'; raw: string; source: 'On-chain'}
    | {kind: 'http'; url: string; raw: string; source: 'IPFS' | 'Arweave' | 'HTTPS'}
    | {kind: 'unsupported'; raw: string}

export function normalizeIpfsGateway(raw?: string | null): string {
    const trimmed = raw?.trim()
    if (!trimmed) return DEFAULT_IPFS_GATEWAY
    try {
        const parsed = new URL(trimmed)
        if (parsed.protocol !== 'https:') return DEFAULT_IPFS_GATEWAY
        return parsed.href.endsWith('/') ? parsed.href : `${parsed.href}/`
    } catch {
        return DEFAULT_IPFS_GATEWAY
    }
}

export function nftMetadataConfig(): {rpcUrl: string | null; ipfsGateway: string} {
    const env = typeof process !== 'undefined' ? process.env : undefined
    return {
        rpcUrl: env?.PUBLIC_RPC_URL?.trim() || null,
        ipfsGateway: normalizeIpfsGateway(env?.IPFS_GATEWAY),
    }
}

function isHex(s: string): s is Hex {
    return /^0x([0-9a-fA-F]{2})*$/.test(s)
}

function stripIpfsPath(raw: string): string | null {
    const rest = raw.slice('ipfs://'.length).replace(/^\/+/, '')
    const clean = rest.toLowerCase().startsWith('ipfs/') ? rest.slice(5).replace(/^\/+/, '') : rest
    return clean || null
}

function stripArweavePath(raw: string): string | null {
    const clean = raw.slice('ar://'.length).replace(/^\/+/, '')
    return clean || null
}

function parseHttpsUrl(raw: string): string | null {
    try {
        const u = new URL(raw)
        return u.protocol === 'https:' ? u.href : null
    } catch {
        return null
    }
}

function resolveGatewayUrl(raw: string, ipfsGateway: string): {url: string; source: 'IPFS' | 'Arweave' | 'HTTPS'} | null {
    const gw = normalizeIpfsGateway(ipfsGateway)
    if (/^ipfs:\/\//i.test(raw)) {
        const path = stripIpfsPath(raw)
        return path ? {url: `${gw}${path}`, source: 'IPFS'} : null
    }
    if (/^ar:\/\//i.test(raw)) {
        const path = stripArweavePath(raw)
        return path ? {url: `${DEFAULT_ARWEAVE_GATEWAY}${path}`, source: 'Arweave'} : null
    }
    if (/^https:\/\//i.test(raw)) {
        const href = parseHttpsUrl(raw)
        return href ? {url: href, source: 'HTTPS'} : null
    }
    return null
}

// EIP-1155 replaces every {id} occurrence with the 64-char lowercase hex token id without 0x
export function substituteErc1155Uri(template: string, tokenId: string): string {
    if (!template.includes('{id}')) return template
    try {
        const hexId = BigInt(tokenId).toString(16).padStart(64, '0')
        return template.replaceAll('{id}', hexId)
    } catch {
        return template
    }
}

export function resolveMetadataUri(rawUri: string, ipfsGateway = DEFAULT_IPFS_GATEWAY): ResolvedMetadataUri {
    const raw = rawUri.trim()
    if (!raw) return {kind: 'unsupported', raw}
    if (/^data:application\/json(?:;[^,]*)?,/i.test(raw)) {
        return {kind: 'data-json', raw, source: 'On-chain'}
    }
    const remote = resolveGatewayUrl(raw, ipfsGateway)
    return remote ? {kind: 'http', url: remote.url, raw, source: remote.source} : {kind: 'unsupported', raw}
}

const DATA_IMAGE_RE = /^data:image\/(png|jpeg|jpg|gif|webp|avif|svg\+xml)((?:;[a-z0-9=+-]+)*),(.*)$/is

export function resolveMediaUrl(rawUrl: string | null | undefined, ipfsGateway = DEFAULT_IPFS_GATEWAY): ResolvedMedia | null {
    if (typeof rawUrl !== 'string') return null
    const raw = rawUrl.trim()
    if (!raw) return null

    const dataMatch = DATA_IMAGE_RE.exec(raw)
    if (dataMatch) {
        const subtype = dataMatch[1].toLowerCase()
        const params = dataMatch[2]
        const payload = dataMatch[3]
        if (subtype === 'svg+xml') {
            const isBase64 = /;base64\b/i.test(params)
            if (!isBase64 && payload.includes('<')) {
                return {url: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(payload)}`, source: 'On-chain SVG'}
            }
            return {url: raw, source: 'On-chain SVG'}
        }
        return {url: raw, source: 'On-chain'}
    }
    return resolveGatewayUrl(raw, ipfsGateway)
}

const VIDEO_EXT_RE = /\.(mp4|webm|ogv|mov)$/i
const AUDIO_EXT_RE = /\.(mp3|wav|ogg|flac|m4a|aac)$/i

export function classifyAnimationUrl(rawUrl: string | null | undefined, ipfsGateway = DEFAULT_IPFS_GATEWAY): ResolvedAnimation | null {
    if (typeof rawUrl !== 'string') return null
    const raw = rawUrl.trim()
    if (!raw) return null

    const resolved = resolveGatewayUrl(raw, ipfsGateway)
    if (!resolved) return null

    let pathname = ''
    try {
        pathname = new URL(resolved.url).pathname
    } catch {
        pathname = ''
    }
    const kind = VIDEO_EXT_RE.test(pathname) ? 'video' : AUDIO_EXT_RE.test(pathname) ? 'audio' : 'external'
    return {...resolved, kind}
}

export function resolveExternalUrl(rawUrl: string | null | undefined, ipfsGateway = DEFAULT_IPFS_GATEWAY): string | null {
    if (typeof rawUrl !== 'string') return null
    const raw = rawUrl.trim()
    return raw ? (resolveGatewayUrl(raw, ipfsGateway)?.url ?? null) : null
}

function decodeBase64Utf8(b64: string): string {
    const clean = b64.replace(/\s+/g, '')
    const binary = atob(clean)
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
    return new TextDecoder('utf-8').decode(bytes)
}

export function decodeDataJsonUri(uri: string): unknown {
    const match = /^data:application\/json((?:;[^,]*)?),(.*)$/is.exec(uri.trim())
    if (!match) throw new Error('Invalid JSON data URI')
    const params = match[1]
    const payload = match[2]
    if (payload.length > METADATA_MAX_BYTES * 2) throw new Error('Metadata exceeds size limit')
    if (/;base64\b/i.test(params)) {
        const text = decodeBase64Utf8(payload)
        if (text.length > METADATA_MAX_BYTES) throw new Error('Metadata exceeds size limit')
        return JSON.parse(text)
    }
    try {
        return JSON.parse(payload)
    } catch {
        const decoded = decodeURIComponent(payload)
        if (decoded.length > METADATA_MAX_BYTES) throw new Error('Metadata exceeds size limit')
        return JSON.parse(decoded)
    }
}

function formatNumber(n: number): string {
    return Number.isInteger(n) ? n.toLocaleString('en-US') : String(n)
}

function formatUtcDate(seconds: number): string | null {
    const ms = Math.abs(seconds) > 1e12 ? seconds : seconds * 1000
    const d = new Date(ms)
    if (Number.isNaN(d.getTime())) return null
    const y = d.getUTCFullYear()
    const m = String(d.getUTCMonth() + 1).padStart(2, '0')
    const day = String(d.getUTCDate()).padStart(2, '0')
    return `${y}-${m}-${day}`
}

export function formatAttributeValue(rawValue: unknown, displayType?: string | null, maxValue?: unknown): string | null {
    if (rawValue === null || rawValue === undefined) return null
    const dt = typeof displayType === 'string' ? displayType.trim().toLowerCase() : null
    const num = typeof rawValue === 'number' ? rawValue : typeof rawValue === 'string' && /^-?\d+(?:\.\d+)?$/.test(rawValue.trim()) ? Number(rawValue.trim()) : null
    const maxNum = typeof maxValue === 'number' ? maxValue : typeof maxValue === 'string' && /^-?\d+(?:\.\d+)?$/.test(maxValue.trim()) ? Number(maxValue.trim()) : null

    if (dt === 'date' && num != null && Number.isFinite(num)) {
        return formatUtcDate(num) ?? String(rawValue)
    }
    if (dt === 'boost_percentage' && num != null && Number.isFinite(num)) {
        return `${num >= 0 ? '+' : ''}${formatNumber(num)}%`
    }
    if (dt === 'boost_number' && num != null && Number.isFinite(num)) {
        return `${num >= 0 ? '+' : ''}${formatNumber(num)}`
    }
    if (num != null && Number.isFinite(num) && maxNum != null && Number.isFinite(maxNum)) {
        return `${formatNumber(num)} / ${formatNumber(maxNum)}`
    }
    if (typeof rawValue === 'string') {
        const trimmed = rawValue.trim()
        return trimmed || null
    }
    if (typeof rawValue === 'number') {
        return Number.isFinite(rawValue) ? formatNumber(rawValue) : null
    }
    if (typeof rawValue === 'boolean') return rawValue ? 'True' : 'False'
    if (Array.isArray(rawValue)) {
        const joined = rawValue
            .map(v => formatAttributeValue(v))
            .filter((v): v is string => v != null)
            .join(', ')
        return joined || null
    }
    return JSON.stringify(rawValue)
}

function extractAttributes(raw: Record<string, unknown>): NftAttribute[] {
    const out: NftAttribute[] = []
    if (Array.isArray(raw.attributes)) {
        for (const entry of raw.attributes) {
            if (!entry || typeof entry !== 'object') continue
            const item = entry as Record<string, unknown>
            const dt = typeof item.display_type === 'string' ? item.display_type.trim() || null : null
            const value = formatAttributeValue(item.value, dt, item.max_value)
            if (value == null) continue
            const rawTrait = typeof item.trait_type === 'string' ? item.trait_type.trim() : typeof item.name === 'string' ? item.name.trim() : ''
            out.push({traitType: rawTrait || 'Property', value, displayType: dt})
        }
    }
    if (out.length === 0 && raw.properties && typeof raw.properties === 'object' && !Array.isArray(raw.properties)) {
        for (const [key, entry] of Object.entries(raw.properties as Record<string, unknown>)) {
            if (entry === null || entry === undefined) continue
            if (typeof entry === 'object' && !Array.isArray(entry)) {
                const obj = entry as Record<string, unknown>
                const label = typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim() : key
                const dt = typeof obj.display_type === 'string' ? obj.display_type.trim() || null : null
                const val = formatAttributeValue(obj.display_value ?? obj.value, dt, obj.max_value)
                if (val != null) out.push({traitType: label, value: val, displayType: dt})
                continue
            }
            if (Array.isArray(entry) && entry.some(e => typeof e === 'object' && e !== null)) continue
            const val = formatAttributeValue(entry)
            if (val != null) out.push({traitType: key, value: val, displayType: null})
        }
    }
    return out
}

function trimString(v: unknown): string | null {
    if (typeof v !== 'string') return null
    const t = v.trim()
    return t || null
}

function resolveRawImage(raw: Record<string, unknown>, ipfsGateway: string): ResolvedMedia | null {
    const direct = resolveMediaUrl(trimString(raw.image) ?? trimString(raw.image_url), ipfsGateway)
    if (direct) return direct
    const svgData = trimString(raw.image_data)
    if (svgData) {
        if (svgData.startsWith('<svg')) {
            return {url: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgData)}`, source: 'On-chain SVG'}
        }
        return resolveMediaUrl(svgData, ipfsGateway)
    }
    return null
}

export function normalizeNftMetadata(raw: unknown, ipfsGateway = DEFAULT_IPFS_GATEWAY): NftMetadata | null {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
    const obj = raw as Record<string, unknown>
    return {
        name: trimString(obj.name),
        description: trimString(obj.description),
        image: resolveRawImage(obj, ipfsGateway),
        animation: classifyAnimationUrl(trimString(obj.animation_url), ipfsGateway),
        externalUrl: resolveExternalUrl(trimString(obj.external_url), ipfsGateway),
        attributes: extractAttributes(obj),
        raw: obj,
    }
}

function combinedSignal(timeoutMs: number, caller?: AbortSignal): AbortSignal {
    const timeout = AbortSignal.timeout(timeoutMs)
    if (!caller) return timeout
    if (typeof AbortSignal.any === 'function') return AbortSignal.any([caller, timeout])
    return caller
}

export async function fetchTokenUri({
    rpcUrl,
    contract,
    tokenId,
    standard,
    signal,
}: {
    rpcUrl: string
    contract: string
    tokenId: string
    standard: string
    signal?: AbortSignal
}): Promise<{ok: true; uri: string} | {ok: false; empty?: boolean; reason: string}> {
    const fn = standard === 'ERC1155' ? ERC1155_URI_FN : ERC721_TOKEN_URI_FN
    let calldata: Hex
    try {
        calldata = encodeFunctionData({abi: [fn], functionName: fn.name, args: [BigInt(tokenId)]})
    } catch {
        return {ok: false, reason: 'Invalid token ID'}
    }

    let res: Response
    try {
        res = await fetch(rpcUrl, {
            method: 'POST',
            headers: {'content-type': 'application/json'},
            body: JSON.stringify({
                jsonrpc: '2.0',
                id: 1,
                method: 'eth_call',
                params: [{to: contract, data: calldata}, 'latest'],
            }),
            signal: combinedSignal(RPC_TIMEOUT_MS, signal),
        })
    } catch {
        return {ok: false, reason: signal?.aborted ? 'Request cancelled' : 'RPC request failed'}
    }

    if (!res.ok) return {ok: false, reason: `RPC HTTP ${res.status}`}

    let payload: {result?: unknown; error?: {message?: string}}
    try {
        payload = await res.json()
    } catch {
        return {ok: false, reason: 'Invalid RPC response'}
    }

    if (payload.error) {
        const msg = payload.error.message?.trim()
        return {ok: false, reason: msg || 'Token URI call reverted'}
    }
    if (typeof payload.result !== 'string' || !isHex(payload.result) || payload.result === '0x') {
        return {ok: false, empty: true, reason: 'Empty token URI'}
    }

    try {
        const decoded = decodeFunctionResult({abi: [fn], functionName: fn.name, data: payload.result}) as unknown
        if (typeof decoded !== 'string') return {ok: false, reason: 'Unexpected token URI type'}
        const rawUri = decoded.trim()
        if (!rawUri) return {ok: false, empty: true, reason: 'Empty token URI'}
        const finalUri = standard === 'ERC1155' ? substituteErc1155Uri(rawUri, tokenId) : rawUri
        return {ok: true, uri: finalUri}
    } catch {
        return {ok: false, reason: 'Failed to decode token URI'}
    }
}

async function readTextCapped(res: Response, maxBytes: number): Promise<string> {
    const lengthHeader = res.headers.get('content-length')
    if (lengthHeader != null && Number(lengthHeader) > maxBytes) {
        throw new Error('Metadata exceeds 512 KB limit')
    }
    if (!res.body) {
        const text = await res.text()
        if (new TextEncoder().encode(text).byteLength > maxBytes) {
            throw new Error('Metadata exceeds 512 KB limit')
        }
        return text
    }
    const reader = res.body.getReader()
    const chunks: Uint8Array[] = []
    let total = 0
    try {
        while (true) {
            const {done, value} = await reader.read()
            if (done) break
            total += value.byteLength
            if (total > maxBytes) {
                await reader.cancel()
                throw new Error('Metadata exceeds 512 KB limit')
            }
            chunks.push(value)
        }
    } finally {
        reader.releaseLock()
    }
    const merged = new Uint8Array(total)
    let offset = 0
    for (const chunk of chunks) {
        merged.set(chunk, offset)
        offset += chunk.byteLength
    }
    return new TextDecoder('utf-8').decode(merged)
}

async function fetchMetadataJson(url: string, signal?: AbortSignal): Promise<unknown> {
    const res = await fetch(url, {
        headers: {accept: 'application/json, text/plain;q=0.9, */*;q=0.8'},
        signal: combinedSignal(FETCH_TIMEOUT_MS, signal),
    })
    if (!res.ok) throw new Error(`Metadata HTTP ${res.status}`)
    const text = await readTextCapped(res, METADATA_MAX_BYTES)
    return JSON.parse(text)
}

const metadataCache = new Map<string, NftMetadataResult>()

export function clearNftMetadataCache() {
    metadataCache.clear()
}

function cacheKey(rpcUrl: string, standard: string, contract: string, tokenId: string, ipfsGateway: string): string {
    return `${rpcUrl}|${standard}|${contract.toLowerCase()}|${tokenId}|${ipfsGateway}`
}

function setCached(key: string, value: NftMetadataResult) {
    if (metadataCache.size >= CACHE_MAX_ENTRIES) {
        const oldest = metadataCache.keys().next().value
        if (oldest !== undefined) metadataCache.delete(oldest)
    }
    metadataCache.set(key, value)
}

export function peekNftMetadata({
    rpcUrl,
    ipfsGateway = DEFAULT_IPFS_GATEWAY,
    contract,
    tokenId,
    standard,
}: {
    rpcUrl: string | null
    ipfsGateway?: string
    contract: string
    tokenId: string
    standard: string
}): NftMetadataResult | undefined {
    if (!rpcUrl) return {status: 'no-rpc'}
    return metadataCache.get(cacheKey(rpcUrl, standard, contract, tokenId, normalizeIpfsGateway(ipfsGateway)))
}

async function loadNftMetadataUncached({
    rpcUrl,
    ipfsGateway,
    contract,
    tokenId,
    standard,
    signal,
}: {
    rpcUrl: string
    ipfsGateway: string
    contract: string
    tokenId: string
    standard: string
    signal?: AbortSignal
}): Promise<NftMetadataResult> {
    const uriRes = await fetchTokenUri({rpcUrl, contract, tokenId, standard, signal})
    if (!uriRes.ok) {
        if (uriRes.empty) return {status: 'no-uri', reason: uriRes.reason}
        return {status: 'error', tokenUri: null, metadataUrl: null, reason: uriRes.reason}
    }

    const tokenUri = uriRes.uri
    const resolved = resolveMetadataUri(tokenUri, ipfsGateway)
    switch (resolved.kind) {
        case 'unsupported':
            return {status: 'error', tokenUri, metadataUrl: null, reason: 'Unsupported URI scheme'}
        case 'data-json': {
            try {
                const json = decodeDataJsonUri(resolved.raw)
                const metadata = normalizeNftMetadata(json, ipfsGateway)
                if (!metadata) return {status: 'error', tokenUri, metadataUrl: null, reason: 'Invalid metadata JSON'}
                return {status: 'ok', tokenUri, metadataUrl: null, source: resolved.source, metadata}
            } catch (e) {
                return {
                    status: 'error',
                    tokenUri,
                    metadataUrl: null,
                    reason: e instanceof Error ? e.message : 'Failed to parse data URI metadata',
                }
            }
        }
        case 'http': {
            try {
                const json = await fetchMetadataJson(resolved.url, signal)
                const metadata = normalizeNftMetadata(json, ipfsGateway)
                if (!metadata) return {status: 'error', tokenUri, metadataUrl: resolved.url, reason: 'Invalid metadata JSON'}
                return {status: 'ok', tokenUri, metadataUrl: resolved.url, source: resolved.source, metadata}
            } catch (e) {
                return {
                    status: 'error',
                    tokenUri,
                    metadataUrl: resolved.url,
                    reason: e instanceof Error ? e.message : 'Metadata request failed',
                }
            }
        }
    }
}

export async function fetchNftMetadata({
    rpcUrl,
    ipfsGateway = DEFAULT_IPFS_GATEWAY,
    contract,
    tokenId,
    standard,
    signal,
    bypassCache = false,
}: {
    rpcUrl: string | null
    ipfsGateway?: string
    contract: string
    tokenId: string
    standard: string
    signal?: AbortSignal
    bypassCache?: boolean
}): Promise<NftMetadataResult> {
    if (!rpcUrl) return {status: 'no-rpc'}
    const gw = normalizeIpfsGateway(ipfsGateway)
    const key = cacheKey(rpcUrl, standard, contract, tokenId, gw)

    if (bypassCache) {
        metadataCache.delete(key)
    } else {
        const cached = metadataCache.get(key)
        if (cached) return cached
    }

    const result = await loadNftMetadataUncached({rpcUrl, ipfsGateway: gw, contract, tokenId, standard, signal})
    if (!signal?.aborted) setCached(key, result)
    return result
}

export async function runWithConcurrency<T>(
    items: readonly T[],
    limit: number,
    signal: AbortSignal,
    worker: (item: T) => Promise<void>
): Promise<void> {
    if (items.length === 0 || signal.aborted) return
    let next = 0
    const count = Math.min(Math.max(1, limit), items.length)
    await Promise.all(
        Array.from({length: count}, async () => {
            while (!signal.aborted) {
                const index = next++
                if (index >= items.length) break
                await worker(items[index])
            }
        })
    )
}
