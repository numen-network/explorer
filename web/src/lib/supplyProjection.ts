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

export function annualIssuanceOf(reward: bigint, blockTime: number): bigint {
    if (reward <= 0n || blockTime <= 0) return 0n
    return (reward * YEAR_SECONDS) / BigInt(blockTime)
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
    const blockMs = blockTime * 1000
    const last = history[history.length - 1]
    const nowTs = Date.parse(last.tsLast)
    if (!Number.isFinite(nowTs)) return null

    const headIssuance = BigInt(last.issuanceTotal)
    const currentEra = Math.floor(Math.max(0, headHeight) / interval)
    const {steps} = halving
    const currentReward = halving.reward
    const expectedTs = (targetHeight: number) => nowTs + (targetHeight - headHeight) * blockTime * 1000
    const pt = (ts: number, planck: bigint): SupplyPoint => ({ts, y: planckToNum(planck, decimals), planck: String(planck)})

    const actualSupply: SupplyPoint[] = history.map(d => pt(Date.parse(d.tsLast), BigInt(d.issuanceTotal)))
    const firstTs = actualSupply[0].ts

    const totalHistoryBlocks = history.reduce((sum, d) => sum + d.blocks, 0)
    let height = Math.max(0, headHeight - totalHistoryBlocks) + history[0].blocks
    const first = steps.findLast(step => step.height <= height)!
    const actualIssuance: SupplyPoint[] = [pt(firstTs, annualIssuanceOf(first.reward, blockTime))]
    let change = steps.indexOf(first) + 1
    for (const day of history.slice(1)) {
        const before = height
        height += day.blocks
        while (change < steps.length && steps[change].height <= height) {
            const step = steps[change++]
            const t0 = Date.parse(day.tsFirst)
            const fraction = (step.height - before - 1) / Math.max(1, day.blocks - 1)
            const ts = Math.round(t0 + (Date.parse(day.tsLast) - t0) * fraction)
            if (ts > actualIssuance.at(-1)!.ts && ts < nowTs) actualIssuance.push(pt(ts, annualIssuanceOf(step.reward, blockTime)))
        }
    }
    const currentAnnual = annualIssuanceOf(currentReward, blockTime)
    if (nowTs > actualIssuance[actualIssuance.length - 1].ts) {
        actualIssuance.push(pt(nowTs, currentAnnual))
    }

    const asymptoticCap = headIssuance + halving.remaining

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

    const future = steps.filter(step => step.height > headHeight)
    const grossAt = (height: number) => halving.initial >> BigInt(Math.floor(height / interval))
    const gross = grossAt(headHeight)
    const nextGross = gross >> 1n
    const nextHeight = (currentEra + 1) * interval
    const nextPeriod: NextIssuancePeriod = {
        annualIssuance: String(annualIssuanceOf(nextGross, blockTime)),
        startDay: fmtUtcDay(expectedTs(nextHeight)),
        endDay: nextGross > 0n ? fmtUtcDay(expectedTs(nextHeight + interval)) : null,
        reduction: fmtPct(gross - nextGross, gross).replace(/\.00%$/, '%'),
    }

    const zeroEra = Math.floor(steps.at(-1)!.height / interval)
    const targetEra = Math.min(currentEra + FUTURE_ERAS, zeroEra + 1)
    const rawEndTs = expectedTs(targetEra * interval)
    const snappedEndTs = Date.UTC(new Date(rawEndTs).getUTCFullYear(), 0, 1)
    const endTs = targetEra <= zeroEra && snappedEndTs > nowTs ? snappedEndTs : rawEndTs

    const plannedIssuance: SupplyPoint[] = [pt(nowTs, annualIssuanceOf(gross, blockTime))]
    const projectedSupply: SupplyPoint[] = [pt(nowTs, headIssuance)]

    let projectedHeight = headHeight
    let prevTs = nowTs
    let supply = headIssuance
    let reward = currentReward
    let nextStep = 0
    let nextChange = expectedTs(future[0].height)
    const dNow = new Date(nowTs)
    let nextMonthTs = Date.UTC(dNow.getUTCFullYear(), dNow.getUTCMonth() + 1, 1)

    while (prevTs < endTs) {
        const ptTs = Math.min(nextMonthTs, nextChange, endTs)
        const target = headHeight + Math.floor((ptTs - nowTs) / blockMs)
        supply += reward * BigInt(target - projectedHeight)
        projectedHeight = target
        if (ptTs === nextChange) {
            const step = future[nextStep++]
            supply += step.reward - reward
            reward = step.reward
            nextChange = future[nextStep] ? expectedTs(future[nextStep].height) : Infinity
        }
        if (ptTs === nextMonthTs) {
            const d = new Date(nextMonthTs)
            nextMonthTs = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1)
        }
        const plannedReward = grossAt(target)
        plannedIssuance.push(pt(ptTs, annualIssuanceOf(plannedReward, blockTime)))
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
