import {http, HttpResponse} from 'msw'

const BASE = 'https://api.geckoterminal.com/api/v2/networks/:network'

export interface MockUniswapPool {
    address: string
    name: string
    dex: string
    fee?: string
    quoteSymbol: string
    tvlUsd: number
    vol24hUsd?: number
    spotPriceUsd?: number
    // [utcDay YYYY-MM-DD, closeUsd, volumeUsd]
    candles: [day: string, close: number, volume: number][]
}

export function uniswapPools(pools: MockUniswapPool[]) {
    const byAddr = new Map(pools.map(p => [p.address.toLowerCase(), p]))
    return [
        http.get(`${BASE}/tokens/:token/pools`, ({params}) => {
            const network = String(params.network)
            const token = String(params.token).toLowerCase()
            return HttpResponse.json({
                data: pools.map(p => ({
                    id: `${network}_${p.address.toLowerCase()}`,
                    type: 'pool',
                    attributes: {
                        address: p.address.toLowerCase(),
                        name: p.name,
                        pool_fee_percentage: p.fee,
                        reserve_in_usd: String(p.tvlUsd),
                        base_token_price_usd: p.spotPriceUsd != null ? String(p.spotPriceUsd) : undefined,
                        volume_usd: {h24: String(p.vol24hUsd ?? 0)},
                    },
                    relationships: {
                        base_token: {data: {id: `${network}_${token}`, type: 'token'}},
                        quote_token: {data: {id: `${network}_0xquote`, type: 'token'}},
                        dex: {data: {id: p.dex, type: 'dex'}},
                    },
                })),
            })
        }),
        http.get(`${BASE}/pools/:pool/ohlcv/day`, ({params}) => {
            const hit = byAddr.get(String(params.pool).toLowerCase())
            if (!hit) return HttpResponse.json({error: 'not found'}, {status: 404})
            const list = [...hit.candles]
                .sort(([a], [b]) => b.localeCompare(a))
                .map(([day, close, vol]) => [Math.floor(Date.parse(`${day}T00:00:00Z`) / 1000), close, close, close, close, vol])
            return HttpResponse.json({
                data: {type: 'ohlcv_request_response', attributes: {ohlcv_list: list}},
                meta: {base: {symbol: 'NUMN'}, quote: {symbol: hit.quoteSymbol}},
            })
        }),
    ]
}

export const uniswapDown = [
    http.get(`${BASE}/tokens/:token/pools`, () => HttpResponse.error()),
    http.get(`${BASE}/pools/:pool/ohlcv/day`, () => HttpResponse.error()),
]
