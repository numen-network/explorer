import {cn} from 'cn'
import Approx from '@/components/Approx'
import {ChartFrame, ChartMenu, ChartStage} from '@/components/ChartFrame'
import HelpTip from '@/components/HelpTip'
import {SupplyProjectionChart} from '@/components/charts'
import {Card, CardAction, CardContent, CardHeader, CardTitle} from '@/components/ui/card'
import {Empty, EmptyDescription} from '@/components/ui/empty'
import {fmtApprox, fmtBalance, fmtCount} from '@/lib/format'
import type {Halving} from '@/lib/halving'
import type {SupplyProjectionData} from '@/lib/supplyProjection'

export default function SupplyProjection({
    data,
    halving,
    blockTime,
    decimals,
    symbol,
    className,
}: {
    data: SupplyProjectionData | null
    halving: Halving
    blockTime: number
    decimals: number
    symbol: string
    className?: string
}) {
    const next = data?.nextPeriod ?? null

    return (
        <ChartFrame title="Supply" filename="issuance-schedule" enabled={data != null}>
            <Card data-slot="supply-projection" className={cn('min-w-0 gap-3 py-4 [--card-spacing:--spacing(5)]', className)}>
                <CardHeader className="items-center">
                    <CardTitle className="text-[15px] font-semibold">Supply</CardTitle>
                    <CardAction className="self-center">
                        <ChartMenu />
                    </CardAction>
                </CardHeader>
                <CardContent>
                    {data == null ? (
                        <Empty className="h-[300px] p-0 text-wrap">
                            <EmptyDescription className="text-sm text-dim">No supply data available.</EmptyDescription>
                        </Empty>
                    ) : (
                        <>
                            {next && (
                                <div className="@container">
                                    <div data-slot="supply-next-period" className="mb-4 grid grid-cols-1 gap-x-6 gap-y-3 border-b pb-4 @min-[680px]:grid-cols-3">
                                        <div data-slot="supply-summary-cell" className="min-w-0">
                                            <div className="text-xs leading-snug text-muted-foreground">
                                                Next issuance rate
                                                <HelpTip text={`Estimated annual issuance at the next per-block rate, assuming a ${blockTime}s block time.`} />
                                            </div>
                                            <div data-slot="supply-summary-value" className="mt-1 text-[17px] leading-7 font-semibold tracking-tight wrap-anywhere">
                                                <Approx planck={next.annualIssuance} decimals={decimals} symbol={`${symbol} / year`} breakable />
                                            </div>
                                        </div>
                                        <div data-slot="supply-summary-cell" className="min-w-0">
                                            <div className="text-xs leading-snug text-muted-foreground">
                                                Expected period
                                                <HelpTip text={`Estimated dates for the next issuance rate, based on the ${blockTime}s target block time.`} />
                                            </div>
                                            <div data-slot="supply-summary-value" className="mt-1 text-[17px] leading-7 font-semibold tracking-tight">
                                                {next.endDay ? (
                                                    <>
                                                        <span className="whitespace-nowrap">{next.startDay}</span> - <span className="whitespace-nowrap">{next.endDay}</span>
                                                    </>
                                                ) : (
                                                    <span className="whitespace-nowrap">From {next.startDay}</span>
                                                )}
                                            </div>
                                        </div>
                                        <div data-slot="supply-summary-cell" className="min-w-0">
                                            <div className="text-xs leading-snug text-muted-foreground">
                                                Reduction
                                                <HelpTip text="Percentage decrease in the gross block reward at the next halving." />
                                            </div>
                                            <div data-slot="supply-summary-value" className="mt-1 text-[17px] leading-7 font-semibold tracking-tight wrap-anywhere">
                                                {next.reduction}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            )}
                            <ChartStage>
                                <SupplyProjectionChart data={data} decimals={decimals} symbol={symbol} />
                            </ChartStage>
                            <dl className="mt-4 border-t pt-4 text-sm">
                                <div className="flex gap-4">
                                    <dt className="w-16 shrink-0 text-muted-foreground">About</dt>
                                    <dd>
                                        The gross block reward starts at {fmtBalance(halving.initial, decimals, symbol)} under the current rules and halves every {fmtCount(halving.interval, 'block')}. Planned issuance uses the full block reward. Projected supply accounts for scheduled burns. Future dates and annual rates assume the {blockTime}s target block time, with total supply approaching {fmtApprox(data.asymptoticCap, decimals, symbol)}.
                                    </dd>
                                </div>
                            </dl>
                        </>
                    )}
                </CardContent>
            </Card>
        </ChartFrame>
    )
}
