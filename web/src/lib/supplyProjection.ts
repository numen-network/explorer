import {fmtPct, planckToNum} from '@/lib/format'
import type {Halving} from '@/lib/halving'

const DAY_MS = 86_400_000
// Julian year in seconds, matching SubSquare's 365.25-day annualization
const YEAR_SECONDS = 31_557_600n
const FUTURE_ERAS = 6

export interface IssuanceHistoryRow {
    id: string
    tsFirst: string
    tsLast: string
    blocks: number
    issuanceTotal: string
}

export interface SupplyPoint {
    ts: number
    y: number
    planck: string
}

export interface NextIssuancePeriod {
    annualIssuance: string
    startDay: string
    // null when the next halving drops the block reward to zero forever
    endDay: string | null
    reduction: string
}

export interface SupplyProjectionData {
    startTs: number
    nowTs: number
    endTs: number
    nextPeriod: NextIssuancePeriod | null
    actualIssuance: SupplyPoint[]
    actualSupply: SupplyPoint[]
    plannedIssuance: SupplyPoint[]
    projectedSupply: SupplyPoint[]
    asymptoticCap: string
}

export const fmtUtcDay = (ms: number): string => new Date(ms).toISOString().slice(0, 10)

function rewardOfEra(initial: bigint, era: number): bigint {
    return era >= 128 ? 0n : initial >> BigInt(era)
}

export function annualIssuanceOf(reward: bigint, blockTime: number): bigint {
    if (reward <= 0n || blockTime <= 0) return 0n
    return (reward * YEAR_SECONDS) / BigInt(blockTime)
}

// exact remaining block rewards from height + 1 until integer halving reaches zero
export function remainingEmission(initial: bigint, interval: number, height: number): bigint {
    if (interval <= 0 || initial <= 0n) return 0n
    let era = Math.floor(Math.max(0, height) / interval)
    let reward = rewardOfEra(initial, era)
    if (reward === 0n) return 0n
    let total = reward * BigInt((era + 1) * interval - 1 - Math.max(0, height))
    era++
    reward = rewardOfEra(initial, era)
    const span = BigInt(interval)
    while (reward > 0n) {
        total += reward * span
        era++
        reward = rewardOfEra(initial, era)
    }
    return total
}

function zeroRewardEra(initial: bigint): number {
    let era = 0
    while (era < 128 && rewardOfEra(initial, era) > 0n) era++
    return era
}

function formatReduction(currentReward: bigint, nextReward: bigint): string {
    return fmtPct(currentReward - nextReward, currentReward).replace(/\.00%$/, '%')
}

export function buildSupplyProjection({
    history,
    halving,
    headHeight,
    blockTime,
    decimals,
}: {
    history: IssuanceHistoryRow[]
    halving: Halving
    headHeight: number
    blockTime: number
    decimals: number
}): SupplyProjectionData | null {
    if (history.length === 0 || halving.interval <= 0 || blockTime <= 0) return null

    const interval = halving.interval
    const blockMs = BigInt(blockTime) * 1000n
    const last = history[history.length - 1]
    const nowTs = Date.parse(last.tsLast)
    if (!Number.isFinite(nowTs)) return null

    const headIssuance = BigInt(last.issuanceTotal)
    const currentEra = Math.floor(Math.max(0, headHeight) / interval)
    const currentReward = rewardOfEra(halving.initial, currentEra)
    const expectedTs = (targetHeight: number) => nowTs + (targetHeight - headHeight) * blockTime * 1000
    const pt = (ts: number, planck: bigint): SupplyPoint => ({ts, y: planckToNum(planck, decimals), planck: String(planck)})

    const actualSupply: SupplyPoint[] = history.map(d => pt(Date.parse(d.tsLast), BigInt(d.issuanceTotal)))
    const firstTs = actualSupply[0].ts

    // reconstruct era transitions within history from cumulative block counts
    const totalHistoryBlocks = history.reduce((sum, d) => sum + d.blocks, 0)
    let cumBlocks = Math.max(0, headHeight - totalHistoryBlocks)
    const firstDayEra = Math.floor(Math.max(1, cumBlocks + history[0].blocks) / interval)
    const actualIssuance: SupplyPoint[] = [pt(firstTs, annualIssuanceOf(rewardOfEra(halving.initial, firstDayEra), blockTime))]

    for (let i = 0; i < history.length; i++) {
        const d = history[i]
        const before = cumBlocks
        cumBlocks += d.blocks
        if (i === 0 || d.blocks <= 0) continue
        const eBefore = Math.floor(Math.max(1, before) / interval)
        const eAfter = Math.floor(cumBlocks / interval)
        if (eAfter > eBefore) {
            const t0 = Date.parse(d.tsFirst)
            const t1 = Date.parse(d.tsLast)
            for (let e = eBefore + 1; e <= eAfter; e++) {
                const frac = Math.max(0, Math.min(1, (e * interval - before) / d.blocks))
                const ts = Math.round(t0 + (t1 - t0) * frac)
                if (ts > actualIssuance[actualIssuance.length - 1].ts && ts < nowTs) {
                    actualIssuance.push(pt(ts, annualIssuanceOf(rewardOfEra(halving.initial, e), blockTime)))
                }
            }
        }
    }
    const currentAnnual = annualIssuanceOf(currentReward, blockTime)
    if (nowTs > actualIssuance[actualIssuance.length - 1].ts) {
        actualIssuance.push(pt(nowTs, currentAnnual))
    }

    const asymptoticCap = headIssuance + remainingEmission(halving.initial, interval, headHeight)

    if (currentReward === 0n) {
        const startTs = firstTs < nowTs ? firstTs : nowTs - DAY_MS
        return {
            startTs,
            nowTs,
            endTs: nowTs,
            nextPeriod: null,
            actualIssuance,
            actualSupply,
            plannedIssuance: [],
            projectedSupply: [],
            asymptoticCap: String(asymptoticCap),
        }
    }

    const nextEra = currentEra + 1
    const nextReward = rewardOfEra(halving.initial, nextEra)
    const nextStartTs = expectedTs(nextEra * interval)
    const nextEndTs = nextReward > 0n ? expectedTs((nextEra + 1) * interval) : null
    const nextPeriod: NextIssuancePeriod = {
        annualIssuance: String(annualIssuanceOf(nextReward, blockTime)),
        startDay: fmtUtcDay(nextStartTs),
        endDay: nextEndTs != null ? fmtUtcDay(nextEndTs) : null,
        reduction: formatReduction(currentReward, nextReward),
    }

    const zeroEra = zeroRewardEra(halving.initial)
    const targetEra = Math.min(currentEra + FUTURE_ERAS, zeroEra + 1)
    const rawEndTs = expectedTs(targetEra * interval)
    const snappedEndTs = Date.UTC(new Date(rawEndTs).getUTCFullYear(), 0, 1)
    const endTs = targetEra <= zeroEra && snappedEndTs > nowTs ? snappedEndTs : rawEndTs

    const plannedIssuance: SupplyPoint[] = [pt(nowTs, currentAnnual)]
    const projectedSupply: SupplyPoint[] = [pt(nowTs, headIssuance)]

    let prevTs = nowTs
    let supply = headIssuance
    let era = currentEra
    let nextEraTs = expectedTs((era + 1) * interval)
    const dNow = new Date(nowTs)
    let nextMonthTs = Date.UTC(dNow.getUTCFullYear(), dNow.getUTCMonth() + 1, 1)

    while (prevTs < endTs) {
        const ptTs = Math.min(nextMonthTs, nextEraTs, endTs)
        const r = rewardOfEra(halving.initial, era)
        if (r > 0n) {
            supply += (r * BigInt(ptTs - prevTs)) / blockMs
            if (supply > asymptoticCap) supply = asymptoticCap
        }
        if (ptTs === nextEraTs) {
            era++
            nextEraTs = expectedTs((era + 1) * interval)
        }
        if (ptTs === nextMonthTs) {
            const d = new Date(nextMonthTs)
            nextMonthTs = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1)
        }
        plannedIssuance.push(pt(ptTs, annualIssuanceOf(rewardOfEra(halving.initial, era), blockTime)))
        projectedSupply.push(pt(ptTs, supply))
        prevTs = ptTs
    }

    return {
        startTs: firstTs,
        nowTs,
        endTs,
        nextPeriod,
        actualIssuance,
        actualSupply,
        plannedIssuance,
        projectedSupply,
        asymptoticCap: String(asymptoticCap),
    }
}

export type SupplyTickUnit = 'year' | 'month' | 'day'

export function formatSupplyTick(ms: number, unit: SupplyTickUnit): string {
    const iso = new Date(ms).toISOString()
    switch (unit) {
        case 'year':
            return iso.slice(0, 4)
        case 'month':
            return iso.slice(0, 7)
        default:
            return iso.slice(0, 10)
    }
}

function dedupeByLabel(ticks: number[], unit: SupplyTickUnit): number[] {
    const seen = new Set<string>()
    const out: number[] = []
    for (const ts of ticks) {
        const label = formatSupplyTick(ts, unit)
        if (seen.has(label)) continue
        seen.add(label)
        out.push(ts)
    }
    return out
}

// picks evenly spaced UTC ticks for the visible zoom window without duplicates or clipping
export function supplyAxisTicks(fromMs: number, toMs: number, chartWidth: number): {ticks: number[]; unit: SupplyTickUnit} {
    const plotW = Math.max(120, chartWidth - 96)
    const spanMs = Math.max(0, toMs - fromMs)
    const spanDays = spanMs / DAY_MS
    const pxOf = (ts: number) => (spanMs > 0 ? ((ts - fromMs) / spanMs) * plotW : 0)

    if (spanDays > 365 * 2) {
        const maxTicks = Math.max(3, Math.min(6, Math.floor(plotW / 50)))
        const startYear = new Date(fromMs).getUTCFullYear()
        const endYear = new Date(toMs).getUTCFullYear()
        const years: number[] = []
        for (let y = startYear + 1; y <= endYear; y++) {
            const ts = Date.UTC(y, 0, 1)
            if (ts > fromMs && ts <= toMs) years.push(ts)
        }
        const step = Math.max(1, Math.ceil(years.length / Math.max(1, maxTicks - 1)))
        const picked = years.filter((_, i) => (years.length - 1 - i) % step === 0)
        const out: number[] = []
        if (!picked.length || pxOf(picked[0]) >= 34) out.push(fromMs)
        out.push(...picked)
        return {ticks: dedupeByLabel(out, 'year'), unit: 'year'}
    }

    if (spanDays > 90) {
        const maxTicks = Math.max(2, Math.min(6, Math.floor(plotW / 66)))
        const dStart = new Date(fromMs)
        const months: number[] = []
        let y = dStart.getUTCFullYear()
        let m = dStart.getUTCMonth()
        while (true) {
            const ts = Date.UTC(y, m, 1)
            if (ts > toMs) break
            if (ts >= fromMs) months.push(ts)
            m++
            if (m === 12) {
                m = 0
                y++
            }
        }
        const step = Math.max(1, Math.ceil(months.length / maxTicks))
        const picked = months.filter((_, i) => (months.length - 1 - i) % step === 0)
        return {ticks: dedupeByLabel(picked.length ? picked : [fromMs], 'month'), unit: 'month'}
    }

    if (spanDays < 1) {
        return {ticks: [toMs], unit: 'day'}
    }

    const maxTicks = Math.max(2, Math.min(5, Math.floor(plotW / 82)))
    const firstMidnight = Math.ceil(fromMs / DAY_MS) * DAY_MS
    const days: number[] = []
    for (let ts = firstMidnight; ts <= toMs; ts += DAY_MS) days.push(ts)
    const step = Math.max(1, Math.ceil(days.length / maxTicks))
    const picked = days.filter((_, i) => (days.length - 1 - i) % step === 0)
    return {ticks: dedupeByLabel(picked.length ? picked : [toMs], 'day'), unit: 'day'}
}
