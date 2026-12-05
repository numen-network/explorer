'use client'

import {useMemo} from 'react'
import {columnsFor, DataTable} from '@/components/DataTable'
import {SELF} from '@/components/Detail'
import {EvmAddrLink} from '@/components/links'
import ShareBar from '@/components/ShareBar'
import {fmtInt} from '@/lib/format'
import type {ContractDayCallerRow} from '@/lib/gql'

const col = columnsFor<ContractDayCallerRow>()

export default function ContractCallersTable({
    rows,
    addr,
    dayTotal,
}: {
    rows: ContractDayCallerRow[]
    addr: string
    dayTotal: number
}) {
    const columns = useMemo(() => {
        const whole = dayTotal > 0 ? String(dayTotal) : null
        return col.columns([
            col.display({
                id: 'caller',
                header: 'Calling Accounts',
                meta: {className: 'w-full'},
                cell: ({row}) => (row.original.caller === addr ? SELF : <EvmAddrLink addr={row.original.caller} />),
            }),
            col.display({
                id: 'calls',
                header: 'Calls',
                meta: {className: 'text-right', cellClassName: 'text-right font-mono tabular-nums'},
                cell: ({row}) => fmtInt(row.original.calls),
            }),
            col.display({
                id: 'percentage',
                header: 'Percentage',
                meta: {className: 'text-right', cellClassName: 'text-right'},
                cell: ({row}) => <ShareBar part={String(row.original.calls)} whole={whole} />,
            }),
        ])
    }, [addr, dayTotal])

    return <DataTable rows={rows} columns={columns} empty="No Data" />
}
