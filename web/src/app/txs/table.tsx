'use client'

import {useMemo} from 'react'
import {columnsFor, DataTable} from '@/components/DataTable'
import {NONE} from '@/components/Detail'
import {emptyText} from '@/components/EmptyList'
import HelpTip from '@/components/HelpTip'
import {BlockLink, EvmAddrLink, EvmTxLink} from '@/components/links'
import {MethodCell} from '@/components/MethodCell'
import {TimeCell, TimeModeButton} from '@/components/TimeCell'
import {Tip} from '@/components/Tip'
import {Badge} from '@/components/ui/badge'
import type {ChainProps} from '@/lib/chain'
import {evmFailure} from '@/lib/evm'
import type {EvmTxMethod} from '@/lib/evmCallData'
import {fmtBalance} from '@/lib/format'
import type {EvmTxListRow} from '@/lib/gql'

const TX_TYPE_TIP = 'If the transaction is a contract call, the detailed method will be displayed'

export interface EvmTxTableRow extends EvmTxListRow {
    method: EvmTxMethod | undefined
    fee: string | null
    errorDetail: string | null
}

const col = columnsFor<EvmTxTableRow>()

function TxResultBadge({row}: {row: EvmTxTableRow}) {
    if (row.success) return <Badge variant="pos">Success</Badge>
    const label = evmFailure(row)
    const badge = <Badge variant="neg">{label}</Badge>
    return row.errorDetail && row.errorDetail !== label ? (
        <Tip text={row.errorDetail}>
            <span>{badge}</span>
        </Tip>
    ) : (
        badge
    )
}

export function EvmTxsListTable({rows, chain}: {rows: EvmTxTableRow[]; chain: ChainProps}) {
    const columns = useMemo(
        () =>
            col.columns([
                col.display({
                    id: 'hash',
                    header: 'Txn Hash',
                    meta: {className: 'px-2'},
                    cell: ({row}) => <EvmTxLink hash={row.original.id} />,
                }),
                col.display({
                    id: 'block',
                    header: 'Block',
                    meta: {className: 'px-2'},
                    cell: ({row}) => <BlockLink height={row.original.block.height} />,
                }),
                col.display({
                    id: 'time',
                    header: () => <TimeModeButton />,
                    meta: {className: 'px-2', cellClassName: 'text-muted-foreground'},
                    cell: ({row}) => <TimeCell iso={row.original.timestamp} />,
                }),
                col.display({
                    id: 'type',
                    header: () => (
                        <>
                            Transaction Type
                            <HelpTip text={TX_TYPE_TIP} />
                        </>
                    ),
                    meta: {className: 'px-2'},
                    cell: ({row}) => <MethodCell method={row.original.method} symbol={chain.symbol} />,
                }),
                col.display({
                    id: 'from',
                    header: 'From',
                    meta: {className: 'px-2'},
                    cell: ({row}) => <EvmAddrLink addr={row.original.from} />,
                }),
                col.display({
                    id: 'to',
                    header: 'To',
                    meta: {className: 'px-2'},
                    cell: ({row}) =>
                        row.original.to ? (
                            <EvmAddrLink addr={row.original.to} />
                        ) : row.original.contractAddress ? (
                            <span className="text-xs">
                                create → <EvmAddrLink addr={row.original.contractAddress} />
                            </span>
                        ) : (
                            <span className="text-xs text-muted-foreground">create</span>
                        ),
                }),
                col.display({
                    id: 'value',
                    header: `Value (${chain.symbol})`,
                    meta: {align: 'right', className: 'px-2', cellClassName: 'font-mono'},
                    cell: ({row}) => fmtBalance(row.original.value, chain.decimals),
                }),
                col.display({
                    id: 'fee',
                    header: `Fee (${chain.symbol})`,
                    meta: {align: 'right', className: 'px-2', cellClassName: 'font-mono'},
                    cell: ({row}) => (row.original.fee != null ? fmtBalance(row.original.fee, chain.decimals) : NONE),
                }),
                col.display({
                    id: 'result',
                    header: 'Result',
                    meta: {align: 'right', className: 'px-2'},
                    cell: ({row}) => <TxResultBadge row={row.original} />,
                }),
            ]),
        [chain]
    )

    return <DataTable columns={columns} rows={rows} empty={emptyText('EVM transactions')} getRowId={tx => tx.id} />
}
