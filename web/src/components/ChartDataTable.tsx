'use client'

import {useMemo} from 'react'
import {columnsFor, DataTable} from '@/components/DataTable'
import type {ChartTableRow, KpiTone} from '@/lib/charts'

const TONE: Record<KpiTone, string> = {pos: 'text-good', neg: 'text-destructive', idle: 'text-dim'}

const col = columnsFor<ChartTableRow>()

export default function ChartDataTable({rows, valueHeader}: {rows: ChartTableRow[]; valueHeader: string}) {
    const columns = useMemo(
        () =>
            col.columns([
                col.display({
                    id: 'date',
                    header: 'Date (UTC)',
                    meta: {className: 'max-sm:px-2.5 max-sm:first:pl-4'},
                    cell: ({row}) => row.original.date,
                }),
                col.display({
                    id: 'value',
                    header: valueHeader,
                    meta: {align: 'right', className: 'max-sm:px-2.5'},
                    cell: ({row}) => row.original.value,
                }),
                col.display({
                    id: 'change',
                    header: 'Change',
                    meta: {align: 'right', className: 'max-sm:px-2.5 max-sm:last:pr-4'},
                    cell: ({row}) => <span className={TONE[row.original.tone]}>{row.original.change}</span>,
                }),
            ]),
        [valueHeader]
    )
    return <DataTable columns={columns} rows={rows} empty="No Data" getRowId={r => r.date} />
}
