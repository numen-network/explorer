import Approx from '@/components/Approx'
import {ChartFrame, ChartMenu, ChartStage} from '@/components/ChartFrame'
import ChartRange, {chartWindow, DEFAULT_RANGE} from '@/components/ChartRange'
import ContractCallersTable from '@/components/ContractCallersTable'
import DayPicker from '@/components/DayPicker'
import Pager from '@/components/Pager'
import ScrollStrip from '@/components/ScrollStrip'
import SegmentedControl from '@/components/SegmentedControl'
import {Tip} from '@/components/Tip'
import {OverlaySeriesChart, SeriesChart} from '@/components/charts'
import {Card, CardContent, CardHeader} from '@/components/ui/card'
import {Empty, EmptyDescription} from '@/components/ui/empty'
import {EvmLabelsProvider} from '@/components/wellKnown'
import type {ChainProps, DbHead} from '@/lib/chain'
import {
    CONTRACT_CHARTS,
    contractAnalysisSummary,
    contractAnalysisView,
    contractChartOf,
    contractDaysFilled,
    contractDetailsDay,
    DEFAULT_CONTRACT_CHART,
} from '@/lib/contractAnalysis'
import {uniqueEvmAddresses} from '@/lib/evmLabels'
import {approxParts, fmtBalance, fmtInt, shortHash} from '@/lib/format'
import {contractDayCallers, contractDayStats, evmLabels} from '@/lib/gql'
import {paging} from '@/lib/paging'

function analysisHref(address: string, params: Record<string, string>) {
    const q = new URLSearchParams({tab: 'analysis'})
    for (const [k, v] of Object.entries(params)) {
        if (v) q.set(k, v)
    }
    return `/address/${address}?${q}`
}

function SummaryAmount({planck, decimals, symbol}: {planck: bigint; decimals: number; symbol: string}) {
    const {exact} = approxParts(planck, decimals, symbol)
    const value = <Approx planck={planck} decimals={decimals} symbol={symbol} breakable />
    if (exact) return value
    return (
        <Tip text={fmtBalance(planck, decimals, symbol)}>
            <span>{value}</span>
        </Tip>
    )
}

export default async function ContractAnalysis({
    address,
    chain,
    head,
    sp,
}: {
    address: string
    chain: ChainProps
    head: DbHead
    sp: Record<string, string | string[] | undefined>
}) {
    const win = chartWindow(sp, head)
    const chart = contractChartOf(sp.chart)
    const chartLabel = CONTRACT_CHARTS.find(([k]) => k === chart)![1]
    const headDay = head.timestamp?.slice(0, 10) ?? ''
    const until = headDay ? (win.before && win.before < headDay ? win.before : headDay) : ''
    const {days, latest, prior} = until ? await contractDayStats(address, win.since, until) : {days: [], latest: [], prior: []}
    const filled = contractDaysFilled(days, prior[0], win.since, until, headDay)
    const summary = contractAnalysisSummary(filled)
    const view = contractAnalysisView(chart, filled, chain.decimals)

    const keepChart: Record<string, string> = chart === DEFAULT_CONTRACT_CHART ? {} : {chart}
    const rangeParams: Record<string, string> = win.custom
        ? {after: win.after, before: win.before}
        : {r: win.range === DEFAULT_RANGE ? '' : win.range}
    const explicitDay = typeof sp.day === 'string' && sp.day ? sp.day : ''
    const keepDay: Record<string, string> = chart === 'calling' && explicitDay ? {day: explicitDay} : {}

    const frameTitle = `${shortHash(address)} ${chartLabel}`
    const filename = `contract-${address.slice(0, 10)}-${chart}`

    const pg = paging(sp)
    const fallbackDay = days.at(-1)?.day ?? latest[0]?.day ?? headDay
    const selectedDay = chart === 'calling' ? contractDetailsDay(sp.day, fallbackDay, headDay) : ''
    const callers = chart === 'calling' && selectedDay ? await contractDayCallers(address, selectedDay, {limit: pg.size, offset: pg.offset}) : null
    const callerLabelIds = callers ? uniqueEvmAddresses(callers.rows.map(r => r.caller)) : []
    const detailLabels = callerLabelIds.length > 0 ? await evmLabels(callerLabelIds) : null
    const dayTotal = callers ? (callers.dayStat[0]?.calls ?? callers.rows.reduce((n, r) => n + r.calls, 0)) : 0
    const detailsHref = analysisHref(address, {...rangeParams, ...(explicitDay ? {day: explicitDay} : {})})

    return (
        <div className="space-y-4">
            <ChartFrame title={frameTitle} filename={filename} enabled={view != null}>
                <Card className="min-w-0 gap-0 py-0 [--card-spacing:--spacing(5)] max-sm:[--card-spacing:--spacing(4)]">
                    <CardHeader className="flex flex-wrap items-center justify-between gap-3 py-4">
                        <ScrollStrip look="bar" className="max-w-full shrink-0 [--background:var(--card)]">
                            <SegmentedControl
                                aria-label="Chart"
                                options={CONTRACT_CHARTS.map(([k, label]) => ({
                                    label,
                                    href: analysisHref(address, {...rangeParams, chart: k === DEFAULT_CONTRACT_CHART ? '' : k}),
                                    active: k === chart,
                                }))}
                            />
                        </ScrollStrip>
                        <ChartRange
                            win={win}
                            head={head}
                            action={`/address/${address}`}
                            keep={{tab: 'analysis', ...keepChart, ...keepDay}}
                            href={r => analysisHref(address, {...keepChart, ...keepDay, r: r ?? ''})}
                            extra={<ChartMenu />}
                        />
                    </CardHeader>

                    {filled.length > 0 && (
                        <div
                            data-slot="contract-analysis-summary"
                            className="grid grid-cols-2 gap-x-10 gap-y-3 border-t px-(--card-spacing) py-3.5 sm:grid-flow-col sm:grid-cols-none sm:grid-rows-[auto_auto] sm:auto-cols-fr"
                        >
                            <div className="row-span-2 grid min-w-0 grid-rows-subgrid gap-1">
                                <div className="text-xs text-muted-foreground">Calls</div>
                                <div className="flex flex-wrap items-baseline gap-x-2 text-[17px] leading-7 font-semibold tracking-tight wrap-anywhere sm:text-[19px]">
                                    <span>{fmtInt(summary.calls)}</span>
                                    {summary.failedCalls > 0 && (
                                        <span className="text-xs font-medium text-destructive">{fmtInt(summary.failedCalls)} failed</span>
                                    )}
                                </div>
                            </div>
                            <div className="row-span-2 grid min-w-0 grid-rows-subgrid gap-1">
                                <div className="text-xs text-muted-foreground">Gas Used</div>
                                <div className="text-[17px] leading-7 font-semibold tracking-tight wrap-anywhere sm:text-[19px]">
                                    {fmtInt(summary.gasUsed)}
                                </div>
                            </div>
                            <div className="row-span-2 grid min-w-0 grid-rows-subgrid gap-1">
                                <div className="text-xs text-muted-foreground">Fees</div>
                                <div className="text-[17px] leading-7 font-semibold tracking-tight wrap-anywhere sm:text-[19px]">
                                    <SummaryAmount planck={summary.fees} decimals={chain.decimals} symbol={chain.symbol} />
                                </div>
                            </div>
                            <div className="row-span-2 grid min-w-0 grid-rows-subgrid gap-1">
                                <div className="text-xs text-muted-foreground">Active Days</div>
                                <div className="text-[17px] leading-7 font-semibold tracking-tight wrap-anywhere sm:text-[19px]">
                                    {fmtInt(summary.activeDays)}
                                </div>
                            </div>
                        </div>
                    )}

                    <CardContent className="border-t pt-4 pb-4">
                        {view == null ? (
                            <Empty className="h-[390px] p-0 text-wrap">
                                <EmptyDescription className="text-sm text-dim">No Data</EmptyDescription>
                            </Empty>
                        ) : (
                            <ChartStage>
                                {view.kind === 'overlay' ? (
                                    <OverlaySeriesChart
                                        key={chart}
                                        labels={view.labels}
                                        name={view.name}
                                        values={view.values}
                                        tips={view.tips}
                                        overlay={{
                                            name: view.overlayName,
                                            color: view.overlayColor,
                                            values: view.overlayValues,
                                            tips: view.overlayTips,
                                            dualAxis: true,
                                        }}
                                        integer
                                        extraTips={view.extraTips}
                                        note={view.note}
                                        height={390}
                                    />
                                ) : (
                                    <SeriesChart
                                        key={chart}
                                        labels={view.labels}
                                        values={view.values}
                                        tips={view.tips}
                                        planck={view.planck}
                                        decimals={view.planck != null ? chain.decimals : undefined}
                                        symbol={view.planck != null ? chain.symbol : undefined}
                                        name={view.name}
                                        kind={view.seriesKind}
                                        integer={view.integer}
                                        note={view.note}
                                        height={390}
                                    />
                                )}
                            </ChartStage>
                        )}
                    </CardContent>
                </Card>
            </ChartFrame>

            {chart === 'calling' && (
                <EvmLabelsProvider tokens={detailLabels?.tokens ?? []} contracts={detailLabels?.contracts ?? []}>
                    <div data-slot="contract-calling-details">
                        <Card size="flush" className="min-w-0">
                            <div className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3">
                                <div className="text-sm font-semibold">Details</div>
                                <DayPicker value={selectedDay} lastDay={headDay || null} />
                            </div>
                            <ContractCallersTable rows={callers?.rows ?? []} addr={address} dayTotal={dayTotal} />
                        </Card>
                        {callers != null && callers.conn.totalCount > 0 && (
                            <Pager paging={pg} total={callers.conn.totalCount} href={detailsHref} />
                        )}
                    </div>
                </EvmLabelsProvider>
            )}
        </div>
    )
}
