import {cn} from 'cn'
import {ReactNode} from 'react'
import HelpTip from '@/components/HelpTip'
import {StatChips, StatLabel, type StatChip} from '@/components/StatTile'
import {Card} from '@/components/ui/card'

export interface StatItem {
    label: string
    value: ReactNode
    href?: string
    tip?: string
    chips?: StatChip[]
    foot?: ReactNode
}

// a run of tiles folded into one card, each figure on its label's line and its
// chips or foot on a line of their own under both
export default function StatList({items, className}: {items: StatItem[]; className?: string}) {
    return (
        <Card size="flush" className={cn('divide-y', className)}>
            {items.map(s => (
                <div key={s.label} data-slot="stat-row" className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 px-5 py-2.5">
                    <div className="min-w-0 text-[13px] text-muted-foreground">
                        <StatLabel label={s.label} href={s.href} />
                        {s.tip && <HelpTip text={s.tip} />}
                    </div>
                    <div data-slot="stat-value" className="ml-auto min-w-0 text-right text-[15px] leading-snug font-semibold tracking-tight wrap-anywhere">
                        {s.value}
                    </div>
                    {s.chips && (
                        <div data-slot="stat-chips" className="mt-0.5 flex basis-full flex-wrap justify-end gap-x-2.5 text-[11px] whitespace-nowrap">
                            <StatChips chips={s.chips} />
                        </div>
                    )}
                    {s.foot && (
                        <div data-slot="stat-foot" className="mt-0.5 flex basis-full flex-wrap justify-end text-[11px] whitespace-nowrap">
                            {s.foot}
                        </div>
                    )}
                </div>
            ))}
        </Card>
    )
}
