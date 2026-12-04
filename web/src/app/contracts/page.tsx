import {EvmAddrLink} from '@/components/links'
import Pager from '@/components/Pager'
import RankingBarCard from '@/components/RankingBarCard'
import RankingRingCard from '@/components/RankingRingCard'
import SegmentedControl from '@/components/SegmentedControl'
import {TabNav, panelTabs} from '@/components/Tabs'
import {Card} from '@/components/ui/card'
import {EvmLabelsProvider} from '@/components/wellKnown'
import {withHeads} from '@/components/withHeads'
import {chainDbHead, chainProps, windowStart, type ChainProps, type DbHead} from '@/lib/chain'
import {
    contractBarColor,
    contractsHref,
    contractTabOf,
    rankContractWindow,
    type ContractRankRow,
    type ContractTab,
} from '@/lib/contractRankings'
import {plainEvmLabel, tokenMapOf, uniqueEvmAddresses, type EvmLabelContext} from '@/lib/evmLabels'
import {contractsAllPage, contractWindowDays, evmLabels} from '@/lib/gql'
import {paging, type Paging} from '@/lib/paging'
import {
    buildRankSlices,
    RANK_RING_TOP,
    RANK_WINDOW_DAYS,
    RANK_WINDOW_LABEL,
    RANK_WINDOWS,
    rankWindowOf,
    type RankWindow,
} from '@/lib/rankings'
import {loadRuntimes, runtimePrecompiles} from '@/lib/runtime'
import {ContractRankTable} from './table'

export const dynamic = 'force-dynamic'
export const metadata = {title: 'Contracts'}

const OTHER_LABEL = 'All other contracts'
const TOTAL_CALLERS_TIP = 'Distinct accounts that called at least one smart contract in this period'

function WindowBar({tab, w}: {tab: ContractTab; w: RankWindow}) {
    return (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <SegmentedControl
                aria-label="Window"
                options={RANK_WINDOWS.map(k => ({
                    label: RANK_WINDOW_LABEL[k],
                    href: contractsHref(tab, {w: k}),
                    active: k === w,
                }))}
            />
        </div>
    )
}

function metricValue(row: ContractRankRow, tab: ContractTab): bigint {
    switch (tab) {
        case 'calls':
            return BigInt(row.calls)
        case 'callers':
            return BigInt(row.callers)
        case 'fees':
            return BigInt(row.fees)
        case 'gas':
            return BigInt(row.gasUsed)
    }
}

async function ContractPanel({tab, w, pg, chain, head}: {tab: ContractTab; w: RankWindow; pg: Paging; chain: ChainProps; head: DbHead}) {
    const days = RANK_WINDOW_DAYS[w]
    let rows: ContractRankRow[] = []
    let top: ContractRankRow[] = []
    let totalContracts = 0
    let totalCalls = 0
    let totalCallers = 0
    let totalFees = '0'
    let totalGasUsed = '0'

    if (days == null) {
        const data = await contractsAllPage(tab, pg.size, pg.offset)
        rows = data.contracts
        top = data.top
        totalContracts = data.conn.totalCount
        totalCalls = Number(data.dailyStats[0]?.cumContractCalls ?? 0)
        totalCallers = data.dailyStats[0]?.cumContractCallers ?? 0
        totalFees = data.dailyStats[0]?.cumContractCallFees ?? '0'
        totalGasUsed = data.dailyStats[0]?.cumContractCallGas ?? '0'
    } else {
        const since = windowStart(head, days)?.slice(0, 10)
        if (since != null) {
            const {contractDayStats, contractCallerDays} = await contractWindowDays(since)
            const ranked = rankContractWindow(contractDayStats, contractCallerDays, tab)
            totalContracts = ranked.rows.length
            totalCalls = ranked.totalCalls
            totalCallers = ranked.totalCallers
            totalFees = ranked.totalFees
            totalGasUsed = ranked.totalGasUsed
            rows = ranked.rows.slice(pg.offset, pg.offset + pg.size)
            top = ranked.rows.slice(0, RANK_RING_TOP)
        }
    }

    const tokenIds = uniqueEvmAddresses([...rows.map(r => r.id), ...top.map(r => r.id)], [chain.nativeErc20])
    const fetchedLabels = await evmLabels(tokenIds)
    const labelCtx: EvmLabelContext = {
        evmChainId: chain.evmChainId,
        nativeErc20: chain.nativeErc20,
        symbol: chain.symbol,
        precompiles: runtimePrecompiles(),
        tokens: tokenMapOf(fetchedLabels.tokens),
    }

    let totalValue: bigint
    let cardTitle: string
    switch (tab) {
        case 'calls':
            totalValue = BigInt(totalCalls)
            cardTitle = 'Top Contracts by Calls'
            break
        case 'callers':
            totalValue = BigInt(totalCallers)
            cardTitle = 'Top Contracts by Calling Accounts'
            break
        case 'fees':
            totalValue = BigInt(totalFees)
            cardTitle = `Top Contracts by ${chain.symbol} Fees`
            break
        case 'gas':
            totalValue = BigInt(totalGasUsed)
            cardTitle = 'Top Contracts by Gas Used'
            break
    }

    const href = contractsHref(tab, {w})

    return (
        <EvmLabelsProvider tokens={fetchedLabels.tokens} contracts={[...rows.map(r => r.id), ...top.map(r => r.id), ...fetchedLabels.contracts]}>
            <div>
                <WindowBar tab={tab} w={w} />
                <div className="flex flex-col gap-3">
                    {tab === 'callers' ? (
                        <RankingBarCard
                            title={cardTitle}
                            totalLabel="Total Calling Accounts"
                            totalTip={TOTAL_CALLERS_TIP}
                            totalValue={totalValue}
                            rows={top.map((r, i) => ({
                                key: r.id,
                                rank: i + 1,
                                node: <EvmAddrLink addr={r.id} contract={false} />,
                                value: BigInt(r.callers),
                                color: contractBarColor(i),
                            }))}
                        />
                    ) : (
                        <RankingRingCard
                            title={cardTitle}
                            count={totalContracts}
                            unit="Contracts"
                            totalValue={totalValue}
                            kind={tab === 'fees' ? 'amount' : 'count'}
                            chain={chain}
                            rows={buildRankSlices(
                                top.map(r => ({item: r, value: metricValue(r, tab)})),
                                totalContracts,
                                totalValue
                            ).map((s, i) => ({
                                key: s.item?.id ?? `other-${i}`,
                                label: s.item == null ? OTHER_LABEL : plainEvmLabel(s.item.id, labelCtx),
                                node: s.item == null ? <span className="text-muted-foreground">{OTHER_LABEL}</span> : <EvmAddrLink addr={s.item.id} contract={false} />,
                                value: s.value,
                                color: s.color,
                            }))}
                        />
                    )}
                    <div>
                        <Card size="flush">
                            <ContractRankTable
                                rows={rows}
                                first={pg.offset + 1}
                                tab={tab}
                                totalCalls={totalCalls}
                                totalCallers={totalCallers}
                                totalFees={totalFees}
                                totalGasUsed={totalGasUsed}
                                windowed={days != null}
                                chain={chain}
                            />
                        </Card>
                        <Pager paging={pg} total={totalContracts} href={href} />
                        {days != null && <p className="mt-2 text-xs text-dim">window boundaries are UTC days</p>}
                    </div>
                </div>
            </div>
        </EvmLabelsProvider>
    )
}

async function ContractsPage(props: PageProps<'/contracts'>) {
    const sp = await props.searchParams
    const tab = contractTabOf(sp.tab)
    const w = rankWindowOf(sp.w)
    const pg = paging(sp)
    const [chain, head] = await Promise.all([chainProps(), chainDbHead(), loadRuntimes()])

    const tabs = panelTabs(
        [
            {slug: 'calls', label: 'Calls', body: () => <ContractPanel tab="calls" w={w} pg={pg} chain={chain} head={head} />},
            {slug: 'callers', label: 'Callers', body: () => <ContractPanel tab="callers" w={w} pg={pg} chain={chain} head={head} />},
            {slug: 'fees', label: 'Fees', body: () => <ContractPanel tab="fees" w={w} pg={pg} chain={chain} head={head} />},
            {slug: 'gas', label: 'Gas', body: () => <ContractPanel tab="gas" w={w} pg={pg} chain={chain} head={head} />},
        ],
        tab,
        slug => contractsHref(slug as ContractTab)
    )

    return (
        <div>
            <div className="mt-6">
                <h1 className="text-lg font-semibold">Contracts</h1>
            </div>
            <div className="mt-4">
                <TabNav aria-label="Contracts" items={tabs.items} />
                <div className="mt-4">{tabs.active.body()}</div>
            </div>
        </div>
    )
}

export default withHeads(ContractsPage)
