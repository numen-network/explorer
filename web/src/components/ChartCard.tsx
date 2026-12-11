import Link from '@/components/Link'
import CardLink from '@/components/CardLink'
import {NONE} from '@/components/Detail'
import KpiValueView from '@/components/KpiValueView'
import {Tip} from '@/components/Tip'
import {ThumbChart, type OverlaySeries, type RangeSeries, type StackedPart} from '@/components/charts'
import {CardContent, CardHeader} from '@/components/ui/card'
import {Empty, EmptyDescription} from '@/components/ui/empty'
import {KPI_TONE, chartUnit, type ChartDef, type ChartKpi} from '@/lib/charts'

export interface ChartCardSeries {
    dates: string[]
    labels: string[]
    values: (number | null)[]
    tips?: string[]
    planck?: string[]
    parts?: StackedPart[]
    overlay?: OverlaySeries
    range?: RangeSeries
}

export default function ChartCard({
    def,
    latest,
    series,
    decimals,
    symbol,
}: {
    def: ChartDef
    latest?: ChartKpi
    series: ChartCardSeries
    decimals: number
    symbol: string
}) {
    const href = `/charts/${def.slug}`
    const unit = chartUnit(def, decimals, symbol)
    return (
        <CardLink href={href} className="min-w-0 gap-2 py-4 [--card-spacing:--spacing(5)] max-sm:[--card-spacing:--spacing(4)]">
            <CardHeader className="gap-1">
                <div className="flex items-baseline justify-between gap-2">
                    <Link href={href} className="min-w-0 truncate text-[15px] font-semibold text-foreground transition-colors group-hover/card:text-primary">
                        {def.title}
                    </Link>
                    <span className="shrink-0 text-[11px] font-medium text-dim">30D</span>
                </div>
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <span data-slot="chart-card-value" className="text-[18px] leading-snug font-semibold tracking-tight text-foreground wrap-anywhere">
                        {latest ? <KpiValueView value={latest.value} decimals={unit.decimals} symbol={unit.symbol} /> : NONE}
                    </span>
                    {latest && (
                        <>
                            <span data-slot="chart-card-change" className={`text-xs font-medium ${KPI_TONE[latest.tone]}`}>
                                {latest.change}
                            </span>
                            <Tip text={latest.tip}>
                                <span className="text-xs text-muted-foreground">{latest.label}</span>
                            </Tip>
                        </>
                    )}
                </div>
            </CardHeader>
            <CardContent className="mt-auto">
                {series.dates.length === 0 ? (
                    <Empty className="h-[156px] p-0 text-wrap">
                        <EmptyDescription className="text-sm text-dim">No Data</EmptyDescription>
                    </Empty>
                ) : (
                    <ThumbChart
                        dates={series.dates}
                        labels={series.labels}
                        values={series.values}
                        tips={series.tips}
                        planck={series.planck}
                        parts={series.parts}
                        partsKind={def.partsKind}
                        showShares={def.partsShare !== false}
                        overlay={series.overlay}
                        range={series.range}
                        signed={def.signed}
                        decimals={unit.decimals}
                        symbol={unit.symbol}
                        name={def.valueLabel ?? (def.parts ? def.title : def.unit)}
                        kind={def.kind}
                        integer={def.kpiUnit === 'count' || def.kpiUnit === 'compact'}
                        percent={def.kpiUnit === 'percent'}
                    />
                )}
            </CardContent>
        </CardLink>
    )
}
