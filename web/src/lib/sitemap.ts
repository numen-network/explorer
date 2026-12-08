import type {MetadataRoute} from 'next'
import {chainLayout} from '@/lib/chain'
import {CHARTS} from '@/lib/charts'
import {sitemapData, type SitemapData} from '@/lib/gql'
import {siteUrl} from '@/lib/metadata'
import {EXPLORER_PAGES} from '@/lib/searchCatalog'
import {ss58Encode} from '@/lib/ss58'

export const SITEMAP_TTL_MS = 10 * 60 * 1000

export function staticSitemapPaths(): string[] {
    const paths = ['/', ...EXPLORER_PAGES.filter(p => !p.href.includes('?')).map(p => p.href), ...CHARTS.map(c => `/charts/${c.slug}`)]
    return [...new Set(paths)]
}

export function buildSitemapEntries(
    base: string,
    ss58: number,
    data: SitemapData,
    extras?: {prime?: string; treasuryAccount?: string}
): MetadataRoute.Sitemap {
    const root = base.replace(/\/+$/, '')
    const entries: MetadataRoute.Sitemap = []
    const seen = new Set<string>()

    const add = (path: string, lastModified?: string | null) => {
        const url = `${root}${path}`
        if (seen.has(url)) return
        seen.add(url)
        entries.push(lastModified ? {url, lastModified} : {url})
    }

    for (const path of staticSitemapPaths()) add(path)
    for (const r of data.referendums) add(`/referendum/${r.index}`, r.lastActivityAt)
    for (const b of data.bounties) add(`/bounty/${b.index}`)
    for (const t of data.tokens) add(`/token/${t.id.toLowerCase()}`)
    for (const c of data.nftCollections) add(`/nft/${c.id.toLowerCase()}`)
    for (const c of data.contracts) add(`/address/${c.id.toLowerCase()}`, c.lastCallTimestamp ?? c.deployTimestamp)

    const accountHexes = [
        ...data.validators.map(v => v.id),
        extras?.prime,
        extras?.treasuryAccount,
        ...data.delegates.map(d => d.id),
        ...data.identities.map(a => a.id),
    ]
    const seenAccounts = new Set<string>()
    for (const raw of accountHexes) {
        if (!raw) continue
        const hex = raw.toLowerCase()
        if (seenAccounts.has(hex)) continue
        seenAccounts.add(hex)
        add(`/account/${ss58Encode(hex, ss58)}`)
    }

    return entries
}

export function createSitemapLoader(
    fetchEntries: (base: string) => Promise<MetadataRoute.Sitemap>,
    {ttlMs = SITEMAP_TTL_MS, now = Date.now, getBase = siteUrl} = {}
): () => Promise<MetadataRoute.Sitemap> {
    let cached: {base: string; expiresAt: number; entries: MetadataRoute.Sitemap} | null = null
    let inflight: {base: string; promise: Promise<MetadataRoute.Sitemap>} | null = null

    return () => {
        const base = getBase()
        if (cached && cached.base === base && now() < cached.expiresAt) return Promise.resolve(cached.entries)
        if (inflight && inflight.base === base) return inflight.promise
        const promise = fetchEntries(base)
            .then(entries => {
                cached = {base, expiresAt: now() + ttlMs, entries}
                return entries
            })
            .finally(() => {
                if (inflight?.promise === promise) inflight = null
            })
        inflight = {base, promise}
        return promise
    }
}

export const loadSitemap = createSitemapLoader(async base => {
    const [{chain, prime}, data] = await Promise.all([chainLayout(), sitemapData()])
    return buildSitemapEntries(base, chain.ss58, data, {prime, treasuryAccount: chain.treasuryAccount})
})
