import {Download} from 'lucide-react'
import {notFound} from 'next/navigation'
import {cn} from 'cn'
import Approx from '@/components/Approx'
import ChartDataTable from '@/components/ChartDataTable'
import ChartList from '@/components/ChartList'
import ChartRange, {chartWindow} from '@/components/ChartRange'
import HalvingProgress from '@/components/HalvingProgress'
import Pager from '@/components/Pager'
import StatList, {type StatItem} from '@/components/StatList'
import StatTile from '@/components/StatTile'
import {SeriesChart} from '@/components/charts'
import {buttonVariants} from '@/components/ui/button'
import {Card, CardContent, CardHeader} from '@/components/ui/card'
import {Empty, EmptyDescription} from '@/components/ui/empty'
import {chainDbHead, chainProps} from '@/lib/chain'
import {CHARTS, chartBySlug, chartKpis, chartTableRows, chartValueHeader, chartWindowQuery, shiftDay, type ChartInput, type KpiTone, type KpiValue} from '@/lib/charts'
import {fmtInt} from '@/lib/format'
import {chartSeries, minedRewardsTotal} from '@/lib/gql'
import {halvingAt} from '@/lib/halving'
import {paging} from '@/lib/paging'
import {loadRuntimes} from '@/lib/runtime'
import {withHeads} from '@/components/withHeads'

export const dynamic = 'force-dynamic'

const KPI_TONE: Record<KpiTone, string> = {pos: 'text-good', neg: 'text-destructive', idle: 'text-dim'}

function kpiValueNode(value: KpiValue, decimals: number, symbol: string) {
    switch (value.kind) {
        case 'none':
            return '—'
        case 'text':
            return value.text
        case 'amount':
            return <Approx planck={value.planck} decimals={decimals} symbol={symbol} move={value.move} breakable />
    }
}

export async function generateMetadata(props: PageProps<'/charts/[slug]'>) {
    const {slug} = await props.params
    return {title: chartBySlug(slug)?.title ?? 'Charts'}
}

export function generateStaticParams() {
    return CHARTS.map(c => ({slug: c.slug}))
}

async function ChartPage(props: PageProps<'/charts/[slug]'>) {
    const {slug} = await props.params
    const def = chartBySlug(slug)
    if (!def) notFound()
    const sp = await props.searchParams
    const pg = paging(sp)
    const isRewards = slug === 'block-rewards'
    const [chain, head] = await Promise.all([chainProps(), chainDbHead(), isRewards ? loadRuntimes() : Promise.resolve()])
    const win = chartWindow(sp, head)
    const headDay = head.timestamp?.slice(0, 10) ?? null
    const kpiUntil = headDay ? shiftDay(headDay, -1) : ''
    const kpiSince = kpiUntil ? shiftDay(kpiUntil, -730) : ''
    const [data, mined] = await Promise.all([
        chartSeries(win.since, win.before, kpiSince, kpiUntil, {limit: pg.size, offset: pg.offset}),
        isRewards ? minedRewardsTotal() : Promise.resolve(0n),
    ])
    const halving = isRewards ? halvingAt(head.height, head.specVersion) : null

    const input: ChartInput = {
        days: data.series,
        decimals: chain.decimals,
        symbol: chain.symbol,
    }
    const values = def.values(input)
    const labels = input.days.map(d => d.id)
    const kpis: StatItem[] = chartKpis(def, data.recent, headDay, data.earliest[0]?.id ?? null, chain.decimals, chain.symbol).map(k => ({
        label: k.label,
        tip: k.tip,
        value: kpiValueNode(k.value, chain.decimals, chain.symbol),
        foot: <span className={KPI_TONE[k.tone]}>{k.change}</span>,
    }))
    const total = data.tableCount.totalCount
    const rangeQuery = chartWindowQuery(win)
    const pagerHref = `/charts/${slug}${rangeQuery}`
    const csvHref = `/api/charts/${slug}/csv${rangeQuery}`
    const tableRows = chartTableRows(def, data.table, [...(data.prior ?? []), ...data.series], chain.decimals, chain.symbol)

    return (
        <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
            {/* the list is nineteen entries deep, on a phone it would bury the
                chart the reader just tapped */}
            <ChartList active={slug} className="order-2 lg:order-1" />

            {/* min-w-0 or the grid track widens to fit the date row and takes
                the chart with it */}
            <div className="order-1 min-w-0 lg:order-2">
                <h1 className="text-lg font-semibold">{def.title}</h1>
                {kpis.length > 0 && (
                    <div data-slot="chart-kpis" className="mt-3 @container">
                        <StatList items={kpis} className="@min-[480px]:hidden" />
                        <div className="hidden gap-4 @min-[480px]:grid @min-[480px]:grid-cols-2 @min-[860px]:grid-cols-4">
                            {kpis.map(item => (
                                <StatTile key={item.label} {...item} className="sm:[--card-spacing:--spacing(4)]" />
                            ))}
                        </div>
                    </div>
                )}
                {halving && (
                    <HalvingProgress
                        halving={halving}
                        mined={mined}
                        blockTime={chain.blockTime}
                        decimals={chain.decimals}
                        symbol={chain.symbol}
                        className={kpis.length > 0 ? 'mt-4' : 'mt-3'}
                    />
                )}
                <Card className={`${kpis.length > 0 || halving ? 'mt-4' : 'mt-3'} min-w-0 gap-3 py-4 [--card-spacing:--spacing(5)]`}>
                    <CardHeader className="flex flex-wrap items-center justify-end gap-3">
                        <ChartRange win={win} head={head} action={`/charts/${slug}`} href={r => `/charts/${slug}${r ? `?r=${r}` : ''}`} />
                    </CardHeader>
                    <CardContent>
                        {input.days.length === 0 ? (
                            <Empty className="h-[420px] p-0 text-wrap">
                                <EmptyDescription className="text-sm text-dim">No data in this range.</EmptyDescription>
                            </Empty>
                        ) : (
                            <SeriesChart labels={labels} values={values.map(v => def.plot(v, input))} tips={values.map(v => def.format(v, input))} name={def.unit} kind={def.kind} />
                        )}
                        <dl className="mt-4 border-t pt-4 text-sm">
                            <div className="flex gap-4">
                                <dt className="w-16 shrink-0 text-muted-foreground">About</dt>
                                <dd>{def.about}</dd>
                            </div>
                        </dl>
                    </CardContent>
                </Card>
                <Card size="flush" className="mt-4">
                    {total > 0 && (
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b px-5 py-2.5 max-sm:px-4">
                            <span className="text-xs text-muted-foreground">
                                <strong className="font-medium text-foreground">{fmtInt(total)}</strong> {total === 1 ? 'record' : 'records'} in total
                            </span>
                            <a href={csvHref} download={`${slug}.csv`} className={cn(buttonVariants({variant: 'outline', size: 'sm'}), 'gap-1.5 text-foreground')}>
                                <Download className="size-3.5" />
                                Download CSV File
                            </a>
                        </div>
                    )}
                    <ChartDataTable rows={tableRows} valueHeader={chartValueHeader(def, chain.symbol)} />
                </Card>
                {total > 0 && <Pager paging={pg} total={total} href={pagerHref} />}
            </div>
        </div>
    )
}

export default withHeads(ChartPage)
