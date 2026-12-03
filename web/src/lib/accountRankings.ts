import {ACCENT, GRAY, tint} from './chartColors'
import type {AccountDayFeeRow, AccountDayTransferRow, AccountRef} from './gql'

export const ACCOUNT_TABS = ['balance', 'locked', 'sent', 'received', 'fees'] as const
export type AccountTab = (typeof ACCOUNT_TABS)[number]

export const RANK_WINDOWS = ['1d', '3d', '7d', '30d', 'all'] as const
export type RankWindow = (typeof RANK_WINDOWS)[number]

export const RANK_WINDOW_DAYS: Record<RankWindow, number | null> = {
    '1d': 1,
    '3d': 3,
    '7d': 7,
    '30d': 30,
    all: null,
}

export const RANK_WINDOW_LABEL: Record<RankWindow, string> = {
    '1d': '1D',
    '3d': '3D',
    '7d': '7D',
    '30d': '30D',
    all: 'All',
}

export const TRANSFER_METRICS = ['volume', 'transfers'] as const
export type TransferMetric = (typeof TRANSFER_METRICS)[number]

export const TRANSFER_METRIC_LABEL: Record<TransferMetric, string> = {
    volume: 'Transfer Volume',
    transfers: 'Transfers',
}

export const RANK_RING_TOP = 5
const SHADES = [1, 0.78, 0.58, 0.4, 0.24].map(share => tint(ACCENT, share))

export const accountTabOf = (v: unknown): AccountTab => (ACCOUNT_TABS.includes(v as AccountTab) ? (v as AccountTab) : 'balance')
export const rankWindowOf = (v: unknown): RankWindow => (RANK_WINDOWS.includes(v as RankWindow) ? (v as RankWindow) : '1d')
export const transferMetricOf = (v: unknown): TransferMetric => (TRANSFER_METRICS.includes(v as TransferMetric) ? (v as TransferMetric) : 'volume')

// default tab, window and metric stay out of the url so links stay short
export function accountsHref(tab: AccountTab, opts: {w?: RankWindow; by?: TransferMetric} = {}): string {
    const qs = new URLSearchParams({
        ...(tab !== 'balance' && {tab}),
        ...(opts.w && opts.w !== '1d' && {w: opts.w}),
        ...(opts.by && opts.by !== 'volume' && {by: opts.by}),
    }).toString()
    return qs ? `/accounts?${qs}` : '/accounts'
}

export interface TransferRankRow {
    id: string
    acc: AccountRef
    volume: string
    count: number
}

export interface FeeRankRow {
    id: string
    acc: AccountRef
    fees: string
    feeTreasury: string
    feeMiner: string
    tip: string
}

const cmpBigDesc = (a: bigint, b: bigint) => (a > b ? -1 : a < b ? 1 : 0)

export function rankTransferDays(
    days: AccountDayTransferRow[],
    side: 'sent' | 'received',
    by: TransferMetric
): {rows: TransferRankRow[]; totalVolume: string; totalCount: number} {
    const byAcc = new Map<string, {acc: AccountRef; volume: bigint; count: number}>()
    let totalVolume = 0n
    let totalCount = 0
    for (const d of days) {
        const vol = BigInt(side === 'sent' ? d.transferOutVolume : d.transferInVolume)
        const cnt = side === 'sent' ? d.transfersOut : d.transfersIn
        if (cnt <= 0 && vol <= 0n) continue
        const cur = byAcc.get(d.account.id) ?? {acc: d.account, volume: 0n, count: 0}
        cur.volume += vol
        cur.count += cnt
        byAcc.set(d.account.id, cur)
        totalVolume += vol
        totalCount += cnt
    }
    const rows = [...byAcc]
        .map(([id, v]) => ({id, acc: v.acc, volume: v.volume, count: v.count}))
        .sort((a, b) => {
            const primary = by === 'volume' ? cmpBigDesc(a.volume, b.volume) || b.count - a.count : b.count - a.count || cmpBigDesc(a.volume, b.volume)
            return primary || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
        })
        .map(r => ({id: r.id, acc: r.acc, volume: String(r.volume), count: r.count}))
    return {rows, totalVolume: String(totalVolume), totalCount}
}

export function rankFeeDays(days: AccountDayFeeRow[]): {rows: FeeRankRow[]; totalFees: string} {
    const byAcc = new Map<string, {acc: AccountRef; fees: bigint; feeTreasury: bigint; feeMiner: bigint; tip: bigint}>()
    let totalFees = 0n
    for (const d of days) {
        const f = BigInt(d.fees)
        if (f <= 0n) continue
        const cur = byAcc.get(d.account.id) ?? {acc: d.account, fees: 0n, feeTreasury: 0n, feeMiner: 0n, tip: 0n}
        cur.fees += f
        cur.feeTreasury += BigInt(d.feeTreasury)
        cur.feeMiner += BigInt(d.feeMiner)
        cur.tip += BigInt(d.tip)
        byAcc.set(d.account.id, cur)
        totalFees += f
    }
    const rows = [...byAcc]
        .map(([id, v]) => ({id, ...v}))
        .sort((a, b) => cmpBigDesc(a.fees, b.fees) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
        .map(r => ({
            id: r.id,
            acc: r.acc,
            fees: String(r.fees),
            feeTreasury: String(r.feeTreasury),
            feeMiner: String(r.feeMiner),
            tip: String(r.tip),
        }))
    return {rows, totalFees: String(totalFees)}
}

export interface RankRingSlice {
    account: AccountRef | null
    value: bigint
    color: string
}

// top few accounts each get a tint of the accent, the rest pool into "All other accounts"
export function rankSlices(top: {account: AccountRef; value: bigint}[], totalAccounts: number, totalValue: bigint): RankRingSlice[] {
    if (totalValue <= 0n || top.length === 0) return []
    const shown = top.slice(0, RANK_RING_TOP).filter(r => r.value > 0n)
    if (shown.length === 0) return []
    const slices: RankRingSlice[] = shown.map((r, i) => ({account: r.account, value: r.value, color: SHADES[i]}))
    if (totalAccounts > shown.length) {
        const covered = slices.reduce((n, s) => n + s.value, 0n)
        const rest = totalValue > covered ? totalValue - covered : 0n
        if (rest > 0n) slices.push({account: null, value: rest, color: GRAY})
    }
    return slices
}
