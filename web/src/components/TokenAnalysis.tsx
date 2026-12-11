import Approx from '@/components/Approx'
import {ChartFrame, ChartMenu, ChartStage} from '@/components/ChartFrame'
import ChartRange, {chartWindow, DEFAULT_RANGE} from '@/components/ChartRange'
import HelpTip from '@/components/HelpTip'
import ScrollStrip from '@/components/ScrollStrip'
import SegmentedControl from '@/components/SegmentedControl'
import {Tip} from '@/components/Tip'
import {DivergingBarChart, SeriesChart} from '@/components/charts'
import {Card, CardContent, CardHeader} from '@/components/ui/card'
import {Empty, EmptyDescription} from '@/components/ui/empty'
import type {DbHead} from '@/lib/chain'
import {approxParts, fmtBalance, fmtInt, signOf} from '@/lib/format'
import {tokenDayStats} from '@/lib/gql'
import {
    DEFAULT_TOKEN_CHART,
    TOKEN_CHARTS,
    tokenAnalysisSummary,
    tokenAnalysisView,
    tokenChartOf,
    tokenDaysFilled,
} from '@/lib/tokenAnalysis'

const MINTED_TIP = 'Tokens transferred from the zero address in this range'
const BURNED_TIP = 'Tokens transferred to the zero address in this range'

function analysisHref(address: string, params: Record<string, string>) {
    const q = new URLSearchParams({tab: 'analysis'})
    for (const [k, v] of Object.entries(params)) {
        if (v) q.set(k, v)
    }
    return `/token/${address}?${q}`
}

function SummaryAmount({
    planck,
    decimals,
    symbol,
    move = false,
}: {
    planck: bigint
    decimals: number
    symbol?: string
    move?: boolean
}) {
    const {exact} = approxParts(planck, decimals, symbol, move)
    const value = <Approx planck={planck} decimals={decimals} symbol={symbol} move={move} breakable />
    if (exact) return value
    const abs = planck < 0n ? -planck : planck
    const full = move ? `${signOf(planck)}${fmtBalance(abs, decimals, symbol)}` : fmtBalance(planck, decimals, symbol)
    return (
        <Tip text={full}>
            <span>{value}</span>
        </Tip>
    )
}

export default async function TokenAnalysis({
    address,
    decimals,
    symbol,
    head,
    sp,
}: {
    address: string
    decimals: number
    symbol?: string
    head: DbHead
    sp: Record<string, string | string[] | undefined>
}) {
    const win = chartWindow(sp, head)
    const chart = tokenChartOf(sp.chart)
    const chartLabel = TOKEN_CHARTS.find(([k]) => k === chart)![1]
    const headDay = head.timestamp?.slice(0, 10) ?? ''
    const until = headDay ? (win.before && win.before < headDay ? win.before : headDay) : ''
    const {days, prior} = until ? await tokenDayStats(address, win.since, until) : {days: [], prior: []}
    const filled = tokenDaysFilled(days, prior[0], win.since, until, headDay)
    const summary = tokenAnalysisSummary(filled)
    const view = tokenAnalysisView(chart, filled, prior[0], decimals)

    // default chart and range stay out of the url
    const keepChart: Record<string, string> = chart === DEFAULT_TOKEN_CHART ? {} : {chart}
    const rangeParams: Record<string, string> = win.custom
        ? {after: win.after, before: win.before}
        : {r: win.range === DEFAULT_RANGE ? '' : win.range}
    const frameTitle = symbol ? `${symbol} ${chartLabel}` : chartLabel
    const filename = `token-${(symbol ?? address.slice(0, 10)).toLowerCase()}-${chart}`

    return (
        <ChartFrame title={frameTitle} filename={filename} enabled={view != null}>
            <Card className="min-w-0 gap-0 py-0 [--card-spacing:--spacing(5)] max-sm:[--card-spacing:--spacing(4)]">
                <CardHeader className="flex flex-wrap items-center justify-between gap-3 py-4">
                    <ScrollStrip look="bar" className="max-w-full shrink-0 [--background:var(--card)]">
                        <SegmentedControl
                            aria-label="Chart"
                            options={TOKEN_CHARTS.map(([k, label]) => ({
                                label,
                                href: analysisHref(address, {...rangeParams, chart: k === DEFAULT_TOKEN_CHART ? '' : k}),
                                active: k === chart,
                            }))}
                        />
                    </ScrollStrip>
                    <ChartRange
                        win={win}
                        head={head}
                        action={`/token/${address}`}
                        keep={{tab: 'analysis', ...keepChart}}
                        href={r => analysisHref(address, {...keepChart, r: r ?? ''})}
                        extra={<ChartMenu />}
                    />
                </CardHeader>

                {filled.length > 0 && (
                    <div
                        data-slot="token-analysis-summary"
                        className="grid grid-cols-2 gap-x-10 gap-y-3 border-t px-(--card-spacing) py-3.5 sm:grid-flow-col sm:grid-cols-none sm:grid-rows-[auto_auto] sm:auto-cols-fr"
                    >
                        <div className="row-span-2 grid min-w-0 grid-rows-subgrid gap-1">
                            <div className="text-xs text-muted-foreground">Transfer Volume</div>
                            <div className="text-[17px] leading-7 font-semibold tracking-tight wrap-anywhere sm:text-[19px]">
                                <SummaryAmount planck={summary.transferVolume} decimals={decimals} symbol={symbol} />
                            </div>
                        </div>
                        <div className="row-span-2 grid min-w-0 grid-rows-subgrid gap-1">
                            <div className="text-xs text-muted-foreground">Transfers</div>
                            <div className="text-[17px] leading-7 font-semibold tracking-tight wrap-anywhere sm:text-[19px]">
                                {fmtInt(summary.transfers)}
                            </div>
                        </div>
                        <div className="row-span-2 grid min-w-0 grid-rows-subgrid gap-1">
                            <div className="text-xs text-muted-foreground">
                                Minted
                                <HelpTip text={MINTED_TIP} />
                            </div>
                            <div
                                className={`text-[17px] leading-7 font-semibold tracking-tight wrap-anywhere sm:text-[19px] ${summary.mintVolume > 0n ? 'text-good' : 'text-foreground'}`}
                            >
                                <SummaryAmount planck={summary.mintVolume} decimals={decimals} symbol={symbol} move={summary.mintVolume > 0n} />
                            </div>
                        </div>
                        <div className="row-span-2 grid min-w-0 grid-rows-subgrid gap-1">
                            <div className="text-xs text-muted-foreground">
                                Burned
                                <HelpTip text={BURNED_TIP} />
                            </div>
                            <div
                                className={`text-[17px] leading-7 font-semibold tracking-tight wrap-anywhere sm:text-[19px] ${summary.burnVolume > 0n ? 'text-destructive' : 'text-foreground'}`}
                            >
                                <SummaryAmount
                                    planck={summary.burnVolume > 0n ? -summary.burnVolume : 0n}
                                    decimals={decimals}
                                    symbol={symbol}
                                    move={summary.burnVolume > 0n}
                                />
                            </div>
                        </div>
                    </div>
                )}

                <CardContent className="border-t pt-4 pb-4">
                    {view == null ? (
                        <Empty className="h-[390px] p-0 text-wrap">
                            <EmptyDescription className="text-sm text-dim">No data available</EmptyDescription>
                        </Empty>
                    ) : (
                        <ChartStage>
                            {view.kind === 'diverging' ? (
                                <DivergingBarChart
                                    key={chart}
                                    labels={view.labels}
                                    positiveName={view.positiveName}
                                    negativeName={view.negativeName}
                                    positiveValues={view.positiveValues}
                                    negativeValues={view.negativeValues}
                                    positivePlanck={view.positivePlanck}
                                    negativePlanck={view.negativePlanck}
                                    positiveCounts={view.positiveCounts}
                                    negativeCounts={view.negativeCounts}
                                    decimals={decimals}
                                    symbol={symbol}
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
                                    decimals={view.planck != null ? decimals : undefined}
                                    symbol={view.planck != null ? symbol : undefined}
                                    name={view.name}
                                    kind={view.seriesKind}
                                    integer={view.integer}
                                    extraTips={view.extraTips}
                                    note={view.note}
                                    height={390}
                                />
                            )}
                        </ChartStage>
                    )}
                </CardContent>
            </Card>
        </ChartFrame>
    )
}
