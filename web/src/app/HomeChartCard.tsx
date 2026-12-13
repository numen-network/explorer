import {ExternalLink} from 'lucide-react'
import {cn} from 'cn'
import {ChartFrame, ChartMenu, ChartStage} from '@/components/ChartFrame'
import {LinesChart, PoolPriceVolumeChart} from '@/components/charts'
import Link from '@/components/Link'
import ScrollStrip from '@/components/ScrollStrip'
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card'
import {ACCENT_SOFT} from '@/lib/chartColors'
import {fmtInt} from '@/lib/format'
import type {UniswapPanelData, UniswapSeriesItem} from '@/lib/uniswap'

const TAB_BASE = 'relative py-1 text-[15px] leading-normal whitespace-nowrap transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-1 focus-visible:outline-ring'
const TAB_ACTIVE = 'font-semibold text-foreground after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:rounded-full after:bg-primary'
const TAB_IDLE = 'font-medium text-muted-foreground hover:text-foreground'

export interface HomeChartCardProps {
    chart: 'daily' | 'uniswap'
    dailyHref: string
    uniswapHref: string | null
    poolHref: (poolId: string) => string
    daily: {
        labels: string[]
        volSeries: number[]
        cntSeries: number[]
        volTips: string[]
        symbol: string
    }
    uniswap?: {
        data: UniswapPanelData | null
        active: UniswapSeriesItem | null
        fallbackHref: string
    }
}

export default function HomeChartCard({chart, dailyHref, uniswapHref, poolHref, daily, uniswap}: HomeChartCardProps) {
    const isUniswap = chart === 'uniswap' && uniswapHref != null
    const active = isUniswap ? (uniswap?.active ?? null) : null
    const items = isUniswap ? (uniswap?.data?.items ?? []) : []

    const frameTitle = isUniswap ? (active ? (active.isAll ? 'Uniswap' : `Uniswap · ${active.pair} (${active.tag})`) : 'Uniswap') : 'Daily transactions'
    const frameFile = isUniswap ? (active ? (active.isAll ? 'uniswap-all' : `uniswap-${active.id.slice(0, 10)}`) : 'uniswap') : 'daily-transactions'
    const frameEnabled = isUniswap ? active != null && active.prices.some(v => v != null) : daily.labels.length > 0

    const heading = uniswapHref ? (
        <nav aria-label="Home chart" className="flex min-w-0 items-center gap-4">
            <Link href={dailyHref} scroll={false} aria-current={!isUniswap ? 'page' : undefined} className={cn(TAB_BASE, !isUniswap ? TAB_ACTIVE : TAB_IDLE)}>
                Daily transactions
            </Link>
            <Link href={uniswapHref} scroll={false} aria-current={isUniswap ? 'page' : undefined} className={cn(TAB_BASE, isUniswap ? TAB_ACTIVE : TAB_IDLE)}>
                Uniswap
            </Link>
        </nav>
    ) : (
        <CardTitle className="text-[15px] leading-normal font-semibold">Daily transactions</CardTitle>
    )

    return (
        <ChartFrame title={frameTitle} filename={frameFile} enabled={frameEnabled}>
            <Card className="gap-2 py-4 [--card-spacing:--spacing(5)]">
                <CardHeader className="flex min-h-8 items-center justify-between gap-2">
                    {heading}
                    <div className="flex shrink-0 items-center gap-1.5">
                        {isUniswap && (
                            <a
                                href={active?.href ?? uniswap?.fallbackHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label="Open on Uniswap"
                                className="inline-flex h-8 items-center gap-1.5 rounded-lg border bg-card px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-primary"
                            >
                                <span className="hidden sm:inline">Uniswap</span>
                                <ExternalLink className="size-3.5" />
                            </a>
                        )}
                        <ChartMenu />
                    </div>
                </CardHeader>
                <CardContent>
                    {!isUniswap ? (
                        <ChartStage>
                            <LinesChart
                                labels={daily.labels}
                                dualAxis
                                height={208}
                                series={[
                                    {name: `Volume (${daily.symbol})`, values: daily.volSeries, tips: daily.volTips},
                                    {name: 'Count', values: daily.cntSeries, tips: daily.cntSeries.map(n => fmtInt(n))},
                                ]}
                            />
                        </ChartStage>
                    ) : !active ? (
                        <div className="flex h-[208px] items-center justify-center text-sm text-muted-foreground">
                            {uniswap?.data == null ? 'Uniswap pool data is temporarily unavailable' : 'No Uniswap pools found'}
                        </div>
                    ) : (
                        <div>
                            <nav aria-label="Uniswap pools" className="mb-1.5 sm:hidden">
                                <ScrollStrip look="bar" className="[--background:var(--card)]" stripClassName="gap-1.5">
                                    {items.map(p => {
                                        const on = p.id === active.id
                                        return (
                                            <Link
                                                key={p.id}
                                                href={poolHref(p.id)}
                                                scroll={false}
                                                aria-current={on ? 'page' : undefined}
                                                className={cn(
                                                    'inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs whitespace-nowrap transition-colors',
                                                    on ? 'border-primary/40 bg-primary-soft font-medium text-primary' : 'border-border bg-muted text-foreground hover:border-dim'
                                                )}
                                            >
                                                <span>{p.pair}</span>
                                                <span className={cn('text-[11px]', on ? 'text-primary/80' : 'text-muted-foreground')}>{p.tag}</span>
                                                <span className={cn('font-mono text-[11px] tabular-nums', on ? 'text-primary/80' : 'text-dim')}>{p.vol30dLabel}</span>
                                            </Link>
                                        )
                                    })}
                                </ScrollStrip>
                            </nav>

                            <div className="sm:grid sm:grid-cols-[minmax(0,1fr)_212px] sm:items-stretch sm:gap-4">
                                <div className="flex min-w-0 flex-col justify-between sm:h-[208px]">
                                    <div className="mb-1 flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-[11px] text-muted-foreground sm:mb-0">
                                        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                                            <span>
                                                Price <strong className="font-mono font-semibold text-foreground">{active.latestPriceLabel}</strong>
                                            </span>
                                            <span className="hidden sm:inline">
                                                30d Vol <strong className="font-mono font-semibold text-foreground">{active.vol30dLabel}</strong>
                                            </span>
                                            <span>
                                                TVL <strong className="font-mono font-semibold text-foreground">{active.tvlLabel}</strong>
                                            </span>
                                        </div>
                                        <div className="flex items-center gap-3">
                                            <span className="inline-flex items-center gap-1.5">
                                                <span className="inline-block size-2 rounded-full bg-primary" aria-hidden />
                                                Price (USD)
                                            </span>
                                            <span className="inline-flex items-center gap-1.5">
                                                <span className="inline-block h-2 w-2.5 rounded-[2px]" style={{backgroundColor: ACCENT_SOFT}} aria-hidden />
                                                Volume (USD)
                                            </span>
                                        </div>
                                    </div>
                                    <ChartStage>
                                        <PoolPriceVolumeChart
                                            dates={active.dates}
                                            labels={active.labels}
                                            prices={active.prices}
                                            volumes={active.volumes}
                                            priceTips={active.priceTips}
                                            volumeTips={active.volumeTips}
                                            priceLabel={active.isAll ? 'Price (VWAP)' : 'Price (USD)'}
                                        />
                                    </ChartStage>
                                </div>

                                <nav aria-label="Uniswap pools" className="hidden sm:block">
                                    <ScrollStrip look="bar" axis="y" className="max-h-[208px] [--background:var(--card)]" stripClassName="max-h-[208px] gap-[5px]">
                                        {items.map(p => {
                                            const on = p.id === active.id
                                            return (
                                                <Link
                                                    key={p.id}
                                                    href={poolHref(p.id)}
                                                    scroll={false}
                                                    aria-current={on ? 'page' : undefined}
                                                    className={cn(
                                                        'block shrink-0 rounded-lg border px-2.5 py-[5px] transition-colors',
                                                        on ? 'border-primary/40 bg-primary-soft text-primary' : 'border-border bg-muted text-foreground hover:border-dim'
                                                    )}
                                                >
                                                    <div className="flex items-baseline justify-between gap-2 leading-snug">
                                                        <span className={cn('truncate text-xs', on ? 'font-semibold' : 'font-medium')}>{p.pair}</span>
                                                        <span className="shrink-0 font-mono text-xs font-medium tabular-nums">{p.vol30dLabel}</span>
                                                    </div>
                                                    <div className={cn('flex items-baseline justify-between gap-2 text-[11px] leading-snug', on ? 'text-primary/80' : 'text-muted-foreground')}>
                                                        <span className="truncate">{p.tag}</span>
                                                        <span className="shrink-0 font-mono tabular-nums">TVL {p.tvlLabel}</span>
                                                    </div>
                                                </Link>
                                            )
                                        })}
                                    </ScrollStrip>
                                </nav>
                            </div>
                        </div>
                    )}
                </CardContent>
            </Card>
        </ChartFrame>
    )
}
