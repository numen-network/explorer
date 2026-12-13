import {afterEach, describe, expect, it, vi} from 'vitest'
import {buildUniswapPanel, clearUniswapCache, fmtUsdCompact, fmtUsdPrice, fmtUsdVolume, loadUniswapPools, type RawUniswapPool} from './uniswap'

const CFG = {network: 'base', token: '0xC947c4c1AA52D1651CeE45d63C7f08aAa140aDF3'}
const END_DAY = '2026-12-13'

const pool = (over: Partial<RawUniswapPool> & Pick<RawUniswapPool, 'address' | 'name' | 'dex'>): RawUniswapPool => ({
    fee: null,
    counterSymbol: null,
    tvlUsd: 0,
    vol24hUsd: 0,
    spotPriceUsd: null,
    candles: [],
    ...over,
})

afterEach(() => {
    clearUniswapCache()
    vi.restoreAllMocks()
})

describe('USD formatters', () => {
    it('truncates compact and price figures without rounding up', () => {
        expect(fmtUsdCompact(0)).toBe('$0')
        expect(fmtUsdCompact(7376.99)).toBe('$7.37K')
        expect(fmtUsdCompact(99.999)).toBe('$99.99')
        expect(fmtUsdPrice(0.00051698)).toBe('$0.0005169')
        expect(fmtUsdPrice(1.99999)).toBe('$1.9999')
        expect(fmtUsdVolume(null)).toBe('—')
        expect(fmtUsdVolume(0)).toBe('$0')
        expect(fmtUsdVolume(0.005976)).toBe('$0.005976')
        expect(fmtUsdVolume(4443.549)).toBe('$4,443.54')
    })
})

describe('buildUniswapPanel', () => {
    it('sorts pools by 30d volume, builds All with VWAP and summed volume, and keeps pre-launch days null', () => {
        const raw: RawUniswapPool[] = [
            pool({
                address: '0x81fc60b77e91699001fbb45265774ffc1767806d',
                name: 'NUMN / USDC',
                dex: 'uniswap-v2-base',
                counterSymbol: 'USDC',
                tvlUsd: 1000,
                vol24hUsd: 50,
                candles: [
                    ['2026-12-12', 0.0005, 100],
                    ['2026-12-13', 0.0006, 50],
                ],
            }),
            pool({
                address: '0x5602e17d192cd9ec52b839c1f8a32f29f55ee4b1',
                name: 'NUMN / USDC 1%',
                dex: 'uniswap-v3-base',
                fee: '1%',
                counterSymbol: 'USDC',
                tvlUsd: 2500,
                vol24hUsd: 0,
                candles: [
                    ['2026-12-11', 0.001, 400],
                    ['2026-12-12', 0.001, 300],
                ],
            }),
            pool({
                address: '0xfb93ee22a421dcccadc9c8cc7d9875374d30ee5e1075dc73009b360bb45e2382',
                name: 'SPCXc / NUMN 0.038%',
                dex: 'uniswap-v4-base',
                fee: '0.038%',
                tvlUsd: 0,
                candles: [['2026-12-12', 0.002, 0.5]],
            }),
        ]

        const panel = buildUniswapPanel(raw, CFG, END_DAY, 'NUMN')
        expect(panel.poolCount).toBe(3)
        expect(panel.items.map(i => i.id)).toEqual([
            'all',
            '0x5602e17d192cd9ec52b839c1f8a32f29f55ee4b1',
            '0x81fc60b77e91699001fbb45265774ffc1767806d',
            '0xfb93ee22a421dcccadc9c8cc7d9875374d30ee5e1075dc73009b360bb45e2382',
        ])

        const [all, v3, v2, v4] = panel.items
        expect(all.isAll).toBe(true)
        expect(all.tag).toBe('3 pools')
        expect(all.href).toBe(`https://app.uniswap.org/explore/tokens/base/${CFG.token}`)
        expect(all.tvlUsd).toBe(3500)
        expect(all.vol30dUsd).toBeCloseTo(850.5, 6)
        expect(all.dates).toHaveLength(30)
        expect(all.dates[0]).toBe('2026-11-14')
        expect(all.dates[29]).toBe(END_DAY)

        // before any pool traded
        expect(all.prices[0]).toBeNull()
        expect(all.volumes[0]).toBeNull()
        // 2026-12-12 (index 28): VWAP = (0.001*300 + 0.0005*100 + 0.002*0.5) / 400.5
        expect(all.volumes[28]).toBeCloseTo(400.5, 6)
        expect(all.prices[28]).toBeCloseTo((0.001 * 300 + 0.0005 * 100 + 0.002 * 0.5) / 400.5, 10)
        // 2026-12-13 (index 29): v3 carries close forward with 0 vol; v2 traded at 0.0006
        expect(v3.prices[29]).toBe(0.001)
        expect(v3.volumes[29]).toBe(0)
        expect(all.prices[29]).toBeCloseTo(0.0006, 10)
        expect(all.volumes[29]).toBe(50)

        // reverse pair normalized to NUMN first with version + fee tag
        expect(v4.pair).toBe('NUMN / SPCXc')
        expect(v4.tag).toBe('v4 0.038%')
        expect(v2.tag).toBe('v2')
        expect(v3.href).toBe(`https://app.uniswap.org/explore/pools/base/${v3.id}`)
    })

    it('omits All when only one pool exists', () => {
        const panel = buildUniswapPanel(
            [
                pool({
                    address: '0x5602e17d192cd9ec52b839c1f8a32f29f55ee4b1',
                    name: 'NUMN / USDC 1%',
                    dex: 'uniswap-v3-base',
                    fee: '1%',
                    tvlUsd: 100,
                    candles: [['2026-12-13', 0.001, 10]],
                }),
            ],
            CFG,
            END_DAY,
            'NUMN'
        )
        expect(panel.poolCount).toBe(1)
        expect(panel.items).toHaveLength(1)
        expect(panel.items[0].isAll).toBe(false)
    })

    it('carries prior closes from before the 30d window into flat zero-volume days', () => {
        const panel = buildUniswapPanel(
            [
                pool({
                    address: '0x1111111111111111111111111111111111111111',
                    name: 'NUMN / USDC 1%',
                    dex: 'uniswap-v3-base',
                    tvlUsd: 500,
                    candles: [['2026-11-01', 0.0008, 100]],
                }),
                pool({
                    address: '0x2222222222222222222222222222222222222222',
                    name: 'NUMN / USDC',
                    dex: 'uniswap-v2-base',
                    tvlUsd: 100,
                    candles: [['2026-12-13', 0.0006, 20]],
                }),
            ],
            CFG,
            END_DAY,
            'NUMN'
        )
        const [all] = panel.items
        expect(all.prices[0]).toBe(0.0008)
        expect(all.volumes[0]).toBe(0)
        expect(all.prices[29]).toBeCloseTo(0.0006, 10)
        expect(all.volumes[29]).toBe(20)
    })
})

describe('loadUniswapPools', () => {
    it('filters non-Uniswap pools, queries OHLCV oriented to NUMN, and serves fresh cache', async () => {
        const calls: string[] = []
        vi.spyOn(globalThis, 'fetch').mockImplementation(async input => {
            const url = String(input)
            calls.push(url)
            if (url.includes('/tokens/')) {
                return new Response(
                    JSON.stringify({
                        data: [
                            {
                                attributes: {address: '0xAAAA', name: 'NUMN / USDC 1%', reserve_in_usd: '1200', volume_usd: {h24: '10'}},
                                relationships: {dex: {data: {id: 'uniswap-v3-base'}}},
                            },
                            {
                                attributes: {address: '0xBBBB', name: 'NUMN / WETH', reserve_in_usd: '5000', volume_usd: {h24: '999'}},
                                relationships: {dex: {data: {id: 'aerodrome-base'}}},
                            },
                        ],
                    }),
                    {status: 200}
                )
            }
            return new Response(
                JSON.stringify({
                    data: {attributes: {ohlcv_list: [[Date.parse('2026-12-13T00:00:00Z') / 1000, 0.001, 0.001, 0.001, 0.001, 42]]}},
                    meta: {quote: {symbol: 'USDC'}},
                }),
                {status: 200}
            )
        })

        const first = await loadUniswapPools(CFG, END_DAY, 'NUMN', 'https://gt.test')
        const second = await loadUniswapPools(CFG, END_DAY, 'NUMN', 'https://gt.test')

        expect(first?.poolCount).toBe(1)
        expect(first?.items[0].id).toBe('0xaaaa')
        expect(first?.items[0].vol30dUsd).toBe(42)
        expect(second?.items[0].vol30dUsd).toBe(42)
        expect(calls).toHaveLength(2)
        expect(calls[1]).toContain(`token=${CFG.token.toLowerCase()}`)
    })

    it('returns null when upstream fails with a cold cache', async () => {
        vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('offline'))
        const res = await loadUniswapPools(CFG, END_DAY, 'NUMN', 'https://gt.test')
        expect(res).toBeNull()
    })
})
