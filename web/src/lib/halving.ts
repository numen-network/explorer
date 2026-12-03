import {balanceConstant, blocksConstant} from '@/lib/runtime'

export interface Halving {
    initial: bigint
    interval: number
    reward: bigint
    // null once the reward has halved down to nothing
    next: {height: number; blocksLeft: number; reward: bigint} | null
    cap: bigint
}

// matches pallet_reward, where genesis (block 0) mints nothing, so era 0 pays
// interval - 1 blocks and each later era pays interval blocks until integer
// halving truncates the reward to zero
export function emissionCap(initial: bigint, interval: number): bigint {
    if (interval <= 0 || initial <= 0n) return 0n
    let total = 0n
    let reward = initial
    let blocks = BigInt(interval - 1)
    const span = BigInt(interval)
    while (reward > 0n) {
        total += reward * blocks
        reward >>= 1n
        blocks = span
    }
    return total
}

// the reward pallet halves InitialReward once per elapsed HalvingInterval, truncating each time
export function halvingAt(height: number, specVersion: number): Halving {
    const initial = balanceConstant(specVersion, 'BlockReward.InitialReward')
    const interval = blocksConstant(specVersion, 'BlockReward.HalvingInterval')
    const halvings = Math.floor(height / interval)
    const reward = initial >> BigInt(halvings)
    const next = (halvings + 1) * interval
    return {
        initial,
        interval,
        reward,
        next: reward > 0n ? {height: next, blocksLeft: next - height, reward: reward >> 1n} : null,
        cap: emissionCap(initial, interval),
    }
}
