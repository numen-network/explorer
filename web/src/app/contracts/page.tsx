import {NONE} from '@/components/Detail'
import {EvmAddrLink, Jump} from '@/components/links'
import Pager from '@/components/Pager'
import {FilterRow} from '@/components/pills'
import RankingBarCard from '@/components/RankingBarCard'
import RankingRingCard from '@/components/RankingRingCard'
import SearchBox from '@/components/SearchBox'
import SegmentedControl from '@/components/SegmentedControl'
import StatTile from '@/components/StatTile'
import {TabNav, panelTabs} from '@/components/Tabs'
import {Tip} from '@/components/Tip'
import {Badge} from '@/components/ui/badge'
import {Card} from '@/components/ui/card'
import {EvmLabelsProvider} from '@/components/wellKnown'
import {withHeads} from '@/components/withHeads'
import {
    CONTRACT_SORTS,
    CONTRACT_STATUSES,
    loadContractsListFilters,
    type ContractSort,
    type ContractSortBy,
    type ContractStatus,
} from '@/lib/actionFilters'
import {chainDbHead, chainProps, windowStart, type ChainProps, type DbHead} from '@/lib/chain'
import {CONFIG} from '@/lib/config'
import {
    contractBarColor,
    contractsHref,
    contractTabOf,
    rankContractWindow,
    type ContractRankRow,
    type ContractRankTab,
    type ContractTab,
} from '@/lib/contractRankings'
import {isH160} from '@/lib/evm'
import {plainEvmLabel, tokenMapOf, uniqueEvmAddresses, type EvmLabelContext} from '@/lib/evmLabels'
import {fmtInt, fmtPct} from '@/lib/format'
import {
    contractsAllPage,
    contractsListPage,
    contractsOverview,
    contractsSearchTokenIds,
    contractWindowDays,
    evmLabels,
    type ContractOverview,
} from '@/lib/gql'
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
import {
    SOURCIFY_VERIFY_GUIDE,
    sourcifyContractSummaries,
    sourcifyVerifiedContracts,
    type SourcifyContractSummary,
    type SourcifyVerifiedEntry,
    type SourcifyVerifiedList,
} from '@/lib/sourcify'
import {ContractRankTable, ContractsListTable, type ContractsListEntry, type ContractVerification} from './table'

export const dynamic = 'force-dynamic'
export const metadata = {title: 'Contracts'}

const DAY_MS = 86_400_000
const MAX_NAME_SEARCH_WARM = 200
const OTHER_LABEL = 'All other contracts'
const TOTAL_CALLERS_TIP = 'Distinct accounts that called at least one smart contract in this period'

const STATUS_LABEL: Record<ContractStatus, string> = {
    verified: 'Verified',
    unverified: 'Not verified',
}

type SearchParams = Record<string, string | string[] | undefined>

function utcYesterdayBounds(headIso: string | null): {dayId: string; startMs: number; endMs: number} | null {
    if (headIso == null) return null
    const ms = Date.parse(headIso)
    if (!Number.isFinite(ms)) return null
    const endMs = Math.floor(ms / DAY_MS) * DAY_MS
    const startMs = endMs - DAY_MS
    return {dayId: new Date(startMs).toISOString().slice(0, 10), startMs, endMs}
}

function YesterdayDelta({value}: {value: number | null}) {
    if (value == null) return <span className="text-dim">{NONE}</span>
    if (value > 0) return <span className="text-good">+{fmtInt(value)}</span>
    return <span className="text-dim">+0</span>
}

function ContractsOverviewStrip({overview, verifiedList}: {overview: ContractOverview; verifiedList: SourcifyVerifiedList}) {
    const verifiedValue =
        verifiedList.status === 'unavailable' ? (
            <span className="inline-flex flex-wrap items-center gap-2">
                <span className="text-dim">{NONE}</span>
                <Tip text={verifiedList.reason}>
                    <Badge variant="warn">Unavailable</Badge>
                </Tip>
            </span>
        ) : overview.verifiedTotal != null ? (
            <>
                {fmtInt(overview.verifiedTotal)}
                {overview.total > 0 && (
                    <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                        ({fmtPct(BigInt(overview.verifiedTotal), BigInt(overview.total))})
                    </span>
                )}
            </>
        ) : (
            <span className="text-dim">{NONE}</span>
        )

    return (
        <div className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2">
            <StatTile
                row
                label="Deployed Contracts"
                href="/charts/contracts-deployed"
                value={fmtInt(overview.total)}
                beside={[{label: 'Yesterday', value: <YesterdayDelta value={overview.yesterdayDeployed} />}]}
            />
            <StatTile
                row
                label="Verified Contracts"
                value={verifiedValue}
                beside={[{label: 'Yesterday', value: <YesterdayDelta value={overview.verifiedYesterday} />}]}
            />
        </div>
    )
}

function staticMatchedAddresses(query: string, chain: ChainProps): string[] {
    const needle = query.toLowerCase()
    const hits: string[] = []
    const wellKnown = CONFIG.networks[chain.evmChainId]?.accounts ?? {}
    for (const [addr, info] of Object.entries(wellKnown)) {
        if (info.label.toLowerCase().includes(needle) || info.project?.toLowerCase().includes(needle)) hits.push(addr.toLowerCase())
    }
    if (chain.nativeErc20 && `${chain.symbol} (native)`.toLowerCase().includes(needle)) {
        hits.push(chain.nativeErc20.toLowerCase())
    }
    for (const [addr, name] of Object.entries(runtimePrecompiles())) {
        if (`${name} precompile`.toLowerCase().includes(needle)) hits.push(addr.toLowerCase())
    }
    return hits
}

function listHref({status, q, sort}: {status: ContractStatus | null; q: string; sort: ContractSort}): string {
    const isDefaultSort = sort.by === 'calls' && sort.dir === 'desc'
    const qs = new URLSearchParams({
        ...(status && {status}),
        ...(q && {q}),
        ...(!isDefaultSort && {sort: sort.by, order: sort.dir}),
    }).toString()
    return qs ? `/contracts?${qs}` : '/contracts'
}

async function ContractsListPanel({
    sp,
    pg,
    chain,
    verifiedList,
    verifiedByAddr,
    verifiedIds,
}: {
    sp: SearchParams
    pg: Paging
    chain: ChainProps
    verifiedList: SourcifyVerifiedList
    verifiedByAddr: Map<string, SourcifyVerifiedEntry>
    verifiedIds: string[] | null
}) {
    const {q, status, sort: by, order: dir} = loadContractsListFilters(sp)
    const query = q.trim()
    const sort: ContractSort = {by, dir}

    const sortHrefs = Object.fromEntries(
        CONTRACT_SORTS.map(s => [s, listHref({status, q: query, sort: {by: s, dir: s === by && dir === 'desc' ? 'asc' : 'desc'}})])
    ) as Record<ContractSortBy, string>
    const statusHref = (next: string) => listHref({status: (next || null) as ContractStatus | null, q: query, sort})
    const currentHref = listHref({status, q: query, sort})

    // status filtering needs Sourcify's verified list; surface unavailability instead of a false empty table
    if (status != null && verifiedList.status === 'unavailable') {
        return (
            <div>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <FilterRow
                        label="Status"
                        values={[...CONTRACT_STATUSES]}
                        labelOf={v => STATUS_LABEL[v as ContractStatus]}
                        value={status}
                        href={statusHref}
                    />
                    <SearchBox placeholder="Search by Contract Address / Name" className="w-full sm:w-80" />
                </div>
                <Card className="px-5 py-6">
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                        <Badge variant="warn">Unavailable</Badge>
                        <span className="text-muted-foreground">Sourcify verification status is unavailable</span>
                        <span className="text-dim">{verifiedList.reason}</span>
                    </div>
                </Card>
            </div>
        )
    }

    let warmedSummaries: Map<string, SourcifyContractSummary> | null = null
    let matchedIds: string[] = []
    if (query && !isH160(query)) {
        const needle = query.toLowerCase()
        const [tokenHits, summaries] = await Promise.all([
            contractsSearchTokenIds(query),
            verifiedList.status === 'ok' && verifiedList.entries.length > 0 && verifiedList.entries.length <= MAX_NAME_SEARCH_WARM
                ? sourcifyContractSummaries(chain.evmChainId, verifiedList.entries)
                : Promise.resolve(null),
        ])
        warmedSummaries = summaries
        const nameHits: string[] = []
        if (summaries) {
            for (const [addr, summary] of summaries) {
                if (summary.name?.toLowerCase().includes(needle) || summary.fullyQualifiedName?.toLowerCase().includes(needle)) {
                    nameHits.push(addr)
                }
            }
        }
        matchedIds = [...new Set([...tokenHits, ...staticMatchedAddresses(query, chain), ...nameHits])]
    }

    const data = await contractsListPage({
        status,
        q: query,
        matchedIds,
        verifiedIds,
        sort,
        limit: pg.size,
        offset: pg.offset,
    })

    const pageVerifiedEntries =
        verifiedList.status === 'ok'
            ? data.rows.map(r => verifiedByAddr.get(r.id.toLowerCase())).filter((e): e is SourcifyVerifiedEntry => e != null)
            : []
    const labelIds = uniqueEvmAddresses([...data.rows.map(r => r.id), ...data.rows.map(r => r.deployer)], [chain.nativeErc20])

    const [fetchedLabels, pageSummaries] = await Promise.all([
        evmLabels(labelIds),
        warmedSummaries != null ? Promise.resolve(warmedSummaries) : sourcifyContractSummaries(chain.evmChainId, pageVerifiedEntries),
    ])

    const rows: ContractsListEntry[] = data.rows.map(r => {
        let verification: ContractVerification
        if (verifiedList.status === 'unavailable') {
            verification = {status: 'unavailable', reason: verifiedList.reason}
        } else {
            const hit = verifiedByAddr.get(r.id.toLowerCase())
            verification = hit
                ? {status: 'verified', match: hit.match, verifiedAt: hit.verifiedAt, summary: pageSummaries.get(r.id.toLowerCase()) ?? null}
                : {status: 'unverified'}
        }
        return {...r, verification}
    })

    const statusCounts = data.verified != null ? {verified: data.verified, unverified: Math.max(0, data.all - data.verified)} : undefined

    return (
        <EvmLabelsProvider tokens={fetchedLabels.tokens} contracts={[...data.rows.map(r => r.id), ...fetchedLabels.contracts]}>
            <div>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <FilterRow
                        label="Status"
                        values={[...CONTRACT_STATUSES]}
                        labelOf={v => STATUS_LABEL[v as ContractStatus]}
                        counts={statusCounts}
                        allCount={data.all}
                        value={status ?? ''}
                        href={statusHref}
                    />
                    <SearchBox placeholder="Search by Contract Address / Name" className="w-full sm:w-80" />
                </div>
                <Card size="flush">
                    <ContractsListTable rows={rows} sorting={{sort, hrefs: sortHrefs}} filtered={status != null || query !== ''} />
                </Card>
                <Pager paging={pg} total={data.total} href={currentHref} />
                <p className="mt-2 text-xs text-muted-foreground">
                    Verified via Sourcify ·{' '}
                    <a href={SOURCIFY_VERIFY_GUIDE} target="_blank" rel="noreferrer" className="text-primary hover:underline">
                        How to verify <Jump />
                    </a>
                </p>
            </div>
        </EvmLabelsProvider>
    )
}

function WindowBar({tab, w}: {tab: ContractRankTab; w: RankWindow}) {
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

function metricValue(row: ContractRankRow, tab: ContractRankTab): bigint {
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

async function ContractRankPanel({tab, w, pg, chain, head}: {tab: ContractRankTab; w: RankWindow; pg: Paging; chain: ChainProps; head: DbHead}) {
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

    const yesterday = utcYesterdayBounds(head.timestamp)
    const verifiedList = await sourcifyVerifiedContracts(chain.evmChainId)
    const verifiedByAddr = new Map<string, SourcifyVerifiedEntry>()
    let verifiedIds: string[] | null = null
    let yesterdayVerifiedIds: string[] | null = null
    if (verifiedList.status === 'ok') {
        verifiedIds = []
        yesterdayVerifiedIds = []
        for (const entry of verifiedList.entries) {
            verifiedByAddr.set(entry.address, entry)
            verifiedIds.push(entry.address)
            if (yesterday && entry.verifiedAt) {
                const verifiedMs = Date.parse(entry.verifiedAt)
                if (Number.isFinite(verifiedMs) && verifiedMs >= yesterday.startMs && verifiedMs < yesterday.endMs) {
                    yesterdayVerifiedIds.push(entry.address)
                }
            }
        }
    }

    const overview = await contractsOverview(yesterday?.dayId ?? null, verifiedIds, yesterdayVerifiedIds)

    const tabs = panelTabs(
        [
            {
                slug: 'contracts',
                label: 'Contracts',
                count: overview.total,
                body: () => (
                    <ContractsListPanel
                        sp={sp}
                        pg={pg}
                        chain={chain}
                        verifiedList={verifiedList}
                        verifiedByAddr={verifiedByAddr}
                        verifiedIds={verifiedIds}
                    />
                ),
            },
            {slug: 'calls', label: 'Calls', body: () => <ContractRankPanel tab="calls" w={w} pg={pg} chain={chain} head={head} />},
            {slug: 'callers', label: 'Callers', body: () => <ContractRankPanel tab="callers" w={w} pg={pg} chain={chain} head={head} />},
            {slug: 'fees', label: 'Fees', body: () => <ContractRankPanel tab="fees" w={w} pg={pg} chain={chain} head={head} />},
            {slug: 'gas', label: 'Gas', body: () => <ContractRankPanel tab="gas" w={w} pg={pg} chain={chain} head={head} />},
        ],
        tab,
        slug => contractsHref(slug as ContractTab)
    )

    return (
        <div>
            <div className="mt-6">
                <h1 className="text-lg font-semibold">Contracts</h1>
            </div>
            <ContractsOverviewStrip overview={overview} verifiedList={verifiedList} />
            <div className="mt-4">
                <TabNav aria-label="Contracts" items={tabs.items} />
                <div className="mt-4">{tabs.active.body()}</div>
            </div>
        </div>
    )
}

export default withHeads(ContractsPage)
