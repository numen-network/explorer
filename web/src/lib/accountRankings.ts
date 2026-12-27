import type {AccountDayFeeRow, AccountDayTransferRow, AccountRef} from './gql'
import {buildRankSlices, RANK_RING_TOP, RANK_WINDOW_DAYS, RANK_WINDOW_LABEL, RANK_WINDOWS, rankWindowOf, type RankWindow} from './rankings'

export {RANK_RING_TOP, RANK_WINDOW_DAYS, RANK_WINDOW_LABEL, RANK_WINDOWS, rankWindowOf, type RankWindow}

export const ACCOUNT_TABS = ['balance', 'locked', 'sent', 'received', 'fees'] as const
export type AccountTab = (typeof ACCOUNT_TABS)[number]

export const TRANSFER_METRICS = ['volume', 'transfers'] as const
export type TransferMetric = (typeof TRANSFER_METRICS)[number]

export const TRANSFER_METRIC_LABEL: Record<TransferMetric, string> = {
    volume: 'Transfer Volume',
    transfers: 'Transfers',
}

export const accountTabOf = (v: unknown): AccountTab => (ACCOUNT_TABS.includes(v as AccountTab) ? (v as AccountTab) : 'balance')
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
    feeValidatorPot: string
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
    const byAcc = new Map<string, {acc: AccountRef; fees: bigint; feeTreasury: bigint; feeValidatorPot: bigint; feeMiner: bigint; tip: bigint}>()
    let totalFees = 0n
    for (const d of days) {
        const f = BigInt(d.fees)
        if (f <= 0n) continue
        const cur = byAcc.get(d.account.id) ?? {acc: d.account, fees: 0n, feeTreasury: 0n, feeValidatorPot: 0n, feeMiner: 0n, tip: 0n}
        cur.fees += f
        cur.feeTreasury += BigInt(d.feeTreasury)
        cur.feeValidatorPot += BigInt(d.feeValidatorPot)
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
            feeValidatorPot: String(r.feeValidatorPot),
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
    return buildRankSlices(
        top.map(r => ({item: r.account, value: r.value})),
        totalAccounts,
        totalValue
    ).map(s => ({account: s.item, value: s.value, color: s.color}))
}
