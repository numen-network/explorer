import type {ReactNode} from 'react'
import {AmountCell} from '@/components/AmountCell'
import {RingChart} from '@/components/charts'
import Swatch from '@/components/Swatch'
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card'
import type {ChainProps} from '@/lib/chain'
import {fmtApprox, fmtInt, fmtPct} from '@/lib/format'

export interface RankingRingRow {
    key: string
    label: string
    node: ReactNode
    value: bigint
    color: string
}

export default function RankingRingCard({
    title,
    totalLabel = 'Total',
    count,
    unit,
    totalValue,
    rows,
    kind,
    chain,
}: {
    title: string
    totalLabel?: string
    count: number
    unit: string
    totalValue: bigint
    rows: RankingRingRow[]
    kind: 'amount' | 'count'
    chain: ChainProps
}) {
    if (rows.length === 0) return null
    const shareOf = (v: bigint) => fmtPct(v, totalValue)
    const tipValue = (v: bigint) => (kind === 'amount' ? fmtApprox(v, chain.decimals, chain.symbol) : fmtInt(v))
    return (
        <Card className="min-w-0 gap-3 py-4 [--card-spacing:--spacing(5)]">
            <CardHeader className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <CardTitle className="text-sm font-semibold">{title}</CardTitle>
                <span className="min-w-0 text-xs text-muted-foreground">
                    {totalLabel}{' '}
                    <span className="ml-1 font-mono font-medium text-foreground">
                        {kind === 'amount' ? <AmountCell planck={totalValue} chain={chain} breakable /> : fmtInt(totalValue)}
                    </span>
                </span>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center justify-center gap-x-10 gap-y-5">
                <RingChart
                    total={fmtInt(count)}
                    unit={unit}
                    slices={rows.map(r => ({
                        label: r.label,
                        value: Number(r.value),
                        color: r.color,
                        tip: `${tipValue(r.value)} · ${shareOf(r.value)}`,
                    }))}
                />
                <ul aria-label={title} className="grid max-w-full min-w-0 grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-x-3 gap-y-2 text-xs sm:gap-x-4">
                    {rows.map(r => (
                        <li key={r.key} className="col-span-4 grid grid-cols-subgrid items-center">
                            <Swatch color={r.color} />
                            <span className="min-w-0 truncate">{r.node}</span>
                            <span className="min-w-0 text-right font-mono tabular-nums">
                                {kind === 'amount' ? <AmountCell planck={r.value} chain={chain} breakable /> : fmtInt(r.value)}
                            </span>
                            <span className="text-right whitespace-nowrap text-muted-foreground tabular-nums">{shareOf(r.value)}</span>
                        </li>
                    ))}
                </ul>
            </CardContent>
        </Card>
    )
}
