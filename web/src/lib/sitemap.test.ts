import {describe, expect, it, vi} from 'vitest'
import robots from '@/app/robots'
import {CHARTS} from '@/lib/charts'
import type {SitemapData} from '@/lib/gql'
import {EXPLORER_PAGES} from '@/lib/searchCatalog'
import {buildSitemapEntries, createSitemapLoader, staticSitemapPaths} from '@/lib/sitemap'
import {ss58Encode} from '@/lib/ss58'

const SS58 = 79
const BASE = 'https://explorer.numen-network.org'
const ALICE = '0x' + '11'.repeat(32)
const BOB = '0x' + '22'.repeat(32)
const CHARLIE = '0x' + '33'.repeat(32)
const TREASURY = '0x' + '44'.repeat(32)

const EMPTY_DATA: SitemapData = {
    referendums: [],
    bounties: [],
    tokens: [],
    nftCollections: [],
    contracts: [],
    validators: [],
    delegates: [],
    identities: [],
}

function wildcardDisallows(): string[] {
    const {rules} = robots()
    const list = Array.isArray(rules) ? rules : [rules]
    const wildcard = list.find(r => r.userAgent === '*')
    const raw = wildcard?.disallow
    return Array.isArray(raw) ? raw : raw ? [raw] : []
}

function matchesDisallow(path: string, rule: string): boolean {
    if (rule === '/*?*') return path.includes('?')
    return path.startsWith(rule)
}

describe('sitemap builder', () => {
    it('emits static routes and charts on an empty chain without violating robots rules', () => {
        const entries = buildSitemapEntries(`${BASE}/`, SS58, EMPTY_DATA)
        const expectedStaticCount = 1 + EXPLORER_PAGES.filter(p => !p.href.includes('?')).length + CHARTS.length
        expect(entries).toHaveLength(expectedStaticCount)
        expect(entries[0]).toEqual({url: `${BASE}/`})
        expect(entries.some(e => e.url === `${BASE}/charts/${CHARTS[0].slug}`)).toBe(true)

        const disallows = wildcardDisallows()
        expect(disallows.length).toBeGreaterThan(0)
        for (const entry of entries) {
            expect(entry.url.startsWith(`${BASE}/`)).toBe(true)
            const path = entry.url.slice(BASE.length)
            for (const rule of disallows) expect(matchesDisallow(path, rule), `${path} matched ${rule}`).toBe(false)
        }
    })

    it('maps entities, normalizes hex addresses, and sets accurate lastModified values', () => {
        const data: SitemapData = {
            referendums: [{index: 7, lastActivityAt: '2026-12-03T10:54:54.155000Z'}],
            bounties: [{index: 2}],
            tokens: [{id: '0xA1795B3C6F74866C7DEF1DF390F9E2E403DCA2E9'}],
            nftCollections: [{id: '0xBB00000000000000000000000000000000000001'}],
            contracts: [
                {id: '0xCC00000000000000000000000000000000000001', lastCallTimestamp: '2026-12-05T01:00:00Z', deployTimestamp: '2026-11-01T00:00:00Z'},
                {id: '0xCC00000000000000000000000000000000000002', lastCallTimestamp: null, deployTimestamp: '2026-11-02T00:00:00Z'},
                {id: '0xCC00000000000000000000000000000000000003', lastCallTimestamp: null, deployTimestamp: null},
            ],
            validators: [],
            delegates: [],
            identities: [],
        }

        const entries = buildSitemapEntries(BASE, SS58, data)
        const byUrl = new Map(entries.map(e => [e.url, e]))

        expect(byUrl.get(`${BASE}/referendum/7`)).toEqual({
            url: `${BASE}/referendum/7`,
            lastModified: '2026-12-03T10:54:54.155000Z',
        })
        expect(byUrl.get(`${BASE}/bounty/2`)).toEqual({url: `${BASE}/bounty/2`})
        expect(byUrl.get(`${BASE}/token/0xa1795b3c6f74866c7def1df390f9e2e403dca2e9`)).toEqual({
            url: `${BASE}/token/0xa1795b3c6f74866c7def1df390f9e2e403dca2e9`,
        })
        expect(byUrl.get(`${BASE}/nft/0xbb00000000000000000000000000000000000001`)).toEqual({
            url: `${BASE}/nft/0xbb00000000000000000000000000000000000001`,
        })
        expect(byUrl.get(`${BASE}/address/0xcc00000000000000000000000000000000000001`)).toEqual({
            url: `${BASE}/address/0xcc00000000000000000000000000000000000001`,
            lastModified: '2026-12-05T01:00:00Z',
        })
        expect(byUrl.get(`${BASE}/address/0xcc00000000000000000000000000000000000002`)).toEqual({
            url: `${BASE}/address/0xcc00000000000000000000000000000000000002`,
            lastModified: '2026-11-02T00:00:00Z',
        })
        expect(byUrl.get(`${BASE}/address/0xcc00000000000000000000000000000000000003`)).toEqual({
            url: `${BASE}/address/0xcc00000000000000000000000000000000000003`,
        })
    })

    it('encodes core accounts as SS58 and deduplicates across roles regardless of hex case', () => {
        const data: SitemapData = {
            ...EMPTY_DATA,
            validators: [{id: ALICE}],
            delegates: [{id: ALICE.toUpperCase()}, {id: BOB}],
            identities: [{id: ALICE}, {id: CHARLIE}],
        }

        const entries = buildSitemapEntries(BASE, SS58, data, {prime: ALICE.toUpperCase(), treasuryAccount: TREASURY})
        const accountUrls = entries.map(e => e.url).filter(u => u.startsWith(`${BASE}/account/`))

        expect(accountUrls).toEqual([
            `${BASE}/account/${ss58Encode(ALICE, SS58)}`,
            `${BASE}/account/${ss58Encode(TREASURY, SS58)}`,
            `${BASE}/account/${ss58Encode(BOB, SS58)}`,
            `${BASE}/account/${ss58Encode(CHARLIE, SS58)}`,
        ])

        const withoutExtras = buildSitemapEntries(BASE, SS58, EMPTY_DATA, {prime: '', treasuryAccount: ''})
        expect(withoutExtras.some(e => e.url.startsWith(`${BASE}/account/`))).toBe(false)
    })

    it('keeps static paths unique and free of query parameters', () => {
        const paths = staticSitemapPaths()
        expect(new Set(paths).size).toBe(paths.length)
        expect(paths.every(p => p.startsWith('/') && !p.includes('?'))).toBe(true)
    })
})

describe('sitemap loader cache', () => {
    it('serves cache until ttl boundary and refreshes at ttl', async () => {
        let clock = 1_000
        let version = 0
        const fetchEntries = vi.fn(async (base: string) => [{url: `${base}/v${++version}`}])
        const load = createSitemapLoader(fetchEntries, {ttlMs: 600_000, now: () => clock, getBase: () => BASE})

        expect(await load()).toEqual([{url: `${BASE}/v1`}])
        clock = 600_999
        expect(await load()).toEqual([{url: `${BASE}/v1`}])
        expect(fetchEntries).toHaveBeenCalledTimes(1)

        clock = 601_000
        expect(await load()).toEqual([{url: `${BASE}/v2`}])
        expect(fetchEntries).toHaveBeenCalledTimes(2)
    })

    it('deduplicates concurrent cold requests', async () => {
        let resolveFetch!: (value: {url: string}[]) => void
        const fetchEntries = vi.fn(
            () =>
                new Promise<{url: string}[]>(resolve => {
                    resolveFetch = resolve
                })
        )
        const load = createSitemapLoader(fetchEntries, {getBase: () => BASE})

        const p1 = load()
        const p2 = load()
        expect(fetchEntries).toHaveBeenCalledTimes(1)

        resolveFetch([{url: `${BASE}/`}])
        await expect(Promise.all([p1, p2])).resolves.toEqual([[{url: `${BASE}/`}], [{url: `${BASE}/`}]])
    })

    it('does not cache failures and retries on the next call', async () => {
        const fetchEntries = vi
            .fn<(base: string) => Promise<{url: string}[]>>()
            .mockRejectedValueOnce(new Error('graphql unavailable'))
            .mockResolvedValueOnce([{url: `${BASE}/`}])
        const load = createSitemapLoader(fetchEntries, {getBase: () => BASE})

        await expect(load()).rejects.toThrow('graphql unavailable')
        await expect(load()).resolves.toEqual([{url: `${BASE}/`}])
        expect(fetchEntries).toHaveBeenCalledTimes(2)
    })

    it('invalidates cache when base URL changes', async () => {
        let base = BASE
        const fetchEntries = vi.fn(async (b: string) => [{url: `${b}/`}])
        const load = createSitemapLoader(fetchEntries, {getBase: () => base})

        expect(await load()).toEqual([{url: `${BASE}/`}])
        base = 'https://testnet.explorer.numen-network.org'
        expect(await load()).toEqual([{url: 'https://testnet.explorer.numen-network.org/'}])
        expect(fetchEntries).toHaveBeenCalledTimes(2)
    })
})

describe('robots metadata', () => {
    it('advertises sitemap URL from SITE_URL at runtime', () => {
        const prev = process.env.SITE_URL
        try {
            process.env.SITE_URL = 'https://testnet.explorer.numen-network.org/'
            expect(robots().sitemap).toBe('https://testnet.explorer.numen-network.org/sitemap.xml')
        } finally {
            if (prev === undefined) delete process.env.SITE_URL
            else process.env.SITE_URL = prev
        }
    })
})
