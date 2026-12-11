import {cn} from 'cn'
import Link from '@/components/Link'
import {ReactNode} from 'react'
import HelpTip from '@/components/HelpTip'
import {Jump} from '@/components/links'
import {Card, CardContent, CardDescription, CardHeader, CardTitle} from '@/components/ui/card'

export interface StatChip {
    text: ReactNode
    note: string
    tone: 'pos' | 'neg' | 'warn' | 'primary' | 'fg' | 'idle'
    href?: string
}

const CHIP_TONE = {pos: 'text-good', neg: 'text-destructive', warn: 'text-warn', primary: 'text-primary', fg: 'text-foreground', idle: 'text-dim'} as const

interface Stat {
    label: string
    value: ReactNode
    href?: string
    tip?: string
}

// the arrow wraps along with the label's last word
export function StatLabel({label, href}: {label: string; href?: string}) {
    const cut = label.lastIndexOf(' ') + 1
    return href ? (
        <Link href={href} className="hover:text-primary">
            {label.slice(0, cut)}
            <span className="whitespace-nowrap">
                {label.slice(cut)} <Jump />
            </span>
        </Link>
    ) : (
        label
    )
}

export function StatChips({chips}: {chips: StatChip[]}) {
    return chips.map(c =>
        c.href ? (
            <Link key={c.note} href={c.href} className="whitespace-nowrap hover:underline">
                <span className={CHIP_TONE[c.tone]}>{c.text}</span>
                <span className="text-muted-foreground"> · {c.note}</span>
            </Link>
        ) : (
            <span key={c.note} className="whitespace-nowrap">
                <span className={CHIP_TONE[c.tone]}>{c.text}</span>
                <span className="text-dim"> · {c.note}</span>
            </span>
        )
    )
}

function StatFigure({label, value, href, tip, className}: Stat & {className?: string}) {
    return (
        <div className={cn('grid min-w-0 gap-1.5', className)}>
            <CardDescription className="text-xs">
                <StatLabel label={label} href={href} />
                {tip && <HelpTip text={tip} />}
            </CardDescription>
            <CardTitle className="text-[17px] leading-7 font-semibold tracking-tight wrap-anywhere sm:text-[19px]">{value}</CardTitle>
        </div>
    )
}

// stats beside the main one move to a line of their own rather than squeeze it.
// even shares the width out from sm up, pairs also keeps two to a line below it,
// row keeps a few short figures on one shared line at every width, grid auto-fits
// many figures without squeezing them into a single narrow row
export default function StatTile({
    label,
    value,
    href,
    tip,
    beside = [],
    even,
    pairs,
    row,
    grid,
    chips,
    foot,
    className,
}: Stat & {beside?: Stat[]; even?: boolean; pairs?: boolean; row?: boolean; grid?: boolean; chips?: StatChip[]; foot?: ReactNode; className?: string}) {
    const figureClass = row || pairs || grid ? 'row-span-2 grid-rows-subgrid' : even ? 'sm:row-span-2 sm:grid-rows-subgrid' : undefined
    return (
        <Card className={cn('gap-1 py-3.5 sm:py-4 sm:[--card-spacing:--spacing(5)]', className)}>
            <CardHeader
                className={cn(
                    'gap-x-10 gap-y-2',
                    row
                        ? 'grid grid-flow-col grid-rows-[auto_auto] auto-cols-fr gap-x-4'
                        : grid
                          ? 'grid grid-cols-[repeat(auto-fit,minmax(min(100%,9rem),1fr))] gap-x-6 gap-y-3'
                          : pairs
                            ? 'grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-flow-col sm:grid-cols-none sm:grid-rows-[auto_auto] sm:auto-cols-fr sm:gap-x-10'
                            : even
                              ? 'grid grid-cols-1 sm:grid-flow-col sm:grid-cols-none sm:grid-rows-[auto_auto] sm:auto-cols-fr'
                              : 'flex flex-wrap'
                )}
            >
                {[{label, value, href, tip}, ...beside].map(s => (
                    <StatFigure key={s.label} {...s} className={figureClass} />
                ))}
            </CardHeader>
            {chips && (
                <CardContent className="flex flex-wrap gap-x-2.5 gap-y-1 text-xs">
                    <StatChips chips={chips} />
                </CardContent>
            )}
            {foot && <CardContent className="text-xs">{foot}</CardContent>}
        </Card>
    )
}
