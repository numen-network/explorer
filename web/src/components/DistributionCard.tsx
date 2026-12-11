'use client'

import Link from '@/components/Link'
import {useState} from 'react'
import {cn} from 'cn'
import {RingChart} from '@/components/charts'
import {Jump} from '@/components/links'
import Swatch from '@/components/Swatch'
import {Card} from '@/components/ui/card'
import {fmtCompact, fmtInt} from '@/lib/format'
import type {DistributionSlice} from '@/lib/transferDistribution'

export default function DistributionCard({
    title,
    typeLabel,
    countLabel,
    unit,
    total,
    items,
    moreHref,
    slot,
}: {
    title: string
    typeLabel: string
    countLabel: string
    unit: string
    total: number
    items: DistributionSlice[]
    moreHref?: string
    slot?: string
}) {
    const [hovered, setHovered] = useState<number | null>(null)

    return (
        <Card size="flush" data-slot={slot ?? 'card'} className="flex min-w-0 flex-col divide-y">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 px-5 py-2.5">
                <div className="text-sm font-semibold">{title}</div>
                {moreHref && (
                    <Link href={moreHref} className="text-xs whitespace-nowrap text-primary hover:underline">
                        More <Jump />
                    </Link>
                )}
            </div>

            <div className="flex flex-1 items-center justify-center px-5 py-4">
                {items.length === 0 ? (
                    <div className="flex min-h-[136px] items-center justify-center text-sm text-dim">No Data</div>
                ) : (
                    <div className="flex w-full flex-col items-center gap-4 sm:flex-row sm:items-center sm:gap-6">
                        <RingChart
                            sizeClassName="size-34"
                            total={fmtCompact(total)}
                            unit={unit}
                            activeIndex={hovered}
                            onHoverIndex={setHovered}
                            slices={items.map(item => ({
                                label: item.label,
                                value: item.count,
                                color: item.color,
                                tip: `${fmtInt(item.count)} · ${item.share}`,
                            }))}
                        />
                        <div className="w-full min-w-0 flex-1 text-xs">
                            <div className="-mx-1.5 grid grid-cols-[minmax(0,1fr)_auto_auto] gap-x-3">
                                <div className="col-span-full grid grid-cols-subgrid items-center px-1.5 pb-1.5 text-[11px] text-muted-foreground">
                                    <span>{typeLabel}</span>
                                    <span className="text-right">{countLabel}</span>
                                    <span className="min-w-12 text-right">Percentage</span>
                                </div>
                                <ul aria-label={title} className="col-span-full grid grid-cols-subgrid gap-y-0.5">
                                    {items.map((item, i) => (
                                        <li
                                            key={item.key}
                                            data-active={hovered === i ? 'true' : undefined}
                                            onMouseEnter={() => setHovered(i)}
                                            onMouseLeave={() => setHovered(null)}
                                            className={cn(
                                                'col-span-full grid grid-cols-subgrid items-center rounded-md px-1.5 py-1 transition-colors',
                                                hovered === i && 'bg-background'
                                            )}
                                        >
                                            <span className="inline-flex min-w-0 items-center gap-2">
                                                <Swatch color={item.color} />
                                                <span className="truncate text-foreground">{item.label}</span>
                                            </span>
                                            <span className="text-right font-mono tabular-nums">{fmtInt(item.count)}</span>
                                            <span className="min-w-12 text-right font-mono text-muted-foreground tabular-nums">{item.share}</span>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </Card>
    )
}
