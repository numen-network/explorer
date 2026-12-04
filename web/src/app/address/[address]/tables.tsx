'use client'

import {useMemo} from 'react'
import {columnsFor, DataTable} from '@/components/DataTable'
import {BlockLink, EvmAddrLink, EvmTxLink} from '@/components/links'
import {TimeCell, TimeModeButton} from '@/components/TimeCell'
import {Tip} from '@/components/Tip'
import {Badge} from '@/components/ui/badge'
import type {ChainProps} from '@/lib/chain'
import {evmFailure, evmTxTypeLabel} from '@/lib/evm'
import type {EvmTxMethod} from '@/lib/evmCallData'
import {fmtBalance} from '@/lib/format'
import type {EvmTxRow} from '@/lib/gql'
import {NONE, SELF} from '@/components/Detail'

const xcol = columnsFor<EvmTxRow>()

export function MethodCell({method, symbol}: {method: EvmTxMethod | undefined; symbol: string}) {
    if (!method || method.kind === 'none') return NONE
    switch (method.kind) {
        case 'call': {
            const tip = method.signature ? (method.source === '4byte' ? `${method.signature} · 4byte` : method.signature) : method.label
            return (
                <Tip text={tip}>
                    <Badge variant="primary" className="inline-block max-w-[140px] truncate align-middle font-mono">
                        {method.label}
                    </Badge>
                </Tip>
            )
        }
        case 'transfer':
            return (
                <Tip text={`Transfer ${symbol}`}>
                    <Badge variant="idle">{method.label}</Badge>
                </Tip>
            )
        case 'create':
            return <Badge variant="idle">{method.label}</Badge>
        case 'unknown':
            return (
                <Tip text={method.label}>
                    <Badge variant="idle" className="font-mono">
                        {method.label}
                    </Badge>
                </Tip>
            )
    }
}

export function EvmTxsTable({rows, addr, chain, methods = {}}: {rows: EvmTxRow[]; addr: string; chain: ChainProps; methods?: Record<string, EvmTxMethod>}) {
    const columns = useMemo(() => {
        const side = (a: string) => (a === addr ? SELF : <EvmAddrLink addr={a} />)
        return xcol.columns([
            xcol.display({id: 'hash', header: 'Hash', meta: {className: 'w-full'}, cell: ({row}) => <EvmTxLink hash={row.original.id} />}),
            xcol.display({id: 'block', header: 'Block', cell: ({row}) => <BlockLink height={row.original.block.height} />}),
            xcol.display({id: 'time', header: () => <TimeModeButton />, meta: {cellClassName: 'text-muted-foreground'}, cell: ({row}) => <TimeCell iso={row.original.timestamp} />}),
            xcol.display({id: 'method', header: 'Method', cell: ({row}) => <MethodCell method={methods[row.original.id]} symbol={chain.symbol} />}),
            xcol.display({id: 'from', header: 'From', cell: ({row}) => side(row.original.from)}),
            xcol.display({
                id: 'to',
                header: 'To',
                cell: ({row}) =>
                    row.original.to ? (
                        side(row.original.to)
                    ) : row.original.contractAddress ? (
                        <span className="text-xs">
                            create → {side(row.original.contractAddress)}
                        </span>
                    ) : (
                        <span className="text-xs">create</span>
                    ),
            }),
            xcol.display({id: 'type', header: 'Type', meta: {cellClassName: 'text-xs'}, cell: ({row}) => evmTxTypeLabel(row.original.txType)}),
            xcol.display({id: 'value', header: 'Value', meta: {align: 'right', cellClassName: 'font-mono'}, cell: ({row}) => fmtBalance(row.original.value, chain.decimals)}),
            xcol.display({
                id: 'result',
                header: 'Result',
                meta: {align: 'right'},
                cell: ({row}) => <Badge variant={row.original.success ? 'pos' : 'neg'}>{row.original.success ? 'OK' : evmFailure(row.original)}</Badge>,
            }),
        ])
    }, [addr, chain, methods])
    return <DataTable columns={columns} rows={rows} empty="No transactions." getRowId={tx => tx.id} />
}
