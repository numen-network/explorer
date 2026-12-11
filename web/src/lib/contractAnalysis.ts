import type {TipExtraRow} from '@/components/charts'
import {GRAY, SUPPORT} from './chartColors'
import {shiftDay} from './charts'
import {isDay} from './day'
import type {ResolvedContractMethod} from './evmDecode'
import {fmtInt, fmtPct, planckToNum} from './format'
import type {ContractCallerCountRow, ContractDayStatRow, ContractMethodDayRow} from './gql'
import {RANK_RING_TOP, RANK_SHADES} from './rankings'

export const CONTRACT_CHARTS = [
    ['calling', 'Contract Calling'],
    ['gas', 'Gas Used'],
    ['fees', 'Fees'],
] as const

export type ContractChart = (typeof CONTRACT_CHARTS)[number][0]

export const DEFAULT_CONTRACT_CHART: ContractChart = 'calling'

export const contractChartOf = (v: unknown): ContractChart => CONTRACT_CHARTS.find(([k]) => k === v)?.[0] ?? DEFAULT_CONTRACT_CHART

export function callingOverviewWindow(head: {timestamp: string | null}): {since: string; until: string} | null {
    if (head.timestamp == null) return null
    const until = head.timestamp.slice(0, 10)
    return {since: shiftDay(until, -29), until}
}

export function contractDetailsDay(raw: unknown, fallbackDay: string, lastDay: string): string {
    if (!lastDay) return ''
    if (typeof raw === 'string' && isDay(raw)) {
        return raw > lastDay ? lastDay : raw
    }
    return fallbackDay || lastDay
}

export interface MethodDistItem {
    key: string
    selector: string | null
    label: string
    signature: string | null
    calls: number
    failedCalls: number
    share: string
    color: string
    isOthers: boolean
}

export interface MethodDistribution {
    items: MethodDistItem[]
    totalCalls: number
    distinctCount: number
}

export interface TopCallerItem {
    caller: string
    calls: number
    share: string
    barPct: number
    color: string
}

export interface TopCallersResult {
    items: TopCallerItem[]
    totalCalls: number
    callerCount: number
}

export interface FilledContractDay {
    day: string
    own: ContractDayStatRow | null
}

export interface ContractAnalysisSummary {
    calls: number
    failedCalls: number
    gasUsed: bigint
    fees: bigint
    activeDays: number
}

export type ContractAnalysisView =
    | {
          kind: 'overlay'
          labels: string[]
          name: string
          values: number[]
          tips: string[]
          overlayName: string
          overlayColor: string
          overlayValues: number[]
          overlayTips: string[]
          extraTips: TipExtraRow[][]
          note: string
      }
    | {
          kind: 'series'
          seriesKind: 'bar' | 'line'
          name: string
          labels: string[]
          values: number[]
          tips: string[]
          planck?: string[]
          integer?: boolean
          note: string
      }

const NOTE_CALLING = 'summed over each UTC day · calling accounts are distinct per day'
const NOTE_GAS = 'summed over each UTC day'
const NOTE_FEES = 'summed over each UTC day · fees paid by direct calls'

export function aggregateMethodDistribution(
    rows: readonly ContractMethodDayRow[],
    resolved: ReadonlyMap<string, ResolvedContractMethod>
): MethodDistribution {
    const byKey = new Map<string, {selector: string | null; calls: number; failedCalls: number}>()
    let totalCalls = 0
    for (const r of rows) {
        if (r.calls <= 0) continue
        const sel = r.selector ? r.selector.toLowerCase() : null
        const key = sel ?? '__fallback__'
        const cur = byKey.get(key)
        if (cur) {
            cur.calls += r.calls
            cur.failedCalls += r.failedCalls
        } else {
            byKey.set(key, {selector: sel, calls: r.calls, failedCalls: r.failedCalls})
        }
        totalCalls += r.calls
    }
    if (totalCalls === 0) return {items: [], totalCalls: 0, distinctCount: 0}

    const sorted = [...byKey.entries()].sort((a, b) => {
        if (b[1].calls !== a[1].calls) return b[1].calls - a[1].calls
        if (a[1].selector == null && b[1].selector != null) return 1
        if (a[1].selector != null && b[1].selector == null) return -1
        return a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0
    })

    const top = sorted.slice(0, RANK_RING_TOP)
    const rest = sorted.slice(RANK_RING_TOP)

    const baseNames = top.map(([, entry]) => {
        if (entry.selector == null) return 'Fallback'
        const meta = resolved.get(entry.selector)
        return meta?.name ?? entry.selector
    })
    const nameCounts = new Map<string, number>()
    for (const n of baseNames) nameCounts.set(n, (nameCounts.get(n) ?? 0) + 1)

    const totalBig = BigInt(totalCalls)
    const items: MethodDistItem[] = top.map(([key, entry], i) => {
        const meta = entry.selector ? resolved.get(entry.selector) : null
        const base = baseNames[i]
        const label = entry.selector && (nameCounts.get(base) ?? 0) > 1 && meta?.name ? `${meta.name} (${entry.selector})` : base
        return {
            key,
            selector: entry.selector,
            label,
            signature: meta?.signature ?? null,
            calls: entry.calls,
            failedCalls: entry.failedCalls,
            share: fmtPct(BigInt(entry.calls), totalBig),
            color: RANK_SHADES[i],
            isOthers: false,
        }
    })

    if (rest.length > 0) {
        let otherCalls = 0
        let otherFailed = 0
        for (const [, entry] of rest) {
            otherCalls += entry.calls
            otherFailed += entry.failedCalls
        }
        if (otherCalls > 0) {
            items.push({
                key: '__others__',
                selector: null,
                label: 'Others',
                signature: `${fmtInt(rest.length)} other ${rest.length === 1 ? 'method' : 'methods'}`,
                calls: otherCalls,
                failedCalls: otherFailed,
                share: fmtPct(BigInt(otherCalls), totalBig),
                color: GRAY,
                isOthers: true,
            })
        }
    }

    return {items, totalCalls, distinctCount: sorted.length}
}

export function aggregateTopCallers(rows: readonly ContractCallerCountRow[], totalCallsOverride?: number): TopCallersResult {
    const byCaller = new Map<string, number>()
    let callerCalls = 0
    for (const r of rows) {
        if (r.calls <= 0) continue
        const addr = r.caller.toLowerCase()
        byCaller.set(addr, (byCaller.get(addr) ?? 0) + r.calls)
        callerCalls += r.calls
    }
    const totalCalls = Math.max(callerCalls, totalCallsOverride ?? 0)
    if (callerCalls === 0) return {items: [], totalCalls, callerCount: 0}

    const sorted = [...byCaller.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
    const top = sorted.slice(0, RANK_RING_TOP)
    const maxCalls = top[0][1]
    const totalBig = BigInt(totalCalls)

    return {
        items: top.map(([caller, calls], i) => ({
            caller,
            calls,
            share: fmtPct(BigInt(calls), totalBig),
            barPct: Math.max(5, Math.round((calls / maxCalls) * 1000) / 10),
            color: RANK_SHADES[i],
        })),
        totalCalls,
        callerCount: sorted.length,
    }
}

export function contractDaysFilled(
    rows: readonly ContractDayStatRow[],
    prior: ContractDayStatRow | undefined,
    since: string,
    until: string,
    maxDay?: string
): FilledContractDay[] {
    const end = maxDay === undefined ? until : maxDay && until && until < maxDay ? until : maxDay
    if (!end || !isDay(end)) return []
    const first = prior != null && isDay(since) ? since : rows[0]?.day
    if (!first || !isDay(first) || first > end) return []
    const byDay = new Map(rows.map(r => [r.day, r]))
    const out: FilledContractDay[] = []
    for (let day = first; ; day = shiftDay(day, 1)) {
        out.push({day, own: byDay.get(day) ?? null})
        if (day >= end) break
    }
    return out
}

export function contractAnalysisSummary(days: readonly FilledContractDay[]): ContractAnalysisSummary {
    let calls = 0
    let failedCalls = 0
    let gasUsed = 0n
    let fees = 0n
    let activeDays = 0
    for (const d of days) {
        if (d.own == null) continue
        calls += d.own.calls
        failedCalls += d.own.failedCalls
        gasUsed += BigInt(d.own.gasUsed)
        fees += BigInt(d.own.fees)
        if (d.own.calls > 0) activeDays += 1
    }
    return {calls, failedCalls, gasUsed, fees, activeDays}
}

export function contractAnalysisView(
    chart: ContractChart,
    days: readonly FilledContractDay[],
    decimals: number
): ContractAnalysisView | null {
    if (days.length === 0) return null
    const labels = days.map(d => d.day)

    switch (chart) {
        case 'calling': {
            const calls = days.map(d => d.own?.calls ?? 0)
            const callers = days.map(d => d.own?.callers ?? 0)
            const extraTips: TipExtraRow[][] = days.map(d => {
                const failed = d.own?.failedCalls ?? 0
                if (failed <= 0) return []
                return [{label: 'Failed', value: fmtInt(failed), tone: 'neg'}]
            })
            return {
                kind: 'overlay',
                labels,
                name: 'Calls',
                values: calls,
                tips: calls.map(fmtInt),
                overlayName: 'Calling Accounts',
                overlayColor: SUPPORT,
                overlayValues: callers,
                overlayTips: callers.map(fmtInt),
                extraTips,
                note: NOTE_CALLING,
            }
        }
        case 'gas': {
            const values = days.map(d => Number(d.own?.gasUsed ?? '0'))
            return {
                kind: 'series',
                seriesKind: 'bar',
                name: 'Gas Used',
                labels,
                values,
                tips: days.map(d => fmtInt(BigInt(d.own?.gasUsed ?? '0'))),
                integer: true,
                note: NOTE_GAS,
            }
        }
        case 'fees': {
            const planck = days.map(d => d.own?.fees ?? '0')
            return {
                kind: 'series',
                seriesKind: 'bar',
                name: 'Fees',
                labels,
                values: planck.map(p => planckToNum(p, decimals)),
                tips: [],
                planck,
                note: NOTE_FEES,
            }
        }
    }
}
