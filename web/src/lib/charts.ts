import {ACCENT, WARN} from './chartColors'
import {isDay} from './day'
import {fmtApprox, fmtBalance, fmtCompact, fmtDecimal, fmtInt, fmtPct, fmtPctMove, planckToNum, signOf, truncFixed} from './format'
import type {DailyRow} from './gql'

const DAY_MS = 86_400_000
const KPI_WINDOWS = [1, 30, 90, 365] as const

export const RANGES: [key: string, label: string, days: number][] = [
    ['30', '30D', 30],
    ['90', '90D', 90],
    ['365', '365D', 365],
    ['all', 'ALL', 0],
]

export const DEFAULT_RANGE = '365'

export interface ChartWindow {
    after: string
    before: string
    // a picked date range, which no range pill matches
    custom: boolean
    range: string
    // the first day in view, empty for no lower bound
    since: string
}

export function chartWindow(sp: Record<string, string | string[] | undefined>, head: {timestamp: string | null}): ChartWindow {
    const str = (v: string | string[] | undefined) => (typeof v === 'string' ? v : '')
    const after = isDay(str(sp.after)) ? str(sp.after) : ''
    const before = isDay(str(sp.before)) ? str(sp.before) : ''
    const custom = Boolean(after || before)
    const range = custom ? '' : (RANGES.find(([k]) => k === str(sp.r))?.[0] ?? DEFAULT_RANGE)
    const days = RANGES.find(([k]) => k === range)?.[2] ?? 0
    const since = custom ? after : days && head.timestamp != null ? new Date(Date.parse(head.timestamp) - days * DAY_MS).toISOString().slice(0, 10) : ''
    return {after, before, custom, range, since}
}

export function chartWindowQuery(win: ChartWindow): string {
    const q = new URLSearchParams()
    if (win.custom) {
        if (win.after) q.set('after', win.after)
        if (win.before) q.set('before', win.before)
    } else if (win.range && win.range !== DEFAULT_RANGE) {
        q.set('r', win.range)
    }
    const s = q.toString()
    return s ? `?${s}` : ''
}

export const shiftDay = (day: string, delta: number) => new Date(Date.parse(`${day}T00:00:00Z`) + delta * DAY_MS).toISOString().slice(0, 10)

const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS)

export interface ChartInput {
    days: DailyRow[]
    decimals: number
    symbol: string
}

// a day's value as the exact quotient num / den. the tooltip and KPI figures
// read from it, only the plotted point is a float
export type Ratio = [num: bigint, den: bigint]

export type KpiMode = 'flow' | 'stock' | 'blockTime' | 'dailyAvg'
export type KpiUnit = 'count' | 'compact' | 'amount' | 'seconds'
export type KpiTone = 'pos' | 'neg' | 'idle'

export const KPI_TONE: Record<KpiTone, string> = {pos: 'text-good', neg: 'text-destructive', idle: 'text-dim'}

export type KpiValue =
    | {kind: 'none'}
    | {kind: 'text'; text: string}
    | {kind: 'amount'; planck: bigint; move: boolean}

export interface ChartKpi {
    label: string
    tip: string
    value: KpiValue
    change: string
    tone: KpiTone
}

export interface ChartPart {
    key: string
    label: string
    color: string
    pick: (d: DailyRow) => bigint
}

export interface IndicatorCell {
    planck: string
    change: string
    tone: KpiTone
}

export interface IndicatorPartCell extends IndicatorCell {
    key: string
    share: string
}

export interface ChartIndicatorRow {
    label: string
    tip: string
    total: IndicatorCell
    parts: IndicatorPartCell[]
}

export interface ChartDef {
    slug: string
    group: string
    title: string
    about: string
    kind: 'line' | 'bar'
    // names the series in the tooltip and the legend
    unit: string
    kpiMode: KpiMode
    kpiUnit: KpiUnit
    values: (input: ChartInput) => Ratio[]
    plot: (v: Ratio, input: ChartInput) => number
    format: (v: Ratio, input: ChartInput) => string
    // mutually exclusive flow components that sum to the chart total
    parts?: ChartPart[]
    partsTip?: string
    indicatorTip?: string
}

type Reading = Pick<ChartDef, 'kpiUnit' | 'values' | 'plot' | 'format'>

const ratioToNum = ([num, den]: Ratio) => Number(num) / Number(den)

const count = (pick: (d: DailyRow) => number | string, kpiUnit: 'count' | 'compact' = 'count'): Reading => ({
    kpiUnit,
    values: ({days}) => days.map(d => [BigInt(pick(d)), 1n]),
    plot: ratioToNum,
    format: ([n]) => fmtInt(n),
})

// an amount is its planck over the planck in one coin
const amount = (pick: (d: DailyRow) => bigint | string): Reading => ({
    kpiUnit: 'amount',
    values: ({days, decimals}) => days.map(d => [BigInt(pick(d)), 10n ** BigInt(decimals)]),
    plot: ([planck], {decimals}) => planckToNum(planck, decimals),
    format: ([planck], {decimals, symbol}) => fmtApprox(planck, decimals, symbol),
})

const blockTime: Reading = {
    kpiUnit: 'seconds',
    values: ({days}) => days.map(d => (d.blocks > 1 ? [BigInt(Date.parse(d.tsLast) - Date.parse(d.tsFirst)), BigInt((d.blocks - 1) * 1000)] : [0n, 1n])),
    plot: ratioToNum,
    format: ([num, den]) => truncFixed((num * 100n) / den, 2, 2),
}

export const CHARTS: ChartDef[] = [
    {
        slug: 'blocks',
        group: 'Network',
        title: 'Blocks Produced',
        about: 'Blocks sealed each day. A day short of the target count means the network spent time above its difficulty.',
        kind: 'bar',
        unit: 'Blocks',
        kpiMode: 'flow',
        ...count(d => d.blocks),
    },
    {
        slug: 'block-time',
        group: 'Network',
        title: 'Average Block Time',
        about: 'Mean seconds between blocks, measured across the day rather than smoothed. Proof of work spaces blocks randomly, so single days wander around the target.',
        kind: 'line',
        unit: 'Seconds',
        kpiMode: 'blockTime',
        ...blockTime,
    },
    {
        slug: 'difficulty',
        group: 'Network',
        title: 'Difficulty',
        about: 'Difficulty at the last block of each day. It tracks how much scanning work the network is throwing at the chain.',
        kind: 'line',
        unit: 'Difficulty',
        kpiMode: 'stock',
        ...count(d => d.difficultyClose, 'compact'),
    },
    {
        slug: 'miners',
        group: 'Network',
        title: 'Active Miners',
        about: 'Accounts that sealed at least one block that day.',
        kind: 'line',
        unit: 'Miners',
        kpiMode: 'dailyAvg',
        ...count(d => d.minersActive),
    },
    {
        slug: 'block-rewards',
        group: 'Network',
        title: 'Block Rewards',
        about: 'Newly issued coins paid to miners each day. The reward pallet keeps no events, so this is the deposit into the author at finalization.',
        kind: 'line',
        unit: 'Rewards',
        kpiMode: 'flow',
        ...amount(d => d.rewards),
    },
    {
        slug: 'miner-income',
        group: 'Network',
        title: 'Miner Income',
        about: 'Daily miner income, combining block production rewards and the miner share of transaction fees and tips.',
        kind: 'bar',
        unit: 'Income',
        kpiMode: 'flow',
        ...amount(d => BigInt(d.rewards) + BigInt(d.minerFees)),
        partsTip: 'Block production rewards + fees',
        indicatorTip: 'Miner Income includes block production rewards and the miner share of transaction fees and tips.',
        parts: [
            {key: 'rewards', label: 'Block Production Rewards', color: ACCENT, pick: d => BigInt(d.rewards)},
            {key: 'fees', label: 'Fees', color: WARN, pick: d => BigInt(d.minerFees)},
        ],
    },
    {
        slug: 'extrinsics',
        group: 'Transactions',
        title: 'Signed Extrinsics',
        about: 'Extrinsics carrying a signature, so the inherents every block must include are left out.',
        kind: 'bar',
        unit: 'Extrinsics',
        kpiMode: 'flow',
        ...count(d => d.extrinsicsSigned),
    },
    {
        slug: 'extrinsics-total',
        group: 'Transactions',
        title: 'Total Signed Extrinsics',
        about: 'Running total of signed extrinsics since genesis.',
        kind: 'line',
        unit: 'Extrinsics',
        kpiMode: 'stock',
        ...count(d => d.cumExtrinsicsSigned),
    },
    {
        slug: 'evm-transactions',
        group: 'Transactions',
        title: 'EVM Transactions',
        about: 'Ethereum transactions each day. Each one arrives as an unsigned extrinsic, so the signed extrinsic chart leaves it out.',
        kind: 'bar',
        unit: 'Transactions',
        kpiMode: 'flow',
        ...count(d => d.evmTxs),
    },
    {
        slug: 'fees',
        group: 'Transactions',
        title: 'Transaction Fees',
        about: 'Fees paid each day, tips and EVM gas included.',
        kind: 'line',
        unit: 'Fees',
        kpiMode: 'flow',
        ...amount(d => d.fees),
    },
    {
        slug: 'transfers',
        group: 'Transfers',
        title: 'Transfers',
        about: 'Native coin transfers each day. Transfers made inside a batch are counted individually.',
        kind: 'bar',
        unit: 'Transfers',
        kpiMode: 'flow',
        ...count(d => d.transfers),
    },
    {
        slug: 'transfers-total',
        group: 'Transfers',
        title: 'Total Transfers',
        about: 'Running total of native transfers since genesis.',
        kind: 'line',
        unit: 'Transfers',
        kpiMode: 'stock',
        ...count(d => d.cumTransfers),
    },
    {
        slug: 'transfer-volume',
        group: 'Transfers',
        title: 'Transfer Volume',
        about: 'Value moved by native transfers each day.',
        kind: 'line',
        unit: 'Volume',
        kpiMode: 'flow',
        ...amount(d => d.transferVolume),
    },
    {
        slug: 'transfer-volume-total',
        group: 'Transfers',
        title: 'Total Transfer Volume',
        about: 'Running total of transferred value since genesis.',
        kind: 'line',
        unit: 'Volume',
        kpiMode: 'stock',
        ...amount(d => d.cumTransferVolume),
    },
    {
        slug: 'accounts',
        group: 'Accounts',
        title: 'Total Accounts',
        about: 'Accounts the chain has ever seen. An account joins the count on the day a block first touched it, and nothing removes it again.',
        kind: 'line',
        unit: 'Accounts',
        kpiMode: 'stock',
        ...count(d => d.accountsTotal),
    },
    {
        slug: 'referenda',
        group: 'Governance',
        title: 'Total Referenda',
        about: 'Referenda submitted since genesis, whatever they decided.',
        kind: 'line',
        unit: 'Referenda',
        kpiMode: 'stock',
        ...count(d => d.referendaTotal),
    },
    {
        slug: 'issuance',
        group: 'Supply',
        title: 'Total Issuance',
        about: 'Every coin in existence, mining rewards included.',
        kind: 'line',
        unit: 'Issuance',
        kpiMode: 'stock',
        ...amount(d => d.issuanceTotal),
    },
    {
        slug: 'active-issuance',
        group: 'Supply',
        title: 'Active Issuance',
        about: 'Issuance minus the deactivated part. Governance support is measured against this number, not against total issuance.',
        kind: 'line',
        unit: 'Issuance',
        kpiMode: 'stock',
        ...amount(d => BigInt(d.issuanceTotal) - BigInt(d.issuanceInactive)),
    },
    {
        slug: 'transferable-issuance',
        group: 'Supply',
        title: 'Transferable Issuance',
        about: 'Active issuance minus everything locked or reserved. Vested coins only count once claimed.',
        kind: 'line',
        unit: 'Issuance',
        kpiMode: 'stock',
        ...amount(d => BigInt(d.issuanceTransferable) - BigInt(d.issuanceInactive)),
    },
    {
        slug: 'treasury',
        group: 'Supply',
        title: 'Treasury Pot',
        about: 'Balance of the treasury account. It is deactivated every block, which is why it drops out of the active issuance above.',
        kind: 'line',
        unit: 'Treasury',
        kpiMode: 'stock',
        ...amount(d => d.treasuryPot),
    },
]

export const GROUPS = [...new Set(CHARTS.map(c => c.group))]

export const OVERVIEW_DAYS = 30

export const groupSlug = (group: string) => group.toLowerCase()

export function groupBySlug(slug: string | undefined): string | undefined {
    return GROUPS.find(g => groupSlug(g) === slug)
}

export function chartBySlug(slug: string): ChartDef | undefined {
    return CHARTS.find(c => c.slug === slug)
}

// Completed UTC days sorted oldest first, plus the trailing 30-day calendar window ending on the newest completed day
export function chartOverviewDays(days: DailyRow[], headDay: string | null): {completed: DailyRow[]; window: DailyRow[]} {
    const completed = days
        .filter(d => !headDay || d.id < headDay)
        .toSorted((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    if (completed.length === 0) return {completed, window: []}
    const since = shiftDay(completed[completed.length - 1].id, -(OVERVIEW_DAYS - 1))
    return {completed, window: completed.filter(d => d.id >= since)}
}

const IDLE: {change: string; tone: KpiTone} = {change: '—', tone: 'idle'}

function pctChange([cn, cd]: Ratio, [pn, pd]: Ratio): {change: string; tone: KpiTone} {
    if (cd === 0n || pd === 0n || pn === 0n) return IDLE
    const diff = cn * pd - pn * cd
    return {
        change: fmtPctMove(diff, pn * cd),
        tone: diff > 0n ? 'pos' : diff < 0n ? 'neg' : 'idle',
    }
}

function fmtUnitValue(unit: KpiUnit, n: bigint, move: boolean): KpiValue {
    switch (unit) {
        case 'amount':
            return {kind: 'amount', planck: n, move}
        case 'compact': {
            const sign = move ? signOf(n) : n < 0n ? '−' : ''
            return {kind: 'text', text: `${sign}${fmtCompact(n < 0n ? -n : n)}`}
        }
        default: {
            const sign = move ? signOf(n) : n < 0n ? '−' : ''
            return {kind: 'text', text: `${sign}${fmtInt(n < 0n ? -n : n)}`}
        }
    }
}

function fmtAvg(num: bigint, den: bigint): string {
    const fixed = truncFixed((num * 100n) / den, 2, 2).replace(/\.0+$/, '').replace(/(\.\d*[1-9])0+$/, '$1')
    const [int, frac] = fixed.split('.')
    return frac ? `${fmtInt(int)}.${frac}` : fmtInt(int)
}

function blockTimeWindow(days: DailyRow[], from: string, to: string): Ratio | null {
    let num = 0n
    let den = 0n
    for (const d of days) {
        if (d.id < from || d.id > to || d.blocks <= 1) continue
        num += BigInt(Date.parse(d.tsLast) - Date.parse(d.tsFirst))
        den += BigInt((d.blocks - 1) * 1000)
    }
    return den > 0n ? [num, den] : null
}

// KPI tiles always count complete UTC days before headDay so an in-progress day
// never shows a partial-day drop or skews multi-day comparisons
export function chartKpis(def: ChartDef, days: DailyRow[], headDay: string | null, firstDay: string | null, decimals: number, symbol: string): ChartKpi[] {
    const completed = headDay ? days.filter(d => d.id < headDay) : days
    if (completed.length === 0) return []
    const endDay = completed[completed.length - 1].id
    const origin = firstDay && firstDay <= endDay ? firstDay : completed[0].id
    const vals = def.values({days: completed, decimals, symbol})

    const sumIn = (from: string, to: string): Ratio => {
        let total = 0n
        for (let i = 0; i < completed.length; i++) {
            const id = completed[i].id
            if (id >= from && id <= to) total += vals[i][0]
        }
        return [total, vals[0][1]]
    }

    const closeAt = (day: string): Ratio | undefined => {
        for (let i = completed.length - 1; i >= 0; i--) {
            if (completed[i].id <= day) return vals[i]
        }
        return undefined
    }

    return KPI_WINDOWS.map(n => {
        const start = shiftDay(endDay, -(n - 1))
        const shownStart = start < origin ? origin : start
        const prevEnd = shiftDay(start, -1)
        const prevStart = shiftDay(prevEnd, -(n - 1))
        const hasPrev = origin <= prevStart

        switch (def.kpiMode) {
            case 'flow': {
                const cur = sumIn(start, endDay)
                const move = hasPrev ? pctChange(cur, sumIn(prevStart, prevEnd)) : IDLE
                return {
                    label: n === 1 ? 'Yesterday' : `${n}d`,
                    tip: n === 1 ? `UTC day ${endDay}. Percentage change compared to the previous day.` : `Sum from ${shownStart} to ${endDay} (UTC). Percentage change compared to the previous ${n} days.`,
                    value: fmtUnitValue(def.kpiUnit, cur[0], false),
                    ...move,
                }
            }
            case 'blockTime': {
                const cur = blockTimeWindow(completed, start, endDay)
                const prev = hasPrev ? blockTimeWindow(completed, prevStart, prevEnd) : null
                const move = cur && prev ? pctChange(cur, prev) : IDLE
                return {
                    label: n === 1 ? 'Yesterday' : `${n}d avg`,
                    tip: n === 1 ? `UTC day ${endDay}. Block-weighted mean. Percentage change compared to the previous day.` : `Block-weighted mean from ${shownStart} to ${endDay} (UTC). Percentage change compared to the previous ${n} days.`,
                    value: cur ? {kind: 'text', text: `${truncFixed((cur[0] * 100n) / cur[1], 2, 2)}s`} : {kind: 'none'},
                    ...move,
                }
            }
            case 'dailyAvg': {
                const curSum = sumIn(shownStart, endDay)[0]
                const span = BigInt(daysBetween(shownStart, endDay) + 1)
                const cur: Ratio = [curSum, span]
                const move = hasPrev ? pctChange(cur, [sumIn(prevStart, prevEnd)[0], BigInt(n)]) : IDLE
                return {
                    label: n === 1 ? 'Yesterday' : `${n}d avg`,
                    tip: n === 1 ? `UTC day ${endDay}. Percentage change compared to the previous day.` : `Daily average from ${shownStart} to ${endDay} (UTC). Percentage change compared to the previous ${n} days.`,
                    value: {kind: 'text', text: n === 1 ? fmtInt(curSum) : fmtAvg(curSum, span)},
                    ...move,
                }
            }
            case 'stock': {
                const latest = vals[vals.length - 1]
                const baseDay = shiftDay(endDay, -n)
                const base = origin <= baseDay ? closeAt(baseDay) : undefined
                if (n === 1) {
                    return {
                        label: 'Yesterday',
                        tip: `Closing value on ${endDay} (UTC). Percentage change compared to the previous day.`,
                        value: fmtUnitValue(def.kpiUnit, latest[0], false),
                        ...(base ? pctChange(latest, base) : IDLE),
                    }
                }
                return {
                    label: `${n}d`,
                    tip: `Change from ${baseDay} to ${endDay} (UTC).`,
                    value: base ? fmtUnitValue(def.kpiUnit, latest[0] - base[0], true) : {kind: 'none'},
                    ...(base ? pctChange(latest, base) : IDLE),
                }
            }
        }
    })
}

export function chartIndicators(def: ChartDef, days: DailyRow[], headDay: string | null, firstDay: string | null): ChartIndicatorRow[] {
    if (!def.parts) return []
    const completed = headDay ? days.filter(d => d.id < headDay) : days
    if (completed.length === 0) return []
    const endDay = completed[completed.length - 1].id
    const origin = firstDay && firstDay <= endDay ? firstDay : completed[0].id
    const parts = def.parts

    const sumPart = (pick: (d: DailyRow) => bigint, from: string, to: string): bigint => {
        let total = 0n
        for (const d of completed) {
            if (d.id >= from && d.id <= to) total += pick(d)
        }
        return total
    }

    return KPI_WINDOWS.map(n => {
        const start = shiftDay(endDay, -(n - 1))
        const shownStart = start < origin ? origin : start
        const prevEnd = shiftDay(start, -1)
        const prevStart = shiftDay(prevEnd, -(n - 1))
        const hasPrev = origin <= prevStart
        const partCur = parts.map(p => sumPart(p.pick, start, endDay))
        const partPrev = hasPrev ? parts.map(p => sumPart(p.pick, prevStart, prevEnd)) : null
        const totalCur = partCur.reduce((a, b) => a + b, 0n)
        const totalPrev = partPrev ? partPrev.reduce((a, b) => a + b, 0n) : null
        const totalMove = totalPrev != null ? pctChange([totalCur, 1n], [totalPrev, 1n]) : IDLE
        return {
            label: n === 1 ? 'Yesterday' : `${n}d`,
            tip: n === 1 ? `UTC day ${endDay}. Percentage change compared to the previous day.` : `Sum from ${shownStart} to ${endDay} (UTC). Percentage change compared to the previous ${n} days.`,
            total: {planck: String(totalCur), ...totalMove},
            parts: parts.map((p, i) => ({
                key: p.key,
                planck: String(partCur[i]),
                ...(partPrev ? pctChange([partCur[i], 1n], [partPrev[i], 1n]) : IDLE),
                share: fmtPct(partCur[i], totalCur),
            })),
        }
    })
}

export interface ChartTablePart {
    key: string
    value: string
    csvValue: string
    share: string
    csvShare: string
}

export interface ChartTableRow {
    date: string
    value: string
    csvValue: string
    change: string
    csvChange: string
    tone: KpiTone
    parts?: ChartTablePart[]
}

export function chartValueHeader(def: ChartDef, symbol: string): string {
    switch (def.kpiUnit) {
        case 'amount':
            return `${def.title} (${symbol})`
        case 'seconds':
            return `${def.title} (s)`
        default:
            return def.title
    }
}

function dayReading(def: ChartDef, day: DailyRow, decimals: number, symbol: string): Ratio | null {
    if (def.kpiMode === 'blockTime' && day.blocks <= 1) return null
    return def.values({days: [day], decimals, symbol})[0]
}

function formatTableValue(def: ChartDef, ratio: Ratio | null, decimals: number): {value: string; csvValue: string} {
    if (!ratio) return {value: '—', csvValue: ''}
    switch (def.kpiUnit) {
        case 'amount':
            return {value: fmtBalance(ratio[0], decimals), csvValue: fmtDecimal(ratio[0], decimals)}
        case 'seconds': {
            const s = truncFixed((ratio[0] * 100n) / ratio[1], 2, 2)
            return {value: s, csvValue: s}
        }
        default:
            return {value: fmtInt(ratio[0]), csvValue: String(ratio[0])}
    }
}

export function chartTableRows(def: ChartDef, rows: DailyRow[], history: DailyRow[], decimals: number, symbol: string): ChartTableRow[] {
    const byId = new Map<string, DailyRow>()
    for (const d of history) byId.set(d.id, d)
    for (const d of rows) byId.set(d.id, d)
    const ids = [...byId.keys()].sort()
    const indexOf = new Map(ids.map((id, i) => [id, i]))

    return rows.map(day => {
        const cur = dayReading(def, day, decimals, symbol)
        const {value, csvValue} = formatTableValue(def, cur, decimals)
        const idx = indexOf.get(day.id)!
        const prevDay = idx > 0 ? byId.get(ids[idx - 1]) : undefined
        const adjacent = prevDay !== undefined && (def.kpiMode === 'stock' || prevDay.id === shiftDay(day.id, -1))
        const prev = adjacent ? dayReading(def, prevDay, decimals, symbol) : null
        const move = cur && prev ? pctChange(cur, prev) : IDLE
        const parts = def.parts?.map(p => {
            const partVal = p.pick(day)
            const share = cur ? fmtPct(partVal, cur[0]) : '—'
            return {
                key: p.key,
                value: fmtBalance(partVal, decimals),
                csvValue: fmtDecimal(partVal, decimals),
                share,
                csvShare: share === '—' ? '' : share,
            }
        })
        return {
            date: day.id,
            value,
            csvValue,
            change: move.change,
            csvChange: move.change === '—' ? '' : move.change.replace('−', '-'),
            tone: move.tone,
            ...(parts ? {parts} : {}),
        }
    })
}

const csvCell = (s: string) => (/[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s)

export function chartCsv(def: ChartDef, rows: DailyRow[], prior: DailyRow[], decimals: number, symbol: string): string {
    const partHeaders = def.parts?.flatMap(p => [`${p.label} (${symbol})`, `${p.label} (%)`]) ?? []
    const header = ['Date (UTC)', chartValueHeader(def, symbol), ...partHeaders, 'Change'].map(csvCell).join(',')
    const lines = chartTableRows(def, rows, [...rows, ...prior], decimals, symbol).map(r => {
        const partCells = r.parts?.flatMap(p => [p.csvValue, p.csvShare]) ?? []
        return [r.date, r.csvValue, ...partCells, r.csvChange].map(csvCell).join(',')
    })
    return [header, ...lines].join('\r\n') + '\r\n'
}
