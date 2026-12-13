'use client'
import logo from '@/app/icon.svg'
import {Delta, VoteMove, VoteWeight} from '@/components/actionParts'
import Approx from '@/components/Approx'
import {useChartTip} from '@/components/ChartTip'
import {shortAddr} from '@/components/AddressText'
import {NONE} from '@/components/Detail'
import Identicon from '@/components/Identicon'
import IdentityName from '@/components/IdentityName'
import Swatch from '@/components/Swatch'
import {Badge} from '@/components/ui/badge'
import {Card, CardAction, CardContent, CardHeader, CardTitle} from '@/components/ui/card'
import {Label} from '@/components/ui/label'
import {Switch} from '@/components/ui/switch'
import {cn} from 'cn'
import {governanceFiltersUrl} from '@/lib/actionFilters'
import {ACCENT, ACCENT_SOFT, EDGE, GRAY, GREEN, RED, SUPPORT, tint} from '@/lib/chartColors'
import type {CurveVoter} from '@/lib/curveVoters'
import {curveAt, curveSamples, type Curve} from '@/lib/curves'
import type {GovernanceStatsView, ReferendumStatPoint} from '@/lib/governanceStats'
import type {IdentityRef} from '@/lib/identity'
import {fmtApprox, fmtInt, fmtPct, fmtSpan, fmtTick, pctToNum, planckToNum, trackLabel, type Share} from '@/lib/format'
import {fmtUtcDay, formatSupplyTick, supplyAxisTicks, type SupplyProjectionData} from '@/lib/supplyProjection'
import type {GridCell, GridVote} from '@/lib/voteGrid'
import * as echarts from 'echarts'
import {toSvg} from 'jdenticon'
import Link from '@/components/Link'
import {useRouter} from 'next/navigation'
import {useEffect, useId, useRef, useState, type CSSProperties, type ReactNode} from 'react'
import {create} from 'zustand'
import {persist} from 'zustand/middleware'

const SUB = '#7c828e'
const GREEN_FILL = 'rgba(76,175,80,.11)'
const SUB_FILL = 'rgba(124,130,142,.08)'
const LABEL_FONT = '11px sans-serif'

function useChart(option: echarts.EChartsOption, onClick?: (dataIndex: number) => void, watermark = false) {
    const ref = useRef<HTMLDivElement>(null)
    const chart = useRef<echarts.ECharts>(null)
    const click = useRef(onClick)
    const mark = useRef(watermark)
    useEffect(() => {
        click.current = onClick
        mark.current = watermark
    })
    useEffect(() => {
        const el = ref.current!
        chart.current = echarts.init(el)
        chart.current.on('click', p => click.current?.(p.dataIndex))
        const ro = new ResizeObserver(() => {
            if (!chart.current) return
            chart.current.resize()
            if (mark.current) placeWatermark(chart.current)
        })
        ro.observe(el)
        return () => {
            ro.disconnect()
            chart.current?.dispose()
            chart.current = null
        }
    }, [])
    useEffect(() => {
        if (!chart.current) return
        chart.current.setOption(option)
        if (watermark) placeWatermark(chart.current)
    })
    return ref
}

function catAxis(labels: string[]): echarts.EChartsOption['xAxis'] {
    return {
        type: 'category',
        data: labels,
        axisLine: {lineStyle: {color: EDGE}},
        axisTick: {show: false},
        axisLabel: {color: SUB, fontSize: 11, textMargin: 0},
    }
}

// a label sits centred on its band with no text margin, and echarts picks the
// labelled bands only after fitting labels in, so both ends keep half the
// widest label free
function catRoom(labels: string[]): number {
    return Math.max(0, ...labels.map(l => echarts.format.getTextRect(l, LABEL_FONT).width)) / 2
}

function valAxis(scale = false): object {
    return {
        type: 'value',
        // a level series like issuance never returns to zero, anchoring the
        // axis there flattens every move it makes
        scale,
        splitLine: {lineStyle: {color: EDGE}},
        axisLabel: {color: SUB, fontSize: 11, textMargin: [0, 8], formatter: fmtTick},
    }
}

function percentAxis(values: (number | null)[], splitNumber?: number): object {
    const finite = values.filter((v): v is number => v != null && Number.isFinite(v))
    const lo = finite.length ? Math.min(...finite) : 0
    const hi = finite.length ? Math.max(...finite) : 100
    const span = hi - lo
    const step = span <= 1 ? 0.5 : span <= 5 ? 1 : span <= 20 ? 5 : span <= 50 ? 10 : 20
    const min = Math.max(0, Math.floor((lo - step * 0.2) / step) * step)
    const max = Math.min(100, Math.ceil((hi + step * 0.2) / step) * step)
    return {
        ...valAxis(false),
        min,
        max: max > min ? max : Math.min(100, min + step),
        ...(splitNumber != null ? {splitNumber} : {}),
        axisLabel: {color: SUB, fontSize: 11, textMargin: [0, 8], formatter: (v: number) => `${fmtTick(v)}%`},
    }
}

function percentBarAxis(splitNumber?: number): object {
    return {
        ...valAxis(false),
        ...(splitNumber != null ? {splitNumber} : {}),
        axisLabel: {color: SUB, fontSize: 11, textMargin: [0, 8], formatter: (v: number) => `${fmtTick(v)}%`},
    }
}

// echarts shrinks the plot from these offsets until every axis label and its
// text margin fit on the canvas, the bottom offset staying clear for the
// controls under a chart. a y label's side margin is its gap to the edge
function plotGrid({left = 0, right, top, bottom = 0}: {left?: number; right: number; top: number; bottom?: number}) {
    return {left, right, top, bottom, outerBounds: {left: 0, right: 0, top: 0, bottom}}
}

const TOOLTIP = {
    trigger: 'axis',
    confine: true,
    backgroundColor: '#fff',
    borderColor: EDGE,
    textStyle: {color: '#1a1c22', fontSize: 12},
} as const

const CHART_BOX = 'h-(--h) [[data-fullscreen=true]_&]:min-h-0 [[data-fullscreen=true]_&]:flex-1'

// icon.svg draws its outer ring at r=453 inside a 1024 viewBox (906/1024), so
// dividing by that ratio makes the visible circle span 90% of the plot's short side
const WATERMARK_SCALE = 0.9 / (906 / 1024)
const PLOT_PROBES: readonly [number, number][] = [
    [0.5, 0.4],
    [0.5, 0.5],
    [0.5, 0.3],
    [0.35, 0.4],
    [0.65, 0.4],
    [0.5, 0.6],
    [0.5, 0.2],
]

function plotEdge(out: number, inside: number, contains: (v: number) => boolean) {
    let a = out
    let b = inside
    while (Math.abs(b - a) > 0.5) {
        const m = (a + b) / 2
        if (contains(m)) b = m
        else a = m
    }
    return b
}

function plotRect(chart: echarts.ECharts) {
    const w = chart.getWidth()
    const h = chart.getHeight()
    if (w <= 0 || h <= 0) return null
    const hit = PLOT_PROBES.map(([fx, fy]): [number, number] => [w * fx, h * fy]).find(p => chart.containPixel({gridIndex: 0}, p))
    if (!hit) return null
    const [ix, iy] = hit
    const left = plotEdge(0, ix, x => chart.containPixel({gridIndex: 0}, [x, iy]))
    const right = plotEdge(w, ix, x => chart.containPixel({gridIndex: 0}, [x, iy]))
    const top = plotEdge(0, iy, y => chart.containPixel({gridIndex: 0}, [ix, y]))
    const bottom = plotEdge(h, iy, y => chart.containPixel({gridIndex: 0}, [ix, y]))
    return {left, top, width: right - left, height: bottom - top}
}

function placeWatermark(chart: echarts.ECharts) {
    const rect = plotRect(chart)
    if (!rect) return
    const size = Math.round(Math.min(rect.width, rect.height) * WATERMARK_SCALE)
    chart.setOption({
        graphic: [
            {
                id: 'watermark',
                type: 'image',
                left: Math.round(rect.left + (rect.width - size) / 2),
                top: Math.round(rect.top + (rect.height - size) / 2),
                z: 0,
                silent: true,
                style: {image: logo.src, width: size, height: size, opacity: 0.06},
            },
        ],
    })
}

// a line needs two values for a segment, so a lone value or a point flanked by gaps shows as a dot
function lineSymbol(values: (number | null)[]) {
    if (values.length === 1) return {symbol: 'circle', symbolSize: 8}
    if (values.includes(null)) {
        return {
            symbol: (_: unknown, p: {dataIndex: number}) =>
                values[p.dataIndex] != null && values[p.dataIndex - 1] == null && values[p.dataIndex + 1] == null ? 'circle' : 'none',
            symbolSize: 6,
        }
    }
    return {symbol: 'none', symbolSize: 8}
}

// a near-flat series on a large base forces sub-unit ticks under scale:true that widen or collide
function isFlatSeries(values: (number | null)[]): boolean {
    const finite = values.filter((v): v is number => v != null && Number.isFinite(v))
    if (finite.length === 0) return true
    const lo = Math.min(...finite)
    const hi = Math.max(...finite)
    const mag = Math.max(Math.abs(lo), Math.abs(hi))
    return hi === lo || hi - lo < mag * 1e-4
}

export function BarsChart({labels, values, height = 210}: {labels: string[]; values: number[]; height?: number}) {
    const room = catRoom(labels)
    const ref = useChart({
        tooltip: {...TOOLTIP},
        grid: plotGrid({left: room, right: room, top: 12}),
        xAxis: catAxis(labels),
        yAxis: valAxis() as never,
        series: [
            {
                type: 'bar',
                barWidth: '55%',
                data: values.map((v, i) => ({
                    value: v,
                    itemStyle: {color: i === values.length - 1 ? ACCENT : ACCENT_SOFT, borderRadius: [3, 3, 0, 0]},
                })),
            },
        ],
    })
    return <div ref={ref} style={{height}} />
}

// the curve is a formula, so the point count comes from how smooth the line
// has to look rather than from the length of the period
const SAMPLES = 121

/** What a track demands of a referendum as its decision period runs out. */
export function ThresholdChart({approval, support, seconds, height = 180}: {approval: Curve; support: Curve; seconds: number; height?: number}) {
    // a track running for weeks reads in days while a short one stays in hours
    const unit = seconds >= 48 * 3600 ? 'd' : 'h'
    const span = seconds / (unit === 'd' ? 86400 : 3600)
    const chartTip = useChartTip()
    const ref = useChart({
        tooltip: {
            ...TOOLTIP,
            formatter: (params: unknown) => {
                const list = params as {seriesName?: string; color?: string; value: [number, number]; dataIndex: number}[]
                if (list.length === 0) return ''
                return chartTip(
                    <>
                        <div className="mb-1">{fmtSpan((seconds * list[0].dataIndex) / (SAMPLES - 1))}</div>
                        {list.map(p => (
                            <div key={p.seriesName} className="flex max-w-[min(360px,calc(100vw-48px))] flex-wrap items-center justify-between gap-x-5 whitespace-normal">
                                <span className="inline-flex items-center gap-1.5">
                                    <Swatch color={p.color ?? ACCENT} />
                                    {p.seriesName}
                                </span>
                                <span className="ml-auto font-semibold whitespace-nowrap">{fmtPct(p.value[1], 100)}</span>
                            </div>
                        ))}
                    </>
                )
            },
        },
        legend: {top: 0, right: 0, itemWidth: 18, itemGap: 14, textStyle: {color: SUB, fontSize: 11}},
        grid: plotGrid({right: 10, top: 30}),
        xAxis: {
            type: 'value',
            min: 0,
            max: span,
            // echarts splits a span with both ends pinned into fifths, which
            // puts the ticks on fractions of a day
            interval: Math.max(1, Math.ceil(span / 7)),
            axisLine: {lineStyle: {color: EDGE}},
            axisTick: {show: false},
            // ticks land on whole days or hours, and only the end of a period
            // with part of a day or an hour left lands between them, so it
            // reads as the whole period and wins over the tick it would crowd
            axisLabel: {color: SUB, fontSize: 11, showMaxLabel: true, formatter: (v: number) => (Number.isInteger(v) ? `${v}${unit}` : fmtSpan(seconds, unit))},
            splitLine: {show: false},
        },
        yAxis: {
            type: 'value',
            min: 0,
            max: 100,
            interval: 25,
            splitLine: {lineStyle: {color: EDGE}},
            axisLabel: {color: SUB, fontSize: 11, textMargin: [0, 4], formatter: (v: number) => `${v}%`},
        },
        series: [
            {name: 'Approval', type: 'line', symbol: 'none', lineStyle: {width: 2, color: GREEN}, itemStyle: {color: GREEN}, data: curveSamples(approval, span, SAMPLES)},
            {name: 'Support', type: 'line', symbol: 'none', lineStyle: {width: 2, color: SUPPORT}, itemStyle: {color: SUPPORT}, data: curveSamples(support, span, SAMPLES)},
        ],
    })
    return <div ref={ref} style={{height}} />
}

// the curves chart paints bottom up in this order. the axis line at hour
// zero splits the lead-in from the decision period
const LAYER = {window: 1, votes: 2, axis: 3, curve: 4, tally: 5, now: 6, voters: 7}

// a window shades the plot behind the curves and runs a pill along the top,
// the first label the pill is wide enough to hold sitting in a gap of it
function windows(label: string | string[], color: string, fill: string, spans: [number, number][]): echarts.CustomSeriesOption {
    return {
        type: 'custom',
        z: LAYER.window,
        silent: true,
        tooltip: {show: false},
        encode: {x: [0, 1]},
        data: spans,
        renderItem: (params, api) => {
            const sys = params.coordSys as {type: string; x: number; y: number; width: number; height: number}
            const x1 = Math.max(api.coord([api.value(0), 0])[0], sys.x)
            const x2 = Math.min(api.coord([api.value(1), 0])[0], sys.x + sys.width)
            if (x2 <= x1) return
            const y = sys.y - 12
            const text = [label].flat().find(t => x2 - x1 >= echarts.format.getTextRect(t, LABEL_FONT).width + 24)
            return {
                type: 'group',
                children: [
                    {type: 'rect', shape: {x: x1, y: sys.y, width: x2 - x1, height: sys.height}, style: {fill}},
                    {type: 'rect', shape: {x: x1 + 1, y: y - 2, width: Math.max(2, x2 - x1 - 2), height: 4, r: 2}, style: {fill: color}},
                    {type: 'text', ignore: text === undefined, x: (x1 + x2) / 2, y, style: {text, fill: color, fontSize: 11, align: 'center', verticalAlign: 'middle', backgroundColor: '#fff', padding: [0, 4]}},
                ],
            }
        },
    }
}

// about eight hour labels in view, whole days once a step reaches a day. the
// lead-in left of hour zero takes none, its window names it
function ticksIn(from: number, to: number): number[] {
    const span = to - from
    const step = span > 96 ? 24 * Math.ceil(span / 192) : [1, 2, 3, 6, 12].find(s => span / s <= 8)!
    const first = Math.max(0, Math.ceil(from / step) * step)
    return Array.from({length: Math.max(0, Math.floor((to - first) / step) + 1)}, (_, i) => first + i * step)
}

// the hover snaps to the nearest point and lists only the lines that have one
// there, so every line is read at the same hours: an even grid over the whole
// axis, a finer one over the window in view, and every step the tally took
const GRID = 600
const evenly = (from: number, to: number) => Array.from({length: GRID + 1}, (_, k) => from + ((to - from) * k) / GRID)

// below this container width the curves legend stacks one pair per row.
// a row is an item plus its gap. the container query classes repeat both numbers
const FOLD = 470
const LEGEND_ROW = 32
// echarts reads '' and '\n' as legend line breaks but drops repeated
// names, so each break needs its own
const LEGEND_BREAKS = ['', '\n']

// a tally step holds its share of the vote from its hour on
export type TallyStep = [hour: number, share: Share]

// the aye and nay totals in planck from the step's hour on
export type VoteStep = [hour: number, ayes: bigint, nays: bigint]

type Held = [hour: number, value: number, reading: string]

interface HeldPoint {
    value: [hour: number, value: number]
    reading: string
}

// the last recorded reading at each hour. the points sit on the axis floor so
// they never scale it
function heldAt(steps: Held[], grid: number[]): HeldPoint[] {
    let i = 0
    return grid.map(h => {
        while (i + 1 < steps.length && steps[i + 1][0] <= h) i++
        return {value: [h, 0], reading: steps[i][2]}
    })
}

const readingId = (name: string) => `${name} reading`

// an unseen line on the hover grid that lends a stepped series its tooltip row.
// echarts drops points closer than a pixel while painting, so a stepped series
// on that grid would slant its edges
const readings = (name: string, color: string, data: HeldPoint[]) => ({
    id: readingId(name),
    name,
    type: 'line' as const,
    silent: true,
    symbol: 'none',
    lineStyle: {opacity: 0},
    itemStyle: {color},
    emphasis: {disabled: true},
    data,
})

const sharesOf = (steps: TallyStep[]): Held[] => steps.map(([h, share]) => [h, pctToNum(...share), fmtPct(...share)])

const VOTERS = 'Voters'
const VOTER_SIZE = {min: 18, crossed: 22, max: 28}
const VOTER_RING = {up: GREEN, down: RED}
const VOTER_REACH = 14

function voterFace({hex, crossed}: CurveVoter): string {
    const ring = crossed ? `<circle cx="32" cy="32" r="28" fill="none" stroke="${VOTER_RING[crossed]}" stroke-width="8"/>` : '<circle cx="32" cy="32" r="30.5" fill="none" stroke="#c9ced6" stroke-width="3"/>'
    const icon = toSvg(hex.slice(2), 54).replace('<svg ', '<svg x="5" y="5" ')
    return `image://data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="32" fill="#fff"/>${icon}${ring}</svg>`)}`
}

// dot area tracks the move, the referendum's biggest move gets the largest dot
function voterPoints(voters: CurveVoter[]) {
    const most = Math.max(0, ...voters.map(v => v.moved))
    return voters
        .toSorted((a, b) => Number(a.crossed !== null) - Number(b.crossed !== null))
        .map(voter => {
            const size = VOTER_SIZE.min + (VOTER_SIZE.max - VOTER_SIZE.min) * (most > 0 ? Math.sqrt(voter.moved / most) : 0)
            return {value: [voter.hour, voter.approval], voter, symbol: voterFace(voter), symbolSize: voter.crossed ? Math.max(size, VOTER_SIZE.crossed) : size}
        })
}

function VoterName({addr, acc}: {addr: string; acc?: IdentityRef}) {
    return (
        <span className="inline-flex min-w-0 items-center gap-1">
            <IdentityName acc={acc} fallback={<span className="font-medium">{shortAddr(addr)}</span>} />
        </span>
    )
}

function VoterMove({row}: {row: CurveVoter['row']}) {
    switch (row.kind) {
        case 'vote':
        case 'remove':
            return <VoteMove removed={row.kind === 'remove'} decision={row.decision} />
        default:
            return (
                <span>
                    {row.kind === 'delegate' ? 'Delegated by' : 'Undelegated by'} <VoterName {...row.by} />
                </span>
            )
    }
}

function VoterTip({voter: {hex, row, crossed}, unit}: {voter: CurveVoter; unit: {decimals: number; symbol: string}}) {
    return (
        <div className="mt-1.5 max-w-60 border-t border-input pt-1.5 whitespace-normal">
            <div className="flex items-center gap-1.5">
                <Identicon hex={hex} className="size-4" />
                <VoterName {...row.actor} />
            </div>
            <VoterMove row={row} />
            <div className="flex justify-between gap-4">
                <span className="text-muted-foreground">Amount</span>
                <span className="text-right">
                    <VoteWeight own={BigInt(row.own)} delegated={BigInt(row.delegated)} change={row.change} {...unit} />
                </span>
            </div>
            {row.impact ? (
                <div className="flex justify-between gap-4">
                    <Delta label="Approval" value={row.impact.approval} />
                    <Delta label="Support" value={row.impact.support} />
                </div>
            ) : (
                <div className="text-muted-foreground">Impact {NONE}</div>
            )}
            {crossed && <Badge className={crossed === 'up' ? 'mt-1 bg-good-soft text-good' : 'mt-1 bg-destructive-soft text-destructive'}>Crossed threshold</Badge>}
        </div>
    )
}

// the threshold curves run the whole decision period, the dashed pair steps
// through the recorded tally history from submission on. x counts hours from
// the clock's zero block, so the lead-in sits left of hour zero at its true
// length
interface CurveToggles {
    showVotes: boolean
    showVoters: boolean
}

// kept across visits and shared by every referendum. the server renders them
// off, so the stored choice only loads once the page is mounted
export const useCurveToggles = create<CurveToggles>()(persist((): CurveToggles => ({showVotes: false, showVoters: false}), {name: 'curveToggles', skipHydration: true}))

export function CurvesChart({
    approval,
    support,
    currentApproval,
    currentSupport,
    currentVotes,
    voters,
    unit,
    now,
    confirmations,
    earlyEnd,
    hours,
    clock,
    lead,
    height = 320,
}: {
    approval: Curve
    support: Curve
    currentApproval: TallyStep[]
    currentSupport: TallyStep[]
    currentVotes: VoteStep[]
    voters: CurveVoter[]
    unit: {decimals: number; symbol: string}
    now: {at: number} | null
    confirmations: [number, number][]
    earlyEnd: number | null
    hours: number
    clock: {zero: number; perHour: number; blockTime: number; started: boolean}
    lead: {from: number; submitted: number}
    height?: number
}) {
    const walked = (name: string, steps: Held[], color: string) => ({
        id: name,
        name,
        type: 'line' as const,
        z: LAYER.tally,
        symbol: 'none',
        step: 'end' as const,
        tooltip: {show: false},
        lineStyle: {width: 2, color, type: 'dashed' as const},
        itemStyle: {color},
        data: steps.map(([h, value]) => [h, value]),
    })
    const {showVotes, showVoters} = useCurveToggles()
    useEffect(() => void useCurveToggles.persist.rehydrate(), [])
    const toggle = useId()
    const votersToggle = useId()
    const chartTip = useChartTip()
    // the aye area at the bottom, the nay area on top of it
    const piled = (name: string, data: [number, number | null][], color: string) => ({
        id: name,
        name,
        type: 'line' as const,
        yAxisIndex: 1,
        stack: 'votes',
        stackOrder: 'seriesDesc' as const,
        z: LAYER.votes,
        symbol: 'none',
        step: 'end' as const,
        tooltip: {show: false},
        lineStyle: {width: 0},
        itemStyle: {color: tint(color, 0.45)},
        areaStyle: {color: tint(color, 0.3), opacity: 1},
        emphasis: {disabled: true},
        data,
    })
    const amountsOf = (pick: 1 | 2): Held[] => currentVotes.map(step => [step[0], Number(step[pick]) / 10 ** unit.decimals, fmtApprox(step[pick], unit.decimals, unit.symbol)])
    const heightsOf = (pick: 1 | 2) => amountsOf(pick).map(([h, value]): [number, number] => [h, value])
    // a run of zero nays leaves a gap. a layer of no height still paints a
    // fringe wherever the two passes around it drop different points
    const nayHeights = heightsOf(2).map(([h, value], i, all): [number, number | null] => [h, value === 0 && (i === 0 || all[i - 1][1] === 0) ? null : value])
    const blockAt = (h: number) => clock.zero + Math.round(h * clock.perHour)
    // thresholds exist from hour zero on, the tally up to its last step
    const lines = (from: number, to: number) => {
        const grid = [...new Set([...evenly(lead.from, hours), ...evenly(from, to), ...currentApproval.map(([h]) => h), ...voters.map(v => v.hour)])].sort((a, b) => a - b)
        const deciding = grid.filter(h => h >= 0)
        const tallied = grid.filter(h => h <= currentApproval.at(-1)![0])
        return {
            approval: deciding.map((h): [number, number] => [h, curveAt(approval, h / hours) * 100]),
            support: deciding.map((h): [number, number] => [h, curveAt(support, h / hours) * 100]),
            currentApproval: heldAt(sharesOf(currentApproval), tallied),
            currentSupport: heldAt(sharesOf(currentSupport), tallied),
            ayes: showVotes ? heldAt(amountsOf(1), tallied) : [],
            nays: showVotes ? heldAt(amountsOf(2), tallied) : [],
        }
    }
    const shown = lines(lead.from, hours)
    const legendPairs = [
        [{name: 'Approval'}, {name: 'Current approval', lineStyle: {type: 'dashed' as const}}],
        [{name: 'Support'}, {name: 'Current support', lineStyle: {type: 'dashed' as const}}],
        ...(showVotes ? [[{name: 'Aye', icon: 'rect'}, {name: 'Nay', icon: 'rect'}]] : []),
    ]
    const points = showVoters ? voterPoints(voters) : []
    const opt: echarts.EChartsOption = {
        animation: false,
        axisPointer: {triggerOn: 'none'},
        tooltip: {
            ...TOOLTIP,
            triggerOn: 'none',
            formatter: (params: unknown) => {
                const list = params as {axisValue: number; seriesName?: string; color?: string; value: [number, number]; data: [number, number] | HeldPoint | {voter: CurveVoter}}[]
                const at = list[0].axisValue
                const block = blockAt(at)
                const head =
                    at < 0
                        ? `Lead-in ${fmtSpan((block - lead.submitted) * clock.blockTime)} · #${fmtInt(block)}`
                        : `${fmtSpan((block - clock.zero) * clock.blockTime)}${clock.started ? ` · #${fmtInt(block)}` : ''}`
                // a held point prints its own reading, a threshold point the curve value it plots
                const reading = ({data, value}: (typeof list)[number]) => ('reading' in data ? data.reading : fmtPct(value[1], 100))
                const order = legendPairs.flat().map(entry => entry.name)
                const rows = list.filter(p => p.seriesName !== VOTERS).toSorted((a, b) => order.indexOf(a.seriesName!) - order.indexOf(b.seriesName!))
                const here = list.flatMap(({data}) => ('voter' in data ? [data.voter] : []))
                return chartTip(
                    <>
                        <div className="mb-1">{head}</div>
                        {rows.map(p => (
                            <div key={p.seriesName}>
                                <span className="mr-1.5 inline-block size-2.5 rounded-full" style={{backgroundColor: p.color}} />
                                {p.seriesName}
                                <span className="float-right ml-5 font-semibold">{reading(p)}</span>
                            </div>
                        ))}
                        {here.map(voter => (
                            <VoterTip key={voter.row.id} voter={voter} unit={unit} />
                        ))}
                    </>
                )
            },
        },
        // the legend hangs from its top edge so a wrapped second row grows
        // toward the card edge instead of into the slider above it
        legend: {
            top: height - 46,
            itemWidth: 22,
            itemGap: 18,
            textStyle: {color: SUB, fontSize: 11},
            data: legendPairs.flat(),
        },
        grid: plotGrid({right: showVotes ? 0 : 20, top: 32, bottom: 70}),
        // filter mode would drop the points behind the window edge and cut
        // the step lines off with them
        dataZoom: [
            {type: 'inside', filterMode: 'none'},
            {
                type: 'slider',
                filterMode: 'none',
                bottom: 52,
                height: 10,
                borderColor: 'transparent',
                backgroundColor: '#f1f2f5',
                fillerColor: 'rgba(8,145,178,.10)',
                handleSize: 14,
                handleStyle: {color: '#fff', borderColor: GRAY},
                moveHandleSize: 0,
                showDetail: false,
                brushSelect: false,
            },
        ],
        xAxis: {
            type: 'value',
            min: lead.from,
            max: hours,
            axisLine: {lineStyle: {color: EDGE}},
            axisTick: {show: false},
            axisLabel: {color: SUB, fontSize: 11, customValues: ticksIn(lead.from, hours), formatter: (v: number) => `${v}h`},
            splitLine: {show: false},
        },
        yAxis: [
            {
                type: 'value',
                z: LAYER.axis,
                min: 0,
                max: 100,
                interval: 25,
                splitLine: {lineStyle: {color: EDGE}},
                axisLabel: {color: SUB, fontSize: 11, textMargin: [0, 8], formatter: (v: number) => `${v}%`},
            },
            {
                type: 'value',
                show: showVotes,
                min: 0,
                splitNumber: 4,
                axisLine: {show: false},
                axisTick: {show: false},
                splitLine: {show: false},
                axisLabel: {color: SUB, fontSize: 11, textMargin: [0, 8], formatter: fmtTick},
            },
        ],
        series: [
            {
                name: 'Support',
                type: 'line',
                z: LAYER.curve,
                symbol: 'none',
                lineStyle: {width: 2, color: SUPPORT},
                itemStyle: {color: SUPPORT},
                data: shown.support,
                markLine: now
                    ? {z: LAYER.now, silent: true, symbol: 'none', label: {show: false}, lineStyle: {color: GRAY, type: 'dashed', width: 1}, data: [{xAxis: now.at}]}
                    : undefined,
            },
            walked('Current support', sharesOf(currentSupport), SUPPORT),
            {name: 'Approval', type: 'line' as const, z: LAYER.curve, symbol: 'none', lineStyle: {width: 2, color: GREEN}, itemStyle: {color: GREEN}, data: shown.approval},
            walked('Current approval', sharesOf(currentApproval), GREEN),
            piled('Nay', showVotes ? nayHeights : [], RED),
            piled('Aye', showVotes ? heightsOf(1) : [], GREEN),
            readings('Current support', SUPPORT, shown.currentSupport),
            readings('Current approval', GREEN, shown.currentApproval),
            readings('Nay', tint(RED, 0.45), shown.nays),
            readings('Aye', tint(GREEN, 0.45), shown.ayes),
            {name: VOTERS, type: 'scatter' as const, z: LAYER.voters, itemStyle: {opacity: 1}, data: points},
            windows([`Lead-in ${fmtSpan((clock.zero - lead.submitted) * clock.blockTime)}`, 'Lead-in'], SUB, SUB_FILL, [[lead.from, 0]]),
            windows('Confirmation', GREEN, GREEN_FILL, confirmations),
            windows(now ? 'Ends early' : 'Ended early', SUB, SUB_FILL, earlyEnd !== null ? [[earlyEnd, hours]] : []),
        ],
    }
    // a narrow container stacks the legend one pair per row. the aye/nay
    // pair adds a third row, so the container grows a row and the plot and
    // slider move up into it. the no-query unit puts the legend back on one
    // row
    const lifted = (rows: number) => ({grid: {bottom: 70 + rows * LEGEND_ROW, outerBounds: {bottom: 70 + rows * LEGEND_ROW}}, dataZoom: [{}, {bottom: 52 + rows * LEGEND_ROW}]})
    const ref = useChart({
        baseOption: opt,
        media: [
            {query: {maxWidth: FOLD}, option: {legend: {data: legendPairs.flatMap((pair, i) => (i > 0 ? [LEGEND_BREAKS[i - 1], ...pair] : pair))}, ...lifted(showVotes ? 1 : 0)}},
            {option: {legend: {data: legendPairs.flat()}, ...lifted(0)}},
        ],
    })
    // the hour labels and the line readings follow a zoom a frame later,
    // updating inside the event strands the window labels where the zoom
    // found them
    useEffect(() => {
        const chart = echarts.getInstanceByDom(ref.current!)!
        const refocus = () => {
            requestAnimationFrame(() => {
                const [zoom] = chart.getOption().dataZoom as {startValue: number; endValue: number}[]
                const [from, to] = [zoom.startValue, zoom.endValue]
                const next = lines(from, to)
                chart.setOption({
                    xAxis: {axisLabel: {customValues: ticksIn(from, to)}},
                    series: [
                        {name: 'Support', data: next.support},
                        {id: readingId('Current support'), data: next.currentSupport},
                        {name: 'Approval', data: next.approval},
                        {id: readingId('Current approval'), data: next.currentApproval},
                        {id: readingId('Aye'), data: next.ayes},
                        {id: readingId('Nay'), data: next.nays},
                    ],
                })
            })
        }
        chart.on('datazoom', refocus)
        // a render resets the axis and lines to the whole period. flipping
        // the aye/nay switch renders while zoomed in
        refocus()
        // useChart has already disposed the chart when this runs on unmount
        return () => {
            if (!chart.isDisposed()) chart.off('datazoom', refocus)
        }
    }, [ref, lines])
    // the pointer snaps onto a voter within reach, the tooltip and its line follow
    useEffect(() => {
        const chart = echarts.getInstanceByDom(ref.current!)!
        const zr = chart.getZr()
        const point = ({offsetX: x, offsetY: y}: {offsetX: number; offsetY: number}) => {
            const [zoom] = chart.getOption().dataZoom as {startValue: number; endValue: number}[]
            const near = points
                .filter(p => p.value[0] >= zoom.startValue && p.value[0] <= zoom.endValue)
                .map(p => {
                    const [px, py] = chart.convertToPixel({gridIndex: 0}, p.value)
                    return {px, py, gap: Math.hypot(px - x, py - y) - p.symbolSize / 2}
                })
                .filter(p => p.gap <= VOTER_REACH)
                .sort((a, b) => a.gap - b.gap)[0]
            if (near) chart.dispatchAction({type: 'showTip', x: near.px, y: near.py})
            else if (chart.containPixel('grid', [x, y])) chart.dispatchAction({type: 'showTip', x, y})
            else chart.dispatchAction({type: 'hideTip'})
        }
        const leave = () => chart.dispatchAction({type: 'hideTip'})
        zr.on('mousemove', point)
        zr.on('click', point)
        zr.on('globalout', leave)
        return () => {
            if (chart.isDisposed()) return
            zr.off('mousemove', point)
            zr.off('click', point)
            zr.off('globalout', leave)
        }
    }, [ref, points])
    return (
        <div className="@container">
            <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-1">
                <div className="flex items-center gap-2">
                    <Label htmlFor={votersToggle} className="text-xs font-normal text-muted-foreground">
                        Show Voters
                    </Label>
                    <Switch id={votersToggle} checked={showVoters} onCheckedChange={showVoters => useCurveToggles.setState({showVoters})} className="data-unchecked:bg-dim" />
                </div>
                <div className="flex items-center gap-2">
                    <Label htmlFor={toggle} className="text-xs font-normal text-muted-foreground">
                        Aye/Nay Value
                    </Label>
                    <Switch id={toggle} checked={showVotes} onCheckedChange={showVotes => useCurveToggles.setState({showVotes})} className="data-unchecked:bg-dim" />
                </div>
            </div>
            <div ref={ref} style={{'--h': `${height}px`} as CSSProperties} className={cn('h-(--h)', showVotes && '@max-[470px]:h-[calc(var(--h)+32px)]')} />
        </div>
    )
}

// the slider under a full chart, its shadow traced from the data
function zoomRail(shadow: boolean) {
    return {
        type: 'slider' as const,
        bottom: 12,
        height: 22,
        borderColor: 'transparent',
        backgroundColor: '#f7f8fa',
        fillerColor: 'rgba(8,145,178,.08)',
        handleSize: 16,
        handleStyle: {color: '#fff', borderColor: GRAY},
        moveHandleSize: 0,
        showDetail: false,
        brushSelect: false,
        // a lone value has no outline for the rail to shadow
        showDataShadow: shadow,
        labelFormatter: (_: number, s: string) => s,
    }
}

function usePlotLeft(ref: React.RefObject<HTMLDivElement | null>, enabled: boolean): number | null {
    const [indent, setIndent] = useState<number | null>(null)
    useEffect(() => {
        if (!enabled || !ref.current) return
        const chart = echarts.getInstanceByDom(ref.current)
        if (!chart) return
        const align = () => {
            const rect = plotRect(chart)
            if (rect) setIndent(rect.left)
        }
        align()
        chart.on('rendered', align)
        return () => {
            if (!chart.isDisposed()) chart.off('rendered', align)
        }
    }, [ref, enabled])
    return indent
}

export interface RatioTipDetail {
    numLabel: string
    denLabel: string
    numPlanck: string[]
    denPlanck: string[]
    decimals: number
    symbol: string
}

export interface TipExtraRow {
    label: string
    value?: string
    planck?: string
    move?: boolean
    tone?: 'pos' | 'neg'
}

const EXTRA_TONE = {pos: 'text-good', neg: 'text-destructive'} as const

// the full page chart behind /charts, one series with a zoom rail under it.
// tips are formatted server side so the registry stays the only place that
// knows about decimals and symbols
export function SeriesChart({
    labels,
    sublabels,
    values,
    tips,
    planck,
    decimals,
    symbol,
    name,
    kind,
    integer = false,
    percent = false,
    ratioDetail,
    extraTips,
    note,
    height = 420,
}: {
    labels: string[]
    sublabels?: string[]
    values: (number | null)[]
    tips: string[]
    planck?: string[]
    decimals?: number
    symbol?: string
    name: string
    kind: 'line' | 'bar'
    integer?: boolean
    percent?: boolean
    ratioDetail?: RatioTipDetail
    extraTips?: TipExtraRow[][]
    note?: string
    height?: number
}) {
    const room = catRoom(labels)
    const chartTip = useChartTip()
    const isAmount = planck != null && decimals != null
    const flat = isFlatSeries(values)
    const swatchColor = kind === 'bar' ? ACCENT_SOFT : ACCENT
    const ref = useChart({
        tooltip: {
            ...TOOLTIP,
            ...(kind === 'bar' ? {axisPointer: {type: 'shadow' as const, shadowStyle: {color: SUB_FILL}}} : {}),
            formatter: (params: unknown) => {
                const [{dataIndex: i}] = (Array.isArray(params) ? params : [params]) as {dataIndex: number}[]
                const sub = sublabels?.[i]
                const extras = extraTips?.[i]
                return chartTip(
                    <>
                        <div className={sub ? '' : 'mb-1'}>{sub ? labels[i] : `${labels[i]} (UTC)`}</div>
                        {sub && <div className="mb-1 text-muted-foreground">{sub}</div>}
                        <div className="flex max-w-[min(360px,calc(100vw-48px))] flex-wrap items-center justify-between gap-x-4 whitespace-normal">
                            <span className="inline-flex items-center gap-1.5">
                                <Swatch color={swatchColor} />
                                {name}
                            </span>{' '}
                            <span className="ml-auto max-w-full shrink-0 text-right font-semibold wrap-anywhere">
                                {isAmount ? <Approx planck={planck[i]} decimals={decimals} symbol={symbol} breakable /> : (tips[i] ?? values[i])}
                            </span>
                        </div>
                        {ratioDetail && (
                            <>
                                <div className="mt-1 flex max-w-[min(360px,calc(100vw-48px))] flex-wrap items-center justify-between gap-x-4 whitespace-normal">
                                    <span className="text-muted-foreground">{ratioDetail.numLabel}</span>
                                    <span className="ml-auto max-w-full shrink-0 text-right font-semibold wrap-anywhere">
                                        <Approx planck={ratioDetail.numPlanck[i]} decimals={ratioDetail.decimals} symbol={ratioDetail.symbol} breakable />
                                    </span>
                                </div>
                                <div className="flex max-w-[min(360px,calc(100vw-48px))] flex-wrap items-center justify-between gap-x-4 whitespace-normal">
                                    <span className="text-muted-foreground">{ratioDetail.denLabel}</span>
                                    <span className="ml-auto max-w-full shrink-0 text-right font-semibold wrap-anywhere">
                                        <Approx planck={ratioDetail.denPlanck[i]} decimals={ratioDetail.decimals} symbol={ratioDetail.symbol} breakable />
                                    </span>
                                </div>
                            </>
                        )}
                        {extras && extras.length > 0 && (
                            <div className="mt-1 space-y-0.5 pl-3.5">
                                {extras.map(row => (
                                    <div key={row.label} className="flex max-w-[min(360px,calc(100vw-48px))] flex-wrap items-center justify-between gap-x-4 whitespace-normal">
                                        <span className="text-muted-foreground">{row.label}</span>
                                        <span className={cn('ml-auto max-w-full shrink-0 text-right font-semibold wrap-anywhere', row.tone && EXTRA_TONE[row.tone])}>
                                            {row.planck != null && decimals != null ? (
                                                <Approx planck={row.planck} decimals={decimals} symbol={symbol} move={row.move} breakable />
                                            ) : (
                                                row.value
                                            )}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        )}
                    </>
                )
            },
        },
        grid: plotGrid({left: room, right: room, top: 20, bottom: 58}),
        dataZoom: [{type: 'inside'}, zoomRail(values.length > 1)],
        xAxis: catAxis(labels),
        yAxis: (percent ? (kind === 'bar' ? percentBarAxis() : percentAxis(values)) : {...(valAxis(kind === 'line' && !flat) as object), ...(integer ? {minInterval: 1} : {})}) as never,
        series: [
            kind === 'bar'
                ? {name, type: 'bar' as const, barMaxWidth: 24, itemStyle: {color: ACCENT_SOFT, borderRadius: [3, 3, 0, 0]}, emphasis: {itemStyle: {color: ACCENT}}, data: values}
                : {
                      name,
                      type: 'line' as const,
                      smooth: 0.2,
                      ...lineSymbol(values),
                      lineStyle: {width: 2, color: ACCENT},
                      itemStyle: {color: ACCENT},
                      areaStyle: {opacity: 0.07, color: ACCENT},
                      data: values,
                  },
        ],
    }, undefined, true)
    const indent = usePlotLeft(ref, note != null)
    if (note == null) return <div ref={ref} style={{'--h': `${height}px`} as CSSProperties} className={CHART_BOX} />
    return (
        <>
            <div ref={ref} style={{'--h': `${height}px`} as CSSProperties} className={CHART_BOX} />
            <div className="mt-2 text-xs text-dim" style={{paddingLeft: indent ?? 0, visibility: indent == null ? 'hidden' : undefined}}>
                {note}
            </div>
        </>
    )
}

export interface RangeSeries {
    lows: (number | null)[]
    highs: (number | null)[]
    lowTips: string[]
    highTips: string[]
}

const RANGE_LEGEND = tint(ACCENT, 0.28)
const RANGE_FILL_WIDE = 'rgba(8,145,178,0.20)'
const RANGE_STROKE_WIDE = 'rgba(8,145,178,0.42)'
const RANGE_FILL_HOVER_WIDE = 'rgba(8,145,178,0.34)'
const RANGE_FILL_MID = 'rgba(8,145,178,0.28)'
const RANGE_FILL_HOVER_MID = 'rgba(8,145,178,0.52)'
const RANGE_FILL_DENSE = 'rgba(8,145,178,0.34)'

function renderRangeBar(compact: boolean): echarts.CustomSeriesRenderItem {
    return (_params, api) => {
        const idx = Number(api.value(0))
        const rawLo = api.value(1)
        const rawHi = api.value(2)
        if (rawLo == null || rawHi == null) return
        const lo = Number(rawLo)
        const hi = Number(rawHi)
        if (!Number.isFinite(lo) || !Number.isFinite(hi)) return
        const pHi = api.coord([idx, hi])
        const pLo = api.coord([idx, lo])
        const band = (api.size!([1, 0]) as number[])[0]
        const rawH = pLo[1] - pHi[1]
        const h = Math.max(2, rawH)
        const y = rawH < 2 ? (pHi[1] + pLo[1]) / 2 - 1 : pHi[1]
        if (compact) {
            const w = Math.max(2, Math.min(6, band * 0.48))
            return {
                type: 'rect',
                shape: {x: pHi[0] - w / 2, y, width: w, height: h, r: Math.min(2, w / 2)},
                style: {fill: RANGE_FILL_MID},
                emphasis: {style: {fill: RANGE_FILL_HOVER_MID}},
            }
        }
        if (band < 4) {
            const w = Math.max(1.5, Math.min(2.5, band * 0.55))
            return {
                type: 'rect',
                shape: {x: pHi[0] - w / 2, y, width: w, height: h, r: w / 2},
                style: {fill: RANGE_FILL_DENSE},
                emphasis: {style: {fill: ACCENT}},
            }
        }
        if (band < 10) {
            const w = Math.max(2.5, band * 0.52)
            return {
                type: 'rect',
                shape: {x: pHi[0] - w / 2, y, width: w, height: h, r: Math.min(2.5, w / 2)},
                style: {fill: RANGE_FILL_MID},
                emphasis: {style: {fill: RANGE_FILL_HOVER_MID}},
            }
        }
        const w = Math.min(12, band * 0.42)
        return {
            type: 'rect',
            shape: {x: pHi[0] - w / 2, y, width: w, height: h, r: Math.min(3, w / 2)},
            style: {fill: RANGE_FILL_WIDE, stroke: RANGE_STROKE_WIDE, lineWidth: 1},
            emphasis: {style: {fill: RANGE_FILL_HOVER_WIDE, stroke: ACCENT, lineWidth: 1}},
        }
    }
}

export function RangeSeriesChart({
    labels,
    sublabels,
    values,
    tips,
    range,
    name,
    rangeName,
    integer = false,
    height = 420,
}: {
    labels: string[]
    sublabels?: string[]
    values: (number | null)[]
    tips: string[]
    range: RangeSeries
    name: string
    rangeName: string
    integer?: boolean
    height?: number
}) {
    const room = catRoom(labels)
    const chartTip = useChartTip()
    const ref = useChart(
        {
            tooltip: {
                ...TOOLTIP,
                axisPointer: {type: 'shadow' as const, shadowStyle: {color: SUB_FILL}},
                formatter: (params: unknown) => {
                    const [{dataIndex: i}] = (Array.isArray(params) ? params : [params]) as {dataIndex: number}[]
                    const sub = sublabels?.[i]
                    return chartTip(
                        <>
                            <div className={sub ? '' : 'mb-1'}>{sub ? labels[i] : `${labels[i]} (UTC)`}</div>
                            {sub && <div className="mb-1 text-muted-foreground">{sub}</div>}
                            <div className="flex max-w-[min(360px,calc(100vw-48px))] flex-wrap items-center justify-between gap-x-4 whitespace-normal">
                                <span className="inline-flex items-center gap-1.5">
                                    <Swatch color={ACCENT} />
                                    {name}
                                </span>{' '}
                                <span className="ml-auto max-w-full shrink-0 text-right font-semibold wrap-anywhere">{tips[i] ?? values[i]}</span>
                            </div>
                            <div className="mt-0.5 flex max-w-[min(360px,calc(100vw-48px))] flex-wrap items-center justify-between gap-x-4 whitespace-normal">
                                <span className="text-muted-foreground">High</span>
                                <span className="ml-auto max-w-full shrink-0 text-right font-semibold wrap-anywhere">{range.highTips[i]}</span>
                            </div>
                            <div className="flex max-w-[min(360px,calc(100vw-48px))] flex-wrap items-center justify-between gap-x-4 whitespace-normal">
                                <span className="text-muted-foreground">Low</span>
                                <span className="ml-auto max-w-full shrink-0 text-right font-semibold wrap-anywhere">{range.lowTips[i]}</span>
                            </div>
                        </>
                    )
                },
            },
            legend: {
                bottom: 46,
                itemGap: 18,
                textStyle: {color: SUB, fontSize: 11},
                data: [
                    {name, icon: SOLID_LEGEND, itemStyle: {color: ACCENT}},
                    {name: rangeName, icon: 'roundRect', itemStyle: {color: RANGE_LEGEND}},
                ],
            },
            grid: plotGrid({left: room, right: room, top: 20, bottom: 86}),
            dataZoom: [{type: 'inside'}, zoomRail(values.length > 1)],
            xAxis: catAxis(labels),
            yAxis: {...(valAxis(false) as object), ...(integer ? {minInterval: 1} : {})} as never,
            series: [
                {
                    name,
                    type: 'line' as const,
                    z: 4,
                    symbol: 'circle',
                    showSymbol: values.length <= 35,
                    symbolSize: values.length === 1 ? 8 : 4,
                    lineStyle: {width: 2, color: ACCENT},
                    itemStyle: {color: ACCENT},
                    data: values,
                },
                {
                    name: rangeName,
                    type: 'custom' as const,
                    z: 2,
                    clip: true,
                    encode: {x: 0, y: [1, 2]},
                    renderItem: renderRangeBar(false),
                    data: range.lows.map((lo, i) => [i, lo, range.highs[i]]),
                },
            ],
        },
        undefined,
        true
    )
    return <div ref={ref} style={{'--h': `${height}px`} as CSSProperties} className={CHART_BOX} />
}

export interface StackedPart {
    name: string
    color: string
    values: number[]
    planck?: string[]
    tips?: string[]
    shares: string[]
}

export interface OverlaySeries {
    name: string
    color: string
    values: number[]
    planck?: string[]
    tips?: string[]
    dualAxis?: boolean
}

const BAR_POS = tint(GREEN, 0.55)
const BAR_NEG = tint(RED, 0.65)

function signedBarData(values: number[], planck: string[], radius: number) {
    return values.map((value, i) => {
        const neg = BigInt(planck[i]) < 0n
        return {
            value,
            itemStyle: {
                color: neg ? BAR_NEG : BAR_POS,
                borderRadius: neg ? [0, 0, radius, radius] : [radius, radius, 0, 0],
            },
        }
    })
}

const SOLID_LEGEND = 'path://M0,0h18v2h-18z'
const DASHED_LEGEND = 'path://M0,0h5v2h-5zM7,0h4v2h-4zM13,0h5v2h-5z'

export function StackedSeriesChart({
    labels,
    sublabels,
    totalName,
    totalPlanck,
    totalValues,
    totalTips,
    parts,
    decimals,
    symbol,
    integer = false,
    percent = false,
    mode = 'bar',
    showShares = true,
    height = 420,
}: {
    labels: string[]
    sublabels?: string[]
    totalName: string
    totalPlanck?: string[]
    totalValues?: number[]
    totalTips?: string[]
    parts: StackedPart[]
    decimals?: number
    symbol?: string
    integer?: boolean
    percent?: boolean
    mode?: 'bar' | 'area' | 'lines'
    showShares?: boolean
    height?: number
}) {
    const room = catRoom(labels)
    const chartTip = useChartTip()
    const isAmount = totalPlanck != null && decimals != null && symbol != null
    const isLines = mode === 'lines'
    const legendCount = isLines ? parts.length + 1 : parts.length
    const legendData = isLines
        ? [
              {name: totalName, icon: DASHED_LEGEND, itemStyle: {color: '#1a1c22'}},
              ...parts.map(p => ({name: p.name, icon: SOLID_LEGEND, itemStyle: {color: p.color}})),
          ]
        : undefined
    const legendBase = isLines
        ? {
              data: legendData,
              itemWidth: 16,
              itemHeight: 2,
              itemGap: legendCount > 3 ? 14 : 18,
              textStyle: {color: SUB, fontSize: 11},
          }
        : {
              icon: 'circle',
              itemWidth: 8,
              itemHeight: 8,
              itemGap: legendCount > 3 ? 14 : 18,
              textStyle: {color: SUB, fontSize: 11},
          }
    const baseOption: echarts.EChartsOption = {
        tooltip: {
            ...TOOLTIP,
            ...(mode === 'bar' ? {axisPointer: {type: 'shadow' as const, shadowStyle: {color: SUB_FILL}}} : {}),
            formatter: (params: unknown) => {
                const [{dataIndex: i}] = (Array.isArray(params) ? params : [params]) as {dataIndex: number}[]
                const sub = sublabels?.[i]
                return chartTip(
                    <div className="max-w-[min(360px,calc(100vw-48px))] whitespace-normal">
                        <div className={sub ? '' : 'mb-1'}>{sub ? labels[i] : `${labels[i]} (UTC)`}</div>
                        {sub && <div className="mb-1 text-muted-foreground">{sub}</div>}
                        <div className="mb-1 flex flex-wrap items-center justify-between gap-x-4">
                            <span className={isLines ? 'inline-flex items-center gap-1.5 font-medium text-foreground' : 'text-muted-foreground'}>
                                {isLines && <span aria-hidden="true" className="inline-block w-3 border-t-2 border-dashed border-foreground" />}
                                {totalName}
                            </span>
                            <span className="ml-auto max-w-full shrink-0 text-right font-semibold wrap-anywhere">
                                {isAmount ? <Approx planck={totalPlanck[i]} decimals={decimals} symbol={symbol} breakable /> : totalTips ? totalTips[i] : fmtInt(totalValues?.[i] ?? 0)}
                            </span>
                        </div>
                        {parts.map(p => (
                            <div key={p.name} className="flex flex-wrap items-center justify-between gap-x-4">
                                <span className="inline-flex items-center gap-1.5">
                                    <Swatch color={p.color} />
                                    {p.name}
                                </span>
                                <span className="ml-auto max-w-full shrink-0 text-right font-semibold wrap-anywhere">
                                    {isAmount && p.planck ? <Approx planck={p.planck[i]} decimals={decimals} symbol={symbol} breakable /> : p.tips ? p.tips[i] : fmtInt(p.values[i])}
                                    {showShares && (
                                        <>
                                            {' '}
                                            <span className="font-normal text-muted-foreground">({p.shares[i]})</span>
                                        </>
                                    )}
                                </span>
                            </div>
                        ))}
                    </div>
                )
            },
        },
        legend: {
            bottom: 46,
            ...legendBase,
        },
        grid: plotGrid({left: room, right: room, top: 20, bottom: 86}),
        dataZoom: [{type: 'inside'}, zoomRail(labels.length > 1)],
        xAxis: catAxis(labels),
        yAxis: (percent ? percentBarAxis() : {...(valAxis(false) as object), ...(integer ? {minInterval: 1} : {})}) as never,
        series:
            mode === 'area'
                ? parts.map(p => ({
                      name: p.name,
                      type: 'line' as const,
                      stack: 'total',
                      smooth: 0.2,
                      ...lineSymbol(p.values),
                      lineStyle: {width: 1.5, color: p.color},
                      itemStyle: {color: p.color},
                      areaStyle: {opacity: 0.35, color: p.color},
                      emphasis: {focus: 'series' as const},
                      data: p.values,
                  }))
                : mode === 'lines'
                  ? [
                        {
                            name: totalName,
                            type: 'line' as const,
                            smooth: 0.2,
                            z: 4,
                            ...lineSymbol(totalValues ?? []),
                            lineStyle: {width: 2, type: 'dashed' as const, color: '#1a1c22'},
                            itemStyle: {color: '#1a1c22'},
                            data: totalValues ?? [],
                        },
                        ...parts.map(p => ({
                            name: p.name,
                            type: 'line' as const,
                            smooth: 0.2,
                            ...lineSymbol(p.values),
                            lineStyle: {width: 2, color: p.color},
                            itemStyle: {color: p.color},
                            data: p.values,
                        })),
                    ]
                  : parts.map(p => ({
                        name: p.name,
                        type: 'bar' as const,
                        stack: 'total',
                        barMaxWidth: 24,
                        itemStyle: {color: p.color},
                        data: p.values,
                    })),
    }
    const option: echarts.EChartsOption =
        legendCount > 3
            ? {
                  baseOption,
                  media: [
                      {
                          query: {maxWidth: 630},
                          option: {
                              legend: {
                                  type: 'scroll',
                                  left: 0,
                                  right: 0,
                                  bottom: 46,
                                  ...legendBase,
                                  itemGap: 12,
                                  pageIconSize: 10,
                                  pageTextStyle: {color: SUB, fontSize: 11},
                              },
                              grid: {bottom: 90, outerBounds: {bottom: 90}},
                          },
                      },
                      {
                          option: {
                              legend: {
                                  type: 'plain',
                                  left: 'center',
                                  right: 'auto',
                                  bottom: 46,
                                  ...legendBase,
                              },
                              grid: {bottom: 86, outerBounds: {bottom: 86}},
                          },
                      },
                  ],
              }
            : baseOption
    const ref = useChart(option, undefined, true)
    return <div ref={ref} style={{'--h': `${height}px`} as CSSProperties} className={CHART_BOX} />
}

export function OverlaySeriesChart({
    labels,
    sublabels,
    name,
    values,
    tips,
    planck,
    overlay,
    decimals,
    symbol,
    integer = false,
    signed = false,
    extraTips,
    note,
    height = 420,
}: {
    labels: string[]
    sublabels?: string[]
    name: string
    values: number[]
    tips?: string[]
    planck?: string[]
    overlay: OverlaySeries
    decimals?: number
    symbol?: string
    integer?: boolean
    signed?: boolean
    extraTips?: TipExtraRow[][]
    note?: string
    height?: number
}) {
    const room = catRoom(labels)
    const chartTip = useChartTip()
    const isAmount = planck != null && decimals != null && symbol != null
    const overlayIsAmount = overlay.planck != null && decimals != null && symbol != null
    const dual = Boolean(overlay.dualAxis)
    const leftAxis = {...(valAxis(false) as object), ...(integer ? {minInterval: 1} : {})}
    const rightAxis = {...(valAxis(false) as object), ...(integer ? {minInterval: 1} : {}), ...(!signed ? {alignTicks: true} : {}), splitLine: {show: false}}
    const ref = useChart(
        {
            tooltip: {
                ...TOOLTIP,
                axisPointer: {type: 'shadow' as const, shadowStyle: {color: SUB_FILL}},
                formatter: (params: unknown) => {
                    const [{dataIndex: i}] = (Array.isArray(params) ? params : [params]) as {dataIndex: number}[]
                    const sub = sublabels?.[i]
                    const raw = planck != null ? BigInt(planck[i]) : null
                    const barColor = signed && raw != null ? (raw < 0n ? BAR_NEG : BAR_POS) : ACCENT_SOFT
                    const valTone = signed && raw != null ? (raw > 0n ? 'text-good' : raw < 0n ? 'text-destructive' : '') : ''
                    const extras = extraTips?.[i]
                    return chartTip(
                        <>
                            <div className={sub ? '' : 'mb-1'}>{sub ? labels[i] : `${labels[i]} (UTC)`}</div>
                            {sub && <div className="mb-1 text-muted-foreground">{sub}</div>}
                            <div className="flex max-w-[min(360px,calc(100vw-48px))] flex-wrap items-center justify-between gap-x-4 whitespace-normal">
                                <span className="inline-flex items-center gap-1.5">
                                    <Swatch color={barColor} />
                                    {name}
                                </span>{' '}
                                <span className={cn('ml-auto max-w-full shrink-0 text-right font-semibold wrap-anywhere', valTone)}>
                                    {isAmount ? <Approx planck={planck[i]} decimals={decimals} symbol={symbol} move={signed} breakable /> : (tips?.[i] ?? fmtInt(values[i]))}
                                </span>
                            </div>
                            <div className="flex max-w-[min(360px,calc(100vw-48px))] flex-wrap items-center justify-between gap-x-4 whitespace-normal">
                                <span className="inline-flex items-center gap-1.5">
                                    <Swatch color={overlay.color} />
                                    {overlay.name}
                                </span>{' '}
                                <span className="ml-auto max-w-full shrink-0 text-right font-semibold wrap-anywhere">
                                    {overlayIsAmount ? <Approx planck={overlay.planck![i]} decimals={decimals} symbol={symbol} breakable /> : (overlay.tips?.[i] ?? fmtInt(overlay.values[i]))}
                                </span>
                            </div>
                            {extras && extras.length > 0 && (
                                <div className="mt-1 space-y-0.5 pl-3.5">
                                    {extras.map(row => (
                                        <div key={row.label} className="flex max-w-[min(360px,calc(100vw-48px))] flex-wrap items-center justify-between gap-x-4 whitespace-normal">
                                            <span className="text-muted-foreground">{row.label}</span>
                                            <span className={cn('ml-auto max-w-full shrink-0 text-right font-semibold wrap-anywhere', row.tone && EXTRA_TONE[row.tone])}>
                                                {row.planck != null && decimals != null ? (
                                                    <Approx planck={row.planck} decimals={decimals} symbol={symbol} move={row.move} breakable />
                                                ) : (
                                                    row.value
                                                )}
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </>
                    )
                },
            },
            legend: {
                bottom: 46,
                itemWidth: 14,
                itemHeight: 8,
                itemGap: 18,
                textStyle: {color: SUB, fontSize: 11},
                data: [
                    {name, icon: 'roundRect'},
                    {name: overlay.name, icon: SOLID_LEGEND},
                ],
            },
            grid: plotGrid({left: room, right: room, top: 20, bottom: 86}),
            dataZoom: [{type: 'inside'}, zoomRail(labels.length > 1)],
            xAxis: catAxis(labels),
            yAxis: (dual ? [leftAxis, rightAxis] : leftAxis) as never,
            series: [
                {
                    name,
                    type: 'bar' as const,
                    yAxisIndex: 0,
                    barMaxWidth: 24,
                    itemStyle: {color: signed ? BAR_POS : ACCENT_SOFT, borderRadius: [3, 3, 0, 0]},
                    data: signed && planck != null ? signedBarData(values, planck, 3) : values,
                },
                {
                    name: overlay.name,
                    type: 'line' as const,
                    yAxisIndex: dual ? 1 : 0,
                    z: 3,
                    smooth: 0.2,
                    ...lineSymbol(overlay.values),
                    lineStyle: {width: 2, color: overlay.color},
                    itemStyle: {color: overlay.color},
                    data: overlay.values,
                },
            ],
        },
        undefined,
        true
    )
    const indent = usePlotLeft(ref, note != null)
    if (note == null) return <div ref={ref} style={{'--h': `${height}px`} as CSSProperties} className={CHART_BOX} />
    return (
        <>
            <div ref={ref} style={{'--h': `${height}px`} as CSSProperties} className={CHART_BOX} />
            <div className="mt-2 text-xs text-dim" style={{paddingLeft: indent ?? 0, visibility: indent == null ? 'hidden' : undefined}}>
                {note}
            </div>
        </>
    )
}

// paired opposing flows around a zero baseline, positive bars above and
// negative bars below so days with both stay readable side by side
export function DivergingBarChart({
    labels,
    positiveName,
    negativeName,
    positiveValues,
    negativeValues,
    positivePlanck,
    negativePlanck,
    positiveCounts,
    negativeCounts,
    decimals,
    symbol,
    netLabel = 'Net',
    note,
    height = 390,
}: {
    labels: string[]
    positiveName: string
    negativeName: string
    positiveValues: number[]
    negativeValues: number[]
    positivePlanck: string[]
    negativePlanck: string[]
    positiveCounts?: number[]
    negativeCounts?: number[]
    decimals: number
    symbol?: string
    netLabel?: string
    note?: string
    height?: number
}) {
    const room = catRoom(labels)
    const chartTip = useChartTip()
    const ref = useChart(
        {
            tooltip: {
                ...TOOLTIP,
                axisPointer: {type: 'shadow' as const, shadowStyle: {color: SUB_FILL}},
                formatter: (params: unknown) => {
                    const [{dataIndex: i}] = (Array.isArray(params) ? params : [params]) as {dataIndex: number}[]
                    const pos = BigInt(positivePlanck[i])
                    const neg = BigInt(negativePlanck[i])
                    const net = pos - neg
                    const posCount = positiveCounts?.[i] ?? 0
                    const negCount = negativeCounts?.[i] ?? 0
                    return chartTip(
                        <div className="min-w-44 max-w-[min(360px,calc(100vw-48px))] whitespace-normal">
                            <div className="mb-1">{labels[i]} (UTC)</div>
                            <div className="flex flex-wrap items-center justify-between gap-x-4">
                                <span className="inline-flex items-center gap-1.5">
                                    <Swatch color={BAR_POS} />
                                    {positiveName}
                                </span>
                                <span className={cn('ml-auto max-w-full shrink-0 text-right font-semibold wrap-anywhere', pos > 0n && 'text-good')}>
                                    {pos > 0n ? <Approx planck={pos} decimals={decimals} symbol={symbol} move breakable /> : <Approx planck="0" decimals={decimals} symbol={symbol} breakable />}
                                    {posCount > 0 && <span className="ml-1 font-normal text-muted-foreground">({fmtInt(posCount)})</span>}
                                </span>
                            </div>
                            <div className="flex flex-wrap items-center justify-between gap-x-4">
                                <span className="inline-flex items-center gap-1.5">
                                    <Swatch color={BAR_NEG} />
                                    {negativeName}
                                </span>
                                <span className={cn('ml-auto max-w-full shrink-0 text-right font-semibold wrap-anywhere', neg > 0n && 'text-destructive')}>
                                    {neg > 0n ? <Approx planck={-neg} decimals={decimals} symbol={symbol} move breakable /> : <Approx planck="0" decimals={decimals} symbol={symbol} breakable />}
                                    {negCount > 0 && <span className="ml-1 font-normal text-muted-foreground">({fmtInt(negCount)})</span>}
                                </span>
                            </div>
                            <div className="mt-1 flex flex-wrap items-center justify-between gap-x-4 border-t pt-1">
                                <span className="text-muted-foreground">{netLabel}</span>
                                <span className={cn('ml-auto max-w-full shrink-0 text-right font-semibold wrap-anywhere', net > 0n ? 'text-good' : net < 0n ? 'text-destructive' : '')}>
                                    {net !== 0n ? <Approx planck={net} decimals={decimals} symbol={symbol} move breakable /> : <Approx planck="0" decimals={decimals} symbol={symbol} breakable />}
                                </span>
                            </div>
                        </div>
                    )
                },
            },
            legend: {
                bottom: 46,
                icon: 'circle',
                itemWidth: 8,
                itemHeight: 8,
                itemGap: 18,
                textStyle: {color: SUB, fontSize: 11},
            },
            grid: plotGrid({left: room, right: room, top: 20, bottom: 86}),
            dataZoom: [{type: 'inside'}, zoomRail(labels.length > 1)],
            xAxis: catAxis(labels),
            yAxis: valAxis(false) as never,
            series: [
                {
                    name: positiveName,
                    type: 'bar' as const,
                    stack: 'flow',
                    barMaxWidth: 24,
                    itemStyle: {color: BAR_POS, borderRadius: [3, 3, 0, 0]},
                    emphasis: {itemStyle: {color: GREEN}},
                    markLine: {
                        silent: true,
                        symbol: 'none',
                        label: {show: false},
                        lineStyle: {color: '#cbd1dc', type: 'solid' as const, width: 1},
                        data: [{yAxis: 0}],
                    },
                    data: positiveValues,
                },
                {
                    name: negativeName,
                    type: 'bar' as const,
                    stack: 'flow',
                    barMaxWidth: 24,
                    itemStyle: {color: BAR_NEG, borderRadius: [0, 0, 3, 3]},
                    emphasis: {itemStyle: {color: RED}},
                    data: negativeValues.map(v => (v > 0 ? -v : 0)),
                },
            ],
        },
        undefined,
        true
    )
    const indent = usePlotLeft(ref, note != null)
    if (note == null) return <div ref={ref} style={{'--h': `${height}px`} as CSSProperties} className={CHART_BOX} />
    return (
        <>
            <div ref={ref} style={{'--h': `${height}px`} as CSSProperties} className={CHART_BOX} />
            <div className="mt-2 text-xs text-dim" style={{paddingLeft: indent ?? 0, visibility: indent == null ? 'hidden' : undefined}}>
                {note}
            </div>
        </>
    )
}

export function SupplyProjectionChart({
    data,
    decimals,
    symbol,
    height = 360,
}: {
    data: SupplyProjectionData
    decimals: number
    symbol: string
    height?: number
}) {
    const chartTip = useChartTip()
    const hasFuture = data.plannedIssuance.length > 0 && data.projectedSupply.length > 0
    const actualSupplyMap = new Map(data.actualSupply.map(p => [p.ts, p.planck]))
    const projectedSupplyMap = new Map(data.projectedSupply.map(p => [p.ts, p.planck]))
    const allIssuance = hasFuture ? [...data.actualIssuance, ...data.plannedIssuance.slice(1)] : data.actualIssuance

    const rateAt = (ts: number) => {
        let rate = allIssuance[0].planck
        for (const p of allIssuance) {
            if (p.ts <= ts) rate = p.planck
            else break
        }
        return rate
    }

    const supplyYs = [...data.actualSupply, ...data.projectedSupply].map(p => p.y)
    const supplyMin = Math.min(...supplyYs)
    const supplyMax = Math.max(...supplyYs)
    // a flat supply line with scale:true forces sub-unit tick decimals that widen or collide
    const flatSupply = supplyMax - supplyMin < Math.max(1, supplyMax * 0.001)

    const legendPairs = [
        [
            {name: 'Actual issuance', icon: SOLID_LEGEND},
            {name: 'Actual supply', icon: SOLID_LEGEND},
        ],
        ...(hasFuture
            ? [
                  [
                      {name: 'Planned issuance', icon: DASHED_LEGEND},
                      {name: 'Projected supply', icon: DASHED_LEGEND},
                  ],
              ]
            : []),
    ]
    const initialTicks = supplyAxisTicks(data.startTs, data.endTs, 640)
    const baseBottom = 84
    const foldedBottom = hasFuture ? 112 : 84

    const baseOption: echarts.EChartsOption = {
        animation: false,
        tooltip: {
            ...TOOLTIP,
            formatter: (params: unknown) => {
                const list = (Array.isArray(params) ? params : [params]) as {value: [number, number]}[]
                if (list.length === 0) return ''
                const ts = list[0].value[0]
                const isHistorical = ts <= data.nowTs
                const ratePlanck = rateAt(ts)
                const supplyPlanck = isHistorical ? actualSupplyMap.get(ts) : projectedSupplyMap.get(ts)
                return chartTip(
                    <>
                        <div className="mb-1">{fmtUtcDay(ts)} (UTC)</div>
                        <div className="flex max-w-[min(360px,calc(100vw-48px))] flex-wrap items-center justify-between gap-x-4 whitespace-normal">
                            <span className="inline-flex items-center gap-1.5">
                                <Swatch color={SUPPORT} />
                                {isHistorical ? 'Actual issuance' : 'Planned issuance'}
                            </span>{' '}
                            <span className="ml-auto max-w-full shrink-0 text-right font-semibold wrap-anywhere">
                                <Approx planck={ratePlanck} decimals={decimals} symbol={`${symbol} / year`} breakable />
                            </span>
                        </div>
                        {supplyPlanck != null && (
                            <div className="flex max-w-[min(360px,calc(100vw-48px))] flex-wrap items-center justify-between gap-x-4 whitespace-normal">
                                <span className="inline-flex items-center gap-1.5">
                                    <Swatch color={GREEN} />
                                    {isHistorical ? 'Actual supply' : 'Projected supply'}
                                </span>{' '}
                                <span className="ml-auto max-w-full shrink-0 text-right font-semibold wrap-anywhere">
                                    <Approx planck={supplyPlanck} decimals={decimals} symbol={symbol} breakable />
                                </span>
                            </div>
                        )}
                    </>
                )
            },
        },
        legend: {
            bottom: 46,
            itemWidth: 16,
            itemHeight: 2,
            itemGap: 18,
            textStyle: {color: SUB, fontSize: 11},
            data: legendPairs.flat(),
        },
        grid: plotGrid({left: 0, right: 0, top: 14, bottom: baseBottom}),
        dataZoom: [
            {type: 'inside', filterMode: 'none'},
            {...zoomRail(data.actualSupply.length + data.projectedSupply.length > 2), filterMode: 'none'},
        ],
        xAxis: {
            type: 'time',
            min: data.startTs,
            max: data.endTs,
            axisLine: {lineStyle: {color: EDGE}},
            axisTick: {show: false},
            splitLine: {show: false},
            axisLabel: {
                color: SUB,
                fontSize: 11,
                customValues: initialTicks.ticks,
                formatter: (v: number) => formatSupplyTick(v, initialTicks.unit),
            },
        },
        yAxis: [
            {
                type: 'value',
                min: 0,
                splitNumber: 4,
                splitLine: {lineStyle: {color: EDGE}},
                axisLabel: {color: SUB, fontSize: 11, textMargin: [0, 8], formatter: fmtTick},
            },
            {
                type: 'value',
                scale: !flatSupply,
                splitNumber: 4,
                splitLine: {show: false},
                axisLabel: {color: SUB, fontSize: 11, textMargin: [0, 8], formatter: fmtTick},
            },
        ],
        series: [
            {
                name: 'Actual issuance',
                type: 'line',
                yAxisIndex: 0,
                z: 3,
                step: 'end',
                symbol: data.actualIssuance.length === 1 ? 'circle' : 'none',
                symbolSize: 8,
                lineStyle: {width: 2, color: SUPPORT},
                itemStyle: {color: SUPPORT},
                data: data.actualIssuance.map(p => [p.ts, p.y]),
                markLine: hasFuture
                    ? {z: 1, silent: true, symbol: 'none', label: {show: false}, lineStyle: {color: GRAY, type: 'dashed', width: 1}, data: [{xAxis: data.nowTs}]}
                    : undefined,
            },
            {
                name: 'Actual supply',
                type: 'line',
                yAxisIndex: 1,
                z: 3,
                symbol: data.actualSupply.length === 1 ? 'circle' : 'none',
                symbolSize: 8,
                lineStyle: {width: 2, color: GREEN},
                itemStyle: {color: GREEN},
                data: data.actualSupply.map(p => [p.ts, p.y]),
            },
            ...(hasFuture
                ? [
                      {
                          name: 'Planned issuance',
                          type: 'line' as const,
                          yAxisIndex: 0,
                          z: 2,
                          step: 'end' as const,
                          symbol: 'none',
                          lineStyle: {width: 2, color: SUPPORT, type: [6, 4] as number[]},
                          itemStyle: {color: SUPPORT},
                          data: data.plannedIssuance.map(p => [p.ts, p.y]),
                      },
                      {
                          name: 'Projected supply',
                          type: 'line' as const,
                          yAxisIndex: 1,
                          z: 2,
                          symbol: 'none',
                          lineStyle: {width: 2, color: GREEN, type: [6, 4] as number[]},
                          itemStyle: {color: GREEN},
                          data: data.projectedSupply.map(p => [p.ts, p.y]),
                      },
                  ]
                : []),
        ],
    }

    const ref = useChart(
        {
            baseOption,
            media: [
                {
                    query: {maxWidth: FOLD},
                    option: {
                        legend: {data: legendPairs.flatMap((pair, i) => (i > 0 ? ['\n', ...pair] : pair))},
                        grid: {bottom: foldedBottom, outerBounds: {bottom: foldedBottom}},
                    },
                },
                {
                    option: {
                        legend: {data: legendPairs.flat()},
                        grid: {bottom: baseBottom, outerBounds: {bottom: baseBottom}},
                    },
                },
            ],
        },
        undefined,
        true
    )

    useEffect(() => {
        const el = ref.current!
        const chart = echarts.getInstanceByDom(el)!
        const updateTicks = () => {
            if (chart.isDisposed()) return
            const [zoom] = (chart.getOption().dataZoom as {startValue?: number; endValue?: number}[] | undefined) ?? []
            const from = typeof zoom?.startValue === 'number' ? zoom.startValue : data.startTs
            const to = typeof zoom?.endValue === 'number' ? zoom.endValue : data.endTs
            const next = supplyAxisTicks(from, to, chart.getWidth())
            chart.setOption({
                xAxis: {
                    axisLabel: {
                        customValues: next.ticks,
                        formatter: (v: number) => formatSupplyTick(v, next.unit),
                    },
                },
            })
            placeWatermark(chart)
        }
        const onZoom = () => {
            requestAnimationFrame(updateTicks)
        }
        const ro = new ResizeObserver(updateTicks)
        ro.observe(el)
        chart.on('datazoom', onZoom)
        updateTicks()
        return () => {
            ro.disconnect()
            if (!chart.isDisposed()) chart.off('datazoom', onZoom)
        }
    }, [ref, data.startTs, data.endTs])

    const endYear = new Date(data.endTs).getUTCFullYear()
    return (
        <div className="@container [[data-fullscreen=true]_&]:flex [[data-fullscreen=true]_&]:min-h-0 [[data-fullscreen=true]_&]:flex-1 [[data-fullscreen=true]_&]:flex-col">
            <div
                ref={ref}
                role="img"
                aria-label={
                    hasFuture
                        ? `Actual annual ${symbol} issuance, planned annual issuance, actual supply and projected supply through ${endYear}`
                        : `Actual annual ${symbol} issuance and actual supply`
                }
                style={{'--h': `${height}px`} as CSSProperties}
                className={cn(CHART_BOX, hasFuture && '@max-[470px]:h-[calc(var(--h)+28px)]')}
            />
        </div>
    )
}

export function ThumbChart({
    dates,
    labels,
    values,
    tips,
    planck,
    parts,
    partsKind = 'bar',
    showShares = true,
    overlay,
    range,
    signed = false,
    decimals,
    symbol,
    name,
    kind,
    integer = false,
    percent = false,
    height = 156,
}: {
    dates: string[]
    labels: string[]
    values: (number | null)[]
    tips?: string[]
    planck?: string[]
    parts?: StackedPart[]
    partsKind?: 'bar' | 'area' | 'lines'
    showShares?: boolean
    overlay?: OverlaySeries
    range?: RangeSeries
    signed?: boolean
    decimals?: number
    symbol?: string
    name: string
    kind: 'line' | 'bar'
    integer?: boolean
    percent?: boolean
    height?: number
}) {
    const room = catRoom(labels)
    const chartTip = useChartTip()
    const isAmount = planck != null && decimals != null && symbol != null
    const flat = isFlatSeries(values)
    const swatchColor = kind === 'bar' ? ACCENT_SOFT : ACCENT
    const shadowPointer = Boolean((parts && partsKind === 'bar') || overlay || range || (!parts && kind === 'bar'))
    const ref = useChart({
        animation: false,
        tooltip: {
            ...TOOLTIP,
            ...(shadowPointer ? {axisPointer: {type: 'shadow' as const, shadowStyle: {color: SUB_FILL}}} : {}),
            formatter: (params: unknown) => {
                const [{dataIndex: i}] = (Array.isArray(params) ? params : [params]) as {dataIndex: number}[]
                if (parts) {
                    return chartTip(
                        <div className="max-w-[min(320px,calc(100vw-48px))] whitespace-normal">
                            <div className="mb-1">{dates[i]} (UTC)</div>
                            <div className="mb-1 flex flex-wrap items-center justify-between gap-x-4">
                                <span className="text-muted-foreground">{name}</span>
                                <span className="ml-auto max-w-full shrink-0 text-right font-semibold wrap-anywhere">
                                    {isAmount ? <Approx planck={planck[i]} decimals={decimals} symbol={symbol} breakable /> : tips ? tips[i] : fmtInt(values[i] ?? 0)}
                                </span>
                            </div>
                            {parts.map(p => (
                                <div key={p.name} className="flex flex-wrap items-center justify-between gap-x-4">
                                    <span className="inline-flex items-center gap-1.5">
                                        <Swatch color={p.color} />
                                        {p.name}
                                    </span>
                                    <span className="ml-auto max-w-full shrink-0 text-right font-semibold wrap-anywhere">
                                        {isAmount && p.planck ? <Approx planck={p.planck[i]} decimals={decimals} symbol={symbol} breakable /> : p.tips ? p.tips[i] : fmtInt(p.values[i])}
                                        {showShares && (
                                            <>
                                                {' '}
                                                <span className="font-normal text-muted-foreground">({p.shares[i]})</span>
                                            </>
                                        )}
                                    </span>
                                </div>
                            ))}
                        </div>
                    )
                }
                if (overlay) {
                    const raw = planck != null ? BigInt(planck[i]) : null
                    const overlayIsAmount = overlay.planck != null && decimals != null && symbol != null
                    const barColor = signed && raw != null ? (raw < 0n ? BAR_NEG : BAR_POS) : ACCENT_SOFT
                    const valTone = signed && raw != null ? (raw > 0n ? 'text-good' : raw < 0n ? 'text-destructive' : '') : ''
                    return chartTip(
                        <>
                            <div className="mb-1">{dates[i]} (UTC)</div>
                            <div className="flex max-w-[min(320px,calc(100vw-48px))] flex-wrap items-center justify-between gap-x-4 whitespace-normal">
                                <span className="inline-flex items-center gap-1.5">
                                    <Swatch color={barColor} />
                                    {name}
                                </span>{' '}
                                <span className={cn('ml-auto max-w-full shrink-0 text-right font-semibold wrap-anywhere', valTone)}>
                                    {isAmount ? <Approx planck={planck[i]} decimals={decimals} symbol={symbol} move={signed} breakable /> : (tips?.[i] ?? fmtInt(values[i] ?? 0))}
                                </span>
                            </div>
                            <div className="flex max-w-[min(320px,calc(100vw-48px))] flex-wrap items-center justify-between gap-x-4 whitespace-normal">
                                <span className="inline-flex items-center gap-1.5">
                                    <Swatch color={overlay.color} />
                                    {overlay.name}
                                </span>{' '}
                                <span className="ml-auto max-w-full shrink-0 text-right font-semibold wrap-anywhere">
                                    {overlayIsAmount ? <Approx planck={overlay.planck![i]} decimals={decimals} symbol={symbol} breakable /> : (overlay.tips?.[i] ?? fmtInt(overlay.values[i]))}
                                </span>
                            </div>
                        </>
                    )
                }
                if (range) {
                    return chartTip(
                        <>
                            <div className="mb-1">{dates[i]} (UTC)</div>
                            <div className="flex max-w-[min(320px,calc(100vw-48px))] flex-wrap items-center justify-between gap-x-4 whitespace-normal">
                                <span className="inline-flex items-center gap-1.5">
                                    <Swatch color={ACCENT} />
                                    {name}
                                </span>
                                <span className="ml-auto max-w-full shrink-0 text-right font-semibold wrap-anywhere">{tips?.[i] ?? values[i]}</span>
                            </div>
                            <div className="mt-0.5 flex max-w-[min(320px,calc(100vw-48px))] flex-wrap items-center justify-between gap-x-4 whitespace-normal">
                                <span className="text-muted-foreground">High</span>
                                <span className="ml-auto max-w-full shrink-0 text-right font-semibold wrap-anywhere">{range.highTips[i]}</span>
                            </div>
                            <div className="flex max-w-[min(320px,calc(100vw-48px))] flex-wrap items-center justify-between gap-x-4 whitespace-normal">
                                <span className="text-muted-foreground">Low</span>
                                <span className="ml-auto max-w-full shrink-0 text-right font-semibold wrap-anywhere">{range.lowTips[i]}</span>
                            </div>
                        </>
                    )
                }
                return chartTip(
                    <>
                        <div className="mb-1">{dates[i]} (UTC)</div>
                        <div className="flex max-w-[min(320px,calc(100vw-48px))] flex-wrap items-center justify-between gap-x-4 whitespace-normal">
                            <span className="inline-flex items-center gap-1.5">
                                <Swatch color={swatchColor} />
                                {name}
                            </span>
                            <span className="ml-auto max-w-full shrink-0 text-right font-semibold wrap-anywhere">
                                {isAmount ? <Approx planck={planck[i]} decimals={decimals} symbol={symbol} breakable /> : (tips?.[i] ?? values[i])}
                            </span>
                        </div>
                    </>
                )
            },
        },
        grid: plotGrid({left: room, right: room, top: 8, bottom: 0}),
        xAxis: catAxis(labels),
        yAxis: (overlay?.dualAxis
            ? [
                  {
                      ...(valAxis(false) as object),
                      splitNumber: 2,
                      ...(integer ? {minInterval: 1} : {}),
                  },
                  {type: 'value', show: false, ...(integer ? {minInterval: 1} : {})},
              ]
            : percent
              ? kind === 'line' && !parts
                  ? percentAxis(values, 2)
                  : percentBarAxis(2)
              : {
                    ...(valAxis(kind === 'line' && !parts && !overlay && !range && !flat) as object),
                    splitNumber: 2,
                    ...(integer ? {minInterval: 1} : {}),
                }) as never,
        series: parts
            ? partsKind === 'area'
                ? parts.map(p => ({
                      name: p.name,
                      type: 'line' as const,
                      stack: 'total',
                      cursor: 'pointer',
                      smooth: 0.2,
                      ...lineSymbol(p.values),
                      lineStyle: {width: 1.5, color: p.color},
                      itemStyle: {color: p.color},
                      areaStyle: {opacity: 0.35, color: p.color},
                      data: p.values,
                  }))
                : parts.map(p => ({
                      name: p.name,
                      type: 'bar' as const,
                      stack: 'total',
                      cursor: 'pointer',
                      barMaxWidth: 14,
                      itemStyle: {color: p.color},
                      data: p.values,
                  }))
            : overlay
              ? [
                    {
                        name,
                        type: 'bar' as const,
                        yAxisIndex: 0,
                        cursor: 'pointer',
                        barMaxWidth: 14,
                        itemStyle: {color: signed ? BAR_POS : ACCENT_SOFT, borderRadius: [2, 2, 0, 0]},
                        data: signed && planck != null ? signedBarData(values.map(v => v ?? 0), planck, 2) : values,
                    },
                    {
                        name: overlay.name,
                        type: 'line' as const,
                        yAxisIndex: overlay.dualAxis ? 1 : 0,
                        cursor: 'pointer',
                        z: 3,
                        smooth: 0.2,
                        ...lineSymbol(overlay.values),
                        lineStyle: {width: 2, color: overlay.color},
                        itemStyle: {color: overlay.color},
                        data: overlay.values,
                    },
                ]
              : range
                ? [
                      {
                          name,
                          type: 'line' as const,
                          z: 4,
                          cursor: 'pointer',
                          ...lineSymbol(values),
                          lineStyle: {width: 2, color: ACCENT},
                          itemStyle: {color: ACCENT},
                          data: values,
                      },
                      {
                          name: 'Range',
                          type: 'custom' as const,
                          z: 2,
                          clip: true,
                          cursor: 'pointer',
                          encode: {x: 0, y: [1, 2]},
                          renderItem: renderRangeBar(true),
                          data: range.lows.map((lo, i) => [i, lo, range.highs[i]]),
                      },
                  ]
                : kind === 'bar'
                  ? [
                        {
                            name,
                            type: 'bar' as const,
                            cursor: 'pointer',
                            barMaxWidth: 14,
                            itemStyle: {color: ACCENT_SOFT, borderRadius: [2, 2, 0, 0]},
                            emphasis: {itemStyle: {color: ACCENT}},
                            data: values,
                        },
                    ]
                  : [
                        {
                            name,
                            type: 'line' as const,
                            cursor: 'pointer',
                            smooth: 0.2,
                            ...lineSymbol(values),
                            lineStyle: {width: 2, color: ACCENT},
                            itemStyle: {color: ACCENT},
                            areaStyle: {opacity: 0.08, color: ACCENT},
                            data: values,
                        },
                    ],
    })
    return <div ref={ref} style={{height}} />
}

export interface ComboSeries {
    name: string
    type: 'line' | 'bar'
    color: string
    values: number[]
    // what the tooltip prints for each value
    tips: string[]
    // series of one type sharing a stack pile up
    stack?: string
    area?: boolean
}

// a line steps, each label holding its own value across its band rather than
// sloping into the next.
// total names a figure the tooltip leads with, one per label
// where the plot starts, in pixels from the chart's left edge. echarts keeps
// the grid rect to itself, so this walks in from the first category's centre
// until the point leaves the grid
function plotLeft(chart: echarts.ECharts): number {
    const [x0, y0] = chart.convertToPixel({gridIndex: 0}, [0, 0])
    let [out, inside] = [0, x0]
    while (inside - out > 0.25) {
        const x = (out + inside) / 2
        if (chart.containPixel({gridIndex: 0}, [x, y0 - 1])) inside = x
        else out = x
    }
    return inside
}

export function ComboChart({labels, series, total, note, height = 380}: {labels: string[]; series: ComboSeries[]; total?: {name: string; tips: string[]}; note: string; height?: number}) {
    // unknown until the first frame lays the plot out
    const [indent, setIndent] = useState<number | null>(null)
    const room = catRoom(labels)
    const ref = useChart({
        tooltip: {
            ...TOOLTIP,
            formatter: (params: unknown) => {
                const list = params as {dataIndex: number; axisValueLabel: string; seriesIndex: number}[]
                const i = list[0].dataIndex
                const head = total ? `<div>${total.name}: <b>${total.tips[i]}</b></div>` : ''
                return `<div style="margin-bottom:4px">${list[0].axisValueLabel} (UTC)</div>${head}${list.map(p => tipRow(series[p.seriesIndex].color, series[p.seriesIndex].name, series[p.seriesIndex].tips[i])).join('')}`
            },
        },
        legend: {
            bottom: 44,
            icon: 'circle',
            itemWidth: 8,
            itemHeight: 8,
            textStyle: {color: SUB, fontSize: 11},
        },
        grid: plotGrid({left: room, right: room, top: 12, bottom: 84}),
        dataZoom: [{type: 'inside'}, zoomRail(labels.length > 1)],
        xAxis: catAxis(labels),
        yAxis: valAxis() as never,
        series: series.map((s, i) =>
            s.type === 'line'
                ? {
                      name: s.name,
                      type: 'line' as const,
                      step: 'middle' as const,
                      stack: s.stack,
                      // a layer at zero runs along the top of the one under
                      // it, so the lower layer paints last and keeps its edge
                      z: 2 + series.length - i,
                      ...lineSymbol(s.values),
                      lineStyle: {width: 2, color: s.color},
                      itemStyle: {color: s.color},
                      areaStyle: s.area ? {opacity: 0.18, color: s.color} : undefined,
                      data: s.values,
                  }
                : {
                      name: s.name,
                      type: 'bar' as const,
                      stack: s.stack,
                      barMaxWidth: 14,
                      itemStyle: {color: s.color},
                      data: s.values,
                  }
        ),
    }, undefined, true)
    // the note lines up with the plot, which moves with the widest value axis
    // label, so it reads the plot's place on every frame
    useEffect(() => {
        const chart = echarts.getInstanceByDom(ref.current!)!
        const align = () => setIndent(plotLeft(chart))
        chart.on('rendered', align)
        // useChart disposes the instance first when both unmount
        return () => {
            if (!chart.isDisposed()) chart.off('rendered', align)
        }
    }, [ref])
    return (
        <>
            <div ref={ref} style={{'--h': `${height}px`} as CSSProperties} className={CHART_BOX} />
            <div className="mt-2 text-xs text-dim" style={{paddingLeft: indent ?? 0, visibility: indent == null ? 'hidden' : undefined}}>
                {note}
            </div>
        </>
    )
}

export interface LineSeries {
    name: string
    values: number[]
    // what the tooltip prints for each value
    tips: string[]
    color?: string
    area?: boolean
}

export function LinesChart({labels, series, height = 210, dualAxis = false}: {labels: string[]; series: LineSeries[]; height?: number; dualAxis?: boolean}) {
    const room = catRoom(labels)
    const ref = useChart({
        tooltip: {...TOOLTIP},
        legend: series.length > 1 ? {top: 0, right: 0, icon: 'circle', itemWidth: 8, itemHeight: 8, textStyle: {color: SUB, fontSize: 11}} : undefined,
        grid: plotGrid({left: room, right: room, top: series.length > 1 ? 28 : 12}),
        xAxis: catAxis(labels),
        yAxis: dualAxis ? ([valAxis(), {...valAxis(), splitLine: {show: false}}] as never) : (valAxis() as never),
        series: series.map((s, i) => ({
            name: s.name,
            type: 'line' as const,
            smooth: 0.35,
            ...lineSymbol(s.values),
            yAxisIndex: dualAxis ? i : 0,
            lineStyle: {width: 2, color: s.color ?? (i === 0 ? ACCENT : GRAY)},
            itemStyle: {color: s.color ?? (i === 0 ? ACCENT : GRAY)},
            areaStyle: s.area ? {opacity: 0.08} : undefined,
            tooltip: {valueFormatter: (_: unknown, dataIndex: number) => s.tips[dataIndex]},
            data: s.values,
        })),
    }, undefined, true)
    return <div ref={ref} style={{'--h': `${height}px`} as CSSProperties} className={CHART_BOX} />
}

export function PoolPriceVolumeChart({
    dates,
    labels,
    prices,
    volumes,
    priceTips,
    volumeTips,
    priceLabel = 'Price (USD)',
    className,
}: {
    dates: string[]
    labels: string[]
    prices: (number | null)[]
    volumes: (number | null)[]
    priceTips: string[]
    volumeTips: string[]
    priceLabel?: string
    className?: string
}) {
    const room = catRoom(labels)
    const chartTip = useChartTip()
    const flat = isFlatSeries(prices)
    const usdTick = (v: number) => `$${fmtTick(v)}`
    const ref = useChart(
        {
            tooltip: {
                ...TOOLTIP,
                axisPointer: {type: 'shadow' as const, shadowStyle: {color: SUB_FILL}},
                formatter: (params: unknown) => {
                    const list = (Array.isArray(params) ? params : [params]) as {dataIndex: number}[]
                    const i = list[0]?.dataIndex
                    if (i == null || i < 0 || i >= dates.length) return ''
                    return chartTip(
                        <>
                            <div className="mb-1">{dates[i]} (UTC)</div>
                            <div className="flex max-w-[min(360px,calc(100vw-48px))] flex-wrap items-center justify-between gap-x-4 whitespace-normal">
                                <span className="inline-flex items-center gap-1.5">
                                    <Swatch color={ACCENT} />
                                    {priceLabel}
                                </span>{' '}
                                <span className="ml-auto max-w-full shrink-0 text-right font-semibold wrap-anywhere">{priceTips[i]}</span>
                            </div>
                            <div className="flex max-w-[min(360px,calc(100vw-48px))] flex-wrap items-center justify-between gap-x-4 whitespace-normal">
                                <span className="inline-flex items-center gap-1.5">
                                    <Swatch color={ACCENT_SOFT} />
                                    Volume (USD)
                                </span>{' '}
                                <span className="ml-auto max-w-full shrink-0 text-right font-semibold wrap-anywhere">{volumeTips[i]}</span>
                            </div>
                        </>
                    )
                },
            },
            grid: plotGrid({left: room, right: room, top: 8}),
            xAxis: catAxis(labels),
            yAxis: [
                {
                    ...(valAxis(!flat) as object),
                    splitNumber: 3,
                    axisLabel: {color: SUB, fontSize: 11, textMargin: [0, 8], formatter: usdTick},
                },
                {
                    ...(valAxis(false) as object),
                    splitNumber: 3,
                    splitLine: {show: false},
                    axisLabel: {color: SUB, fontSize: 11, textMargin: [0, 8], formatter: usdTick},
                },
            ] as never,
            series: [
                {
                    name: 'Volume (USD)',
                    type: 'bar' as const,
                    yAxisIndex: 1,
                    barMaxWidth: 10,
                    z: 1,
                    itemStyle: {color: ACCENT_SOFT, borderRadius: [2, 2, 0, 0]},
                    emphasis: {itemStyle: {color: ACCENT}},
                    data: volumes,
                },
                {
                    name: priceLabel,
                    type: 'line' as const,
                    yAxisIndex: 0,
                    smooth: 0.25,
                    ...lineSymbol(prices),
                    z: 3,
                    lineStyle: {width: 2, color: ACCENT},
                    itemStyle: {color: ACCENT},
                    areaStyle: {opacity: 0.06, color: ACCENT},
                    data: prices,
                },
            ],
        },
        undefined,
        true
    )
    return <div ref={ref} className={cn('h-[152px] sm:h-[186px] [[data-fullscreen=true]_&]:min-h-0 [[data-fullscreen=true]_&]:flex-1', className)} />
}

export interface StackSeries {
    name: string
    color: string
    values: number[]
    // what the tooltip prints for each value
    tips: string[]
}

// a tooltip row, a square of the bar's colour, its name and the value to the right
const tipRow = (color: string, name: string, value: string) =>
    `<div><span style="display:inline-block;width:9px;height:9px;margin-right:6px;border-radius:2px;background:${color}"></span>${name}<span style="float:right;margin-left:20px;font-weight:600">${value}</span></div>`

// stacked bars with each stack's total written on top. axis brings in a
// value axis from zero to one round step past the tallest stack
export function StackChart({
    labels,
    series,
    totals,
    axis = false,
    height = 172,
}: {
    labels: string[]
    series: StackSeries[]
    totals: string[]
    axis?: boolean
    height?: number
}) {
    const barWidth = 14
    const room = catRoom(labels)
    // every bar keeps its label, two neighbours too wide to sit side by side
    // under their bars break after the dash
    const widths = labels.map(l => echarts.format.getTextRect(l, LABEL_FONT).width)
    const crowded = labels.length * Math.max(0, ...widths.slice(1).map((w, i) => (w + widths[i]) / 2 + 4)) + (axis ? 24 : 0)
    const x = catAxis(labels) as {axisLabel: object}
    const ref = useChart({
        tooltip: {
            ...TOOLTIP,
            axisPointer: {type: 'shadow', shadowStyle: {color: SUB_FILL}},
            formatter: (params: unknown) => {
                const [p] = params as {dataIndex: number; axisValueLabel: string}[]
                return `<div style="margin-bottom:4px">${p.axisValueLabel}</div>${series.map(s => tipRow(s.color, s.name, s.tips[p.dataIndex])).join('')}`
            },
        },
        grid: plotGrid({left: room, right: room, top: 22}),
        xAxis: {...x, axisLabel: {...x.axisLabel, interval: 0}},
        media: [{query: {maxWidth: crowded}, option: {xAxis: {axisLabel: {formatter: (label: string) => label.replace('-', '-\n')}}}}],
        yAxis: axis
            ? {type: 'value', minInterval: 1, splitNumber: 1, axisLine: {show: true, lineStyle: {color: EDGE}}, splitLine: {show: false}, axisLabel: {color: SUB, fontSize: 11, textMargin: [0, 8]}}
            : {type: 'value', show: false},
        series: [
            ...series.map(s => ({type: 'bar' as const, name: s.name, stack: 'all', barWidth, itemStyle: {color: s.color}, data: s.values})),
            // an empty bar on top of each stack carries its total
            {
                type: 'bar' as const,
                name: 'total',
                stack: 'all',
                barWidth,
                tooltip: {show: false},
                label: {show: true, position: 'top' as const, color: '#1a1c22', fontSize: 12, fontWeight: 500, formatter: ({dataIndex}: {dataIndex: number}) => totals[dataIndex]},
                data: labels.map(() => 0),
            },
        ],
    })
    return <div ref={ref} style={{height}} />
}

export interface RingSlice {
    label: string
    value: number
    color: string
    tip: ReactNode
    silent?: boolean
}

// a ring of shares with the whole written in its hole
export function RingChart({
    slices,
    total,
    unit,
    sizeClassName = 'size-42',
    activeIndex,
    onHoverIndex,
}: {
    slices: RingSlice[]
    total: string
    unit: string
    sizeClassName?: string
    activeIndex?: number | null
    onHoverIndex?: (index: number | null) => void
}) {
    const chartTip = useChartTip()
    const interactive = activeIndex !== undefined || onHoverIndex != null
    const onHoverRef = useRef(onHoverIndex)
    onHoverRef.current = onHoverIndex
    const slicesRef = useRef(slices)
    slicesRef.current = slices
    const ref = useChart({
        tooltip: {
            ...TOOLTIP,
            trigger: 'item',
            confine: false,
            position: (point, _params, el, _rect, size) => {
                const host = el instanceof HTMLElement ? el.parentElement : null
                if (!host) return point
                const box = host.getBoundingClientRect()
                const card = host.closest('.group\\/card, [data-slot=card]')?.getBoundingClientRect()
                const [w, h] = size.contentSize
                const pad = 6
                const leftBound = Math.max(pad, (card?.left ?? 0) + pad)
                const rightBound = Math.min(document.documentElement.clientWidth - pad, (card?.right ?? Infinity) - pad)
                const topBound = Math.max(pad, (card?.top ?? 0) + pad)
                const bottomBound = Math.min(document.documentElement.clientHeight - pad, (card?.bottom ?? Infinity) - pad)
                const minX = leftBound - box.left
                const maxX = Math.max(minX, rightBound - box.left - w)
                const minY = topBound - box.top
                const maxY = Math.max(minY, bottomBound - box.top - h)
                return [Math.max(minX, Math.min(point[0] + 12, maxX)), Math.max(minY, Math.min(point[1] - h / 2, maxY))]
            },
            formatter: (params: unknown) => {
                const s = slices[(params as {dataIndex: number}).dataIndex]
                if (!s || s.silent) return ''
                return chartTip(
                    <div className="flex max-w-[min(216px,calc(100vw-100px))] flex-wrap items-center justify-between gap-x-4 gap-y-0.5 whitespace-normal">
                        <span className="inline-flex min-w-0 max-w-full items-center gap-1.5">
                            <Swatch color={s.color} />
                            <span className="min-w-0 wrap-anywhere">{s.label}</span>
                        </span>
                        <span className="ml-auto max-w-full shrink-0 text-right font-semibold wrap-anywhere">{s.tip}</span>
                    </div>
                )
            },
        },
        series: [
            {
                type: 'pie',
                radius: ['78%', '100%'],
                label: {show: false},
                emphasis: interactive ? {scale: false, focus: 'self'} : {scale: false},
                ...(interactive ? {blur: {itemStyle: {opacity: 0.32}}} : {}),
                data: slices.map(s => ({
                    name: s.label,
                    value: s.value,
                    itemStyle: {color: s.color},
                    ...(s.silent ? {silent: true, tooltip: {show: false}, emphasis: {disabled: true}} : {}),
                })),
            },
        ],
    })
    useEffect(() => {
        if (!onHoverIndex || !ref.current) return
        const chart = echarts.getInstanceByDom(ref.current)
        if (!chart) return
        const over = (params: {dataIndex?: number}) => {
            const idx = params.dataIndex
            if (idx == null || slicesRef.current[idx]?.silent) return
            onHoverRef.current?.(idx)
        }
        const out = () => onHoverRef.current?.(null)
        chart.on('mouseover', over)
        chart.on('globalout', out)
        return () => {
            if (chart.isDisposed()) return
            chart.off('mouseover', over)
            chart.off('globalout', out)
        }
    }, [ref, Boolean(onHoverIndex)])
    useEffect(() => {
        if (activeIndex === undefined || !ref.current) return
        const chart = echarts.getInstanceByDom(ref.current)
        if (!chart || chart.isDisposed()) return
        chart.dispatchAction({type: 'downplay', seriesIndex: 0})
        if (activeIndex != null && !slicesRef.current[activeIndex]?.silent) {
            chart.dispatchAction({type: 'highlight', seriesIndex: 0, dataIndex: activeIndex})
        }
    }, [ref, activeIndex])
    return (
        <div className={cn('relative shrink-0', sizeClassName)}>
            <div ref={ref} className="size-full" />
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-[17px] font-semibold">{total}</span>
                <span className="text-xs text-muted-foreground">{unit}</span>
            </div>
        </div>
    )
}

// --good and --destructive mixed 45% into white
const LIGHT_GOOD = '#aedbb0'
const LIGHT_BAD = '#faaaa4'
const HOLLOW = '#d5d8dd'

const GRID_ROWS = 5
const GRID_STEP = 18
const GRID_PAD = 6
const HALF = 5
// the line around a delegated vote's square
const STROKE = 1.5

/** One square drawn the way a referendum's cell is. */
export function GridSwatch({vote, delegated}: {vote: GridVote; delegated: boolean}) {
    const style =
        vote === 'split'
            ? {background: `linear-gradient(135deg, ${LIGHT_GOOD} 50%, ${LIGHT_BAD} 50%)`}
            : vote === null
              ? {border: `1px solid ${HOLLOW}`, background: '#fff'}
              : delegated
                ? {border: `${STROKE}px solid ${vote === 'aye' ? GREEN : RED}`, background: '#fff'}
                : {background: vote === 'aye' ? LIGHT_GOOD : vote === 'nay' ? LIGHT_BAD : EDGE}
    return <span className="block size-2.5 rounded-[2px]" style={style} />
}

// insets a stroked square by half its line to keep the line in the box
const inset = (box: {x: number; y: number; width: number; height: number; r: number}, line: number) => ({...box, x: box.x + line / 2, y: box.y + line / 2, width: box.width - line, height: box.height - line})

function gridSquare(x: number, y: number, vote: GridVote, delegated: boolean) {
    const box = {x: x - HALF, y: y - HALF, width: HALF * 2, height: HALF * 2, r: 2}
    switch (vote) {
        case 'split':
            return {
                type: 'group',
                children: [
                    {type: 'rect', shape: box, style: {fill: LIGHT_GOOD}},
                    {type: 'polygon', shape: {points: [[x + HALF, y - HALF], [x + HALF, y + HALF], [x - HALF, y + HALF]]}, style: {fill: LIGHT_BAD}},
                ],
            }
        case null:
            return {type: 'rect', shape: inset(box, 1), style: {fill: '#fff', stroke: HOLLOW, lineWidth: 1}}
        default:
            return delegated
                ? {type: 'rect', shape: inset(box, STROKE), style: {fill: '#fff', stroke: vote === 'aye' ? GREEN : RED, lineWidth: STROKE}}
                : {type: 'rect', shape: box, style: {fill: vote === 'aye' ? LIGHT_GOOD : vote === 'nay' ? LIGHT_BAD : EDGE}}
    }
}

// five referenda to a column in index order, the columns that do not fit
// scroll like any chart, opening on the newest
export function VoteGrid({cells}: {cells: GridCell[]}) {
    const router = useRouter()
    const [width, setWidth] = useState(0)
    const cols = Math.ceil(cells.length / GRID_ROWS)
    const fit = Math.max(1, Math.floor((width - GRID_PAD * 2) / GRID_STEP))
    const span = Math.max(cols, fit)
    const scrolls = width > 0 && cols > fit
    const chartTip = useChartTip()
    const ref = useChart(
        {
            animation: false,
            tooltip: {
                ...TOOLTIP,
                trigger: 'item',
                formatter: (params: unknown) => {
                    const c = cells[(params as {dataIndex: number}).dataIndex]
                    return chartTip(
                        <>
                            <div className="mb-1 max-w-72 whitespace-normal">
                                #{c.index}
                                {c.title && ` · ${c.title}`}
                            </div>
                            {c.facts.map(g => (
                                <section key={g.label} className="not-first:mt-2">
                                    {g.label && <h4 className="mb-0.5 font-semibold">{g.label}</h4>}
                                    <dl className="grid grid-cols-[auto_auto] gap-x-5">
                                        {g.rows.map(([name, value]) => (
                                            <div key={name} className="contents">
                                                <dt className="text-muted-foreground">{name}</dt>
                                                <dd className="text-right font-semibold">{value}</dd>
                                            </div>
                                        ))}
                                    </dl>
                                </section>
                            ))}
                        </>
                    )
                },
            },
            grid: {left: GRID_PAD, right: GRID_PAD, top: GRID_PAD, height: GRID_ROWS * GRID_STEP - GRID_PAD * 2},
            xAxis: {type: 'value', min: -0.5, max: span - 0.5, show: false},
            yAxis: {type: 'value', min: -0.5, max: GRID_ROWS - 0.5, inverse: true, show: false},
            dataZoom: [
                {type: 'inside', disabled: !scrolls, zoomLock: true, filterMode: 'none', startValue: span - fit - 0.5, endValue: span - 0.5},
                {
                    type: 'slider',
                    show: scrolls,
                    zoomLock: true,
                    filterMode: 'none',
                    bottom: 12,
                    height: 10,
                    borderColor: 'transparent',
                    backgroundColor: '#f1f2f5',
                    fillerColor: 'rgba(8,145,178,.10)',
                    handleSize: 14,
                    handleStyle: {color: '#fff', borderColor: GRAY},
                    moveHandleSize: 0,
                    showDetail: false,
                    brushSelect: false,
                    showDataShadow: false,
                },
            ],
            series: [
                {
                    type: 'custom',
                    clip: true,
                    cursor: 'pointer',
                    data: cells.map((c, i) => [Math.floor(i / GRID_ROWS), i % GRID_ROWS]),
                    renderItem: ((params: {dataIndex: number}, api: {value: (dim: number) => number; coord: (v: number[]) => number[]}) => {
                        const [x, y] = api.coord([api.value(0), api.value(1)])
                        return gridSquare(x, y, cells[params.dataIndex].vote, cells[params.dataIndex].delegated)
                    }) as never,
                },
            ],
        },
        i => router.push(`/referendum/${cells[i].index}`)
    )
    useEffect(() => {
        const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width))
        ro.observe(ref.current!)
        return () => ro.disconnect()
    }, [ref])
    return <div ref={ref} style={{height: GRID_ROWS * GRID_STEP + (scrolls ? 34 : 0)}} />
}

// --delegate and --delegated from globals.css
const DELEGATE_COLOR = '#9cd3e0'
const DELEGATED_COLOR = '#d6a77a'
const CAPITAL_COLOR = tint(ACCENT, 0.65)
const VOTES_COLOR = tint(SUPPORT, 0.5)
const TURNOUT_COLOR = tint(SUPPORT, 0.45)

export interface TrackBarSeries {
    name: string
    color: string
    data: (string | number)[]
    shares?: Share[]
}

export function TrackBarsChart({
    labels,
    series,
    unit,
    percent = false,
    height = 276,
}: {
    labels: string[]
    series: TrackBarSeries[]
    unit?: {decimals: number; symbol: string}
    percent?: boolean
    height?: number
}) {
    const chartTip = useChartTip()
    const tipOf = (s: TrackBarSeries, i: number) =>
        s.shares ? fmtPct(...s.shares[i]) : unit ? <Approx planck={String(s.data[i])} decimals={unit.decimals} symbol={unit.symbol} /> : fmtInt(s.data[i])
    const dataOf = (s: TrackBarSeries) =>
        s.shares ? s.shares.map(([p, w]) => pctToNum(p, w)) : s.data.map(v => (unit ? planckToNum(String(v), unit.decimals) : Number(v)))
    const ref = useChart({
        animation: false,
        tooltip: {
            ...TOOLTIP,
            axisPointer: {type: 'shadow', shadowStyle: {color: SUB_FILL}},
            formatter: (params: unknown) => {
                const [{dataIndex: i}] = params as {dataIndex: number}[]
                return chartTip(
                    <>
                        <div className="mb-1">{labels[i]}</div>
                        {series.map(s => (
                            <div key={s.name}>
                                <Swatch color={s.color} /> <span className="ml-0.5">{s.name}</span>
                                <span className="float-right ml-5 font-semibold">{tipOf(s, i)}</span>
                            </div>
                        ))}
                    </>
                )
            },
        },
        grid: plotGrid({right: 20, top: 6, bottom: 4}),
        xAxis: {
            type: 'value',
            minInterval: unit || percent ? undefined : 1,
            splitNumber: 4,
            axisLine: {show: false},
            axisTick: {show: false},
            splitLine: {lineStyle: {color: EDGE}},
            axisLabel: {color: SUB, fontSize: 11, textMargin: [6, 0], formatter: percent ? (v: number) => `${fmtTick(v)}%` : fmtTick},
        },
        yAxis: {
            type: 'category',
            inverse: true,
            data: labels,
            axisLine: {lineStyle: {color: EDGE}},
            axisTick: {show: false},
            axisLabel: {color: '#1a1c22', fontSize: 12, textMargin: [0, 10]},
        },
        media: [
            {
                query: {maxWidth: 360},
                option: {
                    xAxis: {splitNumber: 2},
                    yAxis: {axisLabel: {fontSize: 11, textMargin: [0, 8]}},
                },
            },
        ],
        series: series.map(s => ({
            name: s.name,
            type: 'bar' as const,
            barWidth: 7,
            barGap: '35%',
            itemStyle: {color: s.color, borderRadius: [0, 2, 2, 0]},
            data: dataOf(s),
        })),
    })
    return (
        <div>
            <div ref={ref} style={{height}} />
            {series.length > 1 && (
                <div className="mt-2 flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-xs text-muted-foreground">
                    {series.map(s => (
                        <span key={s.name} className="inline-flex items-center gap-1.5">
                            <Swatch color={s.color} />
                            {s.name}
                        </span>
                    ))}
                </div>
            )}
        </div>
    )
}

export interface DelegationTrackPoint {
    name: string
    delegators: number
    delegates: number
    capital: string
    votes: string
}

export function TrackDelegationCharts({tracks, decimals, symbol}: {tracks: DelegationTrackPoint[]; decimals: number; symbol: string}) {
    const labels = tracks.map(t => t.name)
    return (
        <div className="mb-4 grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
            <Card className="min-w-0 gap-3 py-4 [--card-spacing:--spacing(5)]">
                <CardHeader>
                    <CardTitle className="text-sm font-semibold">Track Delegation</CardTitle>
                </CardHeader>
                <CardContent>
                    <TrackBarsChart
                        labels={labels}
                        unit={{decimals, symbol}}
                        series={[
                            {name: 'Capital', color: CAPITAL_COLOR, data: tracks.map(t => t.capital)},
                            {name: 'Votes', color: VOTES_COLOR, data: tracks.map(t => t.votes)},
                        ]}
                    />
                </CardContent>
            </Card>
            <Card className="min-w-0 gap-3 py-4 [--card-spacing:--spacing(5)]">
                <CardHeader>
                    <CardTitle className="text-sm font-semibold">Delegation Accounts</CardTitle>
                </CardHeader>
                <CardContent>
                    <TrackBarsChart
                        labels={labels}
                        series={[
                            {name: 'Delegator', color: DELEGATED_COLOR, data: tracks.map(t => t.delegators)},
                            {name: 'Delegate', color: DELEGATE_COLOR, data: tracks.map(t => t.delegates)},
                        ]}
                    />
                </CardContent>
            </Card>
        </div>
    )
}

const SLIDER_FLOOR = 10
const SLIDER_WINDOW = 100

function referendumZoom(count: number): echarts.DataZoomComponentOption[] | undefined {
    if (count < SLIDER_FLOOR) return undefined
    const startValue = Math.max(0, count - SLIDER_WINDOW)
    const endValue = count - 1
    return [
        {type: 'inside', startValue, endValue},
        {
            type: 'slider',
            startValue,
            endValue,
            bottom: 6,
            height: 10,
            borderColor: 'transparent',
            backgroundColor: '#f1f2f5',
            fillerColor: 'rgba(8,145,178,.10)',
            handleSize: 14,
            handleStyle: {color: '#fff', borderColor: GRAY},
            moveHandleSize: 0,
            showDetail: false,
            brushSelect: false,
            showDataShadow: false,
        },
    ]
}

function DelegatedSwitch({checked, onChange}: {checked: boolean; onChange: (v: boolean) => void}) {
    const id = useId()
    return (
        <CardAction className="flex items-center gap-2 self-center">
            <Label htmlFor={id} className="text-xs font-normal text-muted-foreground">
                Delegated
            </Label>
            <Switch id={id} checked={checked} onCheckedChange={onChange} className="data-unchecked:bg-dim" />
        </CardAction>
    )
}

function SeriesLegend({label, items}: {label: string; items: [color: string, name: string][]}) {
    return (
        <div role="group" aria-label={label} className="mt-2 flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-xs text-muted-foreground">
            {items.map(([color, name]) => (
                <span key={name} className="inline-flex items-center gap-1.5">
                    <Swatch color={color} />
                    {name}
                </span>
            ))}
        </div>
    )
}

export function GovernanceStatsOverview({stats}: {stats: GovernanceStatsView}) {
    const nonZero = stats.trackCounts.filter(t => t.count > 0)
    const shadeOf = (i: number) => tint(ACCENT, nonZero.length <= 1 ? 1 : 1 - (0.78 * i) / (nonZero.length - 1))
    return (
        <div className="mb-4 grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
            <Card className="min-w-0 gap-3 py-4 [--card-spacing:--spacing(5)]">
                <CardHeader>
                    <CardTitle className="text-sm font-semibold">Referendum Count</CardTitle>
                </CardHeader>
                <CardContent className="flex flex-1 flex-wrap items-center justify-center gap-x-8 gap-y-5">
                    <ul aria-label="Referendum Count" className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-x-3 gap-y-1.5 text-xs">
                        {stats.trackCounts.map((t, i) => (
                            <li key={t.id} className="col-span-4 grid grid-cols-subgrid items-center">
                                <Swatch color={t.count > 0 ? shadeOf(i) : HOLLOW} />
                                <Link href={governanceFiltersUrl('/governance', {tab: 'statistics', track: t.id})} scroll={false} className="min-w-0 truncate font-medium hover:text-primary hover:underline">
                                    {trackLabel(t.name)}
                                </Link>
                                <span className="text-right font-mono text-muted-foreground tabular-nums">{t.count > 0 ? fmtInt(t.count) : ''}</span>
                                <span className="text-right text-muted-foreground tabular-nums">{t.count > 0 ? fmtPct(t.count, stats.all) : ''}</span>
                            </li>
                        ))}
                    </ul>
                    <RingChart
                        total={fmtInt(stats.all)}
                        unit="Referenda"
                        slices={nonZero.map((t, i) => ({
                            label: trackLabel(t.name),
                            value: t.count,
                            color: shadeOf(i),
                            tip: `${fmtInt(t.count)} · ${fmtPct(t.count, stats.all)}`,
                        }))}
                    />
                </CardContent>
            </Card>
            <Card className="min-w-0 gap-3 py-4 [--card-spacing:--spacing(5)]">
                <CardHeader>
                    <CardTitle className="text-sm font-semibold">Average Turnout Pct.</CardTitle>
                </CardHeader>
                <CardContent>
                    <TrackBarsChart
                        labels={stats.trackTurnouts.map(t => trackLabel(t.name))}
                        percent
                        series={[{name: 'Turnout Percentage', color: TURNOUT_COLOR, data: [], shares: stats.trackTurnouts.map(t => t.share)}]}
                    />
                </CardContent>
            </Card>
        </div>
    )
}

function useReferendumChart(option: echarts.EChartsOption, rows: ReferendumStatPoint[]) {
    const router = useRouter()
    const latest = useRef(rows)
    useEffect(() => {
        latest.current = rows
    })
    const ref = useChart(option)
    useEffect(() => {
        const chart = echarts.getInstanceByDom(ref.current!)!
        const zr = chart.getZr()
        const move = ({offsetX: x, offsetY: y}: {offsetX: number; offsetY: number}) => {
            if (chart.containPixel('grid', [x, y])) zr.setCursorStyle('pointer')
        }
        const click = ({offsetX: x, offsetY: y}: {offsetX: number; offsetY: number}) => {
            if (!chart.containPixel('grid', [x, y])) return
            const [i] = chart.convertFromPixel({gridIndex: 0}, [x, y])
            const r = latest.current[i]
            if (r) router.push(`/referendum/${r.index}`)
        }
        zr.on('mousemove', move)
        zr.on('click', click)
        return () => {
            if (chart.isDisposed()) return
            zr.off('mousemove', move)
            zr.off('click', click)
        }
    }, [ref, router])
    return ref
}

function VoteTrendCard({rows, decimals, symbol}: {rows: ReferendumStatPoint[]; decimals: number; symbol: string}) {
    const [delegated, setDelegated] = useState(true)
    const chartTip = useChartTip()
    const labels = rows.map(r => `#${r.index}`)
    const room = catRoom(labels)
    const scrolls = rows.length >= SLIDER_FLOOR
    const topCap = delegated ? 0 : [2, 2, 0, 0]
    const ref = useReferendumChart(
        {
            animation: false,
            tooltip: {
                ...TOOLTIP,
                axisPointer: {type: 'shadow', shadowStyle: {color: SUB_FILL}},
                formatter: (params: unknown) => {
                    const [{dataIndex: i}] = params as {dataIndex: number}[]
                    const r = rows[i]
                    const entries: [string, string, string][] = [
                        [CAPITAL_COLOR, 'Direct Capital', r.directCapital],
                        ...(delegated ? ([[DELEGATED_COLOR, 'Delegation Capital', r.delegatedCapital]] as [string, string, string][]) : []),
                        [VOTES_COLOR, 'Direct Votes', r.directVotes],
                        ...(delegated ? ([[DELEGATED_COLOR, 'Delegation Votes', r.delegatedVotes]] as [string, string, string][]) : []),
                    ]
                    return chartTip(
                        <>
                            <div className="mb-1">Referendum #{r.index}</div>
                            {entries.map(([color, name, val]) => (
                                <div key={name} className="flex items-center justify-between gap-3">
                                    <span className="inline-flex items-center gap-1.5">
                                        <Swatch color={color} />
                                        {name}
                                    </span>
                                    <span className="font-semibold">
                                        <Approx planck={val} decimals={decimals} symbol={symbol} />
                                    </span>
                                </div>
                            ))}
                        </>
                    )
                },
            },
            grid: plotGrid({left: room, right: room, top: 12, bottom: scrolls ? 28 : 0}),
            dataZoom: referendumZoom(rows.length),
            xAxis: catAxis(labels),
            yAxis: valAxis() as never,
            series: [
                {name: 'Direct Capital', type: 'bar', stack: 'Capital', cursor: 'pointer', barMaxWidth: 12, barGap: '25%', itemStyle: {color: CAPITAL_COLOR, borderRadius: topCap}, data: rows.map(r => planckToNum(r.directCapital, decimals))},
                {name: 'Delegation Capital', type: 'bar', stack: 'Capital', cursor: 'pointer', barMaxWidth: 12, itemStyle: {color: DELEGATED_COLOR, borderRadius: [2, 2, 0, 0]}, data: delegated ? rows.map(r => planckToNum(r.delegatedCapital, decimals)) : []},
                {name: 'Direct Votes', type: 'bar', stack: 'Votes', cursor: 'pointer', barMaxWidth: 12, barGap: '25%', itemStyle: {color: VOTES_COLOR, borderRadius: topCap}, data: rows.map(r => planckToNum(r.directVotes, decimals))},
                {name: 'Delegation Votes', type: 'bar', stack: 'Votes', cursor: 'pointer', barMaxWidth: 12, itemStyle: {color: DELEGATED_COLOR, borderRadius: [2, 2, 0, 0]}, data: delegated ? rows.map(r => planckToNum(r.delegatedVotes, decimals)) : []},
            ],
        },
        rows
    )
    const legend: [string, string][] = [
        [CAPITAL_COLOR, 'Direct Capital'],
        [VOTES_COLOR, 'Direct Votes'],
        ...(delegated ? ([[DELEGATED_COLOR, 'Delegated']] as [string, string][]) : []),
    ]
    return (
        <Card className="min-w-0 gap-3 py-4 [--card-spacing:--spacing(5)]">
            <CardHeader>
                <CardTitle className="text-sm font-semibold">Vote Trend</CardTitle>
                <DelegatedSwitch checked={delegated} onChange={setDelegated} />
            </CardHeader>
            <CardContent>
                <div ref={ref} style={{height: 256}} />
                <SeriesLegend label="Vote Trend legend" items={legend} />
            </CardContent>
        </Card>
    )
}

function AccountTrendCard({rows}: {rows: ReferendumStatPoint[]}) {
    const [delegated, setDelegated] = useState(true)
    const chartTip = useChartTip()
    const labels = rows.map(r => `#${r.index}`)
    const room = catRoom(labels)
    const scrolls = rows.length >= SLIDER_FLOOR
    const ref = useReferendumChart(
        {
            animation: false,
            tooltip: {
                ...TOOLTIP,
                axisPointer: {type: 'shadow', shadowStyle: {color: SUB_FILL}},
                formatter: (params: unknown) => {
                    const [{dataIndex: i}] = params as {dataIndex: number}[]
                    const r = rows[i]
                    const entries: [string, string, number][] = [
                        [DELEGATE_COLOR, 'Direct', r.directVoters],
                        ...(delegated ? ([[DELEGATED_COLOR, 'Delegated', r.delegatedVoters]] as [string, string, number][]) : []),
                    ]
                    return chartTip(
                        <>
                            <div className="mb-1">Referendum #{r.index}</div>
                            {entries.map(([color, name, count]) => (
                                <div key={name} className="flex items-center justify-between gap-3">
                                    <span className="inline-flex items-center gap-1.5">
                                        <Swatch color={color} />
                                        {name}
                                    </span>
                                    <span className="font-semibold">{fmtInt(count)}</span>
                                </div>
                            ))}
                        </>
                    )
                },
            },
            grid: plotGrid({left: room, right: room, top: 12, bottom: scrolls ? 28 : 0}),
            dataZoom: referendumZoom(rows.length),
            xAxis: catAxis(labels),
            yAxis: {...(valAxis() as object), minInterval: 1} as never,
            series: [
                {name: 'Direct', type: 'bar', stack: 'Accounts', cursor: 'pointer', barMaxWidth: 18, itemStyle: {color: DELEGATE_COLOR, borderRadius: delegated ? 0 : [2, 2, 0, 0]}, data: rows.map(r => r.directVoters)},
                {name: 'Delegated', type: 'bar', stack: 'Accounts', cursor: 'pointer', barMaxWidth: 18, itemStyle: {color: DELEGATED_COLOR, borderRadius: [2, 2, 0, 0]}, data: delegated ? rows.map(r => r.delegatedVoters) : []},
            ],
        },
        rows
    )
    const legend: [string, string][] = [
        [DELEGATE_COLOR, 'Direct'],
        ...(delegated ? ([[DELEGATED_COLOR, 'Delegated']] as [string, string][]) : []),
    ]
    return (
        <Card className="min-w-0 gap-3 py-4 [--card-spacing:--spacing(5)]">
            <CardHeader>
                <CardTitle className="text-sm font-semibold">Account Trend</CardTitle>
                <DelegatedSwitch checked={delegated} onChange={setDelegated} />
            </CardHeader>
            <CardContent>
                <div ref={ref} style={{height: 256}} />
                <SeriesLegend label="Account Trend legend" items={legend} />
            </CardContent>
        </Card>
    )
}

function TurnoutPctCard({rows}: {rows: ReferendumStatPoint[]}) {
    const chartTip = useChartTip()
    const labels = rows.map(r => `#${r.index}`)
    const room = catRoom(labels)
    const scrolls = rows.length >= SLIDER_FLOOR
    const ref = useReferendumChart(
        {
            animation: false,
            tooltip: {
                ...TOOLTIP,
                axisPointer: {type: 'shadow', shadowStyle: {color: SUB_FILL}},
                formatter: (params: unknown) => {
                    const [{dataIndex: i}] = params as {dataIndex: number}[]
                    const r = rows[i]
                    return chartTip(
                        <>
                            <div className="mb-1">Referendum #{r.index}</div>
                            <div className="flex items-center justify-between gap-3">
                                <span className="inline-flex items-center gap-1.5">
                                    <Swatch color={TURNOUT_COLOR} />
                                    Turnout Percentage
                                </span>
                                <span className="font-semibold">{fmtPct(...r.turnout)}</span>
                            </div>
                        </>
                    )
                },
            },
            grid: plotGrid({left: room, right: room, top: 12, bottom: scrolls ? 28 : 0}),
            dataZoom: referendumZoom(rows.length),
            xAxis: catAxis(labels),
            yAxis: {
                ...(valAxis() as {axisLabel: object}),
                axisLabel: {color: SUB, fontSize: 11, textMargin: [0, 8], formatter: (v: number) => `${fmtTick(v)}%`},
            } as never,
            series: [
                {
                    name: 'Turnout Percentage',
                    type: 'bar',
                    cursor: 'pointer',
                    barMaxWidth: 22,
                    itemStyle: {color: TURNOUT_COLOR, borderRadius: [2, 2, 0, 0]},
                    data: rows.map(r => pctToNum(...r.turnout)),
                },
            ],
        },
        rows
    )
    return (
        <Card className="mt-4 min-w-0 gap-3 py-4 [--card-spacing:--spacing(5)]">
            <CardHeader>
                <CardTitle className="text-sm font-semibold">Turnout Pct.</CardTitle>
            </CardHeader>
            <CardContent>
                <div ref={ref} style={{height: 240}} />
            </CardContent>
        </Card>
    )
}

export function GovernanceTurnoutCharts({rows, decimals, symbol}: {rows: ReferendumStatPoint[]; decimals: number; symbol: string}) {
    return (
        <>
            <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
                <VoteTrendCard rows={rows} decimals={decimals} symbol={symbol} />
                <AccountTrendCard rows={rows} />
            </div>
            <TurnoutPctCard rows={rows} />
        </>
    )
}
