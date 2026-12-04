import type {ReactNode} from 'react'
import HelpTip from '@/components/HelpTip'
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card'
import {fmtInt, fmtPct, pctToNum} from '@/lib/format'

export interface RankingBarRow {
    key: string
    rank: number
    node: ReactNode
    value: bigint
    color: string
}

export default function RankingBarCard({
    title,
    totalLabel,
    totalTip,
    totalValue,
    rows,
}: {
    title: string
    totalLabel: string
    totalTip?: string
    totalValue: bigint
    rows: RankingBarRow[]
}) {
    if (rows.length === 0) return null
    return (
        <Card className="min-w-0 gap-3 py-4 [--card-spacing:--spacing(5)]">
            <CardHeader className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <CardTitle className="text-sm font-semibold">{title}</CardTitle>
                <span className="min-w-0 text-xs text-muted-foreground">
                    {totalLabel}
                    {totalTip && <HelpTip text={totalTip} />}
                    <span className="ml-1.5 font-mono font-medium text-foreground">{fmtInt(totalValue)}</span>
                </span>
            </CardHeader>
            <CardContent>
                <ul
                    aria-label={title}
                    className="grid max-w-full min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2.5 text-xs sm:grid-cols-[auto_minmax(160px,260px)_minmax(120px,1fr)_auto] sm:gap-x-4"
                >
                    {rows.map(r => {
                        const pct = Math.min(100, pctToNum(r.value, totalValue))
                        return (
                            <li key={r.key} className="col-span-3 grid grid-cols-subgrid items-center sm:col-span-4">
                                <span className="font-mono text-muted-foreground tabular-nums">{fmtInt(r.rank)}</span>
                                <span className="min-w-0 truncate">{r.node}</span>
                                <div className="hidden h-2 overflow-hidden rounded-full bg-muted sm:block">
                                    <div
                                        className="h-full rounded-full"
                                        style={{
                                            width: `${pct}%`,
                                            minWidth: r.value > 0n ? '2px' : undefined,
                                            backgroundColor: r.color,
                                        }}
                                    />
                                </div>
                                <span className="text-right font-mono whitespace-nowrap tabular-nums">
                                    {fmtInt(r.value)}{' '}
                                    <span className="text-muted-foreground">({fmtPct(r.value, totalValue)})</span>
                                </span>
                            </li>
                        )
                    })}
                </ul>
            </CardContent>
        </Card>
    )
}
