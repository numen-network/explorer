import {AtSign, ChartLine, CheckCircle2, Compass, Cpu, FileCode2, Layers, SlidersHorizontal, Terminal, Zap} from 'lucide-react'
import Link from '@/components/Link'
import {redirect} from 'next/navigation'
import {type ReactNode} from 'react'
import AddressText from '@/components/AddressText'
import Approx from '@/components/Approx'
import {bountyStatusTone} from '@/components/bounties'
import HashText from '@/components/HashText'
import Highlighted from '@/components/Highlighted'
import IdentityName from '@/components/IdentityName'
import Pager from '@/components/Pager'
import PairBadge from '@/components/PairBadge'
import {StatusTag} from '@/components/referenda'
import {TabNav, panelTabs, type Panel} from '@/components/Tabs'
import TokenIcon from '@/components/TokenIcon'
import {Badge} from '@/components/ui/badge'
import {Card} from '@/components/ui/card'
import {Empty, EmptyDescription} from '@/components/ui/empty'
import {Item} from '@/components/ui/item'
import {withHeads} from '@/components/withHeads'
import {chainProps} from '@/lib/chain'
import {camelLabel, fmtInt, trackLabel} from '@/lib/format'
import {
    addressAssetKinds,
    nftItemMeta,
    searchHeightIndex,
    searchHexPrefix,
    searchLookups,
    searchNames,
    searchSelector,
    searchSpendsByIndex,
    type KindRef,
    type NftCollectionHit,
    type SearchAccountHit,
    type SearchBountyHit,
    type SearchChildBountyHit,
    type SearchEvmTxHit,
    type SearchPreimageHit,
    type SearchReferendumHit,
    type SearchRuntimeVersionHit,
    type SearchTrackHit,
    type SearchUsernameAuthorityHit,
    type SearchUsernameHit,
    type TokenHit,
} from '@/lib/gql'
import {identityLabel} from '@/lib/identity'
import {paging, type Paging} from '@/lib/paging'
import {phaseOf} from '@/lib/referendum'
import {loadRuntimes} from '@/lib/runtime'
import type {RuntimeConstantSummary} from '@/lib/runtimeConstants'
import {
    isRawHexPayload,
    matchedIdentityField,
    matchSnippet,
    nextHexPrefix,
    normalizeH160,
    normalizeH256,
    parseFormattedInt32,
    parseHeightIndex,
    parseHexPrefix,
    parseMultisigOpQuery,
    parseNftItemQuery,
    parseSearchShortcut,
    parseSelector,
} from '@/lib/search'
import {
    matchCharts,
    matchPages,
    matchRuntimeConstants,
    matchStaticContracts,
    matchVerifiedContracts,
    matchWellKnownAccounts,
    resolveEvmContractLabel,
    resolveSelectorLabel,
    resolveTopicLabel,
    type ChartSearchHit,
    type ContractSearchHit,
    type PageSearchHit,
    type WellKnownAccountMatch,
} from '@/lib/searchCatalog'
import {ss58Encode, ss58TryDecode} from '@/lib/ss58'

const ROW = 'gap-3 rounded-none border-0 border-t border-border first:border-t-0 px-5 py-3 [a]:hover:bg-background/60'

function uniqueBy<T, K>(items: T[], key: (item: T) => K): T[] {
    const seen = new Set<K>()
    return items.filter(item => {
        const k = key(item)
        if (seen.has(k)) return false
        seen.add(k)
        return true
    })
}

function AccountNames({a, usernameOverride}: {a: SearchAccountHit; usernameOverride?: string | null}) {
    const acc = usernameOverride && !identityLabel(a) ? {...a, username: usernameOverride} : a
    const primary = identityLabel(acc)
    const username = usernameOverride ?? a.username
    return (
        <>
            <span className="flex min-w-0 items-center gap-1">
                <IdentityName acc={acc} />
            </span>
            {username && username !== primary && <span className="min-w-0 truncate text-xs text-muted-foreground">{username}</span>}
        </>
    )
}

function HitList({rows, total, pg, href}: {rows: ReactNode[]; total: number; pg: Paging; href: string}) {
    return (
        <>
            <Card size="flush">
                {rows.length === 0 && <div className="px-5 py-5 text-sm text-muted-foreground">None</div>}
                {rows}
            </Card>
            <Pager paging={pg} total={total} href={href} />
        </>
    )
}

export const dynamic = 'force-dynamic'
export const metadata = {title: 'Search'}

async function SearchPage(props: PageProps<'/search'>) {
    const sp = await props.searchParams
    const q = typeof sp.q === 'string' ? sp.q.trim() : ''
    if (!q) {
        return (
            <Card size="flush" className="mt-6">
                <Empty className="px-6 py-10 text-wrap">
                    <EmptyDescription className="text-sm">
                        Type a block height, extrinsic, event, tx, hash, address, identity, username, contract, token, governance item, call, or runtime parameter to search.
                    </EmptyDescription>
                </Empty>
            </Card>
        )
    }

    const msigId = parseMultisigOpQuery(q)
    if (msigId) redirect(`/multisig/${encodeURIComponent(msigId)}`)

    const nftQuery = parseNftItemQuery(q)
    if (nftQuery) {
        const meta = await nftItemMeta(nftQuery.address, nftQuery.tokenId)
        if (meta.nftCollectionById && meta.nftTokenById) redirect(`/nft/${nftQuery.address}/${nftQuery.tokenId}`)
    }

    const num = parseFormattedInt32(q)
    if (num != null) redirect(`/block/${num.value}`)

    const shortcut = parseSearchShortcut(q)
    if (shortcut) {
        switch (shortcut.kind) {
            case 'block':
                redirect(`/block/${shortcut.height}`)
            case 'extrinsic':
                redirect(`/extrinsic/${shortcut.height}-${shortcut.index}`)
            case 'event':
                redirect(`/event/${shortcut.height}-${shortcut.index}`)
            case 'referendum':
                redirect(`/referendum/${shortcut.index}`)
            case 'bounty':
                redirect(`/bounty/${shortcut.index}`)
            case 'childBounty':
                redirect(`/bounty/${shortcut.parent}?tab=children`)
            case 'track':
                redirect(`/governance?track=${shortcut.index}`)
            case 'runtime':
                redirect('/runtime?tab=upgrades')
            case 'session':
                redirect('/validators?tab=sessions')
            case 'registrar':
                redirect('/identity?tab=registrars')
            case 'spend': {
                const spends = await searchSpendsByIndex(shortcut.index, shortcut.family)
                if (spends.length === 1 && spends[0].referendum) redirect(`/referendum/${spends[0].referendum.index}`)
                redirect('/treasury')
            }
        }
    }

    const heightIdx = parseHeightIndex(q)
    if (heightIdx) {
        const hit = await searchHeightIndex(heightIdx.height, heightIdx.index)
        if (hit.extrinsics[0]) redirect(`/extrinsic/${heightIdx.height}-${heightIdx.index}`)
        if (hit.events[0]) redirect(`/event/${heightIdx.height}-${heightIdx.index}`)
        if (hit.childBountyById) redirect(`/bounty/${heightIdx.height}?tab=children`)
        if (/^\d+-\d+$/.test(q)) redirect(`/extrinsic/${heightIdx.height}-${heightIdx.index}`)
    }

    const h160 = normalizeH160(q)
    if (h160) {
        // a single-standard asset contract goes to its asset page; a hybrid or plain contract goes to address view
        const kinds = await addressAssetKinds(h160)
        if (kinds.token && !kinds.nft) redirect(`/token/${h160}`)
        if (kinds.nft && !kinds.token) redirect(`/nft/${h160}`)
        redirect(`/address/${h160}`)
    }

    const [chain] = await Promise.all([chainProps(), loadRuntimes().catch(() => undefined)])
    const pg = paging(sp)

    let wellKnownAccounts: WellKnownAccountMatch[] = []
    let accounts: SearchAccountHit[] = []
    let extraUsernames: SearchUsernameHit[] = []
    let usernameAuthorities: SearchUsernameAuthorityHit[] = []
    let accountTotal = 0
    let tokens: TokenHit[] = []
    let nftCollections: NftCollectionHit[] = []
    let assetTotal = 0
    let contracts: (ContractSearchHit & {href: string})[] = []
    let contractTotal = 0
    let referendums: SearchReferendumHit[] = []
    let referendumTotal = 0
    let bounties: SearchBountyHit[] = []
    let childBounties: SearchChildBountyHit[] = []
    let bountyTotal = 0
    let preimages: SearchPreimageHit[] = []
    let preimageTotal = 0
    let transactions: SearchEvmTxHit[] = []
    let transactionTotal = 0
    let txMethodLabel: string | null = null
    let callKinds: KindRef[] = []
    let callKindTotal = 0
    let eventKinds: KindRef[] = []
    let eventKindTotal = 0
    let tracks: SearchTrackHit[] = []
    let runtimeVersions: SearchRuntimeVersionHit[] = []
    let runtimeConstants: RuntimeConstantSummary[] = []
    let charts: ChartSearchHit[] = []
    let pages: PageSearchHit[] = []

    let accountHref = (addr: string) => `/account/${addr}`
    let referendumHref = (index: number) => `/referendum/${index}`
    let hashResolved = false

    const h256 = normalizeH256(q)
    if (h256) {
        const hit = await searchLookups(h256)
        if (hit.byHash[0]) redirect(`/block/${hit.byHash[0].height}`)
        if (hit.ext[0]) redirect(`/extrinsic/${h256}`)
        if (hit.evm[0]) redirect(`/tx/${hit.evm[0].id}`)
        if (hit.proposalRefs.length === 1) redirect(`/referendum/${hit.proposalRefs[0].index}`)
        if (hit.proposalRefs.length > 1) {
            referendumTotal = hit.proposalRefs.length
            referendums = hit.proposalRefs.slice(pg.offset, pg.offset + pg.size)
            hashResolved = true
        }
        if (!hashResolved) {
            const textRefs = uniqueBy(hit.textActions.map(a => a.referendum), r => r.index).sort((a, b) => b.index - a.index)
            if (textRefs.length === 1) redirect(`/referendum/${textRefs[0].index}?tab=text`)
            if (textRefs.length > 1) {
                referendumTotal = textRefs.length
                referendums = textRefs.slice(pg.offset, pg.offset + pg.size)
                referendumHref = index => `/referendum/${index}?tab=text`
                hashResolved = true
            }
        }
        if (!hashResolved) {
            if (hit.multisigs.length === 1) redirect(`/multisig/${encodeURIComponent(hit.multisigs[0].id)}`)
            const multisigAccounts = uniqueBy(hit.multisigs.map(m => m.multisig), a => a.id)
            if (multisigAccounts.length === 1) redirect(`/account/${ss58Encode(multisigAccounts[0].id, chain.ss58)}?tab=multisig`)
            if (multisigAccounts.length > 1) {
                accountTotal = multisigAccounts.length
                accounts = multisigAccounts.slice(pg.offset, pg.offset + pg.size)
                accountHref = addr => `/account/${addr}?tab=multisig`
                hashResolved = true
            }
        }
        if (!hashResolved && hit.runtimeCode) {
            if (hit.runtimeCode.referenda.length === 1) redirect(`/referendum/${hit.runtimeCode.referenda[0].index}`)
            redirect('/runtime?tab=upgrades')
        }
        if (!hashResolved && hit.preimages[0]) redirect(`/preimages?q=${h256}`)
        if (!hashResolved && hit.tasks[0]) {
            const t = hit.tasks[0]
            if (t.referendum) redirect(`/referendum/${t.referendum.index}`)
            redirect(t.status === 'Scheduled' ? '/scheduler' : '/scheduler?tab=executed')
        }
        if (!hashResolved && hit.acc) redirect(`/account/${ss58Encode(h256, chain.ss58)}`)
        if (!hashResolved) {
            const logAddrs = [...new Set(hit.logContracts.map(l => l.address.toLowerCase()))]
            if (logAddrs.length === 1) redirect(`/address/${logAddrs[0]}?${new URLSearchParams({tab: 'events', event: h256})}`)
            if (logAddrs.length > 1) {
                const topicLabel = await resolveTopicLabel(h256)
                const slice = logAddrs.slice(pg.offset, pg.offset + pg.size)
                contracts = await Promise.all(
                    slice.map(async addr => {
                        const resolved = await resolveEvmContractLabel(addr, chain)
                        return {
                            address: addr,
                            label: resolved?.label ?? addr,
                            emoji: resolved?.emoji,
                            verified: resolved?.verified,
                            note: topicLabel ?? 'Event topic',
                            href: `/address/${addr}?${new URLSearchParams({tab: 'events', event: h256})}`,
                        }
                    })
                )
                contractTotal = logAddrs.length
                hashResolved = true
            }
        }
    }

    if (!hashResolved) {
        const account = ss58TryDecode(q)
        if (account) redirect(`/account/${ss58Encode(account, chain.ss58)}`)

        const selector = parseSelector(q)
        const prefix = selector ?? parseHexPrefix(q)
        if (prefix) {
            const next = nextHexPrefix(prefix)
            const [prefixHits, selectorHits, selectorLabel] = await Promise.all([
                searchHexPrefix(prefix, next, {limit: pg.size, offset: pg.offset}),
                selector ? searchSelector(selector, {limit: pg.size, offset: pg.offset}) : Promise.resolve(null),
                selector ? resolveSelectorLabel(selector) : Promise.resolve(null),
            ])
            accounts = prefixHits.accounts
            accountTotal = prefixHits.accountCount.totalCount
            tokens = prefixHits.tokens
            nftCollections = prefixHits.nftCollections
            assetTotal = prefixHits.tokenCount.totalCount + prefixHits.nftCollectionCount.totalCount
            contracts = prefixHits.evmAddresses.map(e => ({
                address: e.id,
                label: e.id,
                note: e.isContract ? 'Contract' : 'EVM Address',
                href: `/address/${e.id}`,
            }))
            contractTotal = prefixHits.evmAddressCount.totalCount
            preimages = prefixHits.preimages
            preimageTotal = prefixHits.preimageCount.totalCount
            if (selectorHits && selectorHits.conn.totalCount > 0) {
                transactions = selectorHits.evmTransactions
                transactionTotal = selectorHits.conn.totalCount
                txMethodLabel = selectorLabel
            } else {
                transactions = prefixHits.evmTransactions
                transactionTotal = prefixHits.evmTxCount.totalCount
            }
            const prefixTotal = accountTotal + assetTotal + contractTotal + preimageTotal + transactionTotal
            if (prefixTotal === 0) {
                if (prefixHits.blocks.length === 1) redirect(`/block/${prefixHits.blocks[0].height}`)
                if (prefixHits.extrinsics.length === 1) redirect(`/extrinsic/${prefixHits.extrinsics[0].block.height}-${prefixHits.extrinsics[0].indexInBlock}`)
                if (isRawHexPayload(q)) redirect(`/tools?${new URLSearchParams({tab: 'decode', hex: q})}`)
            }
            hashResolved = true
        } else if (isRawHexPayload(q)) {
            redirect(`/tools?${new URLSearchParams({tab: 'decode', hex: q})}`)
        }
    }

    if (!hashResolved) {
        const [found, verifiedContracts] = await Promise.all([searchNames(q, {limit: pg.size, offset: pg.offset}), matchVerifiedContracts(q, chain.evmChainId)])
        const primeHex = found.primeStates[0]?.account.id ?? null
        wellKnownAccounts = pg.offset === 0 ? matchWellKnownAccounts(q, chain, primeHex) : []
        const wellKnownCount = matchWellKnownAccounts(q, chain, primeHex).length
        const seenAccIds = new Set([...wellKnownAccounts.map(w => w.hex), ...found.accounts.map(a => a.id.toLowerCase())])
        accounts = found.accounts
        extraUsernames = found.usernames.filter(u => !seenAccIds.has(u.owner.id.toLowerCase()))
        const dropped = found.usernames.length - extraUsernames.length
        const usernameTotal = Math.max(extraUsernames.length, found.usernameCount.totalCount - dropped)
        usernameAuthorities = pg.offset === 0 ? found.usernameAuthorities : []
        accountTotal = found.accountCount.totalCount + wellKnownCount + usernameTotal + found.usernameAuthorities.length

        tokens = found.tokens
        nftCollections = found.nftCollections
        assetTotal = found.tokenCount.totalCount + found.nftCollectionCount.totalCount

        const allContracts = uniqueBy([...matchStaticContracts(q, chain), ...verifiedContracts], c => c.address)
        contractTotal = allContracts.length
        contracts = allContracts.slice(pg.offset, pg.offset + pg.size).map(c => ({...c, href: `/address/${c.address}`}))

        referendums = found.referendums
        referendumTotal = found.referendumCount.totalCount

        bounties = found.bounties
        childBounties = found.childBounties
        bountyTotal = found.bountyCount.totalCount + found.childBountyCount.totalCount

        preimages = found.preimages
        preimageTotal = found.preimageCount.totalCount

        callKinds = found.callKinds
        callKindTotal = found.callKindCount.totalCount
        eventKinds = found.eventKinds
        eventKindTotal = found.eventKindCount.totalCount

        tracks = found.tracks
        runtimeVersions = found.runtimeVersions
        runtimeConstants = matchRuntimeConstants(q, chain)
        charts = matchCharts(q)
        pages = matchPages(q)
    }

    const trackTotal = tracks.length
    const runtimeTotal = runtimeVersions.length + runtimeConstants.length
    const chartTotal = charts.length
    const pageTotal = pages.length

    const total =
        accountTotal +
        assetTotal +
        contractTotal +
        referendumTotal +
        bountyTotal +
        preimageTotal +
        transactionTotal +
        callKindTotal +
        eventKindTotal +
        trackTotal +
        runtimeTotal +
        chartTotal +
        pageTotal

    if (!hashResolved && total === 1) {
        if (wellKnownAccounts.length === 1) redirect(`/account/${ss58Encode(wellKnownAccounts[0].hex, chain.ss58)}`)
        if (accounts.length === 1) redirect(`/account/${ss58Encode(accounts[0].id, chain.ss58)}`)
        if (extraUsernames.length === 1) redirect(`/account/${ss58Encode(extraUsernames[0].owner.id, chain.ss58)}`)
        if (usernameAuthorities.length === 1) redirect(`/usernames?${new URLSearchParams({suffix: usernameAuthorities[0].id})}`)
        if (tokens.length === 1) redirect(`/token/${tokens[0].id}`)
        if (nftCollections.length === 1) redirect(`/nft/${nftCollections[0].id}`)
        if (contracts.length === 1) redirect(contracts[0].href)
        if (referendums.length === 1) redirect(`/referendum/${referendums[0].index}`)
        if (bounties.length === 1) redirect(`/bounty/${bounties[0].index}`)
        if (childBounties.length === 1) redirect(`/bounty/${childBounties[0].parent.index}?tab=children`)
        if (preimages.length === 1) redirect(`/preimages?q=${preimages[0].hash}`)
        if (transactions.length === 1) redirect(`/tx/${transactions[0].id}`)
        if (callKinds.length === 1) redirect(`/extrinsics?${new URLSearchParams({pallet: callKinds[0].pallet, method: callKinds[0].method})}`)
        if (eventKinds.length === 1) redirect(`/events?${new URLSearchParams({pallet: eventKinds[0].pallet, method: eventKinds[0].method})}`)
        if (tracks.length === 1) redirect(`/governance?track=${tracks[0].id}`)
        if (runtimeVersions.length === 1) redirect('/runtime?tab=upgrades')
        if (runtimeConstants.length === 1) redirect(`/runtime?${new URLSearchParams({pallet: runtimeConstants[0].pallet, q: runtimeConstants[0].name})}`)
        if (charts.length === 1) redirect(`/charts/${charts[0].slug}`)
        if (pages.length === 1) redirect(pages[0].href)
    }

    const href = (tab: string) => `/search?${new URLSearchParams({q, tab})}`
    const highlightQuery = hashResolved ? '' : q

    const accountRows: ReactNode[] = [
        ...wellKnownAccounts.map(wk => {
            const addr = ss58Encode(wk.hex, chain.ss58)
            return (
                <Item key={`wk-${wk.hex}`} className={ROW} render={<Link href={`/account/${addr}`} />}>
                    <span className="flex min-w-0 items-center gap-1.5 font-medium">
                        {wk.emoji && <span aria-hidden>{wk.emoji}</span>}
                        <Highlighted text={wk.label} query={highlightQuery} />
                    </span>
                    <Badge variant="idle" className="font-normal">
                        {wk.note}
                    </Badge>
                    <span className="ml-auto font-mono text-xs text-muted-foreground">
                        <AddressText addr={addr} />
                    </span>
                </Item>
            )
        }),
        ...accounts.map(a => {
            const addr = ss58Encode(a.id, chain.ss58)
            const matched = highlightQuery ? matchedIdentityField(a, highlightQuery) : null
            if (matched) {
                return (
                    <Item key={a.id} className="flex-col flex-nowrap items-stretch gap-1 rounded-none border-0 border-t border-border first:border-t-0 px-5 py-3 [a]:hover:bg-background/60" render={<Link href={accountHref(addr)} />}>
                        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
                            <AccountNames a={a} />
                            <span className="ml-auto shrink-0 font-mono text-xs text-muted-foreground">
                                <AddressText addr={addr} />
                            </span>
                        </div>
                        <p className="line-clamp-1 min-w-0 wrap-anywhere text-xs text-muted-foreground">
                            <span className="text-dim">{matched.label}</span> · <Highlighted text={matched.value} query={highlightQuery} />
                        </p>
                    </Item>
                )
            }
            return (
                <Item key={a.id} className={ROW} render={<Link href={accountHref(addr)} />}>
                    <AccountNames a={a} />
                    <span className="ml-auto font-mono text-xs text-muted-foreground">
                        <AddressText addr={addr} />
                    </span>
                </Item>
            )
        }),
        ...extraUsernames.map(u => {
            const addr = ss58Encode(u.owner.id, chain.ss58)
            return (
                <Item key={`u-${u.id}`} className={ROW} render={<Link href={`/account/${addr}`} />}>
                    <AccountNames a={u.owner} usernameOverride={u.id} />
                    {u.status !== 'Active' && (
                        <Badge variant="idle" className="font-normal">
                            {u.status}
                        </Badge>
                    )}
                    <span className="ml-auto font-mono text-xs text-muted-foreground">
                        <AddressText addr={addr} />
                    </span>
                </Item>
            )
        }),
        ...usernameAuthorities.map(a => (
            <Item key={`uauth-${a.id}`} className={ROW} render={<Link href={`/usernames?${new URLSearchParams({suffix: a.id})}`} />}>
                <span className="flex min-w-0 items-center gap-3 font-medium">
                    <AtSign className="size-4 shrink-0 text-dim" aria-hidden />
                    <span className="truncate">
                        .<Highlighted text={a.id} query={highlightQuery.replace(/^\./, '')} />
                    </span>
                </span>
                <Badge variant="idle" className="font-normal">
                    Authority
                </Badge>
                <span className="ml-auto text-xs text-muted-foreground">{fmtInt(a.usernameCount)} usernames</span>
            </Item>
        )),
    ]

    const tokenRows = [
        ...tokens.map(t => (
            <Item key={`erc20-${t.id}`} className={ROW} render={<Link href={`/token/${t.id}`} />}>
                <span className="min-w-0 truncate font-medium">
                    <TokenIcon addr={t.id} />
                    {t.name ?? 'Unknown'}
                </span>
                {t.symbol && <span className="min-w-0 truncate text-xs text-muted-foreground">{t.symbol}</span>}
                <PairBadge token={t} className="min-w-0 shrink truncate" />
                <span className="ml-auto shrink-0 font-mono text-xs text-muted-foreground">
                    <HashText hash={t.id} />
                </span>
            </Item>
        )),
        ...nftCollections.map(c => (
            <Item key={`nft-${c.id}`} className={ROW} render={<Link href={`/nft/${c.id}`} />}>
                <span className="min-w-0 truncate font-medium">
                    <TokenIcon addr={c.id} />
                    {c.name ?? 'Unknown'}
                </span>
                {c.symbol && <span className="min-w-0 truncate text-xs text-muted-foreground">{c.symbol}</span>}
                <Badge variant="idle" className="shrink-0 font-normal">
                    {c.standard}
                </Badge>
                <span className="ml-auto shrink-0 font-mono text-xs text-muted-foreground">
                    <HashText hash={c.id} />
                </span>
            </Item>
        )),
    ]

    const contractRows = contracts.map(c => (
        <Item key={`ctr-${c.address}`} className={ROW} render={<Link href={c.href} />}>
            <span className="inline-flex shrink-0 items-center justify-center rounded-[5px] bg-dim/38 px-1 py-[3px] font-sans text-[10px] leading-none font-semibold tracking-tight text-foreground select-none">
                SC
            </span>
            <span className={c.label === c.address ? 'flex shrink-0 items-center gap-1.5 font-mono font-medium' : 'flex min-w-0 items-center gap-1.5 font-medium'}>
                {c.emoji && <span aria-hidden>{c.emoji}</span>}
                <span className="truncate">{c.label === c.address ? <HashText hash={c.address} /> : <Highlighted text={c.label} query={highlightQuery} />}</span>
                {c.verified && <CheckCircle2 className="size-3.5 shrink-0 text-good" aria-label="Verified" />}
            </span>
            {c.note && (
                <Badge variant="idle" className="min-w-0 shrink truncate font-normal">
                    {c.note}
                </Badge>
            )}
            {c.label !== c.address && (
                <span className="ml-auto shrink-0 font-mono text-xs text-muted-foreground">
                    <HashText hash={c.address} />
                </span>
            )}
        </Item>
    ))

    const referendumRows = referendums.map(r => {
        const title = r.title ?? `[${trackLabel(r.track.name)}] Referendum #${r.index}`
        const shownTitle = matchSnippet(title, highlightQuery) ?? title
        const excerpt = matchSnippet(r.description, highlightQuery)
        return (
            <Item key={r.index} className="group flex-col items-stretch gap-1.5 rounded-none border-0 border-t border-border first:border-t-0 px-5 py-3 sm:gap-1 [a]:hover:bg-background/60" render={<Link href={referendumHref(r.index)} />}>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                    <span className="flex min-w-0 basis-full items-baseline gap-2 sm:grow sm:basis-0">
                        <span className="shrink-0 font-mono text-muted-foreground">#{fmtInt(r.index)}</span>
                        <span className="shrink-0 text-dim">·</span>
                        <span className="line-clamp-2 min-w-0 wrap-anywhere font-medium text-foreground group-hover:text-primary sm:line-clamp-1">
                            <Highlighted text={shownTitle} query={highlightQuery} />
                        </span>
                    </span>
                    <span className="flex max-w-full flex-wrap items-center gap-1.5 sm:ml-auto sm:shrink-0 sm:flex-nowrap">
                        <Badge variant="secondary" className="rounded-full font-normal text-muted-foreground">
                            {trackLabel(r.track.name)}
                        </Badge>
                        <StatusTag phase={phaseOf(r)} plain />
                    </span>
                </div>
                {excerpt && (
                    <p className="line-clamp-2 wrap-anywhere text-xs text-muted-foreground sm:line-clamp-1">
                        <Highlighted text={excerpt} query={highlightQuery} />
                    </p>
                )}
            </Item>
        )
    })

    const bountyRows = [
        ...bounties.map(b => {
            const label = b.description ? (matchSnippet(b.description, highlightQuery) ?? b.description) : `Bounty #${b.index}`
            return (
                <Item key={`b-${b.index}`} className="group flex-wrap items-center gap-x-3 gap-y-1.5 rounded-none border-0 border-t border-border first:border-t-0 px-5 py-3 [a]:hover:bg-background/60" render={<Link href={`/bounty/${b.index}`} />}>
                    <span className="flex min-w-0 basis-full items-baseline gap-2 sm:grow sm:basis-0">
                        <span className="shrink-0 font-mono text-muted-foreground">#{fmtInt(b.index)}</span>
                        <span className="shrink-0 text-dim">·</span>
                        <span className="line-clamp-2 min-w-0 wrap-anywhere font-medium text-foreground group-hover:text-primary sm:line-clamp-1">
                            <Highlighted text={label} query={highlightQuery} />
                        </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2 sm:ml-auto">
                        <span className="font-mono text-xs whitespace-nowrap text-muted-foreground">
                            <Approx planck={b.value} decimals={chain.decimals} symbol={chain.symbol} />
                        </span>
                        <Badge variant={bountyStatusTone(b.status)}>{camelLabel(b.status)}</Badge>
                    </span>
                </Item>
            )
        }),
        ...childBounties.map(c => {
            const label = c.description ? (matchSnippet(c.description, highlightQuery) ?? c.description) : `Child bounty #${c.parent.index}-${c.childIndex}`
            return (
                <Item key={`cb-${c.id}`} className="group flex-wrap items-center gap-x-3 gap-y-1.5 rounded-none border-0 border-t border-border first:border-t-0 px-5 py-3 [a]:hover:bg-background/60" render={<Link href={`/bounty/${c.parent.index}?tab=children`} />}>
                    <span className="flex min-w-0 basis-full items-baseline gap-2 sm:grow sm:basis-0">
                        <span className="shrink-0 font-mono text-muted-foreground">
                            #{fmtInt(c.parent.index)}-{fmtInt(c.childIndex)}
                        </span>
                        <span className="shrink-0 text-dim">·</span>
                        <span className="line-clamp-2 min-w-0 wrap-anywhere font-medium text-foreground group-hover:text-primary sm:line-clamp-1">
                            <Highlighted text={label} query={highlightQuery} />
                        </span>
                        <Badge variant="idle" className="shrink-0 font-normal">
                            Child
                        </Badge>
                    </span>
                    <span className="flex shrink-0 items-center gap-2 sm:ml-auto">
                        <span className="font-mono text-xs whitespace-nowrap text-muted-foreground">
                            <Approx planck={c.value} decimals={chain.decimals} symbol={chain.symbol} />
                        </span>
                        <Badge variant={bountyStatusTone(c.status)}>{camelLabel(c.status)}</Badge>
                    </span>
                </Item>
            )
        }),
    ]

    const preimageRows = preimages.map(p => (
        <Item key={p.id} className={ROW} render={<Link href={`/preimages?q=${p.hash}`} />}>
            <FileCode2 className="size-4 shrink-0 text-dim" aria-hidden />
            <span className="min-w-0 flex-1 truncate font-medium">
                {p.title ? <Highlighted text={p.title} query={highlightQuery} /> : <HashText hash={p.hash} />}
            </span>
            <Badge variant="idle" className="shrink-0 font-normal">
                {p.status}
            </Badge>
            <span className="ml-auto shrink-0 font-mono text-xs text-muted-foreground">
                <HashText hash={p.hash} />
            </span>
        </Item>
    ))

    const txRows = transactions.map(tx => (
        <Item key={tx.id} className={ROW} render={<Link href={`/tx/${tx.id}`} />}>
            <span className="shrink-0 font-mono font-medium text-foreground">
                <HashText hash={tx.id} />
            </span>
            {txMethodLabel && <span className="hidden min-w-0 flex-1 truncate font-mono text-xs text-muted-foreground sm:inline">{txMethodLabel}</span>}
            <span className="ml-auto flex shrink-0 items-center gap-2">
                <span className="font-mono text-xs text-muted-foreground">Block #{fmtInt(tx.block.height)}</span>
                {!tx.success && <Badge variant="neg">Failed</Badge>}
            </span>
        </Item>
    ))

    const callRows = callKinds.map(c => (
        <Item key={c.id} className={ROW} render={<Link href={`/extrinsics?${new URLSearchParams({pallet: c.pallet, method: c.method})}`} />}>
            <Terminal className="size-4 shrink-0 text-dim" aria-hidden />
            <span className="min-w-0 flex-1 truncate font-mono font-medium">
                <Highlighted text={`${c.pallet}.${c.method}`} query={highlightQuery} />
            </span>
            <span className="ml-auto shrink-0 text-xs text-muted-foreground">Extrinsics</span>
        </Item>
    ))

    const eventRows = eventKinds.map(e => (
        <Item key={e.id} className={ROW} render={<Link href={`/events?${new URLSearchParams({pallet: e.pallet, method: e.method})}`} />}>
            <Zap className="size-4 shrink-0 text-dim" aria-hidden />
            <span className="min-w-0 flex-1 truncate font-mono font-medium">
                <Highlighted text={`${e.pallet}.${e.method}`} query={highlightQuery} />
            </span>
            <span className="ml-auto shrink-0 text-xs text-muted-foreground">Events</span>
        </Item>
    ))

    const trackRows = tracks.slice(pg.offset, pg.offset + pg.size).map(t => (
        <Item key={t.id} className={ROW} render={<Link href={`/governance?track=${t.id}`} />}>
            <Layers className="size-4 shrink-0 text-dim" aria-hidden />
            <span className="shrink-0 font-mono text-muted-foreground">#{fmtInt(t.index)}</span>
            <span className="min-w-0 flex-1 truncate font-medium">
                <Highlighted text={trackLabel(t.name)} query={highlightQuery} />
            </span>
            {t.maxSpend && (
                <span className="ml-auto shrink-0 font-mono text-xs text-muted-foreground">
                    <Approx planck={t.maxSpend} decimals={chain.decimals} symbol={chain.symbol} />
                </span>
            )}
        </Item>
    ))

    const allRuntimeRows: ReactNode[] = [
        ...runtimeVersions.map(v => (
            <Item key={`rv-${v.specVersion}`} className={ROW} render={<Link href="/runtime?tab=upgrades" />}>
                <Cpu className="size-4 shrink-0 text-dim" aria-hidden />
                <span className="min-w-0 flex-1 truncate font-medium">
                    <Highlighted text={v.specName} query={highlightQuery} /> <span className="font-mono">v{v.specVersion}</span>
                </span>
                <span className="ml-auto shrink-0 font-mono text-xs text-muted-foreground">Block #{fmtInt(v.firstBlock)}</span>
            </Item>
        )),
        ...runtimeConstants.map(c => (
            <Item key={`rc-${c.id}`} className={ROW} render={<Link href={`/runtime?${new URLSearchParams({pallet: c.pallet, q: c.name})}`} />}>
                <SlidersHorizontal className="size-4 shrink-0 text-dim" aria-hidden />
                <span className="min-w-0 flex-1 truncate font-mono font-medium">
                    <Highlighted text={`${c.pallet}.${c.name}`} query={highlightQuery} />
                </span>
                <span className="ml-auto hidden max-w-60 shrink-0 truncate font-mono text-xs text-muted-foreground sm:inline">{c.valueText}</span>
            </Item>
        )),
    ]
    const runtimeRows = allRuntimeRows.slice(pg.offset, pg.offset + pg.size)

    const chartRows = charts.slice(pg.offset, pg.offset + pg.size).map(c => (
        <Item key={c.slug} className={ROW} render={<Link href={`/charts/${c.slug}`} />}>
            <ChartLine className="size-4 shrink-0 text-dim" aria-hidden />
            <span className="min-w-0 flex-1 truncate font-medium">
                <Highlighted text={c.title} query={highlightQuery} />
            </span>
            <Badge variant="secondary" className="ml-auto shrink-0 rounded-full font-normal text-muted-foreground">
                {c.group}
            </Badge>
        </Item>
    ))

    const pageRows = pages.slice(pg.offset, pg.offset + pg.size).map(p => (
        <Item key={p.href} className={ROW} render={<Link href={p.href} />}>
            <Compass className="size-4 shrink-0 text-dim" aria-hidden />
            <span className="min-w-0 flex-1 truncate font-medium">
                <Highlighted text={p.title} query={highlightQuery} />
            </span>
            <span className="ml-auto shrink-0 text-xs text-muted-foreground">{p.section}</span>
        </Item>
    ))

    const requestedTab = typeof sp.tab === 'string' ? sp.tab : ''
    const allPanels: Panel[] = [
        {slug: 'accounts', label: 'Accounts', count: accountTotal, body: () => <HitList rows={accountRows} total={accountTotal} pg={pg} href={href('accounts')} />},
        {slug: 'tokens', label: 'Tokens', count: assetTotal, body: () => <HitList rows={tokenRows} total={assetTotal} pg={pg} href={href('tokens')} />},
        {slug: 'contracts', label: 'Contracts', count: contractTotal, body: () => <HitList rows={contractRows} total={contractTotal} pg={pg} href={href('contracts')} />},
        {slug: 'referenda', label: 'Referenda', count: referendumTotal, body: () => <HitList rows={referendumRows} total={referendumTotal} pg={pg} href={href('referenda')} />},
        {slug: 'bounties', label: 'Bounties', count: bountyTotal, body: () => <HitList rows={bountyRows} total={bountyTotal} pg={pg} href={href('bounties')} />},
        {slug: 'preimages', label: 'Preimages', count: preimageTotal, body: () => <HitList rows={preimageRows} total={preimageTotal} pg={pg} href={href('preimages')} />},
        {slug: 'transactions', label: 'Transactions', count: transactionTotal, body: () => <HitList rows={txRows} total={transactionTotal} pg={pg} href={href('transactions')} />},
        {slug: 'calls', label: 'Calls', count: callKindTotal, body: () => <HitList rows={callRows} total={callKindTotal} pg={pg} href={href('calls')} />},
        {slug: 'events', label: 'Events', count: eventKindTotal, body: () => <HitList rows={eventRows} total={eventKindTotal} pg={pg} href={href('events')} />},
        {slug: 'tracks', label: 'Tracks', count: trackTotal, body: () => <HitList rows={trackRows} total={trackTotal} pg={pg} href={href('tracks')} />},
        {slug: 'runtime', label: 'Runtime', count: runtimeTotal, body: () => <HitList rows={runtimeRows} total={runtimeTotal} pg={pg} href={href('runtime')} />},
        {slug: 'charts', label: 'Charts', count: chartTotal, body: () => <HitList rows={chartRows} total={chartTotal} pg={pg} href={href('charts')} />},
        {slug: 'pages', label: 'Pages', count: pageTotal, body: () => <HitList rows={pageRows} total={pageTotal} pg={pg} href={href('pages')} />},
    ]

    const visiblePanels = allPanels.filter(p => (p.count ?? 0) > 0 || p.slug === requestedTab)
    const firstTab = visiblePanels.find(p => (p.count ?? 0) > 0)?.slug ?? visiblePanels[0]?.slug ?? 'accounts'
    const tabs = panelTabs(visiblePanels.length > 0 ? visiblePanels : allPanels.slice(0, 1), requestedTab || firstTab, href)

    return (
        <div>
            <h1 className="mt-6 text-lg font-semibold">
                Search <span className="font-normal wrap-anywhere text-muted-foreground">“{q}”</span>
            </h1>
            {total === 0 ? (
                <Card size="flush" className="mt-3">
                    <Empty className="px-5 py-8 text-wrap">
                        <EmptyDescription className="text-sm">
                            Nothing found. Block heights (including 732,817 or block 123), extrinsics and events like 69254-1 or event 69254-12, referenda (#12, ref 12),
                            bounties and child bounties, tracks, runtime specs and constants, hashes (block, work hash, nonce, tx, preimage, code hash, topic0), 4-byte selectors,
                            SS58 or EVM addresses, identities and social handles, usernames, tokens, NFT items, contracts, calls, events, and charts are searchable.
                        </EmptyDescription>
                    </Empty>
                </Card>
            ) : (
                <div className="mt-3">
                    <TabNav aria-label="Search" items={tabs.items} />
                    <div className="mt-4">{tabs.active.body()}</div>
                </div>
            )}
        </div>
    )
}

export default withHeads(SearchPage)
