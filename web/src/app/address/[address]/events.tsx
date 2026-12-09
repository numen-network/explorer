'use client'

import {useEffect, useMemo, useState} from 'react'
import Link from '@/components/Link'
import {CircleQuestionMark, Search, X} from 'lucide-react'
import {parseAsInteger, useQueryStates} from 'nuqs'
import {useDebouncedCallback} from 'use-debounce'
import {columnsFor, DataTable} from '@/components/DataTable'
import {NONE} from '@/components/Detail'
import {ContractEventLogBody} from '@/components/EventLogs'
import {PAUSE_MS} from '@/components/SearchBox'
import {TimeCell, TimeModeButton} from '@/components/TimeCell'
import {Tip} from '@/components/Tip'
import {BlockLink, EvmTxLink, ExtrinsicLink} from '@/components/links'
import {Badge} from '@/components/ui/badge'
import {InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput} from '@/components/ui/input-group'
import {contractEventsFilters, parseBlockFilter} from '@/lib/actionFilters'
import type {ChainProps} from '@/lib/chain'
import type {DecodedEventLog, EvmTxMethod} from '@/lib/evmCallData'
import {MethodCell} from '@/components/MethodCell'

const EVENT_LOG_TIP = 'Event logs are used by developers or external UI providers for keeping track of contract actions and for auditing'

const URL_KEYS = {...contractEventsFilters, page: parseAsInteger, size: parseAsInteger}

export interface ContractEventRow {
    id: string
    logIndex: number
    blockHeight: number
    timestamp: string | null
    txHash: string | null
    extrinsic: {id: string; pallet: string; method: string} | null
    method: EvmTxMethod | undefined
    log: DecodedEventLog
}

export function ContractEventsBlockInput() {
    const [{block}, setFilters] = useQueryStates(URL_KEYS, {shallow: false, history: 'push', scroll: false})
    const [text, setText] = useState(block)
    const apply = useDebouncedCallback((value: string) => setFilters({block: value.trim() || null, page: null, size: null}), PAUSE_MS)

    useEffect(() => {
        apply.cancel()
        setText(block)
    }, [block, apply])

    const type = (value: string) => {
        setText(value)
        apply(value)
        if (!value.trim()) apply.flush()
    }

    const clear = () => {
        apply.cancel()
        setText('')
        setFilters({block: null, page: null, size: null})
    }

    const {invalid} = parseBlockFilter(text)

    return (
        <div className="flex w-full flex-col items-end gap-1 sm:w-auto">
            <InputGroup className="w-full bg-card sm:w-64">
                <InputGroupAddon className="pr-[3px] pl-3">
                    <Search className="size-[15px] text-dim" />
                </InputGroupAddon>
                <InputGroupInput
                    value={text}
                    onChange={e => type(e.target.value)}
                    placeholder="Search by Block No."
                    aria-label="Search by Block No."
                    aria-invalid={invalid || undefined}
                    inputMode="numeric"
                    spellCheck={false}
                    className="pr-2 text-sm placeholder:text-dim"
                />
                {text && (
                    <InputGroupAddon align="inline-end" className="pr-1.5">
                        <InputGroupButton size="icon-xs" aria-label="Clear block filter" onClick={clear} className="text-muted-foreground hover:text-foreground">
                            <X className="size-3.5" />
                        </InputGroupButton>
                    </InputGroupAddon>
                )}
            </InputGroup>
            {invalid && <span className="text-xs text-destructive">Enter a valid block number</span>}
        </div>
    )
}

const col = columnsFor<ContractEventRow>()

export function ContractEventsTable({rows, address, chain, filtered}: {rows: ContractEventRow[]; address: string; chain: ChainProps; filtered: boolean}) {
    const columns = useMemo(
        () =>
            col.columns([
                col.display({
                    id: 'tx',
                    header: () => (
                        <span className="inline-flex items-center gap-1.5">
                            <span>Txn Hash</span>
                            <span className="text-dim">|</span>
                            <span>Block</span>
                            <span className="text-dim">|</span>
                            <TimeModeButton />
                        </span>
                    ),
                    meta: {cellClassName: 'py-3 align-top'},
                    cell: ({row}) => {
                        const r = row.original
                        return (
                            <div className="space-y-1">
                                <div>{r.txHash ? <EvmTxLink hash={r.txHash} /> : r.extrinsic ? <ExtrinsicLink id={r.extrinsic.id} /> : NONE}</div>
                                <div className="flex items-center gap-1 text-xs">
                                    <BlockLink height={r.blockHeight} />
                                    <span className="text-dim">·</span>
                                    <span className="font-mono text-muted-foreground">log #{r.logIndex}</span>
                                </div>
                                <div className="text-xs text-muted-foreground">
                                    <TimeCell iso={r.timestamp} />
                                </div>
                            </div>
                        )
                    },
                }),
                col.display({
                    id: 'method',
                    header: 'Method',
                    meta: {cellClassName: 'py-3 align-top'},
                    cell: ({row}) => {
                        const r = row.original
                        if (r.txHash) return <MethodCell method={r.method} symbol={chain.symbol} />
                        if (r.extrinsic) {
                            const name = `${r.extrinsic.pallet}.${r.extrinsic.method}`
                            return (
                                <Tip text={name}>
                                    <Badge variant="idle" className="inline-block max-w-[140px] truncate align-middle font-mono">
                                        {name}
                                    </Badge>
                                </Tip>
                            )
                        }
                        return NONE
                    },
                }),
                col.display({
                    id: 'logs',
                    header: () => (
                        <span className="inline-flex items-center gap-1.5">
                            <span>Event Logs</span>
                            <Tip text={EVENT_LOG_TIP}>
                                <span aria-label={EVENT_LOG_TIP} className="inline-flex items-center">
                                    <CircleQuestionMark className="size-3.5 text-muted-foreground" />
                                </span>
                            </Tip>
                        </span>
                    ),
                    meta: {className: 'w-full', cellClassName: 'py-3 align-top whitespace-normal'},
                    cell: ({row}) => (
                        <div className="min-w-[620px]">
                            <ContractEventLogBody log={row.original.log} />
                        </div>
                    ),
                }),
            ]),
        [chain.symbol]
    )

    const empty = filtered ? (
        <span>
            No matching events.{' '}
            <Link href={`/address/${address}?tab=events`} scroll={false} className="text-primary hover:underline">
                Clear all filters
            </Link>
        </span>
    ) : (
        'No events emitted by this contract.'
    )

    return <DataTable columns={columns} rows={rows} empty={empty} getRowId={r => r.id} />
}
