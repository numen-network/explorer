'use client'

import {useMemo} from 'react'
import {columnsFor, DataTable} from '@/components/DataTable'
import HelpTip from '@/components/HelpTip'
import {KPI_TONE, type ChartTableRow} from '@/lib/charts'

const col = columnsFor<ChartTableRow>()

export default function ChartDataTable({
    rows,
    valueHeader,
    valueTip,
    parts,
    overlayHeader,
}: {
    rows: ChartTableRow[]
    valueHeader: string
    valueTip?: string
    parts?: {key: string; label: string; tip?: string}[]
    overlayHeader?: string
}) {
    const wide = Boolean(parts || overlayHeader)
    const pad = wide ? 'max-lg:px-2.5' : 'max-sm:px-2.5'
    const firstPad = wide ? 'max-lg:px-2.5 max-lg:first:pl-4' : 'max-sm:px-2.5 max-sm:first:pl-4'
    const lastPad = wide ? 'max-lg:px-2.5 max-lg:last:pr-4' : 'max-sm:px-2.5 max-sm:last:pr-4'

    const columns = useMemo(
        () =>
            col.columns([
                col.display({
                    id: 'date',
                    header: 'Date (UTC)',
                    meta: {className: firstPad, cellClassName: 'whitespace-nowrap'},
                    cell: ({row}) => row.original.date,
                }),
                col.display({
                    id: 'value',
                    header: () => (
                        <>
                            {valueHeader}
                            {valueTip && <HelpTip text={valueTip} />}
                        </>
                    ),
                    meta: {align: 'right', className: pad},
                    cell: ({row}) => row.original.value,
                }),
                ...(parts ?? []).map((part, i) =>
                    col.display({
                        id: part.key,
                        header: () => (
                            <>
                                {part.label} (%)
                                {part.tip && <HelpTip text={part.tip} />}
                            </>
                        ),
                        meta: {align: 'right', className: pad},
                        cell: ({row}) => {
                            const item = row.original.parts?.[i]
                            if (!item) return '—'
                            return (
                                <>
                                    {item.value} <span className="text-muted-foreground">({item.share})</span>
                                </>
                            )
                        },
                    })
                ),
                ...(overlayHeader
                    ? [
                          col.display({
                              id: 'overlay',
                              header: overlayHeader,
                              meta: {align: 'right', className: pad},
                              cell: ({row}) => row.original.overlay?.value ?? '—',
                          }),
                      ]
                    : []),
                col.display({
                    id: 'change',
                    header: 'Change',
                    meta: {align: 'right', className: lastPad},
                    cell: ({row}) => <span className={KPI_TONE[row.original.tone]}>{row.original.change}</span>,
                }),
            ]),
        [firstPad, lastPad, overlayHeader, pad, parts, valueHeader, valueTip]
    )
    return <DataTable columns={columns} rows={rows} empty="No Data" getRowId={r => r.date} />
}
