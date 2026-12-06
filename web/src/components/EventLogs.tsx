'use client'

import {Fragment, useMemo, useState} from 'react'
import {cn} from 'cn'
import CopyBtn from '@/components/CopyBtn'
import {NONE} from '@/components/Detail'
import Dropdown, {type DropdownOption} from '@/components/Dropdown'
import {EvmValue} from '@/components/EvmValue'
import {Tip} from '@/components/Tip'
import {EvmAddrLink} from '@/components/links'
import {Badge} from '@/components/ui/badge'
import {Card} from '@/components/ui/card'
import {callDataToUtf8, rawDataToNumbers, type DecodedEventLog, type DecodedTopic, type DecodedValue} from '@/lib/evmCallData'

type ViewMode = 'dec' | 'hex'
type RawDataMode = 'hex' | 'number' | 'text'

const RAW_DATA_MODES: DropdownOption<RawDataMode>[] = [
    {value: 'hex', label: 'Hex'},
    {value: 'number', label: 'Number'},
    {value: 'text', label: 'Text'},
]

const LONG_VALUE_LEN = 200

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

function TruncatedText({text, className}: {text: string; className?: string}) {
    const [expanded, setExpanded] = useState(false)
    if (text.length <= LONG_VALUE_LEN) return <span className={cn('break-all', className)}>{text}</span>
    return (
        <span className={cn('break-all', className)}>
            {expanded ? text : `${text.slice(0, LONG_VALUE_LEN)}…`}{' '}
            <button type="button" onClick={() => setExpanded(v => !v)} className="cursor-pointer font-sans text-primary hover:underline">
                {expanded ? 'Less' : 'More'}
            </button>
        </span>
    )
}

function CompactEvmValue({value}: {value: DecodedValue}) {
    if (value.kind === 'scalar' && value.text.length > LONG_VALUE_LEN) {
        return <TruncatedText text={value.text} />
    }
    return <EvmValue value={value} />
}

function EventSignature({event}: {event: NonNullable<DecodedEventLog['event']>}) {
    return (
        <div className="min-w-0 font-code text-xs leading-5 wrap-break-word">
            <span className="font-semibold text-foreground">{event.name}</span>
            {'('}
            {event.params.map((p, i) => (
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
            {event.source === '4byte' && (
                <Tip text="Matched by 4-byte signature database">
                    <Badge variant="idle" className="ml-2 align-middle font-sans">
                        4byte
                    </Badge>
                </Tip>
            )}
        </div>
    )
}

function TopicRow({topic, index, mode, onModeChange, compact = false}: {topic: DecodedTopic; index: number; mode: ViewMode; onModeChange: (next: ViewMode) => void; compact?: boolean}) {
    const canDecode = index > 0 && topic.decoded != null
    return (
        <div className={cn('flex items-start gap-x-2 gap-y-1', !compact && 'flex-wrap items-center')}>
            <span className="shrink-0 rounded border bg-card px-1.5 py-0.5 text-[11px] leading-4 text-muted-foreground">{index}</span>
            {canDecode && <DecHexToggle value={mode} onChange={onModeChange} label={`Topic ${index} format`} />}
            {topic.hashed && (
                <Tip text="Indexed dynamic types are stored as keccak256 hashes on chain">
                    <Badge variant="idle" className="font-sans">
                        keccak256
                    </Badge>
                </Tip>
            )}
            <div className={cn('min-w-0 flex-1 break-all', compact ? !canDecode && 'pt-0.5' : 'basis-56')}>
                {canDecode && mode === 'dec' ? (
                    <EvmValue value={topic.decoded!} />
                ) : (
                    <span className="text-muted-foreground">{topic.raw}</span>
                )}
            </div>
        </div>
    )
}

function RawLogData({rawData}: {rawData: string}) {
    const [mode, setMode] = useState<RawDataMode>('hex')
    const numbers = useMemo(() => (mode === 'number' ? rawDataToNumbers(rawData) : []), [mode, rawData])
    const utf8 = useMemo(() => (mode === 'text' ? callDataToUtf8(rawData) : ''), [mode, rawData])

    return (
        <>
            <div className="min-w-0 flex-1 space-y-0.5 pt-0.5">
                {mode === 'hex' && <TruncatedText text={rawData} className="text-muted-foreground" />}
                {mode === 'number' &&
                    (numbers.length === 0 ? (
                        NONE
                    ) : numbers.length === 1 ? (
                        <div className="break-all">{numbers[0]}</div>
                    ) : (
                        numbers.map((n, i) => (
                            <div key={i} className="break-all">
                                <span className="text-dim">[{i}]:</span> {n}
                            </div>
                        ))
                    ))}
                {mode === 'text' && (utf8 ? <TruncatedText text={utf8} className="whitespace-pre-wrap" /> : NONE)}
            </div>
            <Dropdown value={mode} options={RAW_DATA_MODES} onChange={setMode} label="Log data format" className="h-6 px-2 text-[11px]" />
        </>
    )
}

export function ContractEventLogBody({log}: {log: DecodedEventLog}) {
    const [topicModes, setTopicModes] = useState<Record<number, ViewMode>>({})
    const [dataMode, setDataMode] = useState<ViewMode>('dec')
    const dataParams = log.event?.dataParams ?? null
    const hasTopics = log.topics.length > 0
    const hasData = log.rawData !== '0x'

    if (!log.event && !hasTopics && !hasData) return NONE

    return (
        <div className="space-y-1.5">
            {log.event && <EventSignature event={log.event} />}
            {(hasTopics || hasData) && (
                <div className="divide-y rounded-lg border bg-background font-code text-xs">
                    {hasTopics && (
                        <div className="space-y-1.5 px-2.5 py-2">
                            {log.topics.map((topic, i) => (
                                <TopicRow
                                    key={i}
                                    topic={topic}
                                    index={i}
                                    mode={topicModes[i] ?? 'dec'}
                                    onModeChange={next => setTopicModes(prev => ({...prev, [i]: next}))}
                                    compact
                                />
                            ))}
                        </div>
                    )}
                    {hasData && (
                        <div className="flex items-start justify-between gap-3 px-2.5 py-2">
                            {dataParams ? (
                                <>
                                    <div className="min-w-0 flex-1 space-y-0.5">
                                        {dataMode === 'dec' ? (
                                            dataParams.map((dp, i) => (
                                                <div key={`${dp.name}-${i}`} className="break-all">
                                                    <span className="text-muted-foreground">{dp.name || `param${i}`}</span> <span className="text-dim">:</span>{' '}
                                                    <CompactEvmValue value={dp.value} />
                                                </div>
                                            ))
                                        ) : (
                                            <TruncatedText text={log.rawData} className="text-muted-foreground" />
                                        )}
                                    </div>
                                    <DecHexToggle value={dataMode} onChange={setDataMode} label="Log data format" />
                                </>
                            ) : (
                                <RawLogData rawData={log.rawData} />
                            )}
                        </div>
                    )}
                </div>
            )}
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
                        <EvmAddrLink addr={log.address} full copy={false} />
                        <CopyBtn text={log.address} />
                    </div>
                </div>

                {log.event && (
                    <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:gap-4">
                        <div className="w-16 shrink-0 text-xs text-muted-foreground">Event</div>
                        <div className="min-w-0 flex-1">
                            <EventSignature event={log.event} />
                        </div>
                    </div>
                )}

                {log.topics.length > 0 && (
                    <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:gap-4">
                        <div className="w-16 shrink-0 text-xs text-muted-foreground sm:pt-1">Topics</div>
                        <div className="min-w-0 flex-1 space-y-2.5 rounded-lg border bg-background p-2.5 font-code text-xs">
                            {log.topics.map((topic, i) => (
                                <TopicRow
                                    key={i}
                                    topic={topic}
                                    index={i}
                                    mode={topicModes[i] ?? 'dec'}
                                    onModeChange={next => setTopicModes(prev => ({...prev, [i]: next}))}
                                />
                            ))}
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
