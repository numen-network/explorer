'use client'

import {useMemo} from 'react'
import Approx from '@/components/Approx'
import {columnsFor, DataTable} from '@/components/DataTable'
import HelpTip from '@/components/HelpTip'
import {Tip} from '@/components/Tip'
import {Card} from '@/components/ui/card'
import {KPI_TONE, type ChartIndicatorRow, type IndicatorCell} from '@/lib/charts'
import {approxParts, fmtBalance} from '@/lib/format'

const col = columnsFor<ChartIndicatorRow>()

function FigureCell({cell, decimals, symbol}: {cell: IndicatorCell; decimals: number; symbol: string}) {
    const {exact} = approxParts(cell.planck, decimals, symbol)
    const value = <Approx planck={cell.planck} decimals={decimals} symbol={symbol} />
    return (
        <div>
            <div className="font-semibold text-foreground">
                {exact ? (
                    value
                ) : (
                    <Tip text={fmtBalance(cell.planck, decimals, symbol)}>
                        <span>{value}</span>
                    </Tip>
                )}
            </div>
            <div className={`text-xs ${KPI_TONE[cell.tone]}`}>{cell.change}</div>
        </div>
    )
}

export default function KeyIndicators({
    totalLabel,
    totalTip,
    parts,
    rows,
    decimals,
    symbol,
}: {
    totalLabel: string
    totalTip?: string
    parts: {key: string; label: string}[]
    rows: ChartIndicatorRow[]
    decimals: number
    symbol: string
}) {
    const dense = parts.length > 2
    const pad = dense ? 'px-3 max-lg:px-2.5' : 'max-lg:px-2.5'
    const firstPad = dense ? 'px-3 first:pl-5 max-lg:px-2.5 max-lg:first:pl-4' : 'max-lg:px-2.5 max-lg:first:pl-4'
    const lastPad = dense ? 'px-3 last:pr-5 max-lg:px-2.5 max-lg:last:pr-4' : 'max-lg:px-2.5 max-lg:last:pr-4'
    const columns = useMemo(
        () =>
            col.columns([
                col.display({
                    id: 'time',
                    header: 'Time',
                    meta: {className: firstPad, cellClassName: 'font-medium text-foreground'},
                    cell: ({row}) => (
                        <Tip text={row.original.tip}>
                            <span>{row.original.label}</span>
                        </Tip>
                    ),
                }),
                col.display({
                    id: 'total',
                    header: () => (
                        <>
                            {totalLabel}/Change
                            {totalTip && <HelpTip text={totalTip} />}
                        </>
                    ),
                    meta: {align: 'right', className: pad},
                    cell: ({row}) => <FigureCell cell={row.original.total} decimals={decimals} symbol={symbol} />,
                }),
                ...parts.flatMap((part, i) => {
                    const last = i === parts.length - 1
                    return [
                        col.display({
                            id: part.key,
                            header: `${part.label}/Change`,
                            meta: {align: 'right', className: pad},
                            cell: ({row}) => <FigureCell cell={row.original.parts[i]} decimals={decimals} symbol={symbol} />,
                        }),
                        col.display({
                            id: `${part.key}-share`,
                            header: 'Percentage',
                            meta: {className: last ? lastPad : pad, cellClassName: 'text-muted-foreground'},
                            cell: ({row}) => row.original.parts[i].share,
                        }),
                    ]
                }),
            ]),
        [decimals, firstPad, lastPad, pad, parts, symbol, totalLabel, totalTip]
    )

    return (
        <Card data-slot="key-indicators" size="flush" className="mt-3">
            <div className="border-b px-5 py-3 text-sm font-medium text-foreground max-lg:px-4">Key Indicators</div>
            <DataTable columns={columns} rows={rows} getRowId={r => r.label} />
        </Card>
    )
}
