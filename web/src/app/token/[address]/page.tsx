import Link from 'next/link'
import {notFound} from 'next/navigation'
import {AddrMark} from '@/components/addrHot'
import {ContractMark} from '@/components/ContractMark'
import ContractPanel from '@/components/ContractPanel'
import CopyBtn from '@/components/CopyBtn'
import {DetailCard, DetailRow, NONE} from '@/components/Detail'
import HolderDistribution from '@/components/HolderDistribution'
import Pager from '@/components/Pager'
import {FilterChip} from '@/components/pills'
import {PoolRateText, RATE_TIP, ReserveAmount} from '@/components/PoolRate'
import StatTile from '@/components/StatTile'
import {TabNav, panelTabs, type Panel} from '@/components/Tabs'
import {TimeCell} from '@/components/TimeCell'
import {BlockLink, EvmAddrLink, EvmTxLink, Jump} from '@/components/links'
import PairBadge from '@/components/PairBadge'
import TokenIcon from '@/components/TokenIcon'
import {TokenTransfersTable} from '@/components/TokenTransfersTable'
import {Badge} from '@/components/ui/badge'
import {Card} from '@/components/ui/card'
import {EvmLabelsProvider} from '@/components/wellKnown'
import {chainDbHead, chainProps} from '@/lib/chain'
import {datedOrGenesis} from '@/lib/config'
import {contractData} from '@/lib/contract'
import {isH160} from '@/lib/evm'
import {uniqueEvmAddresses} from '@/lib/evmLabels'
import {fmtBalance, fmtCount, fmtInt, fmtPctMove, shortHash} from '@/lib/format'
import {blockTime, evmActivity, evmLabels, pairSwapCounts, tokenDetail, tokenHolderBalances, tokenPools, type TokenRow, type TokenYesterdayWindow} from '@/lib/gql'
import {paging} from '@/lib/paging'
import {isPairToken, pairSides, poolRate} from '@/lib/poolRatio'
import {HoldersTable, PoolsTable, type PoolRow} from './tables'
import {withHeads} from '@/components/withHeads'

export const dynamic = 'force-dynamic'

const DAY_MS = 86_400_000
const TOTAL_SUPPLY_TIP = "Returned by the contract's totalSupply method"
const HOLDERS_TIP = 'Accounts holding the token'
const TRANSFERS_TOTAL_TIP = 'The number of times this token was transferred'
const TRANSFERS_YESTERDAY_TIP = "Number of the token's transfers for the last day (00:00:00 to 23:59:59 UTC), updated at 00:00:00 each day."
const ISSUER_TIP = 'The account which issued the token'
const ISSUING_TIME_TIP = "Date of token's issuance"
const DECIMALS_TIP = 'The maximum decimals supported by the token'

function utcYesterdayWindows(headIso: string | null): TokenYesterdayWindow | null {
    if (headIso == null) return null
    const ms = Date.parse(headIso)
    if (!Number.isFinite(ms)) return null
    const todayMs = Math.floor(ms / DAY_MS) * DAY_MS
    return {
        prevDayStart: new Date(todayMs - 2 * DAY_MS).toISOString(),
        yesterdayStart: new Date(todayMs - DAY_MS).toISOString(),
        todayStart: new Date(todayMs).toISOString(),
    }
}

function YesterdayTransfers({count, prev}: {count: number | null; prev: number | null}) {
    if (count == null) return NONE
    if (prev == null || prev <= 0) return fmtInt(count)
    const diff = count - prev
    const tone = diff > 0 ? 'text-good' : diff < 0 ? 'text-destructive' : 'text-muted-foreground'
    return (
        <span>
            {fmtInt(count)} <span className={tone}>({fmtPctMove(diff, prev)})</span>
        </span>
    )
}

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
    const [chain, head] = await Promise.all([chainProps(), chainDbHead()])
    const dayWindow = utcYesterdayWindows(head.timestamp)
    const data = await tokenDetail(address, {limit: pg.size, offset: pg.offset}, !!hide, dayWindow)
    const token = data.tokenById
    if (!token) notFound()
    const dec = token.decimals ?? 0
    const symbol = token.symbol ?? undefined
    const deploy = token.deployTx
    const contractDeploy = data.contract
    const deployBlock = deploy?.block.height ?? contractDeploy?.deployBlock ?? null
    const deployer = deploy?.from ?? contractDeploy?.deployer ?? null
    const deployTxId = deploy?.id ?? contractDeploy?.deployTx?.id ?? null
    const deployed = deployBlock != null
    const shownBlock = deployBlock ?? token.firstBlock
    const knownTime = deploy?.timestamp ?? (deployBlock != null ? (contractDeploy?.deployTimestamp ?? null) : null)
    const kind = token.proxyType
    const impls = token.implementations ?? []
    const pair = isPairToken(token) ? token : null
    const poolCount = data.poolCount.totalCount
    const showPools = pair == null || poolCount > 0
    const activeTab = tab === 'transfers' || tab === 'contract' || (tab === 'pools' && showPools) ? tab : 'holders'
    // every holder took part in a transfer, so the index tallied each one's activity
    const [{evmAddresses}, contract, topHolders, poolData, fetchedBlockTime] = await Promise.all([
        evmActivity(data.tokenHolders.map(h => h.address)),
        activeTab === 'contract' ? contractData(address, impls) : null,
        activeTab === 'holders' && token.holderCount > 0 && token.totalSupply != null && BigInt(token.totalSupply) > 0n
            ? tokenHolderBalances(address)
            : null,
        activeTab === 'pools' && poolCount > 0 ? tokenPools(address, {limit: pg.size, offset: pg.offset}) : null,
        knownTime == null ? blockTime(shownBlock) : null,
    ])
    const shownTime = datedOrGenesis(knownTime ?? fetchedBlockTime, shownBlock, chain.evmChainId)
    const poolRows = poolData?.tokens ?? []
    const verifiedImpls =
        contract?.lookup.status === 'verified' && contract.lookup.contract.proxyResolution?.isProxy
            ? contract.lookup.contract.proxyResolution.implementations.map(i => i.address)
            : []
    const labelIds = uniqueEvmAddresses(
        [
            deployer,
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
    const [fetchedLabels, swapCounts] = await Promise.all([evmLabels(labelIds), pairSwapCounts(swapIds)])
    const labelTokens = [token, ...poolRows, ...fetchedLabels.tokens]
    const labelContracts = [token.id, ...poolRows.map(p => p.id), ...evmAddresses.filter(a => a.isContract).map(a => a.id), ...fetchedLabels.contracts]
    const knownTokenIds = new Set(labelTokens.map(t => t.id.toLowerCase()))
    const tokenHref = (addr: string) => (knownTokenIds.has(addr.toLowerCase()) ? `/token/${addr}` : `/address/${addr}`)
    const activity = new Map(evmAddresses.map(a => [a.id, a]))
    const yesterdayTransfers = data.yesterdayTransfers?.totalCount ?? null
    const dayBeforeTransfers = data.dayBeforeTransfers?.totalCount ?? null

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
        <EvmLabelsProvider tokens={labelTokens} contracts={labelContracts}>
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
                    <ContractMark size="lg" className="mr-1 align-[0.06em]" />
                    {'\u00a0'}
                    <AddrMark addr={token.id} render={<Link href={`/address/${token.id}`} className="text-primary hover:underline" />}>
                        {token.id}
                    </AddrMark>
                    <CopyBtn text={token.id} />
                </div>
            </div>

            <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
                <DetailCard title="Overview" className="sm:[--detail-label:11.5rem]">
                    <DetailRow label="Total Supply" tip={TOTAL_SUPPLY_TIP}>
                        {token.totalSupply != null ? fmtBalance(token.totalSupply, dec, symbol) : NONE}
                    </DetailRow>
                    <DetailRow label="Holders" tip={HOLDERS_TIP}>
                        {fmtInt(token.holderCount)}
                    </DetailRow>
                    <DetailRow label="Transfers (Total)" tip={TRANSFERS_TOTAL_TIP}>
                        {fmtInt(token.transferCount)}
                    </DetailRow>
                    <DetailRow label="Transfers (Yesterday)" tip={TRANSFERS_YESTERDAY_TIP}>
                        <YesterdayTransfers count={yesterdayTransfers} prev={dayBeforeTransfers} />
                    </DetailRow>
                    {showPools && (
                        <DetailRow label="Pools">
                            {poolCount > 0 ? (
                                <Link href={`/token/${address}?tab=pools`} className="text-primary hover:underline">
                                    {fmtCount(poolCount, 'pool')} <Jump />
                                </Link>
                            ) : (
                                '0'
                            )}
                        </DetailRow>
                    )}
                </DetailCard>
                <DetailCard title="Basic Info" className="sm:[--detail-label:9rem]">
                    {deployer != null && (
                        <DetailRow label="Issuer" tip={ISSUER_TIP}>
                            <EvmAddrLink addr={deployer} />
                        </DetailRow>
                    )}
                    <DetailRow label={deployed ? 'Issuing Time' : 'First Seen'} tip={deployed ? ISSUING_TIME_TIP : undefined}>
                        <span className="inline-flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                            <BlockLink height={shownBlock} />
                            {shownTime != null && (
                                <span className="min-w-0 text-muted-foreground">
                                    <TimeCell iso={shownTime} cycle />
                                </span>
                            )}
                        </span>
                    </DetailRow>
                    {deployTxId != null && (
                        <DetailRow label="Creation Tx">
                            <EvmTxLink hash={deployTxId} />
                        </DetailRow>
                    )}
                    <DetailRow label="Decimals" tip={DECIMALS_TIP}>
                        {token.decimals != null ? fmtInt(token.decimals) : NONE}
                    </DetailRow>
                    {kind && (
                        <DetailRow label="Implementation">
                            <span className="inline-flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                                {impls.length === 1 ? <EvmAddrLink addr={impls[0]} /> : <span>{`${fmtInt(impls.length)} facets`}</span>}
                                <span className="text-xs text-muted-foreground">
                                    {PROXY_KIND[kind] ?? kind} · {upgradeable(kind)}
                                </span>
                            </span>
                        </DetailRow>
                    )}
                </DetailCard>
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
