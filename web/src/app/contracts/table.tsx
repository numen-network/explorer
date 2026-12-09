'use client'

import Link from '@/components/Link'
import {useMemo} from 'react'
import {AmountCell} from '@/components/AmountCell'
import {columnsFor, DataTable} from '@/components/DataTable'
import {NONE} from '@/components/Detail'
import {emptyText} from '@/components/EmptyList'
import HelpTip from '@/components/HelpTip'
import {EvmAddrLink} from '@/components/links'
import ShareBar from '@/components/ShareBar'
import SortHead from '@/components/SortHead'
import {TimeCell, TimeZoneToggle} from '@/components/TimeCell'
import {Tip} from '@/components/Tip'
import {Badge} from '@/components/ui/badge'
import type {ContractSort, ContractSortBy} from '@/lib/actionFilters'
import type {ChainProps} from '@/lib/chain'
import type {ContractRankRow, ContractRankTab} from '@/lib/contractRankings'
import {fmtInt} from '@/lib/format'
import type {ContractListRow} from '@/lib/gql'
import {shortCompilerVersion, type SourcifyContractSummary} from '@/lib/sourcify'

const CALLS_TIP = 'Number of times this smart contract is directly called for transactions'
const CALLERS_PCT_TIP = 'Share of total calling accounts; one account can call multiple contracts so shares may sum above 100%'
const COMPILER_TIP = 'Compiler version'
const CONTRACT_ACTIVITY_TIP = 'Latest block in which this contract was called'

const MATCH: Record<string, {label: string; variant: 'pos' | 'primary'}> = {
    exact_match: {label: 'Exact match', variant: 'pos'},
    match: {label: 'Match', variant: 'primary'},
}

const EMPTY_TEXT: Record<ContractRankTab, {windowed: string; all: string}> = {
    calls: {windowed: 'No contract calls in this window.', all: 'No contract calls yet.'},
    callers: {windowed: 'No calling accounts in this window.', all: 'No calling accounts yet.'},
    fees: {windowed: 'No contract fees in this window.', all: 'No contract fees yet.'},
    gas: {windowed: 'No contract gas used in this window.', all: 'No contract gas used yet.'},
}

export type ContractVerification =
    | {status: 'verified'; match: string; verifiedAt: string; summary: SourcifyContractSummary | null}
    | {status: 'unverified'}
    | {status: 'unavailable'; reason: string}

export interface ContractsListEntry extends ContractListRow {
    verification: ContractVerification
}

export interface ContractsListSorting {
    sort: ContractSort
    hrefs: Record<ContractSortBy, string>
}

function VerifiedBadgeTip({match, verifiedAt, summary}: {match: string; verifiedAt: string; summary: SourcifyContractSummary | null}) {
    const settings: string[] = []
    if (summary?.optimizer?.enabled) {
        settings.push(summary.optimizer.runs != null ? `Optimization Enabled (${fmtInt(summary.optimizer.runs)} runs)` : 'Optimization Enabled')
    }
    if (summary?.hasConstructorArgs) settings.push('Constructor Arguments')
    if (summary?.hasLibraries) settings.push('External Libraries')
    const license = summary ? (summary.license ?? 'License not set') : null
    const label = MATCH[match]?.label ?? match

    return (
        <div className="flex flex-col gap-1 text-xs">
            <span className="font-medium">{label} via Sourcify</span>
            {(verifiedAt || license || settings.length > 0) && (
                <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2.5 gap-y-0.5">
                    {verifiedAt && (
                        <>
                            <span className="whitespace-nowrap text-background/70">Verified On</span>
                            <span>
                                <TimeCell iso={verifiedAt} />
                            </span>
                        </>
                    )}
                    {license && (
                        <>
                            <span className="whitespace-nowrap text-background/70">License</span>
                            <span>{license}</span>
                        </>
                    )}
                    {settings.length > 0 && (
                        <>
                            <span className="whitespace-nowrap text-background/70">Settings</span>
                            <span>{settings.join(' · ')}</span>
                        </>
                    )}
                </div>
            )}
        </div>
    )
}

function VerificationCell({addr, v}: {addr: string; v: ContractVerification}) {
    switch (v.status) {
        case 'verified': {
            const m = MATCH[v.match]
            return (
                <Tip text={<VerifiedBadgeTip match={v.match} verifiedAt={v.verifiedAt} summary={v.summary} />} align="start">
                    <Badge
                        variant={m?.variant ?? 'secondary'}
                        className="hover:opacity-85"
                        render={<Link href={`/address/${addr}?tab=contract`} />}
                    >
                        {m?.label ?? v.match}
                    </Badge>
                </Tip>
            )
        }
        case 'unverified':
            return <Badge variant="idle">Not verified</Badge>
        case 'unavailable':
            return (
                <Tip text={v.reason}>
                    <Badge variant="warn">Unavailable</Badge>
                </Tip>
            )
    }
}

function ContractNameCell({addr, v}: {addr: string; v: ContractVerification}) {
    if (v.status !== 'verified' || !v.summary?.name) return NONE
    const {name, fullyQualifiedName} = v.summary
    const link = (
        <Link
            href={`/address/${addr}?tab=contract`}
            className="inline-block max-w-36 truncate align-middle font-medium text-foreground hover:text-primary hover:underline"
        >
            {name}
        </Link>
    )
    const tip = fullyQualifiedName && fullyQualifiedName !== name ? fullyQualifiedName : name.length > 22 ? name : undefined
    return tip ? <Tip text={tip}>{link}</Tip> : link
}

function VersionCell({v}: {v: ContractVerification}) {
    if (v.status !== 'verified' || !v.summary?.compilerVersion) return NONE
    const full = v.summary.compiler ? `${v.summary.compiler} ${v.summary.compilerVersion}` : v.summary.compilerVersion
    const short = shortCompilerVersion(v.summary.compilerVersion) ?? v.summary.compilerVersion
    return (
        <Tip text={full}>
            <span>{short}</span>
        </Tip>
    )
}

const listCol = columnsFor<ContractsListEntry>()

export function ContractsListTable({
    rows,
    sorting,
    filtered,
}: {
    rows: ContractsListEntry[]
    sorting: ContractsListSorting
    filtered: boolean
}) {
    const columns = useMemo(
        () =>
            listCol.columns([
                listCol.display({
                    id: 'contract',
                    header: 'Contract',
                    meta: {className: 'px-3'},
                    cell: ({row}) => <EvmAddrLink addr={row.original.id} contract />,
                }),
                listCol.display({
                    id: 'name',
                    header: 'Contract Name',
                    meta: {className: 'px-3'},
                    cell: ({row}) => <ContractNameCell addr={row.original.id} v={row.original.verification} />,
                }),
                listCol.display({
                    id: 'status',
                    header: 'Status',
                    meta: {className: 'px-3'},
                    cell: ({row}) => <VerificationCell addr={row.original.id} v={row.original.verification} />,
                }),
                listCol.display({
                    id: 'creator',
                    header: 'Creator',
                    meta: {className: 'px-3'},
                    cell: ({row}) => (row.original.deployer ? <EvmAddrLink addr={row.original.deployer} /> : NONE),
                }),
                listCol.display({
                    id: 'calls',
                    header: () => (
                        <>
                            <SortHead label="Calls" href={sorting.hrefs.calls} dir={sorting.sort.by === 'calls' ? sorting.sort.dir : undefined} />
                            <HelpTip text={CALLS_TIP} />
                        </>
                    ),
                    meta: {align: 'right', className: 'px-3', cellClassName: 'font-mono'},
                    cell: ({row}) => fmtInt(row.original.calls),
                }),
                listCol.display({
                    id: 'version',
                    header: () => (
                        <>
                            Version
                            <HelpTip text={COMPILER_TIP} />
                        </>
                    ),
                    meta: {align: 'right', className: 'px-3', cellClassName: 'font-mono'},
                    cell: ({row}) => <VersionCell v={row.original.verification} />,
                }),
                listCol.display({
                    id: 'deployed',
                    header: () => (
                        <span className="inline-flex items-center gap-1.5">
                            <SortHead label="Deployed On" href={sorting.hrefs.deployed} dir={sorting.sort.by === 'deployed' ? sorting.sort.dir : undefined} />
                            <TimeZoneToggle />
                        </span>
                    ),
                    meta: {className: 'px-3', cellClassName: 'text-muted-foreground'},
                    cell: ({row}) => <TimeCell iso={row.original.deployTimestamp} />,
                }),
                listCol.display({
                    id: 'active',
                    header: () => (
                        <>
                            <SortHead label="Latest Activity" href={sorting.hrefs.active} dir={sorting.sort.by === 'active' ? sorting.sort.dir : undefined} />
                            <HelpTip text={CONTRACT_ACTIVITY_TIP} />
                        </>
                    ),
                    meta: {className: 'px-3', cellClassName: 'text-muted-foreground'},
                    cell: ({row}) => <TimeCell iso={row.original.lastCallTimestamp} />,
                }),
            ]),
        [sorting]
    )

    return <DataTable columns={columns} rows={rows} empty={emptyText('contracts', filtered)} getRowId={r => r.id} />
}

const col = columnsFor<ContractRankRow>()

export function ContractRankTable({
    rows,
    first,
    tab,
    totalCalls,
    totalCallers,
    totalFees,
    totalGasUsed,
    windowed,
    chain,
}: {
    rows: ContractRankRow[]
    first: number
    tab: ContractRankTab
    totalCalls: number
    totalCallers: number
    totalFees: string
    totalGasUsed: string
    windowed: boolean
    chain: ChainProps
}) {
    const columns = useMemo(() => {
        const calls = col.display({
            id: 'calls',
            header: () => (
                <>
                    Calls
                    <HelpTip text={CALLS_TIP} />
                </>
            ),
            meta: {align: 'right', cellClassName: 'font-mono'},
            cell: ({row}) => fmtInt(row.original.calls),
        })
        const callers = col.display({
            id: 'callers',
            header: 'Calling Accounts',
            meta: {align: 'right', cellClassName: 'font-mono'},
            cell: ({row}) => fmtInt(row.original.callers),
        })
        const fees = col.display({
            id: 'fees',
            header: 'Fees',
            meta: {align: 'right', cellClassName: 'font-mono'},
            cell: ({row}) => <AmountCell planck={row.original.fees} chain={chain} />,
        })
        const gas = col.display({
            id: 'gas',
            header: 'Gas Used',
            meta: {align: 'right', cellClassName: 'font-mono'},
            cell: ({row}) => fmtInt(row.original.gasUsed),
        })
        const percentage = col.display({
            id: 'percentage',
            header: () =>
                tab === 'callers' ? (
                    <>
                        Percentage
                        <HelpTip text={CALLERS_PCT_TIP} />
                    </>
                ) : (
                    'Percentage'
                ),
            meta: {align: 'right'},
            cell: ({row}) => {
                switch (tab) {
                    case 'calls':
                        return <ShareBar part={String(row.original.calls)} whole={String(totalCalls)} />
                    case 'callers':
                        return <ShareBar part={String(row.original.callers)} whole={String(totalCallers)} />
                    case 'fees':
                        return <ShareBar part={row.original.fees} whole={totalFees} />
                    case 'gas':
                        return <ShareBar part={row.original.gasUsed} whole={totalGasUsed} />
                }
            },
        })
        let metrics
        switch (tab) {
            case 'calls':
                metrics = [calls, percentage, callers, fees, gas]
                break
            case 'callers':
                metrics = [callers, percentage, calls, fees, gas]
                break
            case 'fees':
                metrics = [fees, percentage, calls, callers, gas]
                break
            case 'gas':
                metrics = [gas, percentage, calls, callers, fees]
                break
        }
        return col.columns([
            col.display({id: 'rank', header: '#', meta: {cellClassName: 'font-mono text-muted-foreground'}, cell: ({row}) => fmtInt(first + row.index)}),
            col.display({
                id: 'contract',
                header: 'Contract',
                meta: {className: 'w-full'},
                cell: ({row}) => <EvmAddrLink addr={row.original.id} full contract />,
            }),
            ...metrics,
        ])
    }, [chain, first, tab, totalCallers, totalCalls, totalFees, totalGasUsed])

    const empty = windowed ? EMPTY_TEXT[tab].windowed : EMPTY_TEXT[tab].all
    return <DataTable columns={columns} rows={rows} empty={empty} getRowId={r => r.id} />
}
