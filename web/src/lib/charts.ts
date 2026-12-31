import {ACCENT, DELEGATE, DELEGATED, DIM, GRAY, GREEN, SUPPORT, WARN} from './chartColors'
import {isDay} from './day'
import {approxParts, fmtApprox, fmtBalance, fmtCompact, fmtDecimal, fmtInt, fmtPct, fmtPctMove, fmtPpMove, pctToNum, planckToNum, signOf, truncFixed} from './format'
import type {DailyRow, LockDayRow, MinerBucketRow, PalletDayRow} from './gql'

const DAY_MS = 86_400_000
const KPI_WINDOWS = [1, 30, 90, 365] as const

export const RANGES: [key: string, label: string, days: number][] = [
    ['30', '30D', 30],
    ['90', '90D', 90],
    ['365', '365D', 365],
    ['all', 'ALL', 0],
]

export const DEFAULT_RANGE = '365'

export type ChartGranularity = 'day' | 'week' | 'month'

export const DEFAULT_GRANULARITY: ChartGranularity = 'day'

export const GRANULARITIES: [key: ChartGranularity, label: string][] = [
    ['day', 'By Day'],
    ['week', 'By Week'],
    ['month', 'By Month'],
]

export function chartGranularity(v: string | string[] | undefined): ChartGranularity {
    return v === 'week' || v === 'month' ? v : DEFAULT_GRANULARITY
}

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
    const headDay = head.timestamp?.slice(0, 10) ?? null
    const after = isDay(str(sp.after)) ? str(sp.after) : ''
    const rawBefore = isDay(str(sp.before)) ? str(sp.before) : ''
    const before = rawBefore && headDay ? (rawBefore > headDay ? headDay : rawBefore) : ''
    const custom = Boolean(after || before)
    const range = custom ? '' : (RANGES.find(([k]) => k === str(sp.r))?.[0] ?? DEFAULT_RANGE)
    const days = RANGES.find(([k]) => k === range)?.[2] ?? 0
    const since = custom ? after : days && head.timestamp != null ? new Date(Date.parse(head.timestamp) - days * DAY_MS).toISOString().slice(0, 10) : ''
    return {after, before, custom, range, since}
}

export function chartWindowQuery(win: ChartWindow, granularity: ChartGranularity = DEFAULT_GRANULARITY, by = ''): string {
    const q = new URLSearchParams()
    if (win.custom) {
        if (win.after) q.set('after', win.after)
        if (win.before) q.set('before', win.before)
    } else if (win.range && win.range !== DEFAULT_RANGE) {
        q.set('r', win.range)
    }
    if (granularity !== DEFAULT_GRANULARITY) q.set('g', granularity)
    if (by) q.set('by', by)
    const s = q.toString()
    return s ? `?${s}` : ''
}

export const shiftDay = (day: string, delta: number) => new Date(Date.parse(`${day}T00:00:00Z`) + delta * DAY_MS).toISOString().slice(0, 10)

// Monday of the ISO-8601 UTC week containing day
export function weekStart(day: string): string {
    const offset = (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7
    return shiftDay(day, -offset)
}

export const weekEnd = (day: string) => shiftDay(weekStart(day), 6)

// ISO week-year belongs to Thursday, avoiding year-end collisions on Dec 29-31 and Jan 1-3
export function isoWeekLabel(monday: string): string {
    const thu = new Date(`${shiftDay(monday, 3)}T00:00:00Z`)
    const year = thu.getUTCFullYear()
    const dayOfYear = Math.round((thu.getTime() - Date.UTC(year, 0, 1)) / DAY_MS) + 1
    return `${year}-Week${Math.floor((dayOfYear - 1) / 7) + 1}`
}

export const monthStart = (day: string) => `${day.slice(0, 7)}-01`

export function monthEnd(day: string): string {
    return new Date(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)), 0)).toISOString().slice(0, 10)
}

export function prevMonthKey(ym: string): string {
    const y = Number(ym.slice(0, 4))
    const m = Number(ym.slice(5, 7))
    return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`
}

export function bucketKey(day: string, granularity: ChartGranularity): string {
    switch (granularity) {
        case 'week':
            return weekStart(day)
        case 'month':
            return day.slice(0, 7)
        default:
            return day
    }
}

function prevBucketKey(key: string, granularity: ChartGranularity): string {
    switch (granularity) {
        case 'week':
            return shiftDay(key, -7)
        case 'month':
            return prevMonthKey(key)
        default:
            return shiftDay(key, -1)
    }
}

export interface ChartFetchBounds {
    after: string
    before: string
    priorAfter: string
}

// snaps weekly and monthly fetches to complete UTC period boundaries so boundary buckets are never half-filled
export function chartFetchBounds(win: ChartWindow, granularity: ChartGranularity): ChartFetchBounds {
    if (granularity === 'day' || (win.since && win.before && win.since > win.before)) {
        return {after: win.since, before: win.before, priorAfter: ''}
    }
    if (granularity === 'week') {
        const after = win.since ? weekStart(win.since) : ''
        const before = win.before ? weekEnd(win.before) : ''
        return {after, before, priorAfter: after ? shiftDay(after, -7) : ''}
    }
    const after = win.since ? monthStart(win.since) : ''
    const before = win.before ? monthEnd(win.before) : ''
    return {after, before, priorAfter: after ? `${prevMonthKey(after.slice(0, 7))}-01` : ''}
}

export interface ChartBucket {
    key: string
    label: string
    sublabel?: string
    tableDate: string
    days: DailyRow[]
}

function makeBucket(key: string, days: DailyRow[], granularity: ChartGranularity): ChartBucket {
    switch (granularity) {
        case 'week': {
            const span = `${key}~${shiftDay(key, 6)}`
            return {key, label: isoWeekLabel(key), sublabel: `(${span} UTC)`, tableDate: span, days}
        }
        case 'month':
            return {key, label: key, tableDate: key, days}
        default:
            return {key, label: key, tableDate: key, days}
    }
}

export function sortedDays(days: DailyRow[]): DailyRow[] {
    const byId = new Map<string, DailyRow>()
    for (const d of days) byId.set(d.id, d)
    return [...byId.values()].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
}

export function bucketDays(days: DailyRow[], granularity: ChartGranularity): ChartBucket[] {
    const sorted = sortedDays(days)
    const map = new Map<string, DailyRow[]>()
    for (const d of sorted) {
        const key = bucketKey(d.id, granularity)
        const list = map.get(key)
        if (list) list.push(d)
        else map.set(key, [d])
    }
    return [...map.entries()].map(([key, group]) => makeBucket(key, group, granularity))
}

export function countBucketMiners(rows: MinerBucketRow[], granularity: ChartGranularity): Map<string, number> {
    const sets = new Map<string, Set<string>>()
    for (const r of rows) {
        const key = bucketKey(r.day, granularity)
        let set = sets.get(key)
        if (!set) {
            set = new Set()
            sets.set(key, set)
        }
        set.add(r.account.id)
    }
    return new Map([...sets].map(([k, s]) => [k, s.size]))
}

const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS)

export type PalletGroupKey = 'balances' | 'evm' | 'governance' | 'identity' | 'utility' | 'treasury' | 'others'

export interface PalletGroup {
    key: PalletGroupKey
    label: string
    color: string
    pallets: readonly string[]
    tip?: string
}

export const PALLET_GROUPS: readonly PalletGroup[] = [
    {key: 'balances', label: 'Balances', color: ACCENT, pallets: ['Balances']},
    {
        key: 'evm',
        label: 'EVM',
        color: SUPPORT,
        pallets: ['Ethereum', 'EVM', 'BaseFee', 'Revive', 'EvmClaims'],
        tip: 'Calls to Ethereum, EVM, BaseFee, Revive, and EvmClaims pallets.',
    },
    {
        key: 'governance',
        label: 'Governance',
        color: GREEN,
        pallets: ['Referenda', 'ConvictionVoting', 'Preimage', 'Scheduler', 'Prime'],
        tip: 'Calls to Referenda, ConvictionVoting, Preimage, Scheduler, and Prime pallets.',
    },
    {key: 'identity', label: 'Identity', color: WARN, pallets: ['Identity']},
    {
        key: 'utility',
        label: 'Utility/Proxy/Multisig',
        color: DELEGATE,
        pallets: ['Utility', 'Proxy', 'Multisig'],
        tip: 'Calls to Utility, Proxy, and Multisig pallets.',
    },
    {
        key: 'treasury',
        label: 'Treasury & Bounties',
        color: DELEGATED,
        pallets: ['Treasury', 'Bounties', 'ChildBounties'],
        tip: 'Calls to Treasury, Bounties, and ChildBounties pallets.',
    },
    {
        key: 'others',
        label: 'Others',
        color: DIM,
        pallets: [],
        tip: 'All other non-inherent pallets, such as ImOnline, Validator, Vesting, Session, Grandpa, and System.',
    },
]

const PALLET_GROUP_OF = new Map<string, PalletGroupKey>(PALLET_GROUPS.flatMap(g => g.pallets.map(p => [p, g.key] as const)))

export type PalletDayCounts = Record<PalletGroupKey, bigint> & {total: bigint}
export type PalletCallsByDay = Map<string, PalletDayCounts>

export function groupPalletDays(rows: PalletDayRow[]): PalletCallsByDay {
    const out: PalletCallsByDay = new Map()
    for (const r of rows) {
        if (r.pallet === 'Timestamp' || r.calls <= 0) continue
        const group = PALLET_GROUP_OF.get(r.pallet) ?? 'others'
        let day = out.get(r.day)
        if (!day) {
            day = {total: 0n, balances: 0n, evm: 0n, governance: 0n, identity: 0n, utility: 0n, treasury: 0n, others: 0n}
            out.set(r.day, day)
        }
        const n = BigInt(r.calls)
        day[group] += n
        day.total += n
    }
    return out
}

export const LOCK_LABEL: Record<string, string> = {
    vesting: 'Vesting',
    pyconvot: 'Conviction voting',
    validatr: 'Validator stake',
}

const KNOWN_LOCK_ORDER = ['vesting', 'pyconvot', 'validatr'] as const
const LOCK_COLOR: Record<string, string> = {
    vesting: ACCENT,
    pyconvot: SUPPORT,
    validatr: WARN,
}
const EXTRA_LOCK_COLORS = [DELEGATE, DELEGATED, GREEN, DIM]

export interface LockDayEntry {
    amount: bigint
    accounts: number
}

export type LockDaysByDay = Map<string, Map<string, LockDayEntry>>

export function groupLockDays(rows: LockDayRow[]): LockDaysByDay {
    const out: LockDaysByDay = new Map()
    for (const r of rows) {
        const amount = BigInt(r.amount)
        if (amount <= 0n && r.accounts <= 0) continue
        let day = out.get(r.day)
        if (!day) {
            day = new Map()
            out.set(r.day, day)
        }
        day.set(r.lockId, {amount, accounts: r.accounts})
    }
    return out
}

export function buildLockParts(lockDays?: LockDaysByDay): ChartPart[] {
    const ids = new Set<string>()
    if (lockDays) {
        for (const entries of lockDays.values()) {
            for (const id of entries.keys()) ids.add(id)
        }
    }
    const ordered = [
        ...KNOWN_LOCK_ORDER.filter(id => ids.has(id)),
        ...[...ids].filter(id => !(KNOWN_LOCK_ORDER as readonly string[]).includes(id)).sort(),
    ]
    let extra = 0
    const parts: ChartPart[] = ordered.map(id => ({
        key: `lock-${id}`,
        label: LOCK_LABEL[id] ?? id,
        color: LOCK_COLOR[id] ?? EXTRA_LOCK_COLORS[extra++ % EXTRA_LOCK_COLORS.length],
        pick: (d, ctx) => ctx?.lockDays?.get(d.id)?.get(id)?.amount ?? 0n,
        pickAccounts: (d, ctx) => ctx?.lockDays?.get(d.id)?.get(id)?.accounts ?? 0,
    }))
    parts.push({
        key: 'reserved',
        label: 'Reserved',
        color: GRAY,
        tip: 'Deposits and holds recorded under account reserved balances.',
        pick: d => BigInt(d.issuanceReserved),
        pickAccounts: d => d.reservedAccounts,
    })
    return parts
}

export interface ChartInput {
    days: DailyRow[]
    decimals: number
    symbol: string
    history?: DailyRow[]
    genesisIssuance?: bigint | null
    earliestDay?: string | null
    palletCalls?: PalletCallsByDay
    lockDays?: LockDaysByDay
}

export interface ChartContext {
    history?: DailyRow[]
    genesisIssuance?: bigint | null
    earliestDay?: string | null
    palletCalls?: PalletCallsByDay
    lockDays?: LockDaysByDay
}

// a day's value as the exact quotient num / den. the tooltip and KPI figures
// read from it, only the plotted point is a float
export type Ratio = [num: bigint, den: bigint]

export type KpiMode = 'flow' | 'stock' | 'blockTime' | 'blockAvg' | 'dailyAvg' | 'ratio'
export type KpiUnit = 'count' | 'compact' | 'amount' | 'seconds' | 'percent'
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
    note?: string
}

export interface ChartPart {
    key: string
    label: string
    color: string
    tip?: string
    pick: (d: DailyRow, ctx?: ChartContext) => bigint
    pickAccounts?: (d: DailyRow, ctx?: ChartContext) => number
}

export interface ChartRangeSpec {
    low: (d: DailyRow) => bigint
    high: (d: DailyRow) => bigint
    labels: Record<ChartGranularity, string>
}

export interface ChartOverlay {
    key: string
    label: string
    color: string
    pick: (d: DailyRow) => bigint
    kind?: 'amount' | 'count'
    mode?: 'flow' | 'stock'
    dualAxis?: boolean
    kpi?: {label: string; tip: string}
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

export interface StockIndicatorRow {
    key: string
    label: string
    color?: string
    dashed?: boolean
    tip?: string
    isTotal?: boolean
    yesterday: IndicatorCell
    meta: string
    d30: IndicatorCell | null
    d90: IndicatorCell | null
    d365: IndicatorCell | null
}

export interface StockIndicatorsData {
    firstHeader: string
    metaHeader: string
    endDay: string
    baseDays: {d30: string; d90: string; d365: string}
    rows: StockIndicatorRow[]
}

export interface ChartView {
    key: string
    label: string
    about?: string
    valueLabel?: string
    valueTip?: string
    values?: (input: ChartInput) => Ratio[]
    parts?: ChartPart[]
    dynamicParts?: (ctx?: ChartContext) => ChartPart[]
    partsKind?: 'bar' | 'area' | 'lines'
    partsShare?: boolean
    partsTip?: string
    indicatorTip?: string
    totalAccounts?: (d: DailyRow) => number
    ratioLabels?: [string, string]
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
    // fixed-point scale and unit label when the series is not denominated in the native coin
    unitDecimals?: number
    unitSymbol?: string
    values: (input: ChartInput) => Ratio[]
    plot: (v: Ratio, input: ChartInput) => number | null
    format: (v: Ratio, input: ChartInput) => string
    // components that break down the chart total
    parts?: ChartPart[]
    partsKind?: 'bar' | 'area' | 'lines'
    partsShare?: boolean
    partsTip?: string
    indicatorTip?: string
    keyIndicators?: boolean
    totalAccounts?: (d: DailyRow) => number
    // alternate ways to view the chart, the first one is the default
    views?: ChartView[]
    viewsLabel?: string
    // cumulative stock column whose period-over-period change is plotted
    diff?: (d: DailyRow) => bigint
    // initial stock before the first indexed day, omitted means 0n
    diffGenesis?: 'issuance'
    signed?: boolean
    valueLabel?: string
    valueTip?: string
    // labels for numerator and denominator amount columns on a percent chart
    ratioLabels?: [string, string]
    // secondary flow series drawn over the primary bars and shown beside it in the table
    overlay?: ChartOverlay
    // per-period low/high bounds drawn behind the primary average line
    range?: ChartRangeSpec
    annualized?: boolean
    granularityLabels?: Record<ChartGranularity, string>
}

/** Apply the indexed reward rules before selecting a chart view or exporting it. */
export function rewardChart(def: ChartDef, burnUntil: number | null): ChartDef {
    if (burnUntil == null) return def
    if (def.slug === 'block-rewards') {
        return {
            ...def,
            about: 'New coins issued to miners and the validator pot, excluding transaction fees and tips.',
            valueLabel: 'Total issued',
            parts: [
                {key: 'miner', label: 'Miner', color: WARN, pick: d => BigInt(d.rewards)},
                {key: 'validatorPot', label: 'Validator pot', color: GREEN, pick: d => BigInt(d.validatorPotRewards)},
            ],
        }
    }
    if (def.slug !== 'fee-split') return def
    return {
        ...def,
        about: 'Fees by recipient or transaction source. Tips include EVM priority fees and are counted separately from the miner’s fee share.',
        views: def.views?.map(view => view.key !== 'recipient' ? view : {
            ...view,
            partsTip: 'Miner + Treasury + Validator pot + Tips',
            indicatorTip: 'Total fees include the miner, treasury and validator pot shares plus tips.',
            parts: [
                {key: 'miner', label: 'Miner', color: WARN, pick: d => BigInt(d.feeMiner)},
                {key: 'treasury', label: 'Treasury', color: ACCENT, pick: d => BigInt(d.feeTreasury)},
                {key: 'validatorPot', label: 'Validator pot', color: GREEN, pick: d => BigInt(d.feeValidatorPot)},
                {key: 'tips', label: 'Tips', color: SUPPORT, pick: d => BigInt(d.tip)},
            ],
        }),
    }
}

export function chartView(def: ChartDef, raw?: string | string[], ctx?: ChartContext): {def: ChartDef; view: ChartView | null} {
    if (!def.views?.length) return {def, view: null}
    const key = typeof raw === 'string' ? raw : ''
    const view = def.views.find(v => v.key === key) ?? def.views[0]
    const parts = view.dynamicParts ? view.dynamicParts(ctx) : (view.parts ?? def.parts)
    return {
        def: {
            ...def,
            ...(view.about !== undefined ? {about: view.about} : {}),
            ...(view.valueLabel !== undefined ? {valueLabel: view.valueLabel} : {}),
            ...(view.valueTip !== undefined ? {valueTip: view.valueTip} : {}),
            ...(view.values !== undefined ? {values: view.values} : {}),
            ...(parts !== undefined ? {parts} : {}),
            ...(view.partsKind !== undefined ? {partsKind: view.partsKind} : {}),
            ...(view.partsShare !== undefined ? {partsShare: view.partsShare} : {}),
            ...(view.partsTip !== undefined ? {partsTip: view.partsTip} : {}),
            ...(view.indicatorTip !== undefined ? {indicatorTip: view.indicatorTip} : {}),
            ...(view.totalAccounts !== undefined ? {totalAccounts: view.totalAccounts} : {}),
            ...(view.ratioLabels !== undefined ? {ratioLabels: view.ratioLabels} : {}),
        },
        view,
    }
}

type Reading = Pick<ChartDef, 'kpiUnit' | 'values' | 'plot' | 'format'>

const ratioToNum = ([num, den]: Ratio) => (den > 0n ? Number(num) / Number(den) : null)

function prevStockBefore(
    dayId: string,
    sorted: DailyRow[],
    pick: (d: DailyRow) => bigint,
    genesis?: bigint | null,
    earliestDay?: string | null
): bigint | null {
    for (let i = sorted.length - 1; i >= 0; i--) {
        if (sorted[i].id < dayId) return pick(sorted[i])
    }
    if (earliestDay != null && dayId > earliestDay) return null
    return genesis ?? null
}

const count = (pick: (d: DailyRow) => number | string, kpiUnit: 'count' | 'compact' = 'count'): Reading => ({
    kpiUnit,
    values: ({days}) => days.map(d => [BigInt(pick(d)), 1n]),
    plot: ratioToNum,
    format: ([n]) => fmtInt(n),
})

const weightedAvg = (
    pickSum: (d: DailyRow) => bigint | string,
    pickWeight: (d: DailyRow) => number | bigint | string,
    kpiUnit: 'count' | 'compact' = 'count'
): Reading => ({
    kpiUnit,
    values: ({days}) =>
        days.map(d => {
            const w = BigInt(pickWeight(d))
            return w > 0n ? [BigInt(pickSum(d)), w] : [0n, 0n]
        }),
    plot: ratioToNum,
    format: ([num, den]) => (den > 0n ? fmtInt(num / den) : '—'),
})

// an amount is its planck over the planck in one coin
const issuedRewards = (d: DailyRow) => BigInt(d.rewards) + BigInt(d.validatorPotRewards)

const amount = (pick: (d: DailyRow) => bigint | string): Reading => ({
    kpiUnit: 'amount',
    values: ({days, decimals}) => days.map(d => [BigInt(pick(d)), 10n ** BigInt(decimals)]),
    plot: ([planck], {decimals}) => planckToNum(planck, decimals),
    format: ([planck], {decimals, symbol}) => fmtApprox(planck, decimals, symbol),
})

// fixed-point chain value on its own scale rather than the native coin's
const fixedAmount = (
    pick: (d: DailyRow) => bigint | string,
    unitDecimals: number,
    unitSymbol: string
): Reading & Pick<ChartDef, 'unitDecimals' | 'unitSymbol'> => ({
    kpiUnit: 'amount',
    unitDecimals,
    unitSymbol,
    values: ({days}) => days.map(d => [BigInt(pick(d)), 10n ** BigInt(unitDecimals)]),
    plot: ([planck]) => planckToNum(planck, unitDecimals),
    format: ([planck]) => fmtApprox(planck, unitDecimals, unitSymbol),
})

export function chartUnit(def: ChartDef, decimals: number, symbol: string): {decimals: number; symbol: string} {
    return {decimals: def.unitDecimals ?? decimals, symbol: def.unitSymbol ?? symbol}
}

const share = (num: (d: DailyRow) => bigint, den: (d: DailyRow) => bigint): Reading => ({
    kpiUnit: 'percent',
    values: ({days}) => days.map(d => [num(d), den(d)]),
    plot: ([n, d]) => (d > 0n ? pctToNum(n, d) : null),
    format: ([n, d]) => fmtPct(n, d),
})

const SUPPLY_TRANSFERABLE: ChartPart = {
    key: 'transferable',
    label: 'Transferable',
    color: GREEN,
    tip: 'Active coins freely transferable by their holders.',
    pick: d => BigInt(d.issuanceTransferable) - BigInt(d.issuanceInactive),
}

const SUPPLY_LOCKED: ChartPart = {
    key: 'locked',
    label: 'Locked & Reserved',
    color: ACCENT,
    tip: 'Coins locked by vesting, voting or legacy validator locks, plus deposits and reserves.',
    pick: d => BigInt(d.issuanceTotal) - BigInt(d.issuanceTransferable),
}

const SUPPLY_INACTIVE: ChartPart = {
    key: 'inactive',
    label: 'Inactive',
    color: GRAY,
    tip: 'Includes the treasury pot, validator bonds held in escrow since runtime 10400 and deactivated existential deposits for some EVM accounts.',
    pick: d => BigInt(d.issuanceInactive),
}

const diffBase = (def: ChartDef, ctx?: ChartContext): bigint | null => (def.diffGenesis === 'issuance' ? (ctx?.genesisIssuance ?? null) : 0n)

const diffUnit = (def: ChartDef, decimals: number): bigint => (def.kpiUnit === 'amount' ? 10n ** BigInt(def.unitDecimals ?? decimals) : 1n)

function diffValues(
    days: DailyRow[],
    pick: (d: DailyRow) => bigint,
    unit: bigint,
    history?: DailyRow[],
    genesis?: bigint | null,
    earliestDay?: string | null
): Ratio[] {
    const sorted = sortedDays([...(history ?? []), ...days])
    return days.map(d => {
        const prev = prevStockBefore(d.id, sorted, pick, genesis, earliestDay)
        return [prev !== null ? pick(d) - prev : 0n, unit]
    })
}

const countDiff = (pick: (d: DailyRow) => bigint): Reading & Pick<ChartDef, 'diff'> => ({
    kpiUnit: 'count',
    diff: pick,
    values: ({days, history, earliestDay}) => diffValues(days, pick, 1n, history, 0n, earliestDay),
    plot: ratioToNum,
    format: ([n]) => fmtInt(n),
})

const amountDiff = (pick: (d: DailyRow) => bigint): Reading & Pick<ChartDef, 'diff' | 'diffGenesis'> => ({
    kpiUnit: 'amount',
    diff: pick,
    diffGenesis: 'issuance',
    values: ({days, decimals, history, genesisIssuance, earliestDay}) =>
        diffValues(days, pick, 10n ** BigInt(decimals), history, genesisIssuance, earliestDay),
    plot: ([planck], {decimals}) => planckToNum(planck, decimals),
    format: ([planck], {decimals, symbol}) => {
        const {exact, figure} = approxParts(planck, decimals, symbol, true)
        return `${exact ? '' : '≈'}${figure}`
    },
})

const blockTime: Reading = {
    kpiUnit: 'seconds',
    values: ({days}) => days.map(d => (d.blocks > 1 ? [BigInt(Date.parse(d.tsLast) - Date.parse(d.tsFirst)), BigInt((d.blocks - 1) * 1000)] : [0n, 0n])),
    plot: ratioToNum,
    format: ([num, den]) => (den > 0n ? truncFixed((num * 100n) / den, 2, 2) : '—'),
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
        about: 'Block-weighted average mining difficulty and low to high range per period. Numen adjusts difficulty every block via ASERT, so the vertical bar shows how widely difficulty swung within each period.',
        kind: 'line',
        unit: 'Average',
        valueLabel: 'Average',
        kpiMode: 'blockAvg',
        ...weightedAvg(d => d.difficultySum, d => d.blocks, 'compact'),
        range: {
            low: d => BigInt(d.difficultyMin),
            high: d => BigInt(d.difficultyMax),
            labels: {day: 'Daily range', week: 'Weekly range', month: 'Monthly range'},
        },
    },
    {
        slug: 'miners',
        group: 'Network',
        title: 'Active Miners',
        about: 'Accounts that sealed at least one block that day.',
        kind: 'bar',
        unit: 'Miners',
        kpiMode: 'dailyAvg',
        ...count(d => d.minersActive),
    },
    {
        slug: 'block-rewards',
        group: 'Network',
        title: 'Block Rewards',
        about: 'Newly issued coins paid to miners each day. The reward pallet keeps no events, so this is the deposit into the author at finalization.',
        kind: 'bar',
        unit: 'Rewards',
        kpiMode: 'flow',
        ...amount(issuedRewards),
    },
    {
        slug: 'miner-income',
        group: 'Network',
        title: 'Miner Income',
        about: 'Daily miner income, combining block production rewards and the miner share of transaction fees and tips.',
        kind: 'bar',
        unit: 'Income',
        kpiMode: 'flow',
        keyIndicators: true,
        ...amount(d => BigInt(d.rewards) + BigInt(d.minerFees)),
        partsTip: 'Block production rewards + fees',
        indicatorTip: 'Miner Income includes block production rewards and the miner share of transaction fees and tips.',
        parts: [
            {key: 'rewards', label: 'Block Production Rewards', color: ACCENT, pick: d => BigInt(d.rewards)},
            {key: 'fees', label: 'Fees', color: WARN, pick: d => BigInt(d.minerFees)},
        ],
    },
    {
        slug: 'base-fee',
        group: 'Network',
        title: 'EVM Base Fee',
        about: 'The EVM Base Fee chart shows the closing unit cost of EVM gas at the last block of each day, which is the minimum gas price in gwei required for EVM transactions on Numen.',
        kind: 'line',
        unit: 'Base Fee',
        valueLabel: 'Base Fee',
        kpiMode: 'stock',
        ...fixedAmount(d => d.baseFeeClose, 9, 'gwei'),
    },
    {
        slug: 'fee-multiplier',
        group: 'Network',
        title: 'Fee Multiplier',
        about: 'The Fee Multiplier chart shows the closing fee multiplier at the last block of each day, which scales transaction weight and byte fees based on block fullness.',
        kind: 'line',
        unit: 'Fee Multiplier',
        valueLabel: 'Fee Multiplier',
        kpiMode: 'stock',
        ...fixedAmount(d => d.feeMultiplierClose, 18, ''),
    },
    {
        slug: 'block-fullness',
        group: 'Network',
        title: 'Block Fullness',
        about: 'The Block Fullness chart shows average block capacity used on Numen per day, measured by ref_time weight across Normal, Operational, and Mandatory dispatch classes or by encoded block size.',
        kind: 'bar',
        unit: 'Block Fullness',
        valueLabel: 'Block Fullness',
        kpiMode: 'ratio',
        viewsLabel: 'Dimension',
        partsShare: false,
        ...share(
            d => BigInt(d.weightNormalRefTime) + BigInt(d.weightOperationalRefTime) + BigInt(d.weightMandatoryRefTime),
            d => BigInt(d.weightMaxRefTime)
        ),
        views: [
            {
                key: 'weight',
                label: 'Weight',
                about: 'The Block Fullness chart shows average block capacity used on Numen per day, measured by ref_time weight across Normal, Operational, and Mandatory dispatch classes or by encoded block size.',
                valueTip: 'Normal + Operational + Mandatory ref_time weight divided by total maximum block ref_time weight.',
                partsShare: false,
                values: ({days}) =>
                    days.map(d => [
                        BigInt(d.weightNormalRefTime) + BigInt(d.weightOperationalRefTime) + BigInt(d.weightMandatoryRefTime),
                        BigInt(d.weightMaxRefTime),
                    ]),
                parts: [
                    {key: 'normal', label: 'Normal', color: ACCENT, pick: d => BigInt(d.weightNormalRefTime)},
                    {key: 'operational', label: 'Operational', color: WARN, pick: d => BigInt(d.weightOperationalRefTime)},
                    {key: 'mandatory', label: 'Mandatory', color: DIM, pick: d => BigInt(d.weightMandatoryRefTime)},
                ],
            },
            {
                key: 'size',
                label: 'Block Size',
                about: 'The Block Fullness chart shows average encoded block size as a share of the maximum block length on Numen per day.',
                valueTip: 'Encoded block size divided by total maximum block length.',
                values: ({days}) => days.map(d => [BigInt(d.blockSize), BigInt(d.blockSizeMax)]),
            },
        ],
    },
    {
        slug: 'gas-used',
        group: 'Network',
        title: 'EVM Gas Used',
        about: 'The EVM Gas Used chart shows total EVM gas consumed on Numen per day. The higher the number is, the more EVM transactions and contract calls run on the network.',
        kind: 'bar',
        unit: 'Gas Used',
        valueLabel: 'Gas Used',
        kpiMode: 'flow',
        ...count(d => d.evmGasUsed, 'compact'),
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
        slug: 'calls-by-pallet',
        group: 'Transactions',
        title: 'Calls by Pallet',
        about: 'The Calls by Pallet chart shows the number of daily calls on Numen grouped by pallet, including subcalls and enacted proposal calls, excluding Timestamp inherents. This indicator reflects how busy each module of the chain is.',
        kind: 'bar',
        unit: 'Calls',
        valueLabel: 'Total Calls',
        valueTip: 'All recorded calls excluding Timestamp inherents, subcalls and enacted proposal calls included.',
        kpiMode: 'flow',
        kpiUnit: 'count',
        values: ({days, palletCalls}) => days.map(d => [palletCalls?.get(d.id)?.total ?? 0n, 1n]),
        plot: ratioToNum,
        format: ([n]) => fmtInt(n),
        parts: PALLET_GROUPS.map(g => ({
            key: g.key,
            label: g.label,
            color: g.color,
            ...(g.tip ? {tip: g.tip} : {}),
            pick: (d, ctx) => ctx?.palletCalls?.get(d.id)?.[g.key] ?? 0n,
        })),
    },
    {
        slug: 'fees',
        group: 'Transactions',
        title: 'Transaction Fees',
        about: 'Fees paid each day, tips and EVM gas included.',
        kind: 'bar',
        unit: 'Fees',
        kpiMode: 'flow',
        ...amount(d => d.fees),
    },
    {
        slug: 'fee-split',
        group: 'Transactions',
        title: 'Fee Split',
        about: 'Transaction fees paid each day, split into treasury share, miner share, and tips, or by Substrate and EVM origin. Tips include EVM priority fees.',
        kind: 'bar',
        unit: 'Fees',
        valueLabel: 'Total Fees',
        kpiMode: 'flow',
        keyIndicators: true,
        ...amount(d => d.fees),
        views: [
            {
                key: 'recipient',
                label: 'By Recipient',
                partsTip: 'To Treasury + To Miner + Tips',
                indicatorTip: 'Total Fees includes the treasury share, the miner fee share, and tips.',
                parts: [
                    {key: 'treasury', label: 'To Treasury', color: ACCENT, pick: d => BigInt(d.feeTreasury)},
                    {key: 'miner', label: 'To Miner', color: WARN, pick: d => BigInt(d.feeMiner)},
                    {key: 'tips', label: 'Tips', color: SUPPORT, pick: d => BigInt(d.tip)},
                ],
            },
            {
                key: 'source',
                label: 'By Source',
                partsTip: 'Substrate + EVM',
                indicatorTip: 'Total Fees includes fees and tips paid by Substrate extrinsics and EVM transactions.',
                parts: [
                    {key: 'substrate', label: 'Substrate', color: ACCENT, pick: d => BigInt(d.substrateFees)},
                    {key: 'evm', label: 'EVM', color: SUPPORT, pick: d => BigInt(d.evmFees)},
                ],
            },
        ],
    },
    {
        slug: 'contract-calls',
        group: 'Contracts',
        title: 'Contract Calls',
        about: 'The Contract Calls chart shows the number of daily contract calls on Numen, including direct EVM transactions to contracts and Revive.call extrinsics.',
        kind: 'bar',
        unit: 'Contract Calls',
        valueLabel: 'Contract Calls',
        kpiMode: 'flow',
        ...count(d => d.contractCalls),
    },
    {
        slug: 'contracts-deployed',
        group: 'Contracts',
        title: 'Contracts Deployed',
        about: 'The Contracts Deployed chart shows daily new contracts deployed and cumulative total contracts on Numen, counting successful top-level deployments.',
        kind: 'bar',
        unit: 'New Contracts',
        valueLabel: 'New Contracts',
        kpiMode: 'flow',
        overlay: {
            key: 'totalContracts',
            label: 'Total Contracts',
            color: ACCENT,
            pick: d => BigInt(d.contractsTotal),
            kind: 'count',
            mode: 'stock',
            dualAxis: true,
            kpi: {
                label: 'Total Contracts',
                tip: 'Total number of smart contracts deployed on the Numen network.',
            },
        },
        ...count(d => d.contractsDeployed),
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
        kind: 'bar',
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
        slug: 'active-accounts',
        group: 'Accounts',
        title: 'Active Accounts',
        about: 'The Active Accounts chart shows the number of unique accounts that signed an extrinsic, dispatched a call via proxy or multisig, or sent an EVM transaction during the specified period.',
        kind: 'bar',
        unit: 'Active Accounts',
        kpiMode: 'dailyAvg',
        granularityLabels: {day: 'DAU', week: 'WAU', month: 'MAU'},
        ...count(d => d.accountsActive),
    },
    {
        slug: 'new-accounts',
        group: 'Accounts',
        title: 'New Accounts',
        about: 'The New Accounts chart shows the number of accounts first seen during each period. An account joins the count on the day a block first touches it.',
        kind: 'bar',
        unit: 'New Accounts',
        kpiMode: 'flow',
        ...countDiff(d => BigInt(d.accountsTotal)),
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
        annualized: true,
        ...amount(d => d.issuanceTotal),
    },
    {
        slug: 'issuance-change',
        group: 'Supply',
        title: 'Net Issuance',
        about: 'Net change in total issuance each period alongside block production rewards. Positive net increase means inflation, while negative net increase means deflation.',
        kind: 'bar',
        unit: 'Net Increase',
        kpiMode: 'flow',
        signed: true,
        valueLabel: 'Net Increase',
        valueTip: 'Change in total issuance from the previous close.',
        overlay: {key: 'rewards', label: 'Block Production Rewards', color: ACCENT, pick: issuedRewards},
        ...amountDiff(d => BigInt(d.issuanceTotal)),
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
        slug: 'supply-composition',
        group: 'Supply',
        title: 'Supply Composition',
        about: 'The Supply Composition chart shows the historical breakdown of total issuance into transferable, locked and reserved, and inactive balances at each UTC day close.',
        kind: 'line',
        unit: 'Supply',
        valueLabel: 'Total Issuance',
        kpiMode: 'stock',
        keyIndicators: true,
        partsKind: 'area',
        partsShare: true,
        viewsLabel: 'Breakdown',
        ...amount(d => d.issuanceTotal),
        views: [
            {
                key: 'total',
                label: 'Total Supply',
                valueLabel: 'Total Issuance',
                partsTip: 'Transferable + Locked & Reserved + Inactive',
                indicatorTip: 'Total Issuance is partitioned into transferable, locked and reserved, and inactive balances at each UTC day close.',
                about: 'The Supply Composition chart shows the historical breakdown of total issuance into transferable, locked and reserved, and inactive balances at each UTC day close.',
                partsKind: 'area',
                partsShare: true,
                values: ({days, decimals}) => days.map(d => [BigInt(d.issuanceTotal), 10n ** BigInt(decimals)]),
                parts: [SUPPLY_TRANSFERABLE, SUPPLY_LOCKED, SUPPLY_INACTIVE],
            },
            {
                key: 'active',
                label: 'Active Supply',
                valueLabel: 'Active Issuance',
                partsTip: 'Transferable + Locked & Reserved',
                indicatorTip: 'Active Issuance is total issuance minus inactive issuance, split into transferable and locked and reserved balances.',
                about: 'The Supply Composition chart shows the historical breakdown of active issuance into transferable and locked and reserved balances at each UTC day close, excluding deactivated issuance.',
                partsKind: 'area',
                partsShare: true,
                values: ({days, decimals}) => days.map(d => [BigInt(d.issuanceTotal) - BigInt(d.issuanceInactive), 10n ** BigInt(decimals)]),
                parts: [SUPPLY_TRANSFERABLE, SUPPLY_LOCKED],
            },
            {
                key: 'locks',
                label: 'By Lock Type',
                valueLabel: 'Total Locked',
                valueTip: 'Total Issuance minus Transferable Issuance, counting each account’s net locked and reserved balance once.',
                indicatorTip: 'Total Locked counts each account’s net locked and reserved balance once. Individual lock types can overlap on the same account and do not sum to Total Locked.',
                about: 'The Supply Composition chart shows the historical balance locked under each lock type and reserved as deposits at each UTC day close. Locks on the same account can overlap, so lock types do not add up to total locked.',
                partsKind: 'lines',
                partsShare: false,
                totalAccounts: d => d.lockedAccounts,
                values: ({days, decimals}) => days.map(d => [BigInt(d.issuanceTotal) - BigInt(d.issuanceTransferable), 10n ** BigInt(decimals)]),
                dynamicParts: ctx => buildLockParts(ctx?.lockDays),
            },
        ],
    },
    {
        slug: 'locked-share',
        group: 'Supply',
        title: 'Locked Share',
        about: 'The Locked Share chart shows the historical share of active issuance that is locked or reserved at each UTC day close, excluding deactivated issuance.',
        kind: 'line',
        unit: 'Locked Share',
        valueLabel: 'Locked Share',
        kpiMode: 'stock',
        viewsLabel: 'Basis',
        ...share(
            d => BigInt(d.issuanceTotal) - BigInt(d.issuanceTransferable),
            d => BigInt(d.issuanceTotal) - BigInt(d.issuanceInactive)
        ),
        views: [
            {
                key: 'active',
                label: 'Of Active Issuance',
                valueLabel: 'Locked Share',
                valueTip: 'Locked & Reserved / Active Issuance',
                about: 'The Locked Share chart shows the historical share of active issuance that is locked or reserved at each UTC day close, excluding deactivated issuance.',
                ratioLabels: ['Locked & Reserved', 'Active Issuance'],
                values: ({days}) => days.map(d => [BigInt(d.issuanceTotal) - BigInt(d.issuanceTransferable), BigInt(d.issuanceTotal) - BigInt(d.issuanceInactive)]),
            },
            {
                key: 'total',
                label: 'Of Total Issuance',
                valueLabel: 'Locked Share',
                valueTip: 'Locked & Reserved / Total Issuance',
                about: 'The Locked Share chart shows the historical share of total issuance that is locked or reserved at each UTC day close, including deactivated issuance.',
                ratioLabels: ['Locked & Reserved', 'Total Issuance'],
                values: ({days}) => days.map(d => [BigInt(d.issuanceTotal) - BigInt(d.issuanceTransferable), BigInt(d.issuanceTotal)]),
            },
        ],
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
    {
        slug: 'validator-bonds',
        group: 'Supply',
        title: 'Validator Bonds',
        about: 'Validator bonds include funds awaiting a refund. The bonded share is the percentage of total issuance held in escrow at each UTC day close. Today’s values update with each indexed block.',
        kind: 'line',
        unit: 'Bonded',
        valueLabel: 'Bonded',
        kpiMode: 'stock',
        ...amount(d => d.totalBondedEscrow!),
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

// UTC days through headDay sorted oldest first, plus the trailing 30-day calendar window ending on the newest day
export function chartOverviewDays(days: DailyRow[], headDay: string | null): {history: DailyRow[]; window: DailyRow[]} {
    const history = days
        .filter(d => !headDay || d.id <= headDay)
        .toSorted((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    if (history.length === 0) return {history, window: []}
    const since = shiftDay(history[history.length - 1].id, -(OVERVIEW_DAYS - 1))
    return {history, window: history.filter(d => d.id >= since)}
}

const IDLE: {change: string; tone: KpiTone} = {change: '—', tone: 'idle'}

function pctChange([cn, cd]: Ratio, [pn, pd]: Ratio): {change: string; tone: KpiTone} {
    if (cd === 0n || pd === 0n || pn <= 0n) return IDLE
    const diff = cn * pd - pn * cd
    return {
        change: fmtPctMove(diff, pn * cd),
        tone: diff > 0n ? 'pos' : diff < 0n ? 'neg' : 'idle',
    }
}

function ppChange([cn, cd]: Ratio, [pn, pd]: Ratio): {change: string; tone: KpiTone} {
    if (cd === 0n || pd === 0n) return IDLE
    const diff = cn * pd - pn * cd
    return {
        change: fmtPpMove(diff, cd * pd),
        tone: diff > 0n ? 'pos' : diff < 0n ? 'neg' : 'idle',
    }
}

// compound annual growth rate (end / base) ** (365 / spanDays) - 1 via expm1/log1p
// so near-unity BigInt ratios around 10^28 keep full precision
export function annualizedInflationRate(base: bigint, end: bigint, spanDays: number): number | null {
    if (base <= 0n || spanDays <= 0) return null
    if (end === base) return 0
    if (end <= 0n) return -1
    const delta = Number(end - base) / Number(base)
    if (!Number.isFinite(delta) || delta <= -1) return null
    const rate = Math.expm1((365 / spanDays) * Math.log1p(delta))
    return Number.isFinite(rate) ? rate : null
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
export function chartKpis(
    def: ChartDef,
    days: DailyRow[],
    headDay: string | null,
    firstDay: string | null,
    decimals: number,
    symbol: string,
    ctx?: ChartContext
): ChartKpi[] {
    const completed = headDay ? days.filter(d => d.id < headDay) : days
    if (completed.length === 0) return []
    const endDay = completed[completed.length - 1].id
    const origin = firstDay && firstDay <= endDay ? firstDay : completed[0].id
    const sortedHist = def.diff ? sortedDays([...(ctx?.history ?? []), ...completed]) : undefined
    const vals = def.values({days: completed, decimals, symbol, history: ctx?.history, genesisIssuance: ctx?.genesisIssuance, earliestDay: firstDay, palletCalls: ctx?.palletCalls, lockDays: ctx?.lockDays})
    const unit = vals[0][1]

    const sumIn = (from: string, to: string): Ratio | null => {
        if (def.diff) {
            let first: DailyRow | undefined
            let last: DailyRow | undefined
            for (const d of completed) {
                if (d.id < from || d.id > to) continue
                if (!first) first = d
                last = d
            }
            if (!first || !last) return [0n, unit]
            const prev = prevStockBefore(first.id, sortedHist!, def.diff, diffBase(def, ctx), firstDay)
            return prev !== null ? [def.diff(last) - prev, unit] : null
        }
        let total = 0n
        for (let i = 0; i < completed.length; i++) {
            const id = completed[i].id
            if (id >= from && id <= to) total += vals[i][0]
        }
        return [total, unit]
    }

    const ratioIn = (from: string, to: string): Ratio | null => {
        let num = 0n
        let den = 0n
        for (let i = 0; i < completed.length; i++) {
            const id = completed[i].id
            if (id < from || id > to) continue
            num += vals[i][0]
            den += vals[i][1]
        }
        return den > 0n ? [num, den] : null
    }

    const closeRowAt = (day: string): {day: string; ratio: Ratio} | undefined => {
        for (let i = completed.length - 1; i >= 0; i--) {
            if (completed[i].id <= day) return {day: completed[i].id, ratio: vals[i]}
        }
        return undefined
    }

    const items: ChartKpi[] = KPI_WINDOWS.map(n => {
        const start = shiftDay(endDay, -(n - 1))
        const shownStart = start < origin ? origin : start
        const prevEnd = shiftDay(start, -1)
        const prevStart = shiftDay(prevEnd, -(n - 1))
        const hasPrev = origin <= prevStart

        switch (def.kpiMode) {
            case 'flow': {
                const cur = sumIn(start, endDay)
                const prev = hasPrev ? sumIn(prevStart, prevEnd) : null
                const move = cur && prev ? pctChange(cur, prev) : IDLE
                return {
                    label: n === 1 ? 'Yesterday' : `${n}d`,
                    tip: n === 1 ? `UTC day ${endDay}. Percentage change compared to the previous day.` : `Sum from ${shownStart} to ${endDay} (UTC). Percentage change compared to the previous ${n} days.`,
                    value: cur ? fmtUnitValue(def.kpiUnit, cur[0], Boolean(def.signed)) : {kind: 'none'},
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
            case 'blockAvg': {
                const avgIn = (from: string, to: string): Ratio | null => {
                    let num = 0n
                    let den = 0n
                    for (let i = 0; i < completed.length; i++) {
                        const id = completed[i].id
                        if (id < from || id > to || completed[i].blocks <= 0) continue
                        num += vals[i][0]
                        den += vals[i][1]
                    }
                    return den > 0n ? [num, den] : null
                }
                const cur = avgIn(start, endDay)
                const prev = hasPrev ? avgIn(prevStart, prevEnd) : null
                const move = cur && prev ? pctChange(cur, prev) : IDLE
                return {
                    label: n === 1 ? 'Yesterday' : `${n}d avg`,
                    tip: n === 1 ? `UTC day ${endDay}. Block-weighted mean. Percentage change compared to the previous day.` : `Block-weighted mean from ${shownStart} to ${endDay} (UTC). Percentage change compared to the previous ${n} days.`,
                    value: cur ? fmtUnitValue(def.kpiUnit, cur[0] / cur[1], false) : {kind: 'none'},
                    ...move,
                }
            }
            case 'dailyAvg': {
                const curSum = sumIn(shownStart, endDay)![0]
                const span = BigInt(daysBetween(shownStart, endDay) + 1)
                const cur: Ratio = [curSum, span]
                const move = hasPrev ? pctChange(cur, [sumIn(prevStart, prevEnd)![0], BigInt(n)]) : IDLE
                return {
                    label: n === 1 ? 'Yesterday' : `${n}d avg`,
                    tip: n === 1 ? `UTC day ${endDay}. Percentage change compared to the previous day.` : `Daily average from ${shownStart} to ${endDay} (UTC). Percentage change compared to the previous ${n} days.`,
                    value: {kind: 'text', text: n === 1 ? fmtInt(curSum) : fmtAvg(curSum, span)},
                    ...move,
                }
            }
            case 'ratio': {
                const cur = ratioIn(start, endDay)
                const prev = hasPrev ? ratioIn(prevStart, prevEnd) : null
                const move = cur && prev ? ppChange(cur, prev) : IDLE
                return {
                    label: n === 1 ? 'Yesterday' : `${n}d avg`,
                    tip:
                        n === 1
                            ? `UTC day ${endDay}. Capacity-weighted mean. Percentage-point change compared to the previous day.`
                            : `Capacity-weighted mean from ${shownStart} to ${endDay} (UTC). Percentage-point change compared to the previous ${n} days.`,
                    value: cur ? {kind: 'text', text: fmtPct(cur[0], cur[1])} : {kind: 'none'},
                    ...move,
                }
            }
            case 'stock': {
                const latest = vals[vals.length - 1]
                const baseDay = shiftDay(endDay, -n)
                const base = origin <= baseDay ? closeRowAt(baseDay)?.ratio : undefined
                if (def.kpiUnit === 'percent') {
                    if (n === 1) {
                        return {
                            label: 'Yesterday',
                            tip: `Closing value on ${endDay} (UTC). Percentage-point change compared to the previous day.`,
                            value: latest[1] > 0n ? {kind: 'text', text: fmtPct(latest[0], latest[1])} : {kind: 'none'},
                            ...(base ? ppChange(latest, base) : IDLE),
                        }
                    }
                    const move = base ? ppChange(latest, base) : IDLE
                    return {
                        label: `${n}d`,
                        tip: `Change from ${baseDay} to ${endDay} (UTC).`,
                        value: base && move.change !== '—' ? {kind: 'text', text: move.change} : {kind: 'none'},
                        ...(base ? pctChange(latest, base) : IDLE),
                    }
                }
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

    if (def.annualized) {
        const latest = vals[vals.length - 1]
        const baseDay = shiftDay(endDay, -30)
        const base = origin <= baseDay ? closeRowAt(baseDay) : undefined
        const span = base ? daysBetween(base.day, endDay) : 0
        const rate = base ? annualizedInflationRate(base.ratio[0], latest[0], span) : null
        const tone: KpiTone = rate === null || rate === 0 ? 'idle' : rate > 0 ? 'pos' : 'neg'
        const note = rate === null ? undefined : `${rate > 0 ? 'Inflation' : rate < 0 ? 'Deflation' : 'Stable'} · 30d`
        const tip = base
            ? `The annualized inflation rate calculated based on ${symbol} net increase from ${base.day} to ${endDay} (UTC). If the rate is >0%, ${symbol} is in inflation. If the rate is <0%, ${symbol} is in deflation.`
            : `The annualized inflation rate calculated based on ${symbol} net increase in the past 30 days (UTC). If the rate is >0%, ${symbol} is in inflation. If the rate is <0%, ${symbol} is in deflation.`
        items.splice(1, 0, {
            label: 'Annualized Inflation Rate',
            tip,
            value: rate !== null ? {kind: 'text', text: fmtPctMove(rate, 1)} : {kind: 'none'},
            change: '—',
            tone,
            ...(note ? {note} : {}),
        })
    }

    if (def.overlay?.kpi) {
        const latestVal = def.overlay.pick(completed[completed.length - 1])
        const baseDay = shiftDay(endDay, -1)
        let prevRow: DailyRow | undefined
        if (origin <= baseDay) {
            for (let i = completed.length - 1; i >= 0; i--) {
                if (completed[i].id <= baseDay) {
                    prevRow = completed[i]
                    break
                }
            }
        }
        const move = prevRow ? pctChange([latestVal, 1n], [def.overlay.pick(prevRow), 1n]) : IDLE
        items.splice(1, 0, {
            label: def.overlay.kpi.label,
            tip: def.overlay.kpi.tip,
            value: {kind: 'text', text: fmtInt(latestVal)},
            ...move,
        })
    }

    return items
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

export function stockIndicators(
    def: ChartDef,
    days: DailyRow[],
    headDay: string | null,
    firstDay: string | null,
    decimals: number,
    symbol: string,
    ctx?: ChartContext
): StockIndicatorsData | null {
    if (!def.parts) return null
    const completed = headDay ? days.filter(d => d.id < headDay) : days
    if (completed.length === 0) return null
    const lastDay = completed[completed.length - 1]
    const endDay = lastDay.id
    const origin = firstDay && firstDay <= endDay ? firstDay : completed[0].id
    const closeAt = (day: string): DailyRow | undefined => {
        for (let i = completed.length - 1; i >= 0; i--) {
            if (completed[i].id <= day) return completed[i]
        }
        return undefined
    }
    const baseFor = (n: number): {day: string; row?: DailyRow} => {
        const day = shiftDay(endDay, -n)
        return {day, row: origin <= day ? closeAt(day) : undefined}
    }
    const b1 = baseFor(1)
    const b30 = baseFor(30)
    const b90 = baseFor(90)
    const b365 = baseFor(365)

    const isAccounts = def.partsShare === false
    const totalOf = (d: DailyRow): bigint => def.values({days: [d], decimals, symbol, ...(ctx ?? {})})[0][0]
    const moveOf = (cur: bigint, base: DailyRow | undefined, pick: (d: DailyRow) => bigint): IndicatorCell | null => {
        if (!base) return null
        const prev = pick(base)
        return {planck: String(cur - prev), ...pctChange([cur, 1n], [prev, 1n])}
    }
    const totalCur = totalOf(lastDay)
    const totalPrev1 = b1.row ? totalOf(b1.row) : null
    const rows: StockIndicatorRow[] = [
        {
            key: '__total__',
            label: def.valueLabel ?? def.title,
            dashed: def.partsKind === 'lines',
            tip: def.indicatorTip,
            isTotal: true,
            yesterday: {
                planck: String(totalCur),
                ...(totalPrev1 !== null ? pctChange([totalCur, 1n], [totalPrev1, 1n]) : IDLE),
            },
            meta: isAccounts ? (def.totalAccounts ? fmtInt(def.totalAccounts(lastDay)) : '—') : totalCur > 0n ? '100.00%' : '—',
            d30: moveOf(totalCur, b30.row, totalOf),
            d90: moveOf(totalCur, b90.row, totalOf),
            d365: moveOf(totalCur, b365.row, totalOf),
        },
        ...def.parts.map(p => {
            const pick = (d: DailyRow) => p.pick(d, ctx)
            const cur = pick(lastDay)
            const prev1 = b1.row ? pick(b1.row) : null
            return {
                key: p.key,
                label: p.label,
                color: p.color,
                tip: p.tip,
                yesterday: {
                    planck: String(cur),
                    ...(prev1 !== null ? pctChange([cur, 1n], [prev1, 1n]) : IDLE),
                },
                meta: isAccounts ? (p.pickAccounts ? fmtInt(p.pickAccounts(lastDay, ctx)) : '—') : fmtPct(cur, totalCur),
                d30: moveOf(cur, b30.row, pick),
                d90: moveOf(cur, b90.row, pick),
                d365: moveOf(cur, b365.row, pick),
            }
        }),
    ]
    return {
        firstHeader: isAccounts ? 'Lock Type' : 'Component',
        metaHeader: isAccounts ? 'Accounts' : 'Percentage',
        endDay,
        baseDays: {d30: b30.day, d90: b90.day, d365: b365.day},
        rows,
    }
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
    bondedShare?: string
    csvChange: string
    tone: KpiTone
    parts?: ChartTablePart[]
    ratioParts?: [{value: string; csvValue: string}, {value: string; csvValue: string}]
    range?: [{value: string; csvValue: string}, {value: string; csvValue: string}]
    overlay?: {value: string; csvValue: string}
}

export function chartValueHeader(def: ChartDef, symbol: string): string {
    const label = def.valueLabel ?? def.title
    switch (def.kpiUnit) {
        case 'amount': {
            const unit = def.unitSymbol ?? symbol
            return unit ? `${label} (${unit})` : label
        }
        case 'seconds':
            return `${label} (s)`
        case 'percent':
            return `${label} (%)`
        default:
            return label
    }
}

function dayReading(def: ChartDef, day: DailyRow, decimals: number, symbol: string, ctx?: ChartContext): Ratio | null {
    if (def.kpiMode === 'blockTime' && day.blocks <= 1) return null
    if (def.kpiMode === 'blockAvg' && day.blocks <= 0) return null
    const r = def.values({days: [day], decimals, symbol, ...(ctx ?? {})})[0]
    if (def.kpiMode === 'ratio' && r[1] <= 0n) return null
    return r
}

function diffReading(def: ChartDef, bucket: ChartBucket, decimals: number, sorted: DailyRow[], ctx?: ChartContext): Ratio | null {
    const pick = def.diff!
    const prev = prevStockBefore(bucket.days[0].id, sorted, pick, diffBase(def, ctx), ctx?.earliestDay)
    if (prev === null) return null
    const last = bucket.days[bucket.days.length - 1]
    return [pick(last) - prev, diffUnit(def, decimals)]
}

export function bucketReading(
    def: ChartDef,
    bucket: ChartBucket,
    decimals: number,
    symbol: string,
    granularity: ChartGranularity = DEFAULT_GRANULARITY,
    miners?: Map<string, number>,
    ctx?: ChartContext
): Ratio | null {
    if (def.diff) {
        const sorted = sortedDays([...(ctx?.history ?? []), ...bucket.days])
        return diffReading(def, bucket, decimals, sorted, ctx)
    }
    if (granularity === 'day') return dayReading(def, bucket.days[0], decimals, symbol, ctx)
    switch (def.kpiMode) {
        case 'flow': {
            const vals = def.values({days: bucket.days, decimals, symbol, ...(ctx ?? {})})
            let sum = 0n
            for (const [n] of vals) sum += n
            return [sum, vals[0][1]]
        }
        case 'stock':
            return def.values({days: [bucket.days[bucket.days.length - 1]], decimals, symbol, ...(ctx ?? {})})[0]
        case 'blockTime': {
            let num = 0n
            let den = 0n
            for (const d of bucket.days) {
                if (d.blocks <= 1) continue
                num += BigInt(Date.parse(d.tsLast) - Date.parse(d.tsFirst))
                den += BigInt((d.blocks - 1) * 1000)
            }
            return den > 0n ? [num, den] : null
        }
        case 'blockAvg': {
            const vals = def.values({days: bucket.days, decimals, symbol, ...(ctx ?? {})})
            let num = 0n
            let den = 0n
            for (let i = 0; i < bucket.days.length; i++) {
                if (bucket.days[i].blocks <= 0) continue
                num += vals[i][0]
                den += vals[i][1]
            }
            return den > 0n ? [num, den] : null
        }
        case 'dailyAvg':
            return [BigInt(miners?.get(bucket.key) ?? 0), 1n]
        case 'ratio': {
            const vals = def.values({days: bucket.days, decimals, symbol, ...(ctx ?? {})})
            let num = 0n
            let den = 0n
            for (const [n, d] of vals) {
                num += n
                den += d
            }
            return den > 0n ? [num, den] : null
        }
    }
}

export function bucketParts(def: ChartDef, bucket: ChartBucket, ctx?: ChartContext): bigint[] | undefined {
    if (!def.parts) return undefined
    if (def.kpiMode === 'stock') {
        const last = bucket.days[bucket.days.length - 1]
        return def.parts.map(p => p.pick(last, ctx))
    }
    return def.parts.map(p => bucket.days.reduce((sum, d) => sum + p.pick(d, ctx), 0n))
}

export function bucketOverlay(def: ChartDef, bucket: ChartBucket): bigint | undefined {
    if (!def.overlay) return undefined
    const pick = def.overlay.pick
    if (def.overlay.mode === 'stock') return pick(bucket.days[bucket.days.length - 1])
    return bucket.days.reduce((sum, d) => sum + pick(d), 0n)
}

export function bucketRange(def: ChartDef, bucket: ChartBucket): [low: bigint, high: bigint] | null {
    if (!def.range) return null
    let lo: bigint | null = null
    let hi: bigint | null = null
    for (const d of bucket.days) {
        if (d.blocks <= 0) continue
        const l = def.range.low(d)
        const h = def.range.high(d)
        if (lo === null || l < lo) lo = l
        if (hi === null || h > hi) hi = h
    }
    return lo !== null && hi !== null ? [lo, hi] : null
}

function formatTableValue(def: ChartDef, ratio: Ratio | null, decimals: number): {value: string; csvValue: string} {
    if (!ratio) return {value: '—', csvValue: ''}
    switch (def.kpiUnit) {
        case 'amount': {
            const n = ratio[0]
            if (def.signed) {
                const abs = n < 0n ? -n : n
                return {
                    value: `${signOf(n)}${fmtBalance(abs, decimals)}`,
                    csvValue: `${n > 0n ? '+' : n < 0n ? '-' : ''}${fmtDecimal(abs, decimals)}`,
                }
            }
            return {value: fmtBalance(n, decimals), csvValue: fmtDecimal(n, decimals)}
        }
        case 'seconds': {
            if (ratio[1] <= 0n) return {value: '—', csvValue: ''}
            const s = truncFixed((ratio[0] * 100n) / ratio[1], 2, 2)
            return {value: s, csvValue: s}
        }
        case 'percent': {
            const p = fmtPct(ratio[0], ratio[1])
            return {value: p, csvValue: p === '—' ? '' : p}
        }
        default: {
            if (ratio[1] <= 0n) return {value: '—', csvValue: ''}
            const v = ratio[0] / ratio[1]
            return {value: fmtInt(v), csvValue: String(v)}
        }
    }
}

export function chartTableRows(
    def: ChartDef,
    rows: DailyRow[],
    history: DailyRow[],
    decimals: number,
    symbol: string,
    granularity: ChartGranularity = DEFAULT_GRANULARITY,
    miners?: Map<string, number>,
    ctx?: ChartContext
): ChartTableRow[] {
    const allBuckets = bucketDays([...history, ...rows], granularity)
    const indexOf = new Map(allBuckets.map((b, i) => [b.key, i]))
    const rowBuckets = granularity === 'day' ? rows.map(d => makeBucket(d.id, [d], 'day')) : bucketDays(rows, granularity).reverse()
    const sortedHist = def.diff ? sortedDays([...(ctx?.history ?? []), ...history, ...rows]) : undefined
    const read = (bucket: ChartBucket) =>
        def.diff
            ? diffReading(def, bucket, decimals, sortedHist!, ctx)
            : bucketReading(def, bucket, decimals, symbol, granularity, miners, ctx)

    const isAmountParts = def.kpiUnit === 'amount'
    const isPercentParts = def.kpiUnit === 'percent'
    const unit = chartUnit(def, decimals, symbol)
    const showPartShares = def.partsShare !== false
    return rowBuckets.map(bucket => {
        const cur = read(bucket)
        const {value, csvValue} = formatTableValue(def, cur, unit.decimals)
        const idx = indexOf.get(bucket.key)!
        const prevBucket = idx > 0 ? allBuckets[idx - 1] : undefined
        const adjacent = prevBucket !== undefined && (def.kpiMode === 'stock' || prevBucket.key === prevBucketKey(bucket.key, granularity))
        const prev = adjacent ? read(prevBucket) : null
        const move = cur && prev ? (def.kpiUnit === 'percent' ? ppChange(cur, prev) : pctChange(cur, prev)) : IDLE
        const rawParts = bucketParts(def, bucket, ctx)
        const parts = def.parts?.map((p, i) => {
            const partVal = rawParts![i]
            const share = showPartShares && cur ? fmtPct(partVal, cur[0]) : '—'
            const pctPart = cur ? fmtPct(partVal, cur[1]) : '—'
            return {
                key: p.key,
                value: isPercentParts ? pctPart : isAmountParts ? fmtBalance(partVal, unit.decimals) : fmtInt(partVal),
                csvValue: isPercentParts ? (pctPart === '—' ? '' : pctPart) : isAmountParts ? fmtDecimal(partVal, unit.decimals) : String(partVal),
                share,
                csvShare: share === '—' ? '' : share,
            }
        })
        const ratioParts: [{value: string; csvValue: string}, {value: string; csvValue: string}] | undefined =
            def.ratioLabels && cur
                ? [
                      {value: fmtBalance(cur[0], decimals), csvValue: fmtDecimal(cur[0], decimals)},
                      {value: fmtBalance(cur[1], decimals), csvValue: fmtDecimal(cur[1], decimals)},
                  ]
                : undefined
        const rawRange = bucketRange(def, bucket)
        const range: [{value: string; csvValue: string}, {value: string; csvValue: string}] | undefined = def.range
            ? rawRange
                ? [
                      {value: fmtInt(rawRange[0]), csvValue: String(rawRange[0])},
                      {value: fmtInt(rawRange[1]), csvValue: String(rawRange[1])},
                  ]
                : [
                      {value: '—', csvValue: ''},
                      {value: '—', csvValue: ''},
                  ]
            : undefined
        const rawOverlay = bucketOverlay(def, bucket)
        const overlay =
            rawOverlay !== undefined
                ? def.overlay?.kind === 'count'
                    ? {value: fmtInt(rawOverlay), csvValue: String(rawOverlay)}
                    : {value: fmtBalance(rawOverlay, decimals), csvValue: fmtDecimal(rawOverlay, decimals)}
                : undefined
        return {
            date: bucket.tableDate,
            value,
            csvValue,
            change: move.change,
            ...(def.slug === 'validator-bonds' && cur ? {bondedShare: fmtPct(cur[0], bucket.days.at(-1)!.issuanceTotal)} : {}),
            csvChange: move.change === '—' ? '' : move.change.replace('−', '-'),
            tone: move.tone,
            ...(parts ? {parts} : {}),
            ...(ratioParts ? {ratioParts} : {}),
            ...(range ? {range} : {}),
            ...(overlay ? {overlay} : {}),
        }
    })
}

const csvCell = (s: string) => (/[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s)

export function chartCsv(
    def: ChartDef,
    rows: DailyRow[],
    prior: DailyRow[],
    decimals: number,
    symbol: string,
    granularity: ChartGranularity = DEFAULT_GRANULARITY,
    miners?: Map<string, number>,
    ctx?: ChartContext
): string {
    const showPartShares = def.partsShare !== false
    const partHeaders =
        def.parts?.flatMap(p =>
            def.kpiUnit === 'amount'
                ? showPartShares
                    ? [`${p.label} (${symbol})`, `${p.label} (%)`]
                    : [`${p.label} (${symbol})`]
                : def.kpiUnit === 'percent'
                  ? [`${p.label} (%)`]
                  : showPartShares
                    ? [p.label, `${p.label} (%)`]
                    : [p.label]
        ) ?? []
    const ratioHeaders = def.ratioLabels ? [`${def.ratioLabels[0]} (${symbol})`, `${def.ratioLabels[1]} (${symbol})`] : []
    const rangeHeaders = def.range ? ['Low', 'High'] : []
    const overlayHeaders = def.overlay ? [def.overlay.kind === 'count' ? def.overlay.label : `${def.overlay.label} (${symbol})`] : []
    const header = ['Date (UTC)', chartValueHeader(def, symbol), ...partHeaders, ...ratioHeaders, ...rangeHeaders, ...overlayHeaders, def.slug === 'validator-bonds' ? 'Bonded share' : 'Change'].map(csvCell).join(',')
    const lines = chartTableRows(def, rows, [...rows, ...prior], decimals, symbol, granularity, miners, ctx).map(r => {
        const partCells = r.parts?.flatMap(p => (showPartShares ? [p.csvValue, p.csvShare] : [p.csvValue])) ?? []
        const ratioCells = r.ratioParts ? [r.ratioParts[0].csvValue, r.ratioParts[1].csvValue] : []
        const rangeCells = r.range ? [r.range[0].csvValue, r.range[1].csvValue] : []
        const overlayCells = r.overlay ? [r.overlay.csvValue] : []
        return [r.date, r.csvValue, ...partCells, ...ratioCells, ...rangeCells, ...overlayCells, r.bondedShare ?? r.csvChange].map(csvCell).join(',')
    })
    return [header, ...lines].join('\r\n') + '\r\n'
}
