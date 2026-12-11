import type {ReactNode} from 'react'
import Form from 'next/form'
import ApplyButton from '@/components/ApplyButton'
import DateRange from '@/components/DateRange'
import SegmentedControl from '@/components/SegmentedControl'
import type {DbHead} from '@/lib/chain'
import {chartWindow, DEFAULT_RANGE, RANGES, type ChartWindow} from '@/lib/charts'

export {chartWindow, DEFAULT_RANGE, RANGES, type ChartWindow}

// the date picker submits to action with keep riding along, a range pill is a
// link from href, which leaves the key out for the default range
export default function ChartRange({
    win,
    head,
    action,
    keep = {},
    href,
    extra,
}: {
    win: ChartWindow
    head: DbHead
    action: string
    keep?: Record<string, string>
    href: (range: string | null) => string
    extra?: ReactNode
}) {
    const lastDay = head.timestamp?.slice(0, 10) ?? null
    return (
        <div className="flex flex-wrap items-center gap-2">
            {lastDay != null && (
                <Form className="flex flex-wrap items-center gap-2 text-xs" action={action} scroll={false} prefetch={false}>
                    {Object.entries(keep).map(([k, v]) => (
                        <input key={k} type="hidden" name={k} value={v} />
                    ))}
                    <DateRange key={`${win.after}|${win.before}`} after={win.after} before={win.before} lastDay={lastDay} active={win.custom} />
                    <ApplyButton />
                </Form>
            )}
            <SegmentedControl aria-label="Range" options={RANGES.map(([k, label]) => ({label, href: href(k === DEFAULT_RANGE ? null : k), active: k === win.range}))} />
            {extra}
        </div>
    )
}
