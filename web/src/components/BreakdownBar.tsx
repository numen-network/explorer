import {cn} from 'cn'
import {Tip} from '@/components/Tip'
import {fmtInt, fmtPct} from '@/lib/format'

export interface BreakdownItem {
    label: string
    count: number
}

const TONES = ['bg-primary', 'bg-warn', 'bg-support', 'bg-good', 'bg-delegated', 'bg-delegate'] as const
const OTHERS_TONE = 'bg-dim'
const TOP = TONES.length - 1

interface Segment extends BreakdownItem {
    tone: string
    members?: BreakdownItem[]
}

function BreakdownTip({rows, total}: {rows: (BreakdownItem & {tone: string})[]; total: number}) {
    return (
        <div className="grid w-max max-w-full grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-x-2.5 gap-y-1 text-xs">
            {rows.map(row => (
                <div key={row.label} className="contents">
                    <span className={cn('size-2 shrink-0 rounded-full', row.tone)} />
                    <span className="truncate">{row.label}</span>
                    <span className="text-right font-semibold whitespace-nowrap tabular-nums">{fmtInt(row.count)}</span>
                    <span className="text-right whitespace-nowrap text-background/70 tabular-nums">{fmtPct(row.count, total)}</span>
                </div>
            ))}
        </div>
    )
}

export function BreakdownBar({items, label}: {items: BreakdownItem[]; label: string}) {
    const sorted = items.filter(i => i.count > 0).toSorted((a, b) => b.count - a.count || a.label.localeCompare(b.label))
    const total = sorted.reduce((sum, i) => sum + i.count, 0)
    if (sorted.length === 0) {
        return <div role="img" aria-label={label} className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-border" />
    }
    const collapsed = sorted.length > TONES.length
    const toneAt = (i: number) => (collapsed && i >= TOP ? OTHERS_TONE : TONES[i])
    const tipRows = sorted.map((item, i) => ({...item, tone: toneAt(i)}))
    const segments: Segment[] = collapsed
        ? [
              ...sorted.slice(0, TOP).map((item, i) => ({...item, tone: TONES[i]})),
              {label: 'Others', count: sorted.slice(TOP).reduce((sum, i) => sum + i.count, 0), tone: OTHERS_TONE, members: sorted.slice(TOP)},
          ]
        : sorted.map((item, i) => ({...item, tone: TONES[i]}))

    return (
        <>
            <Tip text={<BreakdownTip rows={tipRows} total={total} />} className="py-2">
                <div
                    role="img"
                    aria-label={label}
                    className="mt-1.5 flex h-1.5 w-full cursor-pointer gap-[2px] overflow-hidden rounded-full bg-border"
                >
                    {segments.map(s => (
                        <div key={s.label} data-slot="segment" className={cn('h-full min-w-1 basis-0', s.tone)} style={{flexGrow: s.count}} />
                    ))}
                </div>
            </Tip>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
                {segments.map(s => (
                    <Tip
                        key={s.label}
                        text={s.members && <BreakdownTip rows={s.members.map(m => ({...m, tone: OTHERS_TONE}))} total={total} />}
                        className="py-2"
                    >
                        <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap', s.members && 'cursor-pointer')}>
                            <span className={cn('size-2 shrink-0 rounded-full', s.tone)} />
                            <span>
                                {s.label} {fmtInt(s.count)}
                            </span>
                        </span>
                    </Tip>
                ))}
            </div>
        </>
    )
}
