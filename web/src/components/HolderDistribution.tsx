import Approx from '@/components/Approx'
import {RingChart} from '@/components/charts'
import Swatch from '@/components/Swatch'
import {Tip} from '@/components/Tip'
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card'
import {EDGE} from '@/lib/chartColors'
import {approxParts, fmtBalance, fmtInt, fmtPct} from '@/lib/format'
import {holderDistribution} from '@/lib/holderDistribution'

const TITLE = 'Asset Breakdown by Holders'

function TierAmount({amount, decimals, symbol}: {amount: bigint; decimals: number; symbol?: string}) {
    const planck = String(amount)
    const {exact} = approxParts(planck, decimals, symbol)
    const node = <Approx planck={planck} decimals={decimals} symbol={symbol} breakable />
    return exact ? (
        node
    ) : (
        <Tip text={fmtBalance(planck, decimals, symbol)}>
            <span>{node}</span>
        </Tip>
    )
}

export default function HolderDistribution({
    balances,
    holderCount,
    totalSupply,
    decimals,
    symbol,
}: {
    balances: readonly {balance: string}[]
    holderCount: number
    totalSupply: string | null
    decimals: number
    symbol?: string
}) {
    const dist = holderDistribution(balances, holderCount, totalSupply)
    if (!dist) return null
    const slices = [
        ...dist.tiers.map(t => {
            const share = fmtPct(t.amount, dist.supply)
            return {
                label: t.label,
                value: t.slice,
                color: t.color,
                tip: (
                    <span className="inline-flex flex-wrap items-baseline gap-x-2">
                        <span>
                            <Approx planck={String(t.amount)} decimals={decimals} symbol={symbol} breakable />
                        </span>
                        <span className="font-normal text-muted-foreground">{share}</span>
                    </span>
                ),
            }
        }),
        ...(dist.untrackedSlice > 0 ? [{label: '', value: dist.untrackedSlice, color: EDGE, tip: '', silent: true}] : []),
    ]
    return (
        <Card className="min-w-0 gap-3 py-4 [--card-spacing:--spacing(5)]">
            <CardHeader>
                <CardTitle className="text-sm font-semibold">{TITLE}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center justify-center gap-x-10 gap-y-5">
                <RingChart total={fmtInt(holderCount)} unit="Holders" slices={slices} />
                <ul aria-label={TITLE} className="grid max-w-full min-w-0 grid-cols-[auto_auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 text-xs sm:gap-x-4">
                    {dist.tiers.map(t => (
                        <li key={t.key} className="col-span-4 grid grid-cols-subgrid items-center">
                            <Swatch color={t.color} />
                            <span className="whitespace-nowrap">{t.label}</span>
                            <span className="min-w-0 text-right font-mono break-words tabular-nums">
                                <TierAmount amount={t.amount} decimals={decimals} symbol={symbol} />
                            </span>
                            <span className="text-right whitespace-nowrap text-muted-foreground tabular-nums">{fmtPct(t.amount, dist.supply)}</span>
                        </li>
                    ))}
                </ul>
            </CardContent>
        </Card>
    )
}
