'use client'

import Link from '@/components/Link'
import {Fragment, useMemo, useState} from 'react'
import {ChevronRight} from 'lucide-react'
import {cn} from 'cn'
import AccountLink from '@/components/AccountLink'
import {columnsFor, DataTable, expander} from '@/components/DataTable'
import {JsonBlock, NONE} from '@/components/Detail'
import {emptyText} from '@/components/EmptyList'
import HashText from '@/components/HashText'
import HelpTip from '@/components/HelpTip'
import {BlockLink, EventLink, EvmAddrLink, ExtrinsicLink, ReferendumLink} from '@/components/links'
import {CodeHash, InterfaceOnlyTip, RuntimeDiffSections} from '@/components/RuntimeDiffTables'
import {TimeCell, TimeZoneLabel, TimeZoneToggle} from '@/components/TimeCell'
import {Tip} from '@/components/Tip'
import {Badge} from '@/components/ui/badge'
import {Card} from '@/components/ui/card'
import {Table, TableBody, TableCell, TableHead, TableHeader, TableRow} from '@/components/ui/table'
import type {ChainProps} from '@/lib/chain'
import {datedOrGenesis} from '@/lib/config'
import {fmtCount, fmtInt} from '@/lib/format'
import type {ConstantValue, PalletConstantsGroup, RuntimeConstantEntry, RuntimeUpgradeEntry} from '@/lib/runtimeConstants'
import type {RuntimeDiff} from '@/lib/runtimeDiff'
import {ss58Encode} from '@/lib/ss58'

const UPDATED_BY_TIP = 'Empty when the parameter is from genesis and has never been modified through referenda.'

function ConstantValueCell({value, chain}: {value: ConstantValue; chain: ChainProps}) {
    switch (value.kind) {
        case 'none':
            return <span className="text-muted-foreground">None</span>
        case 'text':
            return (
                <span>
                    {value.text}
                    {value.note && <span className="ml-1 text-xs text-muted-foreground">({value.note})</span>}
                </span>
            )
        case 'bool':
            return <span className="font-mono">{String(value.value)}</span>
        case 'account':
            return (
                <span onClick={e => e.stopPropagation()}>
                    <AccountLink addr={ss58Encode(value.hex, chain.ss58)} />
                </span>
            )
        case 'evm':
            return (
                <span onClick={e => e.stopPropagation()}>
                    <EvmAddrLink addr={value.address} />
                </span>
            )
        case 'ascii':
            return (
                <span>
                    {value.text}{' '}
                    <span className="ml-1 text-xs text-muted-foreground">
                        <HashText hash={value.hex} />
                    </span>
                </span>
            )
        case 'hex':
            return <HashText hash={value.hex} />
        case 'complex':
            return (
                <span>
                    {value.href ? (
                        <Link href={value.href} onClick={e => e.stopPropagation()} className="text-primary hover:underline">
                            {value.summary}
                        </Link>
                    ) : (
                        value.summary
                    )}
                    {value.note && <span className="ml-1 text-xs text-muted-foreground">({value.note})</span>}
                </span>
            )
    }
}

function ClampedReferendum({index, title}: {index: number; title: string | null}) {
    const inner = (
        <Link href={`/referendum/${index}`} onClick={e => e.stopPropagation()} className="inline-block max-w-68 truncate align-bottom text-primary hover:underline">
            <span className="font-mono">#{fmtInt(index)}</span>
            {title && <span className="text-foreground"> · {title}</span>}
        </Link>
    )
    return title ? <Tip text={title}>{inner}</Tip> : inner
}

function UpdatedByCell({referendum, extrinsicId, showTitle = false}: {referendum: {index: number; title: string | null} | null; extrinsicId: string | null; showTitle?: boolean}) {
    if (referendum) {
        return showTitle ? (
            <ClampedReferendum index={referendum.index} title={referendum.title} />
        ) : (
            <span onClick={e => e.stopPropagation()}>
                <ReferendumLink index={referendum.index} />
            </span>
        )
    }
    if (extrinsicId) {
        return (
            <span onClick={e => e.stopPropagation()}>
                <ExtrinsicLink id={extrinsicId} />
            </span>
        )
    }
    return NONE
}

function ComplexConstantDetail({value}: {value: Extract<ConstantValue, {kind: 'complex'}>}) {
    if (value.tracks) {
        return (
            <div>
                <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-muted-foreground">Parameter Value</span>
                    {value.href && (
                        <Link href={value.href} className="text-xs text-primary hover:underline">
                            Tracks →
                        </Link>
                    )}
                </div>
                <Card size="flush">
                    <Table className="whitespace-nowrap">
                        <TableHeader>
                            <TableRow className="hover:bg-transparent">
                                <TableHead>Track</TableHead>
                                <TableHead>Max deciding</TableHead>
                                <TableHead>Decision deposit</TableHead>
                                <TableHead>Prepare</TableHead>
                                <TableHead>Decision</TableHead>
                                <TableHead>Confirm</TableHead>
                                <TableHead>Min enactment</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {value.tracks.map(t => (
                                <TableRow key={t.id}>
                                    <TableCell className="font-medium">
                                        <span className="mr-1.5 font-mono text-xs text-muted-foreground">#{t.id}</span>
                                        {t.name}
                                    </TableCell>
                                    <TableCell>{fmtInt(t.maxDeciding)}</TableCell>
                                    <TableCell>{t.decisionDeposit}</TableCell>
                                    <TableCell>{t.preparePeriod}</TableCell>
                                    <TableCell>{t.decisionPeriod}</TableCell>
                                    <TableCell>{t.confirmPeriod}</TableCell>
                                    <TableCell>{t.minEnactmentPeriod}</TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </Card>
            </div>
        )
    }
    if (value.spendCaps) {
        return (
            <div>
                <div className="mb-2 text-xs font-semibold text-muted-foreground">Parameter Value</div>
                <Card size="flush">
                    <Table className="whitespace-nowrap">
                        <TableHeader>
                            <TableRow className="hover:bg-transparent">
                                <TableHead>Track</TableHead>
                                <TableHead>Origin</TableHead>
                                <TableHead>Max spend</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {value.spendCaps.map(s => (
                                <TableRow key={s.trackId}>
                                    <TableCell className="font-mono">#{s.trackId}</TableCell>
                                    <TableCell className="font-medium">{s.origin}</TableCell>
                                    <TableCell>{s.cap}</TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </Card>
            </div>
        )
    }
    if (value.fields) {
        return (
            <div className="space-y-3">
                <div>
                    <div className="mb-2 text-xs font-semibold text-muted-foreground">Parameter Value</div>
                    <Card size="flush">
                        <Table className="whitespace-nowrap">
                            <TableHeader>
                                <TableRow className="hover:bg-transparent">
                                    <TableHead>Field</TableHead>
                                    <TableHead className="w-full">Value</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {value.fields.map(([label, val]) => (
                                    <TableRow key={label}>
                                        <TableCell className="text-muted-foreground">{label}</TableCell>
                                        <TableCell className="font-mono">{val}</TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </Card>
                </div>
                <JsonBlock value={value.raw} />
            </div>
        )
    }
    return <JsonBlock value={value.raw} />
}

function ConstantExpandPanel({entry, chain}: {entry: RuntimeConstantEntry; chain: ChainProps}) {
    return (
        <div className="sticky left-0 w-[100cqw] space-y-4 bg-muted/25 px-5 py-3">
            {entry.value.kind === 'complex' && <ComplexConstantDetail value={entry.value} />}
            {entry.changes > 0 && (
                <div>
                    <div className="mb-2 text-xs font-semibold text-muted-foreground">Historical Changes</div>
                    <Card size="flush">
                        <Table className="min-w-[640px] whitespace-nowrap">
                            <TableHeader>
                                <TableRow className="hover:bg-transparent">
                                    <TableHead>Spec Version</TableHead>
                                    <TableHead>Parameter Value</TableHead>
                                    <TableHead>
                                        Valid At <TimeZoneLabel />
                                    </TableHead>
                                    <TableHead>Updated by</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {entry.history.map((h, i) => (
                                    <TableRow key={h.specVersion}>
                                        <TableCell className="font-mono">
                                            {h.specVersion}
                                            {i === 0 && (
                                                <Badge variant="primary" className="ml-1.5">
                                                    Current
                                                </Badge>
                                            )}
                                            {h.initial && (
                                                <Badge variant="secondary" className="ml-1.5 text-muted-foreground">
                                                    Initial Value
                                                </Badge>
                                            )}
                                        </TableCell>
                                        <TableCell>
                                            <ConstantValueCell value={h.value} chain={chain} />
                                        </TableCell>
                                        <TableCell className="text-muted-foreground">
                                            <TimeCell iso={datedOrGenesis(h.timestamp, h.firstBlock, chain.evmChainId)} />
                                        </TableCell>
                                        <TableCell>
                                            <UpdatedByCell referendum={h.referendum} extrinsicId={h.extrinsicId} showTitle />
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </Card>
                </div>
            )}
        </div>
    )
}

export function ConstantsTable({groups, chain, filtered}: {groups: PalletConstantsGroup[]; chain: ChainProps; filtered?: boolean}) {
    const [expanded, setExpanded] = useState<Record<string, boolean>>({})
    const toggle = (id: string) => setExpanded(prev => ({...prev, [id]: !prev[id]}))

    return (
        <div className="@container/table">
            <Table className="whitespace-nowrap">
                <TableHeader>
                    <TableRow className="hover:bg-transparent">
                        <TableHead>Parameter</TableHead>
                        <TableHead>Current Value</TableHead>
                        <TableHead>Since Spec</TableHead>
                        <TableHead>
                            Valid At <TimeZoneToggle />
                        </TableHead>
                        <TableHead>
                            Updated by
                            <HelpTip text={UPDATED_BY_TIP} />
                        </TableHead>
                        <TableHead className="w-10 px-0" />
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {groups.length === 0 ? (
                        <TableRow className="hover:bg-transparent">
                            <TableCell colSpan={6} className="py-6 text-muted-foreground">
                                {emptyText('parameters', filtered)}
                            </TableCell>
                        </TableRow>
                    ) : (
                        groups.map(group => (
                            <Fragment key={group.pallet}>
                                <TableRow className="bg-secondary hover:bg-secondary">
                                    <TableCell colSpan={6} className="py-2 text-xs font-semibold text-foreground">
                                        <div className="sticky left-5 inline-flex items-center gap-2">
                                            <span>{group.pallet}</span>
                                            <Badge variant="outline" className="rounded-full bg-card px-2 text-muted-foreground">
                                                {fmtInt(group.items.length)}
                                            </Badge>
                                        </div>
                                    </TableCell>
                                </TableRow>
                                {group.items.map(entry => {
                                    const canExpand = entry.value.kind === 'complex' || entry.changes > 0
                                    const open = Boolean(expanded[entry.id])
                                    return (
                                        <Fragment key={entry.id}>
                                            <TableRow
                                                onClick={
                                                    canExpand
                                                        ? e => {
                                                              if ((e.target as HTMLElement).closest('a, button:not([data-expand])')) return
                                                              toggle(entry.id)
                                                          }
                                                        : undefined
                                                }
                                                className={cn(canExpand && 'cursor-pointer')}
                                            >
                                                <TableCell className="font-medium">
                                                    <span>{entry.name}</span>
                                                    {entry.doc && <HelpTip text={entry.doc} />}
                                                    {entry.changes > 0 && (
                                                        <Badge variant="primary" className="ml-1.5">
                                                            {fmtCount(entry.changes, 'change')}
                                                        </Badge>
                                                    )}
                                                </TableCell>
                                                <TableCell>
                                                    <ConstantValueCell value={entry.value} chain={chain} />
                                                </TableCell>
                                                <TableCell className="font-mono">
                                                    <Link href="/runtime?tab=upgrades" onClick={e => e.stopPropagation()} className="text-primary hover:underline">
                                                        {entry.sinceSpec}
                                                    </Link>
                                                </TableCell>
                                                <TableCell className="text-muted-foreground">
                                                    <TimeCell iso={datedOrGenesis(entry.validAt, entry.sinceBlock, chain.evmChainId)} />
                                                </TableCell>
                                                <TableCell>
                                                    <UpdatedByCell referendum={entry.referendum} extrinsicId={entry.extrinsicId} />
                                                </TableCell>
                                                <TableCell className="min-w-10 px-0 text-dim">
                                                    {canExpand && (
                                                        <button
                                                            type="button"
                                                            data-expand
                                                            aria-label="expand"
                                                            aria-expanded={open}
                                                            className="grid place-items-center"
                                                        >
                                                            <ChevronRight className={cn('size-3.5 transition-transform', open && 'rotate-90 text-primary')} />
                                                        </button>
                                                    )}
                                                </TableCell>
                                            </TableRow>
                                            {open && canExpand && (
                                                <TableRow className="hover:bg-transparent">
                                                    <TableCell colSpan={6} className="p-0 whitespace-normal first:pl-0 last:pr-0">
                                                        <ConstantExpandPanel entry={entry} chain={chain} />
                                                    </TableCell>
                                                </TableRow>
                                            )}
                                        </Fragment>
                                    )
                                })}
                            </Fragment>
                        ))
                    )}
                </TableBody>
            </Table>
        </div>
    )
}

function diffCounts(diff: RuntimeDiff) {
    const constAdded = diff.constants.filter(c => c.previous == null).length
    const constRemoved = diff.constants.filter(c => c.next == null).length
    const constChanged = diff.constants.length - constAdded - constRemoved

    const palletAdded = diff.pallets.filter(p => p.change === 'Added').length
    const palletRemoved = diff.pallets.filter(p => p.change === 'Removed').length

    const callAdded = diff.calls.filter(c => c.change === 'Added').length
    const callRemoved = diff.calls.filter(c => c.change === 'Removed').length
    const callChanged = diff.calls.filter(c => c.change === 'Changed').length

    const parts: {key: string; added: number; changed: number; removed: number; noun: string; total: number}[] = [
        {key: 'constants', added: constAdded, changed: constChanged, removed: constRemoved, noun: 'constant', total: diff.constants.length},
        {key: 'pallets', added: palletAdded, changed: 0, removed: palletRemoved, noun: 'pallet', total: diff.pallets.length},
        {key: 'calls', added: callAdded, changed: callChanged, removed: callRemoved, noun: 'call', total: diff.calls.length},
    ].filter(p => p.total > 0)

    return parts
}

function ChangesSummary({row}: {row: RuntimeUpgradeEntry}) {
    if (row.genesis) {
        return (
            <span className="text-xs text-muted-foreground">
                Initial release · {fmtCount(row.palletCount, 'pallet')} · {fmtCount(row.constantCount, 'constant')}
            </span>
        )
    }
    if (!row.diff) return NONE
    const parts = diffCounts(row.diff)
    if (parts.length === 0) return <span className="text-xs text-muted-foreground">No interface changes</span>
    return (
        <span className="inline-flex items-center gap-1.5 text-xs">
            {parts.map((p, i) => (
                <Fragment key={p.key}>
                    {i > 0 && <span className="text-dim">·</span>}
                    <span className="inline-flex items-center gap-1">
                        {p.added > 0 && <span className="text-good">+{fmtInt(p.added)}</span>}
                        {p.changed > 0 && <span className="text-warn">~{fmtInt(p.changed)}</span>}
                        {p.removed > 0 && <span className="text-destructive">−{fmtInt(p.removed)}</span>}
                        <span className="text-muted-foreground">{p.total === 1 ? p.noun : `${p.noun}s`}</span>
                    </span>
                </Fragment>
            ))}
        </span>
    )
}

function UpgradeExpandPanel({row}: {row: RuntimeUpgradeEntry}) {
    const implChanged = row.prevImplVersion != null && row.prevImplVersion !== row.implVersion
    const txChanged = row.prevTransactionVersion != null && row.prevTransactionVersion !== row.transactionVersion
    return (
        <div className="space-y-3 bg-muted/25 px-5 py-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
                    {row.codeHash && (
                        <span className="inline-flex items-center gap-1.5">
                            <span>Code hash</span>
                            <span className="text-foreground">
                                <CodeHash hash={row.codeHash} />
                            </span>
                        </span>
                    )}
                    {row.event && (
                        <span className="inline-flex items-center gap-1.5">
                            <span>Event</span>
                            <EventLink height={row.event.height} index={row.event.indexInBlock} />
                        </span>
                    )}
                    {row.extrinsicId && (
                        <span className="inline-flex items-center gap-1.5">
                            <span>Extrinsic</span>
                            <ExtrinsicLink id={row.extrinsicId} />
                        </span>
                    )}
                    {implChanged && (
                        <span>
                            Impl version <span className="font-mono text-foreground">{row.prevImplVersion} → {row.implVersion}</span>
                        </span>
                    )}
                    {txChanged && (
                        <span>
                            Transaction version <span className="font-mono text-foreground">{row.prevTransactionVersion} → {row.transactionVersion}</span>
                        </span>
                    )}
                    <InterfaceOnlyTip />
                </div>
                {row.referendum && (
                    <Link href={`/referendum/${row.referendum.index}?tab=upgrade`} className="text-primary hover:underline">
                        Referendum #{fmtInt(row.referendum.index)} Upgrade tab →
                    </Link>
                )}
            </div>
            {row.diff && (
                <Card size="flush">
                    <RuntimeDiffSections diff={row.diff} hideEmpty />
                </Card>
            )}
        </div>
    )
}

const ucol = columnsFor<RuntimeUpgradeEntry>()

export function UpgradesTable({rows}: {rows: RuntimeUpgradeEntry[]}) {
    const columns = useMemo(
        () =>
            ucol.columns([
                ucol.display({
                    id: 'spec',
                    header: 'Spec Version',
                    meta: {cellClassName: 'font-medium font-mono'},
                    cell: ({row}) => (
                        <span className="inline-flex items-center gap-1.5">
                            <span>{row.original.specVersion}</span>
                            {row.original.current && <Badge variant="primary">Current</Badge>}
                            {row.original.genesis && (
                                <Badge variant="secondary" className="text-muted-foreground">
                                    Genesis
                                </Badge>
                            )}
                        </span>
                    ),
                }),
                ucol.display({
                    id: 'firstBlock',
                    header: 'First Block',
                    cell: ({row}) => (
                        <span onClick={e => e.stopPropagation()}>
                            <BlockLink height={row.original.firstBlock} />
                        </span>
                    ),
                }),
                ucol.display({
                    id: 'validAt',
                    header: () => (
                        <span>
                            Valid At <TimeZoneToggle />
                        </span>
                    ),
                    meta: {cellClassName: 'text-muted-foreground'},
                    cell: ({row}) => <TimeCell iso={row.original.validAt} />,
                }),
                ucol.display({
                    id: 'updatedBy',
                    header: 'Updated by',
                    cell: ({row}) => <UpdatedByCell referendum={row.original.referendum} extrinsicId={row.original.extrinsicId} showTitle />,
                }),
                ucol.display({
                    id: 'changes',
                    header: 'Changes',
                    meta: {className: 'w-full'},
                    cell: ({row}) => <ChangesSummary row={row.original} />,
                }),
                expander(ucol),
            ]),
        []
    )
    return (
        <DataTable
            columns={columns}
            rows={rows}
            empty={emptyText('runtime versions')}
            getRowId={r => String(r.specVersion)}
            canExpand={r => !r.genesis && r.diff != null}
            expand={r => <UpgradeExpandPanel row={r} />}
        />
    )
}
