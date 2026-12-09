'use client'

import Link from '@/components/Link'
import {useMemo} from 'react'
import {columnsFor, DataTable} from '@/components/DataTable'
import {NONE, SELF} from '@/components/Detail'
import {emptyText} from '@/components/EmptyList'
import HashText from '@/components/HashText'
import {BlockLink, EvmAddrLink} from '@/components/links'
import {PoisoningMark, poisoningRow, TransferTxLink} from '@/components/Poisoning'
import {TimeCell, TimeModeButton} from '@/components/TimeCell'
import TokenIcon from '@/components/TokenIcon'
import {fmtBalance} from '@/lib/format'
import type {TokenTransferRow} from '@/lib/gql'

const col = columnsFor<TokenTransferRow>()

export type TokenTransfersView = 'account' | 'block' | 'token' | 'list'

const VIEW: Record<TokenTransfersView, string[]> = {
    account: ['tx', 'time', 'from', 'to', 'token', 'amount'],
    block: ['tx', 'from', 'to', 'token', 'amount'],
    token: ['tx', 'block', 'time', 'from', 'to', 'amount'],
    list: ['tx', 'block', 'time', 'from', 'to', 'amount', 'token'],
}

export function TokenTransfersTable({rows, evm, view = 'account', symbol, filtered}: {rows: TokenTransferRow[]; evm?: string; view?: TokenTransfersView; symbol?: string; filtered?: boolean}) {
    const columns = useMemo(() => {
        const side = (a: string) => (evm && a === evm ? SELF : <EvmAddrLink addr={a} />)
        const all = {
            tx: col.display({
                id: 'tx',
                header: 'Transaction',
                cell: ({row}) => {
                    const t = row.original
                    return view !== 'account' && !t.transaction && !t.extrinsic ? <PoisoningMark t={t}>{NONE}</PoisoningMark> : <TransferTxLink t={t} />
                },
            }),
            block: col.display({id: 'block', header: 'Block', cell: ({row}) => <BlockLink height={row.original.block.height} />}),
            time: col.display({id: 'time', header: () => <TimeModeButton />, meta: {cellClassName: 'text-muted-foreground'}, cell: ({row}) => <TimeCell iso={row.original.timestamp} />}),
            from: col.display({id: 'from', header: 'From', meta: view === 'list' ? undefined : {className: 'w-1/2'}, cell: ({row}) => side(row.original.from)}),
            to: col.display({id: 'to', header: 'To', meta: view === 'list' ? undefined : {className: 'w-1/2'}, cell: ({row}) => side(row.original.to)}),
            token: col.display({
                id: 'token',
                header: 'Token',
                cell: ({row}) => (
                    <Link href={`/token/${row.original.token.id}`} className="text-primary hover:underline">
                        <TokenIcon addr={row.original.token.id} />
                        {row.original.token.symbol ?? <HashText hash={row.original.token.id} />}
                    </Link>
                ),
            }),
            amount: col.display({
                id: 'amount',
                header: view === 'token' && symbol ? `Amount (${symbol})` : 'Amount',
                meta: {align: 'right', cellClassName: 'font-mono'},
                cell: ({row}) => <span>{fmtBalance(row.original.amount, row.original.token.decimals ?? 0)}</span>,
            }),
        }
        return col.columns(VIEW[view].map(k => all[k as keyof typeof all]))
    }, [evm, view, symbol])
    return <DataTable empty={emptyText('transfers', filtered)} emptyClassName="py-5" columns={columns} rows={rows} getRowId={t => t.id} rowClassName={poisoningRow} />
}
