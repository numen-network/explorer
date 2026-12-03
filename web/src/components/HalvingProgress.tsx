import {cn} from 'cn'
import Approx from '@/components/Approx'
import HelpTip from '@/components/HelpTip'
import {UsageBar} from '@/components/UsageBar'
import {Card} from '@/components/ui/card'
import {fmtBalance, fmtCount, fmtInt, fmtPct, fmtSpan} from '@/lib/format'
import type {Halving} from '@/lib/halving'

const CELL = 'min-w-0 px-4 py-3.5 @min-[680px]:px-5 @min-[680px]:py-4'
const VALUE = 'mt-1 text-[17px] leading-7 font-semibold tracking-tight wrap-anywhere @min-[680px]:text-[19px]'

export default function HalvingProgress({
    halving,
    mined,
    blockTime,
    decimals,
    symbol,
    className,
}: {
    halving: Halving
    mined: bigint
    blockTime: number
    decimals: number
    symbol: string
    className?: string
}) {
    return (
        <div data-slot="halving-progress" className={cn('@container', className)}>
            <Card size="flush" className="grid grid-cols-[minmax(0,1fr)] divide-y @min-[680px]:grid-cols-3 @min-[680px]:divide-x @min-[680px]:divide-y-0">
                <div data-slot="halving-cell" className={CELL}>
                    <div className="text-xs leading-snug text-muted-foreground">
                        Block reward
                        <HelpTip text={`Per-block reward paid to the block author. Starts at ${fmtBalance(halving.initial, decimals, symbol)} and halves every ${fmtCount(halving.interval, 'block')}.`} />
                    </div>
                    <div data-slot="halving-value" className={VALUE}>
                        {fmtBalance(halving.reward, decimals, symbol)}
                    </div>
                    <div data-slot="halving-foot" className="mt-1 text-xs text-muted-foreground">
                        {halving.next ? `Halves to ${fmtBalance(halving.next.reward, decimals, symbol)}` : 'Emission ended'}
                    </div>
                </div>

                <div data-slot="halving-cell" className={CELL}>
                    <div className="text-xs leading-snug text-muted-foreground">
                        Next halving
                        <HelpTip text={`Block height where the reward next halves. Estimated from the ${blockTime}s target block time.`} />
                    </div>
                    <div data-slot="halving-value" className={VALUE}>
                        {halving.next ? `#${fmtInt(halving.next.height)}` : '—'}
                    </div>
                    <div data-slot="halving-foot" className="mt-1 text-xs text-muted-foreground">
                        {halving.next ? (
                            <>
                                in {fmtSpan(halving.next.blocksLeft * blockTime)} <span className="text-dim">· {fmtCount(halving.next.blocksLeft, 'block')}</span>
                            </>
                        ) : (
                            'No further halvings'
                        )}
                    </div>
                </div>

                <div data-slot="halving-cell" className={CELL}>
                    <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 text-xs leading-snug text-muted-foreground">
                        <span>
                            Total mined
                            <HelpTip text={`Cumulative block rewards minted since genesis (${fmtBalance(mined, decimals, symbol)} of ${fmtBalance(halving.cap, decimals, symbol)} emission cap).`} />
                        </span>
                        <span className="whitespace-nowrap text-dim">
                            of <Approx planck={halving.cap} decimals={decimals} />
                        </span>
                    </div>
                    <div data-slot="halving-value" className={VALUE}>
                        <Approx planck={mined} decimals={decimals} symbol={symbol} breakable />
                    </div>
                    <div data-slot="halving-foot" className="mt-1.5 flex items-center gap-2.5 text-xs text-muted-foreground">
                        <UsageBar used={mined} limit={halving.cap} label="Total mined" className="mt-0 min-w-10 flex-1" />
                        <span className="shrink-0 font-mono text-muted-foreground">{fmtPct(mined, halving.cap)}</span>
                    </div>
                </div>
            </Card>
        </div>
    )
}
