'use client'

import {useMemo} from 'react'
import Approx from '@/components/Approx'
import {columnsFor, DataTable} from '@/components/DataTable'
import HelpTip from '@/components/HelpTip'
import Swatch from '@/components/Swatch'
import {Tip} from '@/components/Tip'
import {Card} from '@/components/ui/card'
import {KPI_TONE, type ChartIndicatorRow, type IndicatorCell, type StockIndicatorRow, type StockIndicatorsData} from '@/lib/charts'
import {approxParts, fmtBalance, signOf} from '@/lib/format'

const col = columnsFor<ChartIndicatorRow>()
const stockCol = columnsFor<StockIndicatorRow>()

function FigureCell({cell, decimals, symbol, move = false}: {cell: IndicatorCell; decimals: number; symbol: string; move?: boolean}) {
    const {exact} = approxParts(cell.planck, decimals, symbol, move)
    const value = <Approx planck={cell.planck} decimals={decimals} symbol={symbol} move={move} />
    const n = BigInt(cell.planck)
    const full = move ? `${signOf(n)}${fmtBalance(n < 0n ? -n : n, decimals, symbol)}` : fmtBalance(cell.planck, decimals, symbol)
    return (
        <div>
            <div className="font-semibold text-foreground">
                {exact ? (
                    value
                ) : (
                    <Tip text={full}>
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

export function StockKeyIndicators({data, decimals, symbol}: {data: StockIndicatorsData; decimals: number; symbol: string}) {
    const pad = 'px-3 max-lg:px-2.5'
    const firstPad = 'px-3 first:pl-5 max-lg:px-2.5 max-lg:first:pl-4'
    const lastPad = 'px-3 last:pr-5 max-lg:px-2.5 max-lg:last:pr-4'
    const columns = useMemo(
        () =>
            stockCol.columns([
                stockCol.display({
                    id: 'component',
                    header: data.firstHeader,
                    meta: {className: firstPad, cellClassName: 'whitespace-nowrap'},
                    cell: ({row}) => {
                        const r = row.original
                        return (
                            <span className={r.isTotal ? 'inline-flex items-center gap-2 font-semibold text-foreground' : 'inline-flex items-center gap-2 font-medium text-foreground'}>
                                {r.dashed ? (
                                    <span aria-hidden="true" className="inline-block w-3.5 shrink-0 border-t-2 border-dashed border-foreground" />
                                ) : r.color ? (
                                    <Swatch color={r.color} />
                                ) : null}
                                {r.label}
                                {r.tip && <HelpTip text={r.tip} />}
                            </span>
                        )
                    },
                }),
                stockCol.display({
                    id: 'yesterday',
                    header: () => (
                        <Tip text={`Closing value on ${data.endDay} (UTC). Percentage change compared to the previous day.`}>
                            <span>Yesterday/Change</span>
                        </Tip>
                    ),
                    meta: {align: 'right', className: pad},
                    cell: ({row}) => <FigureCell cell={row.original.yesterday} decimals={decimals} symbol={symbol} />,
                }),
                stockCol.display({
                    id: 'meta',
                    header: data.metaHeader,
                    meta: {align: 'right', className: pad},
                    cell: ({row}) => <span className={row.original.isTotal ? 'font-medium text-foreground' : 'text-muted-foreground'}>{row.original.meta}</span>,
                }),
                ...(
                    [
                        ['d30', '30d', data.baseDays.d30],
                        ['d90', '90d', data.baseDays.d90],
                        ['d365', '365d', data.baseDays.d365],
                    ] as const
                ).map(([key, label, baseDay], i) =>
                    stockCol.display({
                        id: key,
                        header: () => (
                            <Tip text={`Change from ${baseDay} to ${data.endDay} (UTC).`}>
                                <span>{label}</span>
                            </Tip>
                        ),
                        meta: {align: 'right', className: i === 2 ? lastPad : pad},
                        cell: ({row}) => {
                            const cell = row.original[key]
                            return cell ? <FigureCell cell={cell} decimals={decimals} symbol={symbol} move /> : <span className="text-dim">—</span>
                        },
                    })
                ),
            ]),
        [data.baseDays.d30, data.baseDays.d90, data.baseDays.d365, data.endDay, data.firstHeader, data.metaHeader, decimals, firstPad, lastPad, pad, symbol]
    )

    return (
        <Card data-slot="key-indicators" size="flush" className="mt-3">
            <div className="border-b px-5 py-3 text-sm font-medium text-foreground max-lg:px-4">Key Indicators</div>
            <DataTable columns={columns} rows={data.rows} getRowId={r => r.key} />
        </Card>
    )
}
