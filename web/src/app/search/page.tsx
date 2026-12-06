import Link from 'next/link'
import {redirect} from 'next/navigation'
import type {ReactNode} from 'react'
import {Badge} from '@/components/ui/badge'
import {Card} from '@/components/ui/card'
import {Empty, EmptyDescription} from '@/components/ui/empty'
import {Item} from '@/components/ui/item'
import {chainProps} from '@/lib/chain'
import {isH160, isH256} from '@/lib/evm'
import AddressText from '@/components/AddressText'
import HashText from '@/components/HashText'
import IdentityName from '@/components/IdentityName'
import Pager from '@/components/Pager'
import {TabNav, panelTabs} from '@/components/Tabs'
import PairBadge from '@/components/PairBadge'
import TokenIcon from '@/components/TokenIcon'
import {addressAssetKinds, searchLookups, searchNames, type AccountRef} from '@/lib/gql'
import {identityLabel} from '@/lib/identity'
import {paging, type Paging} from '@/lib/paging'
import {ss58Encode, ss58TryDecode} from '@/lib/ss58'
import {withHeads} from '@/components/withHeads'

const ROW = 'gap-3 rounded-none border-0 px-5 py-3 [a]:hover:bg-background/60'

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
                    <EmptyDescription className="text-sm">Type a block height, extrinsic, hash, address or identity to search.</EmptyDescription>
                </Empty>
            </Card>
        )
    }

    if (/^\d+-\d+$/.test(q)) redirect(`/extrinsic/${q}`)
    if (/^\d+$/.test(q)) redirect(`/block/${q}`)
    if (isH160(q)) {
        const addr = q.toLowerCase()
        // a single-standard asset contract goes to its asset page; a hybrid or plain contract goes to address view
        const kinds = await addressAssetKinds(addr)
        if (kinds.token && !kinds.nft) redirect(`/token/${addr}`)
        if (kinds.nft && !kinds.token) redirect(`/nft/${addr}`)
        redirect(`/address/${addr}`)
    }

    const chain = await chainProps()

    if (isH256(q)) {
        const hex = q.toLowerCase()
        const hit = await searchLookups(hex)
        if (hit.byHash[0]) redirect(`/block/${hit.byHash[0].height}`)
        if (hit.ext[0]) redirect(`/extrinsic/${hex}`)
        if (hit.evm[0]) redirect(`/tx/${hit.evm[0].id}`)
        if (hit.acc) redirect(`/account/${ss58Encode(hex, chain.ss58)}`)
    }

    const account = ss58TryDecode(q)
    if (account) redirect(`/account/${ss58Encode(account, chain.ss58)}`)

    const pg = paging(sp)
    const {accounts, accountCount, tokens, tokenCount, nftCollections, nftCollectionCount} = await searchNames(q, {limit: pg.size, offset: pg.offset})
    const assetTotal = tokenCount.totalCount + nftCollectionCount.totalCount
    const total = accountCount.totalCount + assetTotal
    if (total === 1 && accounts.length === 1) redirect(`/account/${ss58Encode(accounts[0].id, chain.ss58)}`)
    if (total === 1 && tokens.length === 1) redirect(`/token/${tokens[0].id}`)
    if (total === 1 && nftCollections.length === 1) redirect(`/nft/${nftCollections[0].id}`)

    const href = (tab: string) => `/search?${new URLSearchParams({q, tab})}`

    const accountRows = accounts.map(a => {
        const addr = ss58Encode(a.id, chain.ss58)
        return (
            <Item key={a.id} className={ROW} render={<Link href={`/account/${addr}`} />}>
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

    const tabs = panelTabs([
        {slug: 'accounts', label: 'Accounts', count: accountCount.totalCount, body: () => <HitList rows={accountRows} total={accountCount.totalCount} pg={pg} href={href('accounts')} />},
        {slug: 'tokens', label: 'Tokens', count: assetTotal, body: () => <HitList rows={tokenRows} total={assetTotal} pg={pg} href={href('tokens')} />},
    ], String(sp.tab ?? (accountCount.totalCount > 0 ? 'accounts' : 'tokens')), href)

    return (
        <div>
            <h1 className="mt-6 text-lg font-semibold">
                Search <span className="font-normal wrap-anywhere text-muted-foreground">“{q}”</span>
            </h1>
            {total === 0 ? (
                <Card size="flush" className="mt-3">
                    <Empty className="px-5 py-8 text-wrap">
                        <EmptyDescription className="text-sm">Nothing found. Heights, extrinsics like 69254-1, hashes, ss58 or EVM addresses, identity names and token symbols are searchable.</EmptyDescription>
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
