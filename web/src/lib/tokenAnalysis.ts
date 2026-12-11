import type {TipExtraRow} from '@/components/charts'
import {shiftDay} from './charts'
import {isDay} from './day'
import {fmtInt, planckToNum} from './format'
import type {TokenDayStatRow} from './gql'

export const TOKEN_CHARTS = [
    ['volume', 'Transfer Volume'],
    ['transfers', 'Transfers'],
    ['accounts', 'Transfer Accounts'],
    ['mint-burn', 'Minted / Burned'],
    ['supply', 'Total Supply'],
    ['holders', 'Holders'],
] as const

export type TokenChart = (typeof TOKEN_CHARTS)[number][0]

export const DEFAULT_TOKEN_CHART: TokenChart = 'volume'

export const tokenChartOf = (v: unknown): TokenChart => TOKEN_CHARTS.find(([k]) => k === v)?.[0] ?? DEFAULT_TOKEN_CHART

export interface FilledTokenDay {
    day: string
    // closing snapshot for this day, carried over from the last day a block touched
    close: TokenDayStatRow
    // the row written on this exact day, null on a quiet day
    own: TokenDayStatRow | null
}

export interface TokenAnalysisSummary {
    transfers: number
    transferVolume: bigint
    mintVolume: bigint
    burnVolume: bigint
}

export type TokenAnalysisView =
    | {
          kind: 'series'
          seriesKind: 'bar' | 'line'
          name: string
          labels: string[]
          values: number[]
          tips: string[]
          planck?: string[]
          integer?: boolean
          extraTips?: TipExtraRow[][]
          note: string
      }
    | {
          kind: 'diverging'
          labels: string[]
          positiveName: string
          negativeName: string
          positiveValues: number[]
          negativeValues: number[]
          positivePlanck: string[]
          negativePlanck: string[]
          positiveCounts: number[]
          negativeCounts: number[]
          note: string
      }

const MINUS = '\u2212'
const NOTE_SUMMED = 'summed over each UTC day'
const NOTE_ACCOUNTS = 'distinct non-zero addresses per UTC day'
const NOTE_MINT_BURN = 'summed over each UTC day · transfers from or to the zero address'
const NOTE_CLOSING = 'at the last block of each UTC day'

// every day from the window start to until. a token younger than the window
// opens on its first indexed day, an older one opens on the close before since
export function tokenDaysFilled(
    rows: TokenDayStatRow[],
    prior: TokenDayStatRow | undefined,
    since: string,
    until: string,
    maxDay?: string
): FilledTokenDay[] {
    const end = maxDay === undefined ? until : maxDay && until && until < maxDay ? until : maxDay
    if (!end || !isDay(end)) return []
    const first = prior != null && isDay(since) ? since : rows[0]?.day
    if (!first || !isDay(first) || first > end) return []
    const byDay = new Map(rows.map(r => [r.day, r]))
    const out: FilledTokenDay[] = []
    let close = prior
    for (let day = first; ; day = shiftDay(day, 1)) {
        const own = byDay.get(day) ?? null
        close = own ?? close
        if (close != null) out.push({day, close, own})
        if (day >= end) break
    }
    return out
}

export function tokenAnalysisSummary(days: FilledTokenDay[]): TokenAnalysisSummary {
    let transfers = 0
    let transferVolume = 0n
    let mintVolume = 0n
    let burnVolume = 0n
    for (const d of days) {
        if (d.own == null) continue
        transfers += d.own.transfers
        transferVolume += BigInt(d.own.transferVolume)
        mintVolume += BigInt(d.own.mintVolume)
        burnVolume += BigInt(d.own.burnVolume)
    }
    return {transfers, transferVolume, mintVolume, burnVolume}
}

export function tokenAnalysisView(
    chart: TokenChart,
    days: FilledTokenDay[],
    prior: TokenDayStatRow | undefined,
    decimals: number
): TokenAnalysisView | null {
    if (days.length === 0) return null
    const labels = days.map(d => d.day)

    switch (chart) {
        case 'volume': {
            const planck = days.map(d => d.own?.transferVolume ?? '0')
            return {
                kind: 'series',
                seriesKind: 'bar',
                name: 'Transfer Volume',
                labels,
                values: planck.map(p => planckToNum(p, decimals)),
                tips: [],
                planck,
                note: NOTE_SUMMED,
            }
        }
        case 'transfers': {
            const values = days.map(d => d.own?.transfers ?? 0)
            return {
                kind: 'series',
                seriesKind: 'bar',
                name: 'Transfers',
                labels,
                values,
                tips: values.map(fmtInt),
                integer: true,
                note: NOTE_SUMMED,
            }
        }
        case 'accounts': {
            const values = days.map(d => d.own?.transferAccounts ?? 0)
            return {
                kind: 'series',
                seriesKind: 'bar',
                name: 'Transfer Accounts',
                labels,
                values,
                tips: values.map(fmtInt),
                integer: true,
                note: NOTE_ACCOUNTS,
            }
        }
        case 'mint-burn': {
            const positivePlanck = days.map(d => d.own?.mintVolume ?? '0')
            const negativePlanck = days.map(d => d.own?.burnVolume ?? '0')
            return {
                kind: 'diverging',
                labels,
                positiveName: 'Minted',
                negativeName: 'Burned',
                positiveValues: positivePlanck.map(p => planckToNum(p, decimals)),
                negativeValues: negativePlanck.map(p => planckToNum(p, decimals)),
                positivePlanck,
                negativePlanck,
                positiveCounts: days.map(d => d.own?.mintCount ?? 0),
                negativeCounts: days.map(d => d.own?.burnCount ?? 0),
                note: NOTE_MINT_BURN,
            }
        }
        case 'supply': {
            const supplyDays = days.filter(d => d.close.totalSupply != null)
            if (supplyDays.length === 0) return null
            const planck = supplyDays.map(d => d.close.totalSupply!)
            const extraTips: TipExtraRow[][] = supplyDays.map(d => {
                const rows: TipExtraRow[] = []
                if (d.own != null) {
                    const minted = BigInt(d.own.mintVolume)
                    const burned = BigInt(d.own.burnVolume)
                    if (minted > 0n) rows.push({label: 'Minted', planck: minted.toString(), move: true, tone: 'pos'})
                    if (burned > 0n) rows.push({label: 'Burned', planck: (-burned).toString(), move: true, tone: 'neg'})
                }
                return rows
            })
            return {
                kind: 'series',
                seriesKind: 'line',
                name: 'Total Supply',
                labels: supplyDays.map(d => d.day),
                values: planck.map(p => planckToNum(p, decimals)),
                tips: [],
                planck,
                extraTips,
                note: NOTE_CLOSING,
            }
        }
        case 'holders': {
            const values = days.map(d => d.close.holderCount)
            const extraTips: TipExtraRow[][] = days.map((d, i) => {
                const prev = i > 0 ? days[i - 1].close.holderCount : (prior?.holderCount ?? null)
                if (prev == null) return []
                const delta = d.close.holderCount - prev
                if (delta === 0) return []
                return [
                    {
                        label: 'Change',
                        value: `${delta > 0 ? '+' : MINUS}${fmtInt(Math.abs(delta))}`,
                        tone: delta > 0 ? 'pos' : 'neg',
                    },
                ]
            })
            return {
                kind: 'series',
                seriesKind: 'line',
                name: 'Holders',
                labels,
                values,
                tips: values.map(fmtInt),
                integer: true,
                extraTips,
                note: NOTE_CLOSING,
            }
        }
    }
}
