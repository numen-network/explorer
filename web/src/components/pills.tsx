import Link from '@/components/Link'
import type {ReactNode} from 'react'
import {cn} from 'cn'
import LinkSelect from '@/components/LinkSelect'
import {Badge} from '@/components/ui/badge'
import {fmtInt} from '@/lib/format'

export function FilterChip({label, count, href, active}: {label: string; count?: number; href: string; active: boolean}) {
    return (
        <Badge variant={active ? 'solid' : 'idle'} className={cn('rounded-full px-3 py-1 text-xs', active ? 'font-medium' : 'bg-card hover:text-foreground')} render={<Link href={href} scroll={false} />}>
            {label}
            {count != null && <span className={cn('ml-1.5', active ? 'text-primary-foreground/70' : 'text-dim')}>{fmtInt(count)}</span>}
        </Badge>
    )
}

interface FilterRowProps {
    label: string
    values: string[]
    value: string
    href: (value: string) => string
    labelOf?: (value: string) => string
    counts?: Record<string, number>
    allCount?: number
    className?: string
}

// a value counting 0 drops out, but All and the active value always stay, so
// a filter that matches nothing can still be undone
export function FilterRow({label, values, value, href, labelOf = v => v, counts, allCount, className}: FilterRowProps) {
    const shown = values.filter(v => !counts || counts[v] > 0 || v === value)
    return (
        <div className={cn('flex flex-wrap items-center gap-2', className)}>
            <span className="mr-1 shrink-0 text-xs text-muted-foreground">{label}</span>
            <FilterChip label="All" count={allCount} href={href('')} active={!value} />
            {shown.map(v => (
                <FilterChip key={v} label={labelOf(v)} count={counts?.[v]} href={href(v)} active={v === value} />
            ))}
        </div>
    )
}

// the select form of a filter row, for a group holding a filter with many
// values. every value stays listed, one counting 0 too, and the select also
// leaves room for the labels in fit. a pick that has to land on one value
// leaves All out
export function FilterSelect({label, values, value, href, labelOf = v => v, iconOf, noteOf, counts, allCount, fit, className, labelClassName, all = true}: FilterRowProps & {labelClassName?: string; fit?: string[]; all?: boolean; iconOf?: (value: string) => ReactNode; noteOf?: (value: string) => string | undefined}) {
    const options = [...(all ? [{label: 'All', count: allCount, href: href('')}] : []), ...values.map(v => ({label: labelOf(v), count: counts && (counts[v] ?? 0), href: href(v), icon: iconOf?.(v), note: noteOf?.(v)}))]
    return (
        <div className={cn('flex min-w-0 items-center gap-2', className)}>
            <span className={cn('mr-1 shrink-0 text-xs text-muted-foreground', labelClassName)}>{label}</span>
            <LinkSelect label={label} options={options} value={href(value)} fit={fit} />
        </div>
    )
}

export type Direction = 'in' | 'out' | ''

const DIRECTION_LABEL: Record<Exclude<Direction, ''>, string> = {in: 'IN', out: 'OUT'}

export const directionOf = (sp: Record<string, string | string[] | undefined>): Direction => (sp.dir === 'in' || sp.dir === 'out' ? sp.dir : '')

export function DirectionFilter({value, href, className}: {value: Direction; href: (dir: Direction) => string; className?: string}) {
    return <FilterRow label="Direction" className={className} values={['in', 'out']} labelOf={d => DIRECTION_LABEL[d as Exclude<Direction, ''>]} value={value} href={d => href(d as Direction)} />
}

const DOT_TONE = {
    pos: 'bg-good',
    warn: 'bg-warn',
    neg: 'bg-destructive',
    idle: 'bg-dim',
} as const

export function StatusDot({tone}: {tone: keyof typeof DOT_TONE}) {
    return <span className={`inline-block size-1.5 shrink-0 rounded-full ${DOT_TONE[tone]}`} />
}
