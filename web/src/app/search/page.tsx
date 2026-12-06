import Link from 'next/link'
import {redirect} from 'next/navigation'
import {Fragment, type ReactNode} from 'react'
import {Badge} from '@/components/ui/badge'
import {Card} from '@/components/ui/card'
import {Empty, EmptyDescription} from '@/components/ui/empty'
import {Item} from '@/components/ui/item'
import AddressText from '@/components/AddressText'
import Approx from '@/components/Approx'
import HashText from '@/components/HashText'
import IdentityName from '@/components/IdentityName'
import Pager from '@/components/Pager'
import PairBadge from '@/components/PairBadge'
import {TabNav, panelTabs} from '@/components/Tabs'
import TokenIcon from '@/components/TokenIcon'
import {bountyStatusTone} from '@/components/bounties'
import {StatusTag} from '@/components/referenda'
import {withHeads} from '@/components/withHeads'
import {chainProps} from '@/lib/chain'
import {isH160, isH256} from '@/lib/evm'
import {camelLabel, fmtInt, trackLabel} from '@/lib/format'
import {addressAssetKinds, searchLookups, searchNames, type AccountRef, type NftCollectionHit, type SearchBountyHit, type SearchReferendumHit, type TokenHit} from '@/lib/gql'
import {identityLabel} from '@/lib/identity'
import {paging, type Paging} from '@/lib/paging'
import {phaseOf} from '@/lib/referendum'
import {governanceShortcut, highlightRuns, matchSnippet} from '@/lib/search'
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

function Highlighted({text, query}: {text: string; query: string}) {
    return (
        <>
            {highlightRuns(text, query).map((run, i) =>
                run.match ? (
                    <mark key={i} className="rounded-[3px] bg-warn-soft px-0.5 text-foreground">
                        {run.text}
                    </mark>
                ) : (
                    <Fragment key={i}>{run.text}</Fragment>
                )
            )}
        </>
    )
}

function AccountNames({a}: {a: AccountRef}) {
    return (
        <>
            <span className="flex min-w-0 items-center gap-1">
                <IdentityName acc={a} />
            </span>
            {a.username && a.username !== identityLabel(a) && <span className="text-xs text-muted-foreground">{a.username}</span>}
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
                    <EmptyDescription className="text-sm">Type a block height, extrinsic, hash, address, identity, token, referendum or bounty to search.</EmptyDescription>
                </Empty>
            </Card>
        )
    }

    if (/^\d+-\d+$/.test(q)) redirect(`/extrinsic/${q}`)
    if (/^\d+$/.test(q)) redirect(`/block/${q}`)
    const shortcut = governanceShortcut(q)
    if (shortcut) redirect(shortcut)

    if (isH160(q)) {
        const addr = q.toLowerCase()
        // a single-standard asset contract goes to its asset page; a hybrid or plain contract goes to address view
        const kinds = await addressAssetKinds(addr)
        if (kinds.token && !kinds.nft) redirect(`/token/${addr}`)
        if (kinds.nft && !kinds.token) redirect(`/nft/${addr}`)
        redirect(`/address/${addr}`)
    }

    const chain = await chainProps()
    const pg = paging(sp)

    let accounts: AccountRef[] = []
    let accountTotal = 0
    let tokens: TokenHit[] = []
    let nftCollections: NftCollectionHit[] = []
    let assetTotal = 0
    let referendums: SearchReferendumHit[] = []
    let referendumTotal = 0
    let bounties: SearchBountyHit[] = []
    let bountyTotal = 0
    let accountHref = (addr: string) => `/account/${addr}`
    let referendumHref = (index: number) => `/referendum/${index}`
    let hashResolved = false

    if (isH256(q)) {
        const hex = q.toLowerCase()
        const hit = await searchLookups(hex)
        if (hit.byHash[0]) redirect(`/block/${hit.byHash[0].height}`)
        if (hit.ext[0]) redirect(`/extrinsic/${hex}`)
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
            const multisigAccounts = uniqueBy(hit.multisigs.map(m => m.multisig), a => a.id)
            if (multisigAccounts.length === 1) redirect(`/account/${ss58Encode(multisigAccounts[0].id, chain.ss58)}?tab=multisig`)
            if (multisigAccounts.length > 1) {
                accountTotal = multisigAccounts.length
                accounts = multisigAccounts.slice(pg.offset, pg.offset + pg.size)
                accountHref = addr => `/account/${addr}?tab=multisig`
                hashResolved = true
            }
        }
        if (!hashResolved && hit.preimages[0]) redirect(`/governance?tab=preimages&q=${hex}`)
        if (!hashResolved && hit.acc) redirect(`/account/${ss58Encode(hex, chain.ss58)}`)
    }

    if (!hashResolved) {
        const account = ss58TryDecode(q)
        if (account) redirect(`/account/${ss58Encode(account, chain.ss58)}`)

        const found = await searchNames(q, {limit: pg.size, offset: pg.offset})
        accounts = found.accounts
        accountTotal = found.accountCount.totalCount
        tokens = found.tokens
        nftCollections = found.nftCollections
        assetTotal = found.tokenCount.totalCount + found.nftCollectionCount.totalCount
        referendums = found.referendums
        referendumTotal = found.referendumCount.totalCount
        bounties = found.bounties
        bountyTotal = found.bountyCount.totalCount
    }

    const total = accountTotal + assetTotal + referendumTotal + bountyTotal
    if (!hashResolved && total === 1) {
        if (accounts.length === 1) redirect(`/account/${ss58Encode(accounts[0].id, chain.ss58)}`)
        if (tokens.length === 1) redirect(`/token/${tokens[0].id}`)
        if (nftCollections.length === 1) redirect(`/nft/${nftCollections[0].id}`)
        if (referendums.length === 1) redirect(`/referendum/${referendums[0].index}`)
        if (bounties.length === 1) redirect(`/bounty/${bounties[0].index}`)
    }

    const href = (tab: string) => `/search?${new URLSearchParams({q, tab})}`
    const highlightQuery = hashResolved ? '' : q

    const accountRows = accounts.map(a => {
        const addr = ss58Encode(a.id, chain.ss58)
        return (
            <Item key={a.id} className={ROW} render={<Link href={accountHref(addr)} />}>
                <AccountNames a={a} />
                <span className="ml-auto font-mono text-xs text-muted-foreground">
                    <AddressText addr={addr} />
                </span>
            </Item>
        )
    })

    const tokenRows = [
        ...tokens.map(t => (
            <Item key={`erc20-${t.id}`} className={ROW} render={<Link href={`/token/${t.id}`} />}>
                <span className="font-medium">
                    <TokenIcon addr={t.id} />
                    {t.name ?? 'Unknown'}
                </span>
                {t.symbol && <span className="text-xs text-muted-foreground">{t.symbol}</span>}
                <PairBadge token={t} />
                <span className="ml-auto font-mono text-xs text-muted-foreground">
                    <HashText hash={t.id} />
                </span>
            </Item>
        )),
        ...nftCollections.map(c => (
            <Item key={`nft-${c.id}`} className={ROW} render={<Link href={`/nft/${c.id}`} />}>
                <span className="font-medium">
                    <TokenIcon addr={c.id} />
                    {c.name ?? 'Unknown'}
                </span>
                {c.symbol && <span className="text-xs text-muted-foreground">{c.symbol}</span>}
                <Badge variant="idle" className="font-normal">
                    {c.standard}
                </Badge>
                <span className="ml-auto font-mono text-xs text-muted-foreground">
                    <HashText hash={c.id} />
                </span>
            </Item>
        )),
    ]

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
                    <span className="flex shrink-0 items-center gap-1.5 sm:ml-auto">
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

    const bountyRows = bounties.map(b => {
        const label = b.description ? (matchSnippet(b.description, highlightQuery) ?? b.description) : `Bounty #${b.index}`
        return (
            <Item key={b.index} className="group flex-wrap items-center gap-x-3 gap-y-1.5 rounded-none border-0 border-t border-border first:border-t-0 px-5 py-3 [a]:hover:bg-background/60" render={<Link href={`/bounty/${b.index}`} />}>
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
    })

    const firstTab = accountTotal > 0 ? 'accounts' : assetTotal > 0 ? 'tokens' : referendumTotal > 0 ? 'referenda' : 'bounties'

    const tabs = panelTabs(
        [
            {slug: 'accounts', label: 'Accounts', count: accountTotal, body: () => <HitList rows={accountRows} total={accountTotal} pg={pg} href={href('accounts')} />},
            {slug: 'tokens', label: 'Tokens', count: assetTotal, body: () => <HitList rows={tokenRows} total={assetTotal} pg={pg} href={href('tokens')} />},
            {slug: 'referenda', label: 'Referenda', count: referendumTotal, body: () => <HitList rows={referendumRows} total={referendumTotal} pg={pg} href={href('referenda')} />},
            {slug: 'bounties', label: 'Bounties', count: bountyTotal, body: () => <HitList rows={bountyRows} total={bountyTotal} pg={pg} href={href('bounties')} />},
        ],
        String(sp.tab ?? firstTab),
        href
    )

    return (
        <div>
            <h1 className="mt-6 text-lg font-semibold">
                Search <span className="font-normal wrap-anywhere text-muted-foreground">“{q}”</span>
            </h1>
            {total === 0 ? (
                <Card size="flush" className="mt-3">
                    <Empty className="px-5 py-8 text-wrap">
                        <EmptyDescription className="text-sm">
                            Nothing found. Heights, extrinsics like 69254-1, referenda like #12 or ref 12, bounties like bounty 3, hashes, ss58 or EVM addresses, identity names, token symbols,
                            referendum titles and bounty descriptions are searchable.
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
