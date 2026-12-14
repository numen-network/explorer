'use client'

import {useMemo, type ReactNode} from 'react'
import {cn} from 'cn'
import AccountLink from '@/components/AccountLink'
import {CallPill} from '@/components/calls'
import {columnsFor, DataTable} from '@/components/DataTable'
import {NONE} from '@/components/Detail'
import HelpTip from '@/components/HelpTip'
import {BlockLink, ExtrinsicLink} from '@/components/links'
import {TimeCell, TimeModeButton} from '@/components/TimeCell'
import {Card} from '@/components/ui/card'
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
    extrinsic: ['from', 'to', 'call', 'amount'],
}

const TOTAL_TIP = 'Sum of native transfers in this extrinsic'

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
            call: col.display({id: 'call', header: 'Call', meta: view === 'extrinsic' ? undefined : {align: 'right'}, cell: ({row}) => <CallPill call={row.original.call} />}),
        }
        return col.columns(VIEW[view].map(k => all[k as keyof typeof all]))
    }, [chain, view])
    return <DataTable columns={columns} rows={rows} empty="No transfers yet." getRowId={t => t.id} />
}

export function ExtrinsicTransfers({rows, chain, totalVolume, heading}: {rows: TransferRow[]; chain: ChainProps; totalVolume: string; heading?: ReactNode}) {
    return (
        <>
            <div className={cn('flex flex-wrap items-baseline gap-y-1 md:pr-[21px]', heading ? 'mb-2 justify-between gap-x-4' : 'mb-3 justify-end gap-x-2')}>
                {heading}
                <span className={cn('ml-auto min-w-0 text-right text-muted-foreground wrap-anywhere', heading ? 'text-xs' : 'text-sm')}>
                    Total
                    <HelpTip text={TOTAL_TIP} />{' '}
                    <span className={cn('font-mono font-medium text-foreground', heading ? 'ml-1' : 'ml-1.5')}>{fmtBalance(totalVolume, chain.decimals, chain.symbol)}</span>
                </span>
            </div>
            <Card size="flush">
                <TransfersTable rows={rows} chain={chain} view="extrinsic" />
            </Card>
        </>
    )
}
