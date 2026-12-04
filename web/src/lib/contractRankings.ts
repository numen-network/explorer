import {RANK_SHADES, type RankWindow} from './rankings'

export const CONTRACT_RANK_TABS = ['calls', 'callers', 'fees', 'gas'] as const
export type ContractRankTab = (typeof CONTRACT_RANK_TABS)[number]

export const CONTRACT_TABS = ['contracts', ...CONTRACT_RANK_TABS] as const
export type ContractTab = (typeof CONTRACT_TABS)[number]

export const contractTabOf = (v: unknown): ContractTab => (CONTRACT_TABS.includes(v as ContractTab) ? (v as ContractTab) : 'contracts')

// default tab and window stay out of the url so links stay short
export function contractsHref(tab: ContractTab, opts: {w?: RankWindow} = {}): string {
    const qs = new URLSearchParams({
        ...(tab !== 'contracts' && {tab}),
        ...(opts.w && opts.w !== '1d' && {w: opts.w}),
    }).toString()
    return qs ? `/contracts?${qs}` : '/contracts'
}

export interface ContractDayInput {
    contract: string
    calls: number
    failedCalls: number
    callers: number
    gasUsed: string
    fees: string
}

export interface ContractCallerDayInput {
    contract: string
    caller: string
}

export interface ContractRankRow {
    id: string
    calls: number
    failedCalls: number
    callers: number
    fees: string
    gasUsed: string
}

export interface ContractWindowResult {
    rows: ContractRankRow[]
    totalCalls: number
    totalCallers: number
    totalFees: string
    totalGasUsed: string
}

const cmpBigDesc = (a: bigint, b: bigint) => (a > b ? -1 : a < b ? 1 : 0)

export function rankContractWindow(days: ContractDayInput[], callerDays: ContractCallerDayInput[], tab: ContractRankTab): ContractWindowResult {
    const byContract = new Map<string, {calls: number; failedCalls: number; fees: bigint; gasUsed: bigint}>()
    let totalCalls = 0
    let totalFees = 0n
    let totalGasUsed = 0n

    for (const d of days) {
        const fee = BigInt(d.fees)
        const gas = BigInt(d.gasUsed)
        const cur = byContract.get(d.contract) ?? {calls: 0, failedCalls: 0, fees: 0n, gasUsed: 0n}
        cur.calls += d.calls
        cur.failedCalls += d.failedCalls
        cur.fees += fee
        cur.gasUsed += gas
        byContract.set(d.contract, cur)
        totalCalls += d.calls
        totalFees += fee
        totalGasUsed += gas
    }

    const callersByContract = new Map<string, Set<string>>()
    const networkCallers = new Set<string>()
    for (const cd of callerDays) {
        let set = callersByContract.get(cd.contract)
        if (!set) {
            set = new Set()
            callersByContract.set(cd.contract, set)
        }
        set.add(cd.caller)
        networkCallers.add(cd.caller)
    }

    const active = [...byContract.entries()]
        .map(([id, v]) => ({
            id,
            calls: v.calls,
            failedCalls: v.failedCalls,
            callers: callersByContract.get(id)?.size ?? 0,
            fees: v.fees,
            gasUsed: v.gasUsed,
        }))
        .filter(r => {
            switch (tab) {
                case 'calls':
                    return r.calls > 0
                case 'callers':
                    return r.callers > 0
                case 'fees':
                    return r.fees > 0n
                case 'gas':
                    return r.gasUsed > 0n
            }
        })
        .sort((a, b) => {
            let primary: number
            switch (tab) {
                case 'calls':
                    primary = b.calls - a.calls || b.callers - a.callers
                    break
                case 'callers':
                    primary = b.callers - a.callers || b.calls - a.calls
                    break
                case 'fees':
                    primary = cmpBigDesc(a.fees, b.fees) || b.calls - a.calls
                    break
                case 'gas':
                    primary = cmpBigDesc(a.gasUsed, b.gasUsed) || b.calls - a.calls
                    break
            }
            return primary || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
        })
        .map(r => ({
            id: r.id,
            calls: r.calls,
            failedCalls: r.failedCalls,
            callers: r.callers,
            fees: String(r.fees),
            gasUsed: String(r.gasUsed),
        }))

    return {
        rows: active,
        totalCalls,
        totalCallers: networkCallers.size,
        totalFees: String(totalFees),
        totalGasUsed: String(totalGasUsed),
    }
}

export const contractBarColor = (index: number): string => RANK_SHADES[index % RANK_SHADES.length]
