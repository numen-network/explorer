'use client'

import {useMemo} from 'react'
import AccountLink from '@/components/AccountLink'
import {CallPill} from '@/components/calls'
import {columnsFor, DataTable} from '@/components/DataTable'
import {NONE} from '@/components/Detail'
import {BlockLink, ExtrinsicLink} from '@/components/links'
import {TimeCell, TimeModeButton} from '@/components/TimeCell'
import type {ChainProps} from '@/lib/chain'
import {fmtBalance} from '@/lib/format'
import type {TransferRow} from '@/lib/gql'
import {ss58Encode} from '@/lib/ss58'

const col = columnsFor<TransferRow>()

export type TransfersView = 'list' | 'block' | 'extrinsic'

// a detail page leaves out what its heading already names
const VIEW: Record<TransfersView, string[]> = {
    list: ['extrinsic', 'block', 'time', 'from', 'to', 'amount', 'call'],
    block: ['extrinsic', 'from', 'to', 'amount', 'call'],
    extrinsic: ['from', 'to', 'amount', 'call'],
}

export function TransfersTable({rows, chain, view = 'list'}: {rows: TransferRow[]; chain: ChainProps; view?: TransfersView}) {
    const columns = useMemo(() => {
        const all = {
            extrinsic: col.display({
                id: 'extrinsic',
                header: 'Extrinsic',
                cell: ({row}) => (row.original.extrinsic ? <ExtrinsicLink id={row.original.extrinsic.id} /> : NONE),
            }),
            block: col.display({id: 'block', header: 'Block', cell: ({row}) => <BlockLink height={row.original.block.height} />}),
            time: col.display({id: 'time', header: () => <TimeModeButton />, meta: {cellClassName: 'text-muted-foreground'}, cell: ({row}) => <TimeCell iso={row.original.timestamp} />}),
            from: col.display({id: 'from', header: 'From', cell: ({row}) => <AccountLink addr={ss58Encode(row.original.from.id, chain.ss58)} acc={row.original.from} />}),
            to: col.display({id: 'to', header: 'To', meta: {className: 'w-full'}, cell: ({row}) => <AccountLink addr={ss58Encode(row.original.to.id, chain.ss58)} acc={row.original.to} />}),
            amount: col.display({id: 'amount', header: 'Amount', meta: {align: 'right', cellClassName: 'font-mono'}, cell: ({row}) => fmtBalance(row.original.amount, chain.decimals, chain.symbol)}),
            call: col.display({id: 'call', header: 'Call', meta: {align: 'right'}, cell: ({row}) => <CallPill call={row.original.call} />}),
        }
        return col.columns(VIEW[view].map(k => all[k as keyof typeof all]))
    }, [chain, view])
    return <DataTable columns={columns} rows={rows} empty="No transfers yet." getRowId={t => t.id} />
}
