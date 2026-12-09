'use client'

import Link from '@/components/Link'
import {useMemo, type MouseEvent} from 'react'
import AccountLink from '@/components/AccountLink'
import {useHeads} from '@/components/blockStatus'
import {CallCell} from '@/components/calls'
import {CallTree} from '@/components/CallTree'
import CopyBtn from '@/components/CopyBtn'
import {columnsFor, DataTable, expander} from '@/components/DataTable'
import {NONE} from '@/components/Detail'
import {emptyText} from '@/components/EmptyList'
import HashText from '@/components/HashText'
import {BlockLink} from '@/components/links'
import {TimeCell, TimeModeButton} from '@/components/TimeCell'
import {Tip} from '@/components/Tip'
import {Badge} from '@/components/ui/badge'
import type {ChainProps} from '@/lib/chain'
import {fmtCount, fmtInt, fmtSpan} from '@/lib/format'
import type {ScheduledTaskView} from '@/lib/scheduler'
import {ss58Encode} from '@/lib/ss58'

function stopInteractive(e: MouseEvent) {
    if ((e.target as HTMLElement).closest('a,button')) e.stopPropagation()
}

function TaskCallCell({row}: {row: ScheduledTaskView}) {
    if (row.callPallet && row.callMethod) {
        return (
            <div onClick={stopInteractive}>
                <CallCell call={{pallet: row.callPallet, method: row.callMethod}} leaves={row.leaves} referendum={row.referendum?.index} />
            </div>
        )
    }
    return (
        <div className="font-mono text-xs" onClick={stopInteractive}>
            {row.callHash ? (
                <span className="inline-flex items-center text-muted-foreground">
                    <HashText hash={row.callHash} />
                    <CopyBtn text={row.callHash} />
                </span>
            ) : (
                NONE
            )}
            {row.referendum != null && (
                <div className="mt-0.5 text-[11px] text-dim">
                    in{' '}
                    <Link href={`/referendum/${row.referendum.index}`} className="hover:underline">
                        Referendum #{row.referendum.index}
                    </Link>
                </div>
            )}
        </div>
    )
}

function TaskOriginCell({row, ss58}: {row: ScheduledTaskView; ss58: number}) {
    if (row.originAccount) {
        return (
            <span onClick={stopInteractive}>
                <AccountLink addr={ss58Encode(row.originAccount.id, ss58)} acc={row.originAccount} />
            </span>
        )
    }
    return row.originLabel ?? NONE
}

function TaskIntervalCell({period, repetitions, blockTime}: {period: number | null; repetitions: number | null; blockTime: number}) {
    if (period == null) return NONE
    const tip = `Period ${fmtCount(period, 'block')}${repetitions != null ? ` · Remaining ${fmtInt(repetitions)}` : ''}`
    return (
        <Tip text={tip}>
            <span className="font-mono text-[13px]">{fmtSpan(period * blockTime)}</span>
        </Tip>
    )
}

function TaskResultBadge({row}: {row: ScheduledTaskView}) {
    if (row.status === 'CallUnavailable') return <Badge variant="neg">Call unavailable</Badge>
    if (row.status === 'PermanentlyOverweight') return <Badge variant="neg">Permanently overweight</Badge>
    if (row.failed) return <Badge variant="neg">{row.error ? `Failed · ${row.error}` : 'Failed'}</Badge>
    return <Badge variant="pos">Success</Badge>
}

const scol = columnsFor<ScheduledTaskView>()

export function ScheduledTasksTable({rows, chain}: {rows: ScheduledTaskView[]; chain: ChainProps}) {
    const {indexed} = useHeads()
    const columns = useMemo(
        () =>
            scol.columns([
                scol.display({
                    id: 'when',
                    header: 'When',
                    meta: {cellClassName: 'text-muted-foreground'},
                    cell: ({row}) =>
                        row.original.when <= indexed ? (
                            <span className="inline-flex items-center gap-1.5 whitespace-nowrap" onClick={stopInteractive}>
                                <Badge variant="warn">Due</Badge>
                                <BlockLink height={row.original.when} />
                            </span>
                        ) : (
                            <span>
                                in {fmtSpan((row.original.when - indexed) * chain.blockTime)} <span className="text-dim">·</span> <span className="font-mono">#{fmtInt(row.original.when)}</span>
                            </span>
                        ),
                }),
                scol.display({
                    id: 'call',
                    header: 'Call',
                    meta: {className: 'w-full'},
                    cell: ({row}) => <TaskCallCell row={row.original} />,
                }),
                scol.display({
                    id: 'origin',
                    header: 'Origin',
                    meta: {cellClassName: 'text-[13px]'},
                    cell: ({row}) => <TaskOriginCell row={row.original} ss58={chain.ss58} />,
                }),
                scol.display({
                    id: 'interval',
                    header: 'Interval',
                    cell: ({row}) => <TaskIntervalCell period={row.original.period} repetitions={row.original.repetitions} blockTime={chain.blockTime} />,
                }),
                scol.display({
                    id: 'scheduled',
                    header: 'Scheduled',
                    meta: {align: 'right'},
                    cell: ({row}) => (
                        <span onClick={stopInteractive}>
                            <BlockLink height={row.original.scheduledBlock} />
                        </span>
                    ),
                }),
                expander(scol),
            ]),
        [chain, indexed]
    )
    return (
        <DataTable
            columns={columns}
            rows={rows}
            empty={emptyText('scheduled tasks')}
            getRowId={r => r.id}
            canExpand={r => r.calls.length > 0}
            expand={r => (
                <div className="px-5 py-3">
                    <CallTree calls={r.calls} chain={chain} />
                </div>
            )}
        />
    )
}

const ecol = columnsFor<ScheduledTaskView>()

export function ExecutedTasksTable({rows, chain, filtered}: {rows: ScheduledTaskView[]; chain: ChainProps; filtered?: boolean}) {
    const columns = useMemo(
        () =>
            ecol.columns([
                ecol.display({
                    id: 'block',
                    header: 'Block',
                    cell: ({row}) =>
                        row.original.endedBlock != null ? (
                            <span onClick={stopInteractive}>
                                <BlockLink height={row.original.endedBlock} />
                            </span>
                        ) : (
                            NONE
                        ),
                }),
                ecol.display({
                    id: 'time',
                    header: () => <TimeModeButton />,
                    meta: {cellClassName: 'text-muted-foreground'},
                    cell: ({row}) => <TimeCell iso={row.original.endedAt} />,
                }),
                ecol.display({
                    id: 'call',
                    header: 'Call',
                    meta: {className: 'w-full'},
                    cell: ({row}) => <TaskCallCell row={row.original} />,
                }),
                ecol.display({
                    id: 'origin',
                    header: 'Origin',
                    meta: {cellClassName: 'text-[13px]'},
                    cell: ({row}) => <TaskOriginCell row={row.original} ss58={chain.ss58} />,
                }),
                ecol.display({
                    id: 'interval',
                    header: 'Interval',
                    cell: ({row}) => <TaskIntervalCell period={row.original.period} repetitions={row.original.repetitions} blockTime={chain.blockTime} />,
                }),
                ecol.display({
                    id: 'result',
                    header: 'Result',
                    cell: ({row}) => <TaskResultBadge row={row.original} />,
                }),
                expander(ecol),
            ]),
        [chain]
    )
    return (
        <DataTable
            columns={columns}
            rows={rows}
            empty={emptyText('executed tasks', filtered)}
            getRowId={r => r.id}
            canExpand={r => r.calls.length > 0}
            expand={r => (
                <div className="px-5 py-3">
                    <CallTree calls={r.calls} chain={chain} />
                </div>
            )}
        />
    )
}
