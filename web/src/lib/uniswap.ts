import type {UniswapConfig} from './config'
import {fmtInt, truncFixed} from './format'

const FRESH_TTL_MS = 5 * 60 * 1000
const FAIL_TTL_MS = 30 * 1000
const FETCH_TIMEOUT_MS = 6_000
const MAX_POOLS = 12
const OHLCV_CONCURRENCY = 2
const WINDOW_DAYS = 30
const DAY_MS = 86_400_000

function defaultApiBase(): string {
    const raw = typeof process !== 'undefined' ? process.env.GECKOTERMINAL_URL : undefined
    return (raw && raw.trim() ? raw.trim() : 'https://api.geckoterminal.com').replace(/\/$/, '')
}

interface RawPoolAttributes {
    address?: unknown
    name?: unknown
    pool_fee_percentage?: unknown
    reserve_in_usd?: unknown
    base_token_price_usd?: unknown
    quote_token_price_usd?: unknown
    volume_usd?: {h24?: unknown}
}

interface RawPoolRelationship {
    data?: {id?: unknown}
}

interface RawPool {
    attributes?: RawPoolAttributes
    relationships?: {
        dex?: RawPoolRelationship
        base_token?: RawPoolRelationship
        quote_token?: RawPoolRelationship
    }
}

interface RawOhlcvResponse {
    data?: {
        attributes?: {
            ohlcv_list?: unknown
        }
    }
    meta?: {
        base?: {symbol?: unknown}
        quote?: {symbol?: unknown}
    }
}

export interface RawUniswapPool {
    address: string
    name: string
    dex: string
    fee: string | null
    counterSymbol: string | null
    tvlUsd: number
    vol24hUsd: number
    spotPriceUsd: number | null
    // [utcDay YYYY-MM-DD, closeUsd, volumeUsd]
    candles: [day: string, close: number, volume: number][]
}

export interface UniswapSeriesItem {
    id: string
    isAll: boolean
    pair: string
    tag: string
    href: string
    vol30dUsd: number
    vol30dLabel: string
    tvlUsd: number
    tvlLabel: string
    latestPriceUsd: number | null
    latestPriceLabel: string
    dates: string[]
    labels: string[]
    prices: (number | null)[]
    volumes: (number | null)[]
    priceTips: string[]
    volumeTips: string[]
}

export interface UniswapPanelData {
    items: UniswapSeriesItem[]
    poolCount: number
}

interface CacheEntry {
    pools: RawUniswapPool[] | null
    expiresAt: number
}

const cache = new Map<string, CacheEntry>()
const inflight = new Map<string, Promise<RawUniswapPool[] | null>>()

export function clearUniswapCache(): void {
    cache.clear()
    inflight.clear()
}

const trimZeros = (fixed: string) => fixed.replace(/\.0+$/, '').replace(/(\.\d*[1-9])0+$/, '$1')

function fmtGrouped(fixed: string): string {
    const [whole, frac] = trimZeros(fixed).split('.')
    return frac ? `${fmtInt(whole)}.${frac}` : fmtInt(whole)
}

function parseNum(raw: unknown): number {
    const n = typeof raw === 'number' ? raw : typeof raw === 'string' ? Number(raw) : NaN
    return Number.isFinite(n) && n >= 0 ? n : 0
}

function parsePositive(raw: unknown): number | null {
    const n = parseNum(raw)
    return n > 0 ? n : null
}

function versionOf(dex: string): string {
    const match = /uniswap-(v\d+)/i.exec(dex)
    return match ? match[1].toLowerCase() : ''
}

function feeOf(name: string, rawFee: unknown): string | null {
    if (typeof rawFee === 'string' && rawFee.trim().length > 0) {
        const clean = rawFee.trim().replace(/%$/, '')
        return clean ? `${clean}%` : null
    }
    const match = /(\d+(?:\.\d+)?%)\s*$/.exec(name)
    return match ? match[1] : null
}

function inferCounterSymbol(name: string, tokenSymbol: string): string {
    const stripped = name.replace(/\s+\d+(?:\.\d+)?%\s*$/, '').trim()
    const parts = stripped.split('/').map(s => s.trim()).filter(Boolean)
    if (parts.length === 2) {
        if (parts[0].toLowerCase() === tokenSymbol.toLowerCase()) return parts[1]
        if (parts[1].toLowerCase() === tokenSymbol.toLowerCase()) return parts[0]
        return parts[1]
    }
    return stripped || '?'
}

// shortens a dollar value by truncation without rounding up
export function fmtUsdCompact(v: number): string {
    if (!Number.isFinite(v) || v <= 0) return '$0'
    if (v >= 1_000_000_000) return `$${trimZeros(truncFixed(v / 1_000_000_000, 2))}B`
    if (v >= 1_000_000) return `$${trimZeros(truncFixed(v / 1_000_000, 2))}M`
    if (v >= 1_000) return `$${trimZeros(truncFixed(v / 1_000, 2))}K`
    if (v >= 0.01) return `$${trimZeros(truncFixed(v, 2))}`
    return fmtUsdPrice(v)
}

export function fmtUsdVolume(v: number | null): string {
    if (v == null || !Number.isFinite(v)) return '—'
    if (v <= 0) return '$0'
    if (v >= 0.01) return `$${fmtGrouped(truncFixed(v, 2))}`
    return fmtUsdPrice(v)
}

export function fmtUsdPrice(v: number | null): string {
    if (v == null || !Number.isFinite(v)) return '—'
    if (v <= 0) return '$0'
    if (v >= 1) return `$${fmtGrouped(truncFixed(v, 4))}`
    const digits = Math.max(4, Math.floor(-Math.log10(v)) + 4)
    return `$${trimZeros(truncFixed(v, Math.min(digits, 12)))}`
}

function buildWindowDays(endDay: string): string[] {
    const end = Date.parse(`${endDay}T00:00:00Z`)
    if (!Number.isFinite(end)) return []
    return Array.from({length: WINDOW_DAYS}, (_, i) => new Date(end - (WINDOW_DAYS - 1 - i) * DAY_MS).toISOString().slice(0, 10))
}

function parseCandles(raw: unknown): [day: string, close: number, volume: number][] {
    if (!Array.isArray(raw)) return []
    const byDay = new Map<string, [close: number, volume: number]>()
    for (const row of raw) {
        if (!Array.isArray(row) || row.length < 6) continue
        const ts = Number(row[0])
        const close = Number(row[4])
        const volume = Number(row[5])
        if (!Number.isFinite(ts) || !Number.isFinite(close) || close <= 0 || !Number.isFinite(volume) || volume < 0) continue
        const day = new Date(ts * 1000).toISOString().slice(0, 10)
        byDay.set(day, [close, volume])
    }
    return [...byDay.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([day, [close, volume]]) => [day, close, volume])
}

async function fetchJson<T>(url: string): Promise<T | null> {
    const res = await fetch(url, {
        cache: 'no-store',
        headers: {Accept: 'application/json'},
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    }).catch(() => null)
    if (!res || !res.ok) return null
    return (await res.json().catch(() => null)) as T | null
}

async function mapConcurrent<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
    const out: R[] = new Array(items.length)
    let cursor = 0
    const worker = async () => {
        while (cursor < items.length) {
            const i = cursor++
            out[i] = await fn(items[i])
        }
    }
    await Promise.all(Array.from({length: Math.min(limit, items.length)}, worker))
    return out
}

async function fetchRawPools(cfg: UniswapConfig, apiBase: string): Promise<RawUniswapPool[] | null> {
    const token = cfg.token.toLowerCase()
    const list = await fetchJson<{data?: RawPool[]}>(`${apiBase}/api/v2/networks/${cfg.network}/tokens/${token}/pools?page=1`)
    if (!list || !Array.isArray(list.data)) return null

    const tokenKey = `${cfg.network}_${token}`
    const candidates = list.data
        .flatMap(entry => {
            const attr = entry.attributes
            const dex = typeof entry.relationships?.dex?.data?.id === 'string' ? entry.relationships.dex.data.id : ''
            const address = typeof attr?.address === 'string' ? attr.address.toLowerCase() : ''
            const name = typeof attr?.name === 'string' ? attr.name.trim() : ''
            if (!address || !dex.toLowerCase().startsWith('uniswap-')) return []
            const baseId = typeof entry.relationships?.base_token?.data?.id === 'string' ? entry.relationships.base_token.data.id.toLowerCase() : ''
            const quoteId = typeof entry.relationships?.quote_token?.data?.id === 'string' ? entry.relationships.quote_token.data.id.toLowerCase() : ''
            const spotPriceUsd =
                baseId === tokenKey
                    ? parsePositive(attr?.base_token_price_usd)
                    : quoteId === tokenKey
                      ? parsePositive(attr?.quote_token_price_usd)
                      : null
            return [
                {
                    address,
                    name,
                    dex,
                    fee: feeOf(name, attr?.pool_fee_percentage),
                    tvlUsd: parseNum(attr?.reserve_in_usd),
                    vol24hUsd: parseNum(attr?.volume_usd?.h24),
                    spotPriceUsd,
                },
            ]
        })
        .sort((a, b) => b.vol24hUsd - a.vol24hUsd || b.tvlUsd - a.tvlUsd || a.address.localeCompare(b.address))
        .slice(0, MAX_POOLS)

    if (candidates.length === 0) return []

    return mapConcurrent(candidates, OHLCV_CONCURRENCY, async p => {
        const ohlcv = await fetchJson<RawOhlcvResponse>(
            `${apiBase}/api/v2/networks/${cfg.network}/pools/${p.address}/ohlcv/day?aggregate=1&limit=${WINDOW_DAYS}&currency=usd&token=${token}&include_empty_intervals=true`
        )
        const counterSymbol = typeof ohlcv?.meta?.quote?.symbol === 'string' && ohlcv.meta.quote.symbol.trim() ? ohlcv.meta.quote.symbol.trim() : null
        return {
            ...p,
            counterSymbol,
            candles: parseCandles(ohlcv?.data?.attributes?.ohlcv_list),
        }
    })
}

export function buildUniswapPanel(rawPools: RawUniswapPool[], cfg: UniswapConfig, endDay: string, symbol: string): UniswapPanelData {
    const dates = buildWindowDays(endDay)
    const labels = dates.map(d => d.slice(5))
    const firstDay = dates[0] ?? ''

    const prepared = rawPools.map(pool => {
        const byDay = new Map<string, [close: number, volume: number]>()
        let priorClose: number | null = null
        for (const [day, close, volume] of pool.candles) {
            if (day < firstDay) priorClose = close
            else byDay.set(day, [close, volume])
        }

        const prices: (number | null)[] = []
        const volumes: (number | null)[] = []
        let lastClose = priorClose
        let vol30d = 0
        for (const day of dates) {
            const hit = byDay.get(day)
            if (hit) {
                lastClose = hit[0]
                vol30d += hit[1]
                prices.push(hit[0])
                volumes.push(hit[1])
            } else if (lastClose != null) {
                prices.push(lastClose)
                volumes.push(0)
            } else {
                prices.push(null)
                volumes.push(null)
            }
        }

        const latestPriceUsd = lastClose ?? pool.spotPriceUsd
        const counter = pool.counterSymbol ?? inferCounterSymbol(pool.name, symbol)
        const tag = [versionOf(pool.dex), pool.fee].filter(Boolean).join(' ')
        const item: UniswapSeriesItem = {
            id: pool.address,
            isAll: false,
            pair: `${symbol} / ${counter}`,
            tag: tag || 'v2',
            href: `https://app.uniswap.org/explore/pools/${cfg.network}/${pool.address}`,
            vol30dUsd: vol30d,
            vol30dLabel: fmtUsdCompact(vol30d),
            tvlUsd: pool.tvlUsd,
            tvlLabel: fmtUsdCompact(pool.tvlUsd),
            latestPriceUsd,
            latestPriceLabel: fmtUsdPrice(latestPriceUsd),
            dates,
            labels,
            prices,
            volumes,
            priceTips: prices.map(fmtUsdPrice),
            volumeTips: volumes.map(fmtUsdVolume),
        }
        return {item, byDay, priorClose}
    })

    prepared.sort((a, b) => b.item.vol30dUsd - a.item.vol30dUsd || b.item.tvlUsd - a.item.tvlUsd || a.item.id.localeCompare(b.item.id))
    const poolItems = prepared.map(p => p.item)

    if (poolItems.length <= 1) {
        return {items: poolItems, poolCount: poolItems.length}
    }

    const prices: (number | null)[] = []
    const volumes: (number | null)[] = []
    let lastPrice: number | null = prepared.find(p => p.priorClose != null)?.priorClose ?? null
    let totalVol30d = 0

    for (const day of dates) {
        let volSum = 0
        let weighted = 0
        let fallbackClose: number | null = null
        let anyPoolExisted = false
        for (const {byDay, priorClose} of prepared) {
            if (priorClose != null) anyPoolExisted = true
            const hit = byDay.get(day)
            if (hit) {
                anyPoolExisted = true
                fallbackClose ??= hit[0]
                if (hit[1] > 0) {
                    volSum += hit[1]
                    weighted += hit[0] * hit[1]
                }
            }
        }
        if (volSum > 0) {
            const vwap = weighted / volSum
            lastPrice = vwap
            totalVol30d += volSum
            prices.push(vwap)
            volumes.push(volSum)
        } else if (anyPoolExisted || lastPrice != null) {
            lastPrice ??= fallbackClose
            prices.push(lastPrice)
            volumes.push(0)
        } else {
            prices.push(null)
            volumes.push(null)
        }
    }

    const totalTvl = poolItems.reduce((sum, p) => sum + p.tvlUsd, 0)
    const fallbackPrice = poolItems.find(p => p.latestPriceUsd != null)?.latestPriceUsd ?? null
    const latestPriceUsd = lastPrice ?? fallbackPrice

    const allItem: UniswapSeriesItem = {
        id: 'all',
        isAll: true,
        pair: 'All',
        tag: `${poolItems.length} pools`,
        href: `https://app.uniswap.org/explore/tokens/${cfg.network}/${cfg.token}`,
        vol30dUsd: totalVol30d,
        vol30dLabel: fmtUsdCompact(totalVol30d),
        tvlUsd: totalTvl,
        tvlLabel: fmtUsdCompact(totalTvl),
        latestPriceUsd,
        latestPriceLabel: fmtUsdPrice(latestPriceUsd),
        dates,
        labels,
        prices,
        volumes,
        priceTips: prices.map(fmtUsdPrice),
        volumeTips: volumes.map(fmtUsdVolume),
    }

    return {items: [allItem, ...poolItems], poolCount: poolItems.length}
}

export async function loadUniswapPools(cfg: UniswapConfig, endDay: string, symbol: string, apiBase = defaultApiBase()): Promise<UniswapPanelData | null> {
    const key = `${apiBase}|${cfg.network}|${cfg.token.toLowerCase()}`
    const now = Date.now()
    const cached = cache.get(key)
    let raw: RawUniswapPool[] | null

    if (cached && now < cached.expiresAt) {
        raw = cached.pools
    } else {
        let pending = inflight.get(key)
        if (!pending) {
            pending = fetchRawPools(cfg, apiBase)
                .then(pools => {
                    if (pools != null) {
                        cache.set(key, {pools, expiresAt: Date.now() + FRESH_TTL_MS})
                        return pools
                    }
                    const fallback = cache.get(key)?.pools ?? null
                    cache.set(key, {pools: fallback, expiresAt: Date.now() + FAIL_TTL_MS})
                    return fallback
                })
                .finally(() => {
                    inflight.delete(key)
                })
            inflight.set(key, pending)
        }
        raw = await pending
    }

    if (raw == null) return null
    return buildUniswapPanel(raw, cfg, endDay, symbol)
}
