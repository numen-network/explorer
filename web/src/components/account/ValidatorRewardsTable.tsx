'use client'

import {useMemo} from 'react'
import {columnsFor, DataTable} from '@/components/DataTable'
import {BlockLink, EventLink} from '@/components/links'
import {TimeCell, TimeModeButton} from '@/components/TimeCell'
import type {ChainProps} from '@/lib/chain'
import {fmtBalance, fmtInt} from '@/lib/format'
import type {ValidatorPayoutRow} from '@/lib/gql'

const col = columnsFor<ValidatorPayoutRow>()
const num = {align: 'right', cellClassName: 'font-mono'} as const

/** The session earns the reward. The following block records the payment. */
export default function ValidatorRewardsTable({rows, chain}: {rows: ValidatorPayoutRow[]; chain: ChainProps}) {
    const columns = useMemo(
        () =>
            col.columns([
                col.display({id: 'session', header: 'Session', meta: {className: 'w-full min-w-24'}, cell: ({row}) => `#${fmtInt(row.original.session.index)}`}),
                col.display({id: 'amount', header: 'Reward', meta: num, cell: ({row}) => fmtBalance(row.original.amount, chain.decimals, chain.symbol)}),
                col.display({id: 'block', header: 'Paid in block', meta: num, cell: ({row}) => <BlockLink height={row.original.event.block.height} />}),
                col.display({id: 'event', header: 'Event', meta: num, cell: ({row}) => <EventLink height={row.original.event.block.height} index={row.original.event.indexInBlock} />}),
                col.display({id: 'date', header: () => <TimeModeButton />, meta: num, cell: ({row}) => <TimeCell iso={row.original.event.block.timestamp} />}),
            ]),
        [chain]
    )
    return <DataTable columns={columns} rows={rows} getRowId={r => r.id} className="max-md:[&_td]:px-2 max-md:[&_th]:px-2 max-md:[&_td]:text-[13px]" />
}
