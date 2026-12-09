'use client'

import Link from '@/components/Link'
import {useMemo} from 'react'
import {CircleCheck} from 'lucide-react'
import {AmountCell} from '@/components/AmountCell'
import {columnsFor, DataTable} from '@/components/DataTable'
import {NONE} from '@/components/Detail'
import HelpTip from '@/components/HelpTip'
import {EvmAddrLink} from '@/components/links'
import PairBadge from '@/components/PairBadge'
import SortHead from '@/components/SortHead'
import {TimeCell, TimeZoneLabel, TimeZoneToggle} from '@/components/TimeCell'
import {Tip} from '@/components/Tip'
import TokenIcon from '@/components/TokenIcon'
import {Badge} from '@/components/ui/badge'
import type {PublishedContractsOrder} from '@/lib/actionFilters'
import type {ChainProps} from '@/lib/chain'
import {pairLabel} from '@/lib/evmLabels'
import {fmtInt} from '@/lib/format'
import type {TokenHit} from '@/lib/gql'
import type {SourcifyContractSummary} from '@/lib/sourcify'

const MATCH_LABEL: Record<string, string> = {
    exact_match: 'Exact match',
    match: 'Match',
}

export type PublishedContractVerification =
    | {status: 'verified'; match: string; verifiedAt: string; summary: SourcifyContractSummary | null}
    | {status: 'unverified'}
    | {status: 'unavailable'; reason: string}

export interface PublishedContractEntry {
    id: string
    deployTimestamp: string | null
    token: TokenHit | null
    balance: string
    txCount: number
    verification: PublishedContractVerification
}

function ContractNameCell({addr, v}: {addr: string; v: PublishedContractVerification}) {
    if (v.status !== 'verified' || !v.summary?.name) return NONE
    const {name, fullyQualifiedName} = v.summary
    const link = (
        <Link href={`/address/${addr}?tab=contract`} className="inline-block max-w-44 truncate align-middle font-medium text-foreground hover:text-primary hover:underline">
            {name}
        </Link>
    )
    const tip = fullyQualifiedName && fullyQualifiedName !== name ? fullyQualifiedName : name.length > 22 ? name : undefined
    return tip ? <Tip text={tip}>{link}</Tip> : link
}

function TokenNameCell({token}: {token: TokenHit | null}) {
    if (!token) return NONE
    const label = token.name ?? 'Unknown'
    const fullLabel = token.symbol ? `${label} (${token.symbol})` : label
    const link = (
        <Link href={`/token/${token.id}`} className="inline-flex max-w-56 items-center font-medium text-primary hover:underline">
            <TokenIcon addr={token.id} />
            <span className="truncate">{label}</span>
            {token.symbol && <span className="ml-1 shrink-0 font-normal text-muted-foreground">({token.symbol})</span>}
        </Link>
    )
    const wrapped = fullLabel.length > 26 ? <Tip text={fullLabel}>{link}</Tip> : link
    if (!pairLabel(token)) return wrapped
    return (
        <div className="flex flex-col items-start gap-0.5">
            {wrapped}
            <PairBadge token={token} />
        </div>
    )
}

function VerificationCell({addr, v}: {addr: string; v: PublishedContractVerification}) {
    switch (v.status) {
        case 'verified': {
            const matchLabel = MATCH_LABEL[v.match] ?? v.match
            return (
                <div className="flex flex-col items-start gap-0.5">
                    <Tip text={`${matchLabel} via Sourcify`} align="start">
                        <Badge variant="pos" className="inline-flex items-center gap-1 font-medium hover:opacity-85" render={<Link href={`/address/${addr}?tab=contract`} />}>
                            <CircleCheck aria-hidden />
                            Verified
                        </Badge>
                    </Tip>
                    {v.verifiedAt && (
                        <span className="text-xs text-muted-foreground">
                            <TimeCell iso={v.verifiedAt} />
                        </span>
                    )}
                </div>
            )
        }
        case 'unverified':
            return <Badge variant="idle">Unverified</Badge>
        case 'unavailable':
            return (
                <Tip text={v.reason}>
                    <Badge variant="warn">Unavailable</Badge>
                </Tip>
            )
    }
}

const col = columnsFor<PublishedContractEntry>()

export function PublishedContractsTable({
    rows,
    chain,
    order,
    sortHref,
}: {
    rows: PublishedContractEntry[]
    chain: ChainProps
    order: PublishedContractsOrder
    sortHref: string
}) {
    const columns = useMemo(
        () =>
            col.columns([
                col.display({
                    id: 'address',
                    header: 'Address',
                    meta: {className: 'px-3'},
                    cell: ({row}) => <EvmAddrLink addr={row.original.id} contract plain={row.original.token != null} />,
                }),
                col.display({
                    id: 'name',
                    header: 'Name',
                    meta: {className: 'px-3'},
                    cell: ({row}) => <ContractNameCell addr={row.original.id} v={row.original.verification} />,
                }),
                col.display({
                    id: 'created',
                    header: () => (
                        <span className="inline-flex items-center gap-1.5">
                            <SortHead label="Created At" href={sortHref} dir={order} />
                            <TimeZoneToggle />
                        </span>
                    ),
                    meta: {className: 'px-3', cellClassName: 'text-xs text-muted-foreground'},
                    cell: ({row}) => <TimeCell iso={row.original.deployTimestamp} />,
                }),
                col.display({
                    id: 'token',
                    header: 'Token Name',
                    meta: {className: 'px-3'},
                    cell: ({row}) => <TokenNameCell token={row.original.token} />,
                }),
                col.display({
                    id: 'verified',
                    header: () => (
                        <>
                            Result/Verified At <TimeZoneLabel />
                        </>
                    ),
                    meta: {className: 'px-3'},
                    cell: ({row}) => <VerificationCell addr={row.original.id} v={row.original.verification} />,
                }),
                col.display({
                    id: 'balance',
                    header: () => (
                        <>
                            {chain.symbol} Balance
                            <HelpTip text={`Only contains the number of ${chain.symbol} within the contract`} />
                        </>
                    ),
                    meta: {align: 'right', className: 'px-3', cellClassName: 'font-mono'},
                    cell: ({row}) => <AmountCell planck={row.original.balance} chain={chain} showSymbol={false} />,
                }),
                col.display({
                    id: 'transactions',
                    header: 'Transactions',
                    meta: {align: 'right', className: 'px-3', cellClassName: 'font-mono'},
                    cell: ({row}) => fmtInt(row.original.txCount),
                }),
            ]),
        [chain, order, sortHref]
    )

    return <DataTable columns={columns} rows={rows} empty="No contracts published." getRowId={r => r.id} />
}
