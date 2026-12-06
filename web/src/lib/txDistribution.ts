import {ACCENT, GRAY, GREEN, SUPPORT} from '@/lib/chartColors'
import {fmtPct} from '@/lib/format'

export interface TxDistributionInput {
    total: number
    calls: number
    transfers: number
    creates: number
}

export interface TxDistributionSlice {
    key: 'calls' | 'transfers' | 'creates' | 'others'
    label: string
    count: number
    share: string
    color: string
}

export interface TxDistribution {
    total: number
    items: TxDistributionSlice[]
}

export function buildTxDistribution(input: TxDistributionInput | null, symbol: string): TxDistribution {
    if (input == null || input.total <= 0) return {total: 0, items: []}
    const whole = BigInt(input.total)
    const others = Math.max(0, input.total - input.calls - input.transfers - input.creates)
    const primary: TxDistributionSlice[] = [
        {key: 'calls' as const, label: 'Contract Calls', count: input.calls, share: fmtPct(BigInt(input.calls), whole), color: ACCENT},
        {key: 'transfers' as const, label: `${symbol} Transfers`, count: input.transfers, share: fmtPct(BigInt(input.transfers), whole), color: GREEN},
        {key: 'creates' as const, label: 'Create Contract', count: input.creates, share: fmtPct(BigInt(input.creates), whole), color: SUPPORT},
    ]
        .filter(item => item.count > 0)
        .sort((a, b) => b.count - a.count)

    if (others > 0) {
        primary.push({key: 'others', label: 'Others', count: others, share: fmtPct(BigInt(others), whole), color: GRAY})
    }

    return {total: input.total, items: primary}
}
