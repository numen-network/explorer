'use client'

import {Fragment, useState} from 'react'
import {cn} from 'cn'
import CopyBtn from '@/components/CopyBtn'
import {EvmValue} from '@/components/EvmValue'
import {Tip} from '@/components/Tip'
import {EvmAddrLink} from '@/components/links'
import {Badge} from '@/components/ui/badge'
import {Card} from '@/components/ui/card'
import type {DecodedEventLog} from '@/lib/evmCallData'

type ViewMode = 'dec' | 'hex'

function DecHexToggle({value, onChange, label}: {value: ViewMode; onChange: (v: ViewMode) => void; label: string}) {
    const btn = (mode: ViewMode, text: string) => (
        <button
            type="button"
            aria-pressed={value === mode}
            onClick={() => onChange(mode)}
            className={cn(
                'cursor-pointer rounded-[4px] px-1.5 py-0.5 text-[11px] leading-none transition-colors',
                value === mode ? 'bg-primary/8 font-medium text-primary' : 'text-muted-foreground hover:text-primary'
            )}
        >
            {text}
        </button>
    )
    return (
        <div role="group" aria-label={label} className="inline-flex h-6 w-fit shrink-0 items-center gap-0.5 rounded-md border bg-card p-0.5 font-sans">
            {btn('dec', 'Dec')}
            {btn('hex', 'Hex')}
        </div>
    )
}

function EventLogRow({log}: {log: DecodedEventLog}) {
    const [topicModes, setTopicModes] = useState<Record<number, ViewMode>>({})
    const [dataMode, setDataMode] = useState<ViewMode>('dec')
    const dataParams = log.event?.dataParams ?? null

    return (
        <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:gap-5">
            <div className="shrink-0">
                <span className="inline-flex h-6 min-w-8 items-center justify-center rounded-full border bg-background px-2 font-mono text-xs text-muted-foreground">
                    #{log.logIndex}
                </span>
            </div>
            <div className="min-w-0 flex-1 space-y-2.5 text-sm">
                <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:gap-4">
                    <div className="w-16 shrink-0 text-xs text-muted-foreground">Address</div>
                    <div className="min-w-0 flex-1 font-mono text-xs wrap-anywhere">
                        <EvmAddrLink addr={log.address} full />
                        <CopyBtn text={log.address} />
                    </div>
                </div>

                {log.event && (
                    <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:gap-4">
                        <div className="w-16 shrink-0 text-xs text-muted-foreground">Event</div>
                        <div className="min-w-0 flex-1 font-code text-xs leading-5 wrap-break-word">
                            <span className="font-semibold text-foreground">{log.event.name}</span>
                            {'('}
                            {log.event.params.map((p, i) => (
                                <Fragment key={i}>
                                    {i > 0 && ', '}
                                    {p.indexed && p.topicPosition != null && (
                                        <span className="mr-1 rounded border bg-background px-1 py-0.5 text-[11px] text-muted-foreground">
                                            index_topic_{p.topicPosition}
                                        </span>
                                    )}
                                    <span className="text-good">{p.type}</span>
                                    {p.name && (
                                        <>
                                            {' '}
                                            <span className="text-primary">{p.name}</span>
                                        </>
                                    )}
                                </Fragment>
                            ))}
                            {')'}
                            {log.event.source === '4byte' && (
                                <Tip text="Matched by 4-byte signature database">
                                    <Badge variant="idle" className="ml-2 align-middle font-sans">
                                        4byte
                                    </Badge>
                                </Tip>
                            )}
                        </div>
                    </div>
                )}

                {log.topics.length > 0 && (
                    <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:gap-4">
                        <div className="w-16 shrink-0 text-xs text-muted-foreground sm:pt-1">Topics</div>
                        <div className="min-w-0 flex-1 space-y-2.5 rounded-lg border bg-background p-2.5 font-code text-xs">
                            {log.topics.map((topic, i) => {
                                const mode = topicModes[i] ?? 'dec'
                                const canDecode = i > 0 && topic.decoded != null
                                return (
                                    <div key={i} className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                        <span className="shrink-0 rounded border bg-card px-1.5 py-0.5 text-[11px] text-muted-foreground">{i}</span>
                                        {canDecode && (
                                            <DecHexToggle
                                                value={mode}
                                                onChange={next => setTopicModes(prev => ({...prev, [i]: next}))}
                                                label={`Topic ${i} format`}
                                            />
                                        )}
                                        {topic.hashed && (
                                            <Tip text="Indexed dynamic types are stored as keccak256 hashes on chain">
                                                <Badge variant="idle" className="font-sans">
                                                    keccak256
                                                </Badge>
                                            </Tip>
                                        )}
                                        <div className="min-w-0 flex-1 basis-56 break-all">
                                            {canDecode && mode === 'dec' ? (
                                                <EvmValue value={topic.decoded!} />
                                            ) : (
                                                <span className="text-muted-foreground">{topic.raw}</span>
                                            )}
                                        </div>
                                    </div>
                                )
                            })}
                        </div>
                    </div>
                )}

                {log.rawData !== '0x' && (
                    <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:gap-4">
                        <div className="w-16 shrink-0 text-xs text-muted-foreground sm:pt-1">Data</div>
                        <div className="flex min-w-0 flex-1 flex-col gap-2 rounded-lg border bg-background p-2.5 font-code text-xs sm:flex-row sm:items-start sm:justify-between">
                            <div className="min-w-0 flex-1 space-y-1">
                                {dataParams && dataMode === 'dec' ? (
                                    dataParams.map((dp, i) => (
                                        <div key={`${dp.name}-${i}`} className="break-all">
                                            <span className="text-muted-foreground">{dp.name || `param${i}`}</span> <span className="text-dim">:</span>{' '}
                                            <EvmValue value={dp.value} />
                                        </div>
                                    ))
                                ) : (
                                    <div className="break-all text-muted-foreground">{log.rawData}</div>
                                )}
                            </div>
                            {dataParams && <DecHexToggle value={dataMode} onChange={setDataMode} label="Log data format" />}
                        </div>
                    </div>
                )}
            </div>
        </div>
    )
}

export function EventLogs({logs}: {logs: DecodedEventLog[]}) {
    return (
        <Card size="flush" className="divide-y">
            {logs.length === 0 ? (
                <div className="px-5 py-5 text-sm text-muted-foreground">No events emitted by this transaction.</div>
            ) : (
                logs.map(log => <EventLogRow key={log.id} log={log} />)
            )}
        </Card>
    )
}
