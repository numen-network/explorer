import {balanceConstant, blocksConstant, fundsValidatorPot, runtimeActivations} from '@/lib/runtime'

interface RewardStep {
    height: number
    reward: bigint
}

export interface Halving {
    initial: bigint
    interval: number
    reward: bigint
    next: (RewardStep & {blocksLeft: number}) | null
    cap: bigint
    remaining: bigint
    steps: RewardStep[]
    split: {miner: bigint; pot: bigint; full: bigint; burnUntil: number} | null
}

/** The validator share absorbs integer remainders once full issuance starts. */
export function rewardSplit(gross: bigint, height: number, burnUntil: number) {
    const miner = gross / 2n
    const pot = height < burnUntil ? gross / 4n : gross - miner
    return {miner, pot}
}

function schedule(specVersion: number, burnUntil: number | null) {
    const steps: RewardStep[] = []
    const versions = runtimeActivations(specVersion)
    if (versions.length === 0) throw new Error('Missing indexed runtime at spec ' + specVersion)
    for (const [i, version] of versions.entries()) {
        const spec = version.specVersion
        const initial = balanceConstant(spec, 'BlockReward.InitialReward')
        const interval = blocksConstant(spec, 'BlockReward.HalvingInterval')
        if (interval <= 0) throw new Error('Invalid halving interval at spec ' + spec)
        const until = fundsValidatorPot(spec) ? burnUntil : null
        const end = versions[i + 1]?.firstBlock ?? Infinity
        let height = version.firstBlock
        while (height < end) {
            const era = Math.floor(height / interval)
            const gross = initial >> BigInt(era)
            const split = until == null ? null : rewardSplit(gross, height, until)
            const reward = split ? split.miner + split.pot : gross
            if (reward !== steps.at(-1)?.reward) steps.push({height, reward})
            if (gross === 0n) break
            const halving = (era + 1) * interval
            height = until != null && height < until ? Math.min(until, halving) : halving
        }
    }
    return steps
}

function emissionAfter(steps: RewardStep[], height: number) {
    return steps.slice(1).reduce((amount, next, i) => {
        const count = Math.max(0, next.height - Math.max(steps[i].height, height + 1))
        return amount + BigInt(count) * steps[i].reward
    }, 0n)
}

/** Gross reward before the burn, using the runtime that executed the block. */
export function rewardEraAt(height: number, specVersion: number) {
    const initial = balanceConstant(specVersion, 'BlockReward.InitialReward')
    const interval = blocksConstant(specVersion, 'BlockReward.HalvingInterval')
    const era = Math.floor(height / interval)
    return {initial, interval, gross: initial >> BigInt(era), next: (era + 1) * interval}
}

/** Block reward at the given height, with the indexed activation heights for historical rates. */
export function halvingAt(height: number, specVersion: number, burnUntil: number | null = null): Halving {
    const steps = schedule(specVersion, burnUntil)
    const {initial, interval, gross, next} = rewardEraAt(height, specVersion)
    const funded = fundsValidatorPot(specVersion)
    if (funded && burnUntil == null) throw new Error('Missing burn boundary at block ' + height)
    const split = funded && burnUntil != null ? {...rewardSplit(gross, height, burnUntil), full: gross, burnUntil} : null
    const reward = split ? split.miner + split.pot : gross
    const nextReward = steps.findLast(step => step.height <= next)!.reward
    return {
        initial,
        interval,
        reward,
        next: gross > 0n ? {height: next, blocksLeft: next - height, reward: nextReward} : null,
        cap: emissionAfter(steps, 0),
        remaining: emissionAfter(steps, height),
        steps,
        split,
    }
}
