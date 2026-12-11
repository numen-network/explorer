'use client'

import {useState} from 'react'
import {cn} from 'cn'
import {SELF} from '@/components/Detail'
import HelpTip from '@/components/HelpTip'
import {EvmAddrLink} from '@/components/links'
import Swatch from '@/components/Swatch'
import {Tip} from '@/components/Tip'
import {RingChart} from '@/components/charts'
import {Card} from '@/components/ui/card'
import type {MethodDistItem, MethodDistribution, TopCallersResult} from '@/lib/contractAnalysis'
import {fmtCompact, fmtInt} from '@/lib/format'

const METHODS_TIP = "Call distribution for the contract's methods over the last 30 days"
const TOP_ACCOUNTS_TIP = 'Top 5 accounts that have called this contract most within 30 days'
const CALLING_ACCOUNTS_TIP = 'Total number of accounts that have called this contract within 30 days'
const FALLBACK_TIP = 'Calls with no 4-byte function selector'

function methodTip(item: MethodDistItem): string | null {
    if (item.isOthers) return item.signature
    if (item.selector == null) return FALLBACK_TIP
    if (item.signature) return `${item.signature} · ${item.selector}`
    return item.selector
}

export default function CallingOverviewCard({
    address,
    methods,
    topCallers,
}: {
    address: string
    methods: MethodDistribution
    topCallers: TopCallersResult
}) {
    const [hovered, setHovered] = useState<number | null>(null)

    return (
        <Card size="flush" data-slot="calling-overview" className="min-w-0 divide-y">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 px-5 py-2.5">
                <div className="text-sm font-semibold">Calling Overview</div>
                <span className="text-xs text-muted-foreground">Only data within 30 days is counted</span>
            </div>

            <div className="px-5 py-3.5">
                <div className="mb-3 text-xs font-medium text-muted-foreground">
                    Methods Distribution
                    <HelpTip text={METHODS_TIP} />
                </div>

                {methods.items.length === 0 ? (
                    <div className="flex min-h-[136px] items-center justify-center text-sm text-dim">No Data</div>
                ) : (
                    <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center sm:gap-5">
                        <RingChart
                            sizeClassName="size-34"
                            total={fmtCompact(methods.totalCalls)}
                            unit="calls"
                            activeIndex={hovered}
                            onHoverIndex={setHovered}
                            slices={methods.items.map(item => ({
                                label: item.label,
                                value: item.calls,
                                color: item.color,
                                tip: `${fmtInt(item.calls)} · ${item.share}`,
                            }))}
                        />
                        <div className="w-full min-w-0 flex-1 text-xs">
                            <div className="-mx-1.5 grid grid-cols-[minmax(0,1fr)_auto_auto] gap-x-3">
                                <div className="col-span-full grid grid-cols-subgrid items-center px-1.5 pb-1.5 text-[11px] text-muted-foreground">
                                    <span>Methods Distribution</span>
                                    <span className="text-right">Calls</span>
                                    <span className="min-w-12 text-right">Percentage</span>
                                </div>
                                <ul aria-label="Methods Distribution" className="col-span-full grid grid-cols-subgrid gap-y-0.5">
                                    {methods.items.map((item, i) => {
                                        const tip = methodTip(item)
                                        const nameNode = (
                                            <span className={cn('truncate', item.isOthers ? 'text-muted-foreground' : 'font-mono text-foreground')}>
                                                {item.label}
                                            </span>
                                        )
                                        return (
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
                                                    {tip ? (
                                                        <Tip text={tip} align="start">
                                                            {nameNode}
                                                        </Tip>
                                                    ) : (
                                                        nameNode
                                                    )}
                                                </span>
                                                <span className="text-right font-mono tabular-nums">{fmtInt(item.calls)}</span>
                                                <span className="min-w-12 text-right font-mono text-muted-foreground tabular-nums">{item.share}</span>
                                            </li>
                                        )
                                    })}
                                </ul>
                            </div>
                        </div>
                    </div>
                )}
            </div>

            <div className="px-5 py-3.5">
                <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-xs">
                    <div className="font-medium text-muted-foreground">
                        TOP 5 Accounts
                        <HelpTip text={TOP_ACCOUNTS_TIP} />
                    </div>
                    <div className="text-muted-foreground">
                        Calling Accounts
                        <HelpTip text={CALLING_ACCOUNTS_TIP} />
                        <span className="ml-1.5 font-mono font-semibold text-foreground tabular-nums">{fmtInt(topCallers.callerCount)}</span>
                    </div>
                </div>

                {topCallers.items.length === 0 ? (
                    <div className="flex min-h-[88px] items-center justify-center text-sm text-dim">No Data</div>
                ) : (
                    <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] gap-x-3 text-xs sm:grid-cols-[minmax(0,1fr)_minmax(56px,1fr)_auto_auto]">
                        <div className="col-span-full grid grid-cols-subgrid items-center pb-1.5 text-[11px] text-muted-foreground">
                            <span className="sm:col-span-2">Account</span>
                            <span className="text-right">Calls</span>
                            <span className="min-w-12 text-right">Percentage</span>
                        </div>
                        <ul aria-label="TOP 5 Accounts" className="col-span-full grid grid-cols-subgrid gap-y-1.5">
                            {topCallers.items.map(item => (
                                <li
                                    key={item.caller}
                                    className="col-span-full grid grid-cols-subgrid items-center"
                                >
                                    <span className="flex min-w-0 items-center">
                                        {item.caller === address ? SELF : <EvmAddrLink addr={item.caller} />}
                                    </span>
                                    <span className="hidden h-1.5 overflow-hidden rounded-full bg-muted sm:block" aria-hidden>
                                        <span className="block h-full rounded-full" style={{width: `${item.barPct}%`, backgroundColor: item.color}} />
                                    </span>
                                    <span className="text-right font-mono tabular-nums">{fmtInt(item.calls)}</span>
                                    <span className="min-w-12 text-right font-mono text-muted-foreground tabular-nums">{item.share}</span>
                                </li>
                            ))}
                        </ul>
                    </div>
                )}
            </div>
        </Card>
    )
}
