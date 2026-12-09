import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import {clearTokenAssetsCache, loadTokenAssets, setTokenAssets, tokenAssets} from './assets'

const WWTMR = '0xa1795b3c6f74866c7def1df390f9e2e403dca2e9'
const NDEX = '0x2456f756084bc884f59bf1aa92845dee142cdb56'
const NPO = '0x1e144970cb478adeaddbdfced586eb38afb3e0f9'

const jsonResponse = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
        status,
        headers: {'content-type': 'application/json'},
    })

describe('loadTokenAssets', () => {
    beforeEach(() => {
        vi.useFakeTimers()
        vi.setSystemTime(new Date('2026-12-09T12:00:00Z'))
        clearTokenAssetsCache()
    })

    afterEach(() => {
        vi.useRealTimers()
        vi.unstubAllGlobals()
    })

    it('parses logos, descriptions, and known links for the matching chain', async () => {
        const fetchMock = vi.fn().mockResolvedValue(
            jsonResponse({
                chainId: 32026,
                tokens: {
                    [WWTMR.toUpperCase().replace('0X', '0x')]: {
                        type: 'erc20',
                        logo: `logos/${WWTMR}.bff9049d.svg`,
                        description: '  Wrapped WTMR token  ',
                        links: {
                            website: 'https://wtmr.example',
                            github: 'https://github.com/wtmr',
                            unknownChannel: 'https://ignored.example',
                        },
                    },
                    [NDEX]: {type: 'erc20'},
                    'bad-addr': {type: 'erc20', logo: 'logos/bad.svg'},
                },
            })
        )
        vi.stubGlobal('fetch', fetchMock)

        const loaded = await loadTokenAssets(32026, 'https://assets.numen-network.org')
        expect(loaded).toEqual({
            [WWTMR]: {
                logo: `https://assets.numen-network.org/logos/${WWTMR}.bff9049d.svg`,
                description: 'Wrapped WTMR token',
                links: {
                    website: 'https://wtmr.example',
                    github: 'https://github.com/wtmr',
                },
            },
        })
        expect(tokenAssets(32026)).toEqual(loaded)
        expect(tokenAssets(32026)[NDEX]).toBeUndefined()
    })

    it('returns empty profiles when the manifest chainId does not match', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn().mockResolvedValue(
                jsonResponse({
                    chainId: 32026,
                    tokens: {[WWTMR]: {type: 'erc20', logo: `logos/${WWTMR}.bff9049d.svg`}},
                })
            )
        )

        await expect(loadTokenAssets(320261, 'https://assets.numen-network.org')).resolves.toEqual({})
    })

    it('drops cross-origin logo URLs while preserving descriptions', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn().mockResolvedValue(
                jsonResponse({
                    chainId: 32026,
                    tokens: {
                        [NPO]: {
                            type: 'erc20',
                            logo: 'https://evil.example/npo.svg',
                            description: 'Nitopool',
                        },
                    },
                })
            )
        )

        const loaded = await loadTokenAssets(32026, 'https://assets.numen-network.org')
        expect(loaded).toEqual({[NPO]: {description: 'Nitopool'}})
    })

    it('deduplicates concurrent fetches and serves fresh cache within TTL', async () => {
        const fetchMock = vi.fn().mockImplementation(async () =>
            jsonResponse({
                chainId: 32026,
                tokens: {[WWTMR]: {type: 'erc20', logo: `logos/${WWTMR}.bff9049d.svg`}},
            })
        )
        vi.stubGlobal('fetch', fetchMock)

        const [a, b] = await Promise.all([
            loadTokenAssets(32026, 'https://assets.numen-network.org'),
            loadTokenAssets(32026, 'https://assets.numen-network.org'),
        ])
        expect(a).toEqual(b)
        expect(fetchMock).toHaveBeenCalledTimes(1)

        vi.advanceTimersByTime(4 * 60 * 1000)
        await loadTokenAssets(32026, 'https://assets.numen-network.org')
        expect(fetchMock).toHaveBeenCalledTimes(1)

        vi.advanceTimersByTime(2 * 60 * 1000)
        await loadTokenAssets(32026, 'https://assets.numen-network.org')
        expect(fetchMock).toHaveBeenCalledTimes(2)
    })

    it('keeps stale profiles and backs off when a refresh fails', async () => {
        const fetchMock = vi
            .fn()
            .mockResolvedValueOnce(
                jsonResponse({
                    chainId: 32026,
                    tokens: {[WWTMR]: {type: 'erc20', logo: `logos/${WWTMR}.bff9049d.svg`}},
                })
            )
            .mockResolvedValueOnce(new Response('upstream error', {status: 502}))
            .mockResolvedValueOnce(
                jsonResponse({
                    chainId: 32026,
                    tokens: {[NPO]: {type: 'erc20', logo: `logos/${NPO}.a155da9e.svg`}},
                })
            )
        vi.stubGlobal('fetch', fetchMock)

        const first = await loadTokenAssets(32026, 'https://assets.numen-network.org')
        expect(first[WWTMR]?.logo).toContain(WWTMR)

        vi.advanceTimersByTime(6 * 60 * 1000)
        const stale = await loadTokenAssets(32026, 'https://assets.numen-network.org')
        expect(stale).toEqual(first)
        expect(fetchMock).toHaveBeenCalledTimes(2)

        vi.advanceTimersByTime(10 * 1000)
        await loadTokenAssets(32026, 'https://assets.numen-network.org')
        expect(fetchMock).toHaveBeenCalledTimes(2)

        vi.advanceTimersByTime(25 * 1000)
        const recovered = await loadTokenAssets(32026, 'https://assets.numen-network.org')
        expect(recovered[NPO]?.logo).toContain(NPO)
        expect(fetchMock).toHaveBeenCalledTimes(3)
    })

    it('skips network fetches when seeded with setTokenAssets', async () => {
        const fetchMock = vi.fn()
        vi.stubGlobal('fetch', fetchMock)

        setTokenAssets(32026, {[WWTMR.toUpperCase().replace('0X', '0x')]: {logo: 'data:image/svg+xml,<svg/>'}})
        const loaded = await loadTokenAssets(32026, 'https://assets.numen-network.org')

        expect(loaded[WWTMR]).toEqual({logo: 'data:image/svg+xml,<svg/>'})
        expect(fetchMock).not.toHaveBeenCalled()
    })
})
