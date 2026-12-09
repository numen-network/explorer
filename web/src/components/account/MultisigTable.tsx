'use client'

import Link from '@/components/Link'
import {useMemo} from 'react'
import AccountLink from '@/components/AccountLink'
import {columnsFor, DataTable, expander} from '@/components/DataTable'
import {SELF} from '@/components/Detail'
import {ExtrinsicLink} from '@/components/links'
import {MultisigStatusBadge} from '@/components/multisig'
import {Badge} from '@/components/ui/badge'
import type {ChainProps} from '@/lib/chain'
import {fmtInt, shortHash} from '@/lib/format'
import type {AccountRef, MultisigOpRow, MultisigSide} from '@/lib/gql'
import {isMultisigOpen, multisigStateOf} from '@/lib/multisig'
import {ss58Encode} from '@/lib/ss58'
import {MultisigDetail, type MultisigCall} from './MultisigDetail'

const col = columnsFor<MultisigOpRow>()

function Signed({op, hex}: {op: MultisigOpRow; hex: string}) {
    if (op.approvals.includes(hex)) return <Badge variant="pos">Signed</Badge>
    return isMultisigOpen(op.status) ? <Badge variant="warn">Not yet</Badge> : <Badge variant="idle">Not signed</Badge>
}

export function MultisigTable({
    rows,
    side,
    hex,
    calls,
    accounts,
    chain,
}: {
    rows: MultisigOpRow[]
    side: MultisigSide
    hex: string
    calls: Record<string, MultisigCall>
    accounts: Record<string, AccountRef>
    chain: ChainProps
}) {
    const columns = useMemo(() => {
        const account = (acc: AccountRef) => (acc.id === hex ? SELF : <AccountLink addr={ss58Encode(acc.id, chain.ss58)} acc={acc} />)
        const signatory = side === 'signatory'
        return col.columns([
            col.display({id: 'when', header: 'When', cell: ({row}) => <ExtrinsicLink id={row.original.timeline[0].extrinsic!} />}),
            ...(signatory ? [col.display({id: 'multisig', header: 'Multisig address', meta: {className: 'w-1/2'}, cell: ({row}) => account(row.original.multisig)})] : []),
            col.display({
                id: 'call',
                header: 'Call',
                cell: ({row}) => (
                    <Link href={`/multisig/${encodeURIComponent(row.original.id)}`} className="group flex flex-col">
                        {row.original.call ? (
                            <>
                                <span className="font-mono text-[13px] text-primary group-hover:underline">{`${row.original.call.pallet}.${row.original.call.method}`}</span>
                                <span className="font-mono text-xs text-muted-foreground">{shortHash(row.original.callHash)}</span>
                            </>
                        ) : (
                            <span className="font-mono text-xs text-primary group-hover:underline">{shortHash(row.original.callHash)}</span>
                        )}
                    </Link>
                ),
            }),
            col.display({
                id: 'approving',
                header: 'Approving',
                meta: {cellClassName: 'font-mono'},
                cell: ({row}) => `${fmtInt(row.original.approvals.length)} / ${fmtInt(row.original.threshold)}`,
            }),
            ...(signatory ? [col.display({id: 'signed', header: 'Signed', cell: ({row}) => <Signed op={row.original} hex={hex} />})] : []),
            col.display({id: 'signatories', header: 'Signatories', meta: {cellClassName: 'font-mono'}, cell: ({row}) => fmtInt(row.original.signatories.length)}),
            col.display({id: 'opened', header: 'Opened by', meta: {className: signatory ? 'w-1/2' : 'w-full'}, cell: ({row}) => account(row.original.depositor)}),
            col.display({id: 'status', header: 'Status', meta: {align: 'right'}, cell: ({row}) => <MultisigStatusBadge state={multisigStateOf(row.original)} />}),
            expander(col),
        ])
    }, [side, hex, chain])
    return (
        <DataTable
            columns={columns}
            rows={rows}
            getRowId={o => o.id}
            canExpand={() => true}
            expand={o => <MultisigDetail op={o} hex={hex} call={o.call ? calls[o.call.id] : null} accounts={accounts} chain={chain} />}
        />
    )
}
