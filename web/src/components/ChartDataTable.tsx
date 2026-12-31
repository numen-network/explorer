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
    partsShare = true,
    partsUnit,
    ratioCols,
    rangeCols,
    overlayHeader,
    bondedShare = false,
}: {
    rows: ChartTableRow[]
    valueHeader: string
    valueTip?: string
    parts?: {key: string; label: string; tip?: string}[]
    partsShare?: boolean
    partsUnit?: string
    ratioCols?: [string, string]
    rangeCols?: [string, string]
    overlayHeader?: string
    bondedShare?: boolean
}) {
    const wide = Boolean(parts || ratioCols || rangeCols || overlayHeader)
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
                                {partsShare ? `${part.label} (%)` : partsUnit ? `${part.label} (${partsUnit})` : part.label}
                                {part.tip && <HelpTip text={part.tip} />}
                            </>
                        ),
                        meta: {align: 'right', className: pad},
                        cell: ({row}) => {
                            const item = row.original.parts?.[i]
                            if (!item) return '—'
                            if (!partsShare) return item.value
                            return (
                                <>
                                    {item.value} <span className="text-muted-foreground">({item.share})</span>
                                </>
                            )
                        },
                    })
                ),
                ...(ratioCols ?? []).map((header, i) =>
                    col.display({
                        id: `ratio-${i}`,
                        header,
                        meta: {align: 'right', className: pad},
                        cell: ({row}) => row.original.ratioParts?.[i]?.value ?? '—',
                    })
                ),
                ...(rangeCols ?? []).map((header, i) =>
                    col.display({
                        id: `range-${i}`,
                        header,
                        meta: {align: 'right', className: pad, cellClassName: 'text-muted-foreground'},
                        cell: ({row}) => row.original.range?.[i]?.value ?? '—',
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
                    header: bondedShare ? 'Bonded share' : 'Change',
                    meta: {align: 'right', className: lastPad},
                    cell: ({row}) => row.original.bondedShare ?? <span className={KPI_TONE[row.original.tone]}>{row.original.change}</span>,
                }),
            ]),
        [bondedShare, firstPad, lastPad, overlayHeader, pad, parts, partsShare, partsUnit, rangeCols, ratioCols, valueHeader, valueTip]
    )
    return <DataTable columns={columns} rows={rows} empty="No Data" getRowId={r => r.date} />
}
