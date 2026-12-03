import AccountLink from '@/components/AccountLink'
import {shortAddr} from '@/components/AddressText'
import {RingChart} from '@/components/charts'
import Pager from '@/components/Pager'
import SegmentedControl from '@/components/SegmentedControl'
import Swatch from '@/components/Swatch'
import {TabNav, panelTabs} from '@/components/Tabs'
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card'
import {withHeads} from '@/components/withHeads'
import {
    accountTabOf,
    accountsHref,
    RANK_WINDOW_DAYS,
    RANK_WINDOW_LABEL,
    RANK_WINDOWS,
    rankFeeDays,
    rankSlices,
    rankTransferDays,
    rankWindowOf,
    TRANSFER_METRIC_LABEL,
    TRANSFER_METRICS,
    transferMetricOf,
    type AccountTab,
    type FeeRankRow,
    type RankRingSlice,
    type RankWindow,
    type TransferMetric,
    type TransferRankRow,
} from '@/lib/accountRankings'
import {chainDbHead, chainProps, windowStart, type ChainProps, type DbHead} from '@/lib/chain'
import {fmtApprox, fmtInt, fmtPct} from '@/lib/format'
import {accountsPage, feeAccountDays, feeAccountsAllPage, lockedAccountsPage, transferAccountDays, transferAccountsAllPage, type AccountRef, type TransferAccountAllRow} from '@/lib/gql'
import {identityLabel} from '@/lib/identity'
import {paging, type Paging} from '@/lib/paging'
import {ss58Encode} from '@/lib/ss58'
import {AccountsTable, AmountCell, FeeRankTable, LockedAccountsTable, TransferRankTable} from './table'

export const dynamic = 'force-dynamic'
export const metadata = {title: 'Accounts'}

const OTHER_LABEL = 'All other accounts'

function RankingRingCard({
    title,
    accountCount,
    totalValue,
    slices,
    kind,
    chain,
}: {
    title: string
    accountCount: number
    totalValue: bigint
    slices: RankRingSlice[]
    kind: 'amount' | 'count'
    chain: ChainProps
}) {
    if (slices.length === 0) return null
    const labelOf = (s: RankRingSlice) => (s.account == null ? OTHER_LABEL : (identityLabel(s.account) ?? shortAddr(ss58Encode(s.account.id, chain.ss58))))
    const shareOf = (s: RankRingSlice) => fmtPct(s.value, totalValue)
    const tipValue = (v: bigint) => (kind === 'amount' ? fmtApprox(v, chain.decimals, chain.symbol) : fmtInt(v))
    return (
        <Card className="min-w-0 gap-3 py-4 [--card-spacing:--spacing(5)]">
            <CardHeader className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <CardTitle className="text-sm font-semibold">{title}</CardTitle>
                <span className="min-w-0 text-xs text-muted-foreground">
                    Total{' '}
                    <span className="ml-1 font-mono font-medium text-foreground">
                        {kind === 'amount' ? <AmountCell planck={totalValue} chain={chain} breakable /> : fmtInt(totalValue)}
                    </span>
                </span>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center justify-center gap-x-10 gap-y-5">
                <RingChart
                    total={fmtInt(accountCount)}
                    unit="Accounts"
                    slices={slices.map(s => ({
                        label: labelOf(s),
                        value: Number(s.value),
                        color: s.color,
                        tip: `${tipValue(s.value)} · ${shareOf(s)}`,
                    }))}
                />
                <ul aria-label={title} className="grid max-w-full min-w-0 grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-x-3 gap-y-2 text-xs sm:gap-x-4">
                    {slices.map((s, i) => (
                        <li key={s.account?.id ?? `other-${i}`} className="col-span-4 grid grid-cols-subgrid items-center">
                            <Swatch color={s.color} />
                            <span className="min-w-0 truncate">
                                {s.account == null ? (
                                    <span className="text-muted-foreground">{OTHER_LABEL}</span>
                                ) : (
                                    <AccountLink addr={ss58Encode(s.account.id, chain.ss58)} acc={s.account} />
                                )}
                            </span>
                            <span className="min-w-0 text-right font-mono tabular-nums">
                                {kind === 'amount' ? <AmountCell planck={s.value} chain={chain} breakable /> : fmtInt(s.value)}
                            </span>
                            <span className="text-right whitespace-nowrap text-muted-foreground tabular-nums">{shareOf(s)}</span>
                        </li>
                    ))}
                </ul>
            </CardContent>
        </Card>
    )
}

function WindowBar({tab, w, by}: {tab: 'sent' | 'received' | 'fees'; w: RankWindow; by?: TransferMetric}) {
    return (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <SegmentedControl
                aria-label="Window"
                options={RANK_WINDOWS.map(k => ({
                    label: RANK_WINDOW_LABEL[k],
                    href: accountsHref(tab, {w: k, by}),
                    active: k === w,
                }))}
            />
            {by != null && (
                <SegmentedControl
                    aria-label="Rank by"
                    options={TRANSFER_METRICS.map(m => ({
                        label: TRANSFER_METRIC_LABEL[m],
                        href: accountsHref(tab, {w, by: m}),
                        active: m === by,
                    }))}
                />
            )}
        </div>
    )
}

function toTransferRow(a: TransferAccountAllRow, side: 'sent' | 'received'): TransferRankRow {
    const volume = (side === 'sent' ? a.transferOutVolume : a.transferInVolume) ?? '0'
    const count = (side === 'sent' ? a.transferOutCount : a.transferInCount) ?? 0
    return {id: a.id, acc: a, volume, count}
}

async function BalancePanel({pg, chain}: {pg: Paging; chain: ChainProps}) {
    const {accounts, conn, dailyStats} = await accountsPage(pg.size, pg.offset)
    return (
        <>
            <Card size="flush">
                <AccountsTable rows={accounts} chain={chain} issuance={dailyStats[0]?.issuanceTotal ?? '0'} />
            </Card>
            <Pager paging={pg} total={conn.totalCount} href={accountsHref('balance')} />
        </>
    )
}

async function LockedPanel({pg, chain}: {pg: Paging; chain: ChainProps}) {
    const {accounts, top, conn, dailyStats} = await lockedAccountsPage(pg.size, pg.offset)
    const latest = dailyStats[0]
    const totalLocked = latest ? BigInt(latest.issuanceTotal) - BigInt(latest.issuanceTransferable) : 0n
    const slices = rankSlices(
        top.map(a => ({account: a, value: BigInt(a.locked)})),
        conn.totalCount,
        totalLocked
    )
    return (
        <div className="flex flex-col gap-3">
            <RankingRingCard title={`Top Accounts by ${chain.symbol} Locked`} accountCount={conn.totalCount} totalValue={totalLocked} slices={slices} kind="amount" chain={chain} />
            <div>
                <Card size="flush">
                    <LockedAccountsTable rows={accounts} first={pg.offset + 1} chain={chain} totalLocked={String(totalLocked)} />
                </Card>
                <Pager paging={pg} total={conn.totalCount} href={accountsHref('locked')} />
            </div>
        </div>
    )
}

async function TransferPanel({side, w, by, pg, chain, head}: {side: 'sent' | 'received'; w: RankWindow; by: TransferMetric; pg: Paging; chain: ChainProps; head: DbHead}) {
    const days = RANK_WINDOW_DAYS[w]
    let rows: TransferRankRow[] = []
    let top: {account: AccountRef; value: bigint}[] = []
    let totalAccounts = 0
    let totalVolume = '0'
    let totalCount = 0

    if (days == null) {
        const data = await transferAccountsAllPage(side, by, pg.size, pg.offset)
        rows = data.accounts.map(a => toTransferRow(a, side))
        top = data.top.map(a => {
            const r = toTransferRow(a, side)
            return {account: r.acc, value: by === 'volume' ? BigInt(r.volume) : BigInt(r.count)}
        })
        totalAccounts = data.conn.totalCount
        totalVolume = data.dailyStats[0]?.cumTransferVolume ?? '0'
        totalCount = Number(data.dailyStats[0]?.cumTransfers ?? 0)
    } else {
        const since = windowStart(head, days)?.slice(0, 10)
        if (since != null) {
            const ranked = rankTransferDays(await transferAccountDays(side, since), side, by)
            totalAccounts = ranked.rows.length
            totalVolume = ranked.totalVolume
            totalCount = ranked.totalCount
            rows = ranked.rows.slice(pg.offset, pg.offset + pg.size)
            top = ranked.rows.slice(0, 5).map(r => ({account: r.acc, value: by === 'volume' ? BigInt(r.volume) : BigInt(r.count)}))
        }
    }

    const totalValue = by === 'volume' ? BigInt(totalVolume) : BigInt(totalCount)
    const slices = rankSlices(top, totalAccounts, totalValue)
    const title = by === 'volume' ? `Top Accounts by ${chain.symbol} Transfer Volume` : `Top Accounts by ${chain.symbol} Transfers`
    const href = accountsHref(side, {w, by})

    return (
        <div>
            <WindowBar tab={side} w={w} by={by} />
            <div className="flex flex-col gap-3">
                <RankingRingCard title={title} accountCount={totalAccounts} totalValue={totalValue} slices={slices} kind={by === 'volume' ? 'amount' : 'count'} chain={chain} />
                <div>
                    <Card size="flush">
                        <TransferRankTable rows={rows} first={pg.offset + 1} by={by} totalVolume={totalVolume} totalCount={totalCount} windowed={days != null} chain={chain} />
                    </Card>
                    <Pager paging={pg} total={totalAccounts} href={href} />
                    {days != null && <p className="mt-2 text-xs text-dim">window boundaries are UTC days</p>}
                </div>
            </div>
        </div>
    )
}

async function FeesPanel({w, pg, chain, head}: {w: RankWindow; pg: Paging; chain: ChainProps; head: DbHead}) {
    const days = RANK_WINDOW_DAYS[w]
    let rows: FeeRankRow[] = []
    let top: {account: AccountRef; value: bigint}[] = []
    let totalAccounts = 0
    let totalFees = '0'

    if (days == null) {
        const data = await feeAccountsAllPage(pg.size, pg.offset)
        rows = data.accounts.map(a => ({id: a.id, acc: a, fees: a.feesPaid, feeTreasury: a.feeTreasuryPaid, feeMiner: a.feeMinerPaid, tip: a.tipPaid}))
        top = data.top.map(a => ({account: a, value: BigInt(a.feesPaid)}))
        totalAccounts = data.conn.totalCount
        totalFees = data.dailyStats[0]?.cumFees ?? '0'
    } else {
        const since = windowStart(head, days)?.slice(0, 10)
        if (since != null) {
            const ranked = rankFeeDays(await feeAccountDays(since))
            totalAccounts = ranked.rows.length
            totalFees = ranked.totalFees
            rows = ranked.rows.slice(pg.offset, pg.offset + pg.size)
            top = ranked.rows.slice(0, 5).map(r => ({account: r.acc, value: BigInt(r.fees)}))
        }
    }

    const totalValue = BigInt(totalFees)
    const slices = rankSlices(top, totalAccounts, totalValue)
    const href = accountsHref('fees', {w})

    return (
        <div>
            <WindowBar tab="fees" w={w} />
            <div className="flex flex-col gap-3">
                <RankingRingCard title={`Top Accounts by ${chain.symbol} Fees`} accountCount={totalAccounts} totalValue={totalValue} slices={slices} kind="amount" chain={chain} />
                <div>
                    <Card size="flush">
                        <FeeRankTable rows={rows} first={pg.offset + 1} totalFees={totalFees} windowed={days != null} chain={chain} />
                    </Card>
                    <Pager paging={pg} total={totalAccounts} href={href} />
                    {days != null && <p className="mt-2 text-xs text-dim">window boundaries are UTC days</p>}
                </div>
            </div>
        </div>
    )
}

async function AccountsPage(props: PageProps<'/accounts'>) {
    const sp = await props.searchParams
    const tab = accountTabOf(sp.tab)
    const w = rankWindowOf(sp.w)
    const by = transferMetricOf(sp.by)
    const pg = paging(sp)
    const [chain, head] = await Promise.all([chainProps(), chainDbHead()])

    const tabs = panelTabs(
        [
            {slug: 'balance', label: 'Balance', body: () => <BalancePanel pg={pg} chain={chain} />},
            {slug: 'locked', label: 'Locked', body: () => <LockedPanel pg={pg} chain={chain} />},
            {slug: 'sent', label: 'Sent', body: () => <TransferPanel side="sent" w={w} by={by} pg={pg} chain={chain} head={head} />},
            {slug: 'received', label: 'Received', body: () => <TransferPanel side="received" w={w} by={by} pg={pg} chain={chain} head={head} />},
            {slug: 'fees', label: 'Fees', body: () => <FeesPanel w={w} pg={pg} chain={chain} head={head} />},
        ],
        tab,
        slug => accountsHref(slug as AccountTab)
    )

    return (
        <div>
            <div className="mt-6">
                <h1 className="text-lg font-semibold">Accounts</h1>
            </div>
            <div className="mt-4">
                <TabNav aria-label="Accounts" items={tabs.items} />
                <div className="mt-4">{tabs.active.body()}</div>
            </div>
        </div>
    )
}

export default withHeads(AccountsPage)
