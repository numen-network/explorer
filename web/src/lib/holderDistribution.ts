import {ACCENT, tint} from './chartColors'
import {pctToNum} from './format'

export const HOLDER_BUCKETS = [
    {key: 'top10', label: 'Top 10', from: 0, to: 10},
    {key: '11-50', label: '11-50', from: 10, to: 50},
    {key: '51-100', label: '51-100', from: 50, to: 100},
    {key: '101-500', label: '101-500', from: 100, to: 500},
] as const

export const HOLDER_DIST_LIMIT = HOLDER_BUCKETS[HOLDER_BUCKETS.length - 1].to

// five-step --primary ramp matching VoteStats RANGE_COLOR, deepest for the top tier
export const HOLDER_SHADES = [1, 0.79, 0.58, 0.37, 0.16].map(share => tint(ACCENT, share))

export interface HolderTier {
    key: string
    label: string
    amount: bigint
    color: string
    slice: number
}

export interface HolderDistributionData {
    tiers: HolderTier[]
    supply: bigint
    untrackedSlice: number
}

export function holderDistribution(balances: readonly {balance: string}[], holderCount: number, totalSupply: string | null): HolderDistributionData | null {
    if (holderCount <= 0 || balances.length === 0 || totalSupply == null) return null
    const supply = BigInt(totalSupply)
    if (supply <= 0n) return null

    const parsed = balances.slice(0, HOLDER_DIST_LIMIT).map(b => BigInt(b.balance))
    const raw: {key: string; label: string; amount: bigint; color: string}[] = []
    let topSum = 0n

    HOLDER_BUCKETS.forEach((b, i) => {
        let sum = 0n
        for (let k = b.from; k < b.to && k < parsed.length; k++) sum += parsed[k]
        topSum += sum
        if (sum > 0n) raw.push({key: b.key, label: b.label, amount: sum, color: HOLDER_SHADES[i]})
    })

    if (holderCount > HOLDER_DIST_LIMIT && supply > topSum) {
        raw.push({key: 'others', label: 'Others', amount: supply - topSum, color: HOLDER_SHADES[4]})
    }

    if (raw.length === 0) return null

    const ringDenom = topSum > supply ? topSum : supply
    const tiers: HolderTier[] = raw.map(r => ({...r, slice: pctToNum(r.amount, ringDenom)}))
    const untracked = holderCount <= HOLDER_DIST_LIMIT && supply > topSum ? supply - topSum : 0n
    const untrackedSlice = untracked > 0n ? pctToNum(untracked, ringDenom) : 0

    return {tiers, supply, untrackedSlice}
}
