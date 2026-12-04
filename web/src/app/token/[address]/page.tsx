import {cn} from 'cn'
import Link from 'next/link'
import {notFound} from 'next/navigation'
import Approx from '@/components/Approx'
import {AddrMark} from '@/components/addrHot'
import ContractPanel from '@/components/ContractPanel'
import CopyBtn from '@/components/CopyBtn'
import {NONE} from '@/components/Detail'
import HolderDistribution from '@/components/HolderDistribution'
import Pager from '@/components/Pager'
import {FilterChip} from '@/components/pills'
import {PoolRateText, RATE_TIP, ReserveAmount} from '@/components/PoolRate'
import StatTile from '@/components/StatTile'
import {TabNav, panelTabs, type Panel} from '@/components/Tabs'
import {BlockLink, EvmAddrLink, EvmTxLink} from '@/components/links'
import PairBadge from '@/components/PairBadge'
import TokenIcon from '@/components/TokenIcon'
import {TokenTransfersTable} from '@/components/TokenTransfersTable'
import {Badge} from '@/components/ui/badge'
import {Card} from '@/components/ui/card'
import {EvmLabelsProvider} from '@/components/wellKnown'
import {contractData} from '@/lib/contract'
import {isH160} from '@/lib/evm'
import {uniqueEvmAddresses} from '@/lib/evmLabels'
import {fmtInt, shortHash} from '@/lib/format'
import {contractTokens, evmActivity, pairSwapCounts, tokenDetail, tokenHolderBalances, tokenPools, type TokenRow} from '@/lib/gql'
import {paging} from '@/lib/paging'
import {isPairToken, pairSides, poolRate} from '@/lib/poolRatio'
import {HoldersTable, PoolsTable, type PoolRow} from './tables'
import {withHeads} from '@/components/withHeads'

export const dynamic = 'force-dynamic'

// evm-proxy-detection's names for the kinds it tells apart, any other shows as stored
const PROXY_KIND: Record<string, string> = {
    Eip1167: 'EIP-1167',
    Eip1967Direct: 'EIP-1967',
    Eip1967Beacon: 'EIP-1967 beacon',
    Eip1822: 'EIP-1822',
    Eip2535Diamond: 'EIP-2535',
    Eip897: 'EIP-897',
}

// an EIP-1167 clone has its target baked into its code
const upgradeable = (kind: string) => (kind === 'Eip1167' ? 'fixed' : 'upgradeable')

function PairReservesTile({
    pair,
    swaps,
    tokenHref,
}: {
    pair: TokenRow & {token0: string; token1: string}
    swaps: number
    tokenHref: (addr: string) => string
}) {
    const {base, quote} = pairSides(pair)
    const fwd = poolRate(base.reserve, base.decimals, quote.reserve, quote.decimals)
    const inv = poolRate(quote.reserve, quote.decimals, base.reserve, base.decimals)
    return (
        <StatTile
            className="mt-4"
            even
            label={`${base.label} reserve`}
            href={tokenHref(base.address)}
            value={base.reserve != null ? <ReserveAmount planck={base.reserve} decimals={base.decimals ?? 0} symbol={base.symbol ?? undefined} breakable /> : NONE}
            beside={[
                {
                    label: `${quote.label} reserve`,
                    href: tokenHref(quote.address),
                    value: quote.reserve != null ? <ReserveAmount planck={quote.reserve} decimals={quote.decimals ?? 0} symbol={quote.symbol ?? undefined} breakable /> : NONE,
                },
                {
                    label: 'Exchange Rate',
                    tip: RATE_TIP,
                    value: fwd ? (
                        <>
                            <div>
                                <PoolRateText baseLabel={base.label} quoteLabel={quote.label} rate={fwd} inverse={inv} />
                            </div>
                            {inv && (
                                <div className="mt-0.5 text-xs font-normal tracking-normal text-muted-foreground">
                                    <PoolRateText baseLabel={quote.label} quoteLabel={base.label} rate={inv} />
                                </div>
                            )}
                        </>
                    ) : (
                        NONE
                    ),
                },
                {
                    label: 'Swaps',
                    value: fmtInt(swaps),
                },
            ]}
        />
    )
}

export async function generateMetadata(props: PageProps<'/token/[address]'>) {
    const {address} = await props.params
    return {title: `Token ${shortHash(address)}`}
}

async function TokenPage(props: PageProps<'/token/[address]'>) {
    const {address: raw} = await props.params
    const sp = await props.searchParams
    const tab = String(sp.tab ?? '')
    const hide = tab === 'transfers' && sp.hide === 'risky' ? 'risky' : ''
    const pg = paging(sp)
    if (!isH160(raw)) notFound()
    const address = raw.toLowerCase()
    const data = await tokenDetail(address, {limit: pg.size, offset: pg.offset}, !!hide)
    const token = data.tokenById
    if (!token) notFound()
    const dec = token.decimals ?? 0
    const symbol = token.symbol ?? undefined
    const deploy = token.deployTx
    const kind = token.proxyType
    const impls = token.implementations ?? []
    const pair = isPairToken(token) ? token : null
    const poolCount = data.poolCount.totalCount
    const showPools = pair == null || poolCount > 0
    const activeTab = tab === 'transfers' || tab === 'contract' || (tab === 'pools' && showPools) ? tab : 'holders'
    // every holder took part in a transfer, so the index tallied each one's activity
    const [{evmAddresses}, contract, topHolders, poolData] = await Promise.all([
        evmActivity(data.tokenHolders.map(h => h.address)),
        activeTab === 'contract' ? contractData(address, impls) : null,
        activeTab === 'holders' && token.holderCount > 0 && token.totalSupply != null && BigInt(token.totalSupply) > 0n
            ? tokenHolderBalances(address)
            : null,
        activeTab === 'pools' && poolCount > 0 ? tokenPools(address, {limit: pg.size, offset: pg.offset}) : null,
    ])
    const poolRows = poolData?.tokens ?? []
    const verifiedImpls =
        contract?.lookup.status === 'verified' && contract.lookup.contract.proxyResolution?.isProxy
            ? contract.lookup.contract.proxyResolution.implementations.map(i => i.address)
            : []
    const labelIds = uniqueEvmAddresses(
        [
            deploy?.from,
            ...impls,
            ...verifiedImpls,
            pair?.token0,
            pair?.token1,
            ...data.tokenHolders.map(h => h.address),
            ...data.tokenTransfers.flatMap(t => [t.from, t.to]),
            ...poolRows.flatMap(p => [p.token0, p.token1]),
        ],
        [token.id]
    )
    const swapIds = [...(pair ? [token.id] : []), ...poolRows.map(p => p.id)]
    const [fetchedTokens, swapCounts] = await Promise.all([contractTokens(labelIds), pairSwapCounts(swapIds)])
    const labelTokens = [token, ...poolRows, ...fetchedTokens]
    const knownTokenIds = new Set(labelTokens.map(t => t.id.toLowerCase()))
    const tokenHref = (addr: string) => (knownTokenIds.has(addr.toLowerCase()) ? `/token/${addr}` : `/address/${addr}`)
    const activity = new Map(evmAddresses.map(a => [a.id, a]))
    // a fifth tile turns two rows of two into three over two
    const third = kind ? 'sm:col-span-2 lg:col-span-1' : undefined
    const half = kind ? 'sm:col-span-3 lg:col-span-1' : undefined

    const holders = (
        <div className="flex flex-col gap-3">
            {topHolders && (
                <HolderDistribution
                    balances={topHolders.tokenHolders}
                    holderCount={token.holderCount}
                    totalSupply={token.totalSupply}
                    decimals={dec}
                    symbol={symbol}
                />
            )}
            <div>
                <Card size="flush">
                    <HoldersTable rows={data.tokenHolders.map(h => ({...h, activity: activity.get(h.address)!}))} offset={pg.offset} supply={token.totalSupply} decimals={dec} symbol={symbol} />
                </Card>
                <Pager paging={pg} total={token.holderCount} href={`/token/${address}?tab=holders`} />
            </div>
        </div>
    )

    const transfersHref = `/token/${address}?tab=transfers${hide ? '&hide=risky' : ''}`
    const transfers = (
        <>
            <div className="mb-3 flex flex-wrap items-center gap-2">
                <FilterChip label="Hide risky txns" href={`/token/${address}?tab=transfers${hide ? '' : '&hide=risky'}`} active={!!hide} />
            </div>
            <Card size="flush">
                <TokenTransfersTable rows={data.tokenTransfers} view="token" symbol={symbol} />
            </Card>
            <Pager paging={pg} total={data.tokenTransferCount?.totalCount ?? token.transferCount} href={transfersHref} />
        </>
    )

    const poolEntries: PoolRow[] = poolRows.filter(isPairToken).map(p => {
        const {quote} = pairSides(p, address)
        return {pair: p, swaps: swapCounts[p.id.toLowerCase()] ?? 0, quoteHref: tokenHref(quote.address)}
    })
    const pools = (
        <>
            <Card size="flush">
                <PoolsTable rows={poolEntries} tokenAddress={address} />
            </Card>
            <Pager paging={pg} total={poolCount} href={`/token/${address}?tab=pools`} />
        </>
    )

    const panels: Panel[] = [
        {slug: 'holders', label: 'Holders', count: token.holderCount, body: () => holders},
        {slug: 'transfers', label: 'Transfers', count: token.transferCount, body: () => transfers},
    ]
    if (showPools) panels.push({slug: 'pools', label: 'Pools', count: poolCount, body: () => pools})
    panels.push({slug: 'contract', label: 'Contract', body: () => contract && <ContractPanel address={address} data={contract} />})
    const tabs = panelTabs(panels, tab, s => `/token/${address}?tab=${s}`)

    return (
        <EvmLabelsProvider tokens={labelTokens}>
            <div>
                <div className="mt-6">
                <h1 className="text-lg font-semibold">
                    <TokenIcon addr={token.id} />
                    {token.name ?? 'Token'} {token.symbol && <span className="text-sm font-normal text-muted-foreground">{token.symbol}</span>}
                    <PairBadge token={token} className="ml-2" />
                    {kind && (
                        <Badge variant="idle" className="ml-2 font-normal">
                            Proxy
                        </Badge>
                    )}
                </h1>
                <div className="mt-1 font-mono text-[13px] break-all text-muted-foreground">
                    <AddrMark addr={token.id} render={<Link href={`/address/${token.id}`} className="text-primary hover:underline" />}>
                        {token.id}
                    </AddrMark>
                    <CopyBtn text={token.id} />
                </div>
            </div>

            <div className={cn('mt-4 grid grid-cols-[minmax(0,1fr)] gap-4', kind ? 'sm:grid-cols-6 lg:grid-cols-5' : 'sm:grid-cols-2 lg:grid-cols-4')}>
                <StatTile className={third} label="Total supply" value={token.totalSupply != null ? <Approx planck={token.totalSupply} decimals={dec} symbol={symbol} breakable /> : '—'} />
                <StatTile className={third} label="Holders" value={fmtInt(token.holderCount)} />
                <StatTile className={third} label="Transfers" value={fmtInt(token.transferCount)} />
                <StatTile
                    className={half}
                    label={deploy ? 'Deployed at' : 'First seen'}
                    value={<BlockLink height={deploy?.block.height ?? token.firstBlock} />}
                    chips={
                        deploy
                            ? [
                                  {text: <EvmAddrLink addr={deploy.from} />, note: 'creator', tone: 'idle'},
                                  {text: <EvmTxLink hash={deploy.id} />, note: 'tx', tone: 'idle'},
                              ]
                            : undefined
                    }
                />
                {kind && (
                    <StatTile
                        className={half}
                        label="Implementation"
                        value={impls.length === 1 ? <EvmAddrLink addr={impls[0]} /> : `${fmtInt(impls.length)} facets`}
                        chips={[{text: PROXY_KIND[kind] ?? kind, note: upgradeable(kind), tone: 'idle'}]}
                    />
                )}
            </div>

            {pair && <PairReservesTile pair={pair} swaps={swapCounts[pair.id.toLowerCase()] ?? 0} tokenHref={tokenHref} />}

            <div className="mt-7">
                <TabNav aria-label="Token" items={tabs.items} />
                <div className="mt-4">{tabs.active.body()}</div>
            </div>
        </div>
        </EvmLabelsProvider>
    )
}

export default withHeads(TokenPage)
