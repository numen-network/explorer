import {TypeKind} from '@subsquid/scale-codec'
import {Runtime} from '@subsquid/substrate-runtime'
import {isH160} from '@/lib/evm'
import {runtimeSpecVersions, runtimeVersions, type RuntimeVersionRow} from '@/lib/gql'

const runtimes = new Map<number, Runtime>()
let synced = false
let inflight: Promise<void> | null = null

export function addRuntimes(rows: RuntimeVersionRow[]): void {
    for (const row of rows) runtimes.set(row.specVersion, new Runtime(row, row.metadata))
}

// the sync readers below only see what this has loaded, every page awaits it first.
// once synced, skip the network unless a newer runtime spec version arrives
export async function loadRuntimes(headSpec?: number): Promise<void> {
    if (synced && (headSpec == null || runtimes.has(headSpec))) return
    if (inflight != null) return inflight
    inflight = (async () => {
        const missing = (await runtimeSpecVersions()).filter(spec => !runtimes.has(spec))
        if (missing.length > 0) addRuntimes(await runtimeVersions(missing))
        if (runtimes.size > 0) synced = true
    })().finally(() => {
        inflight = null
    })
    return inflight
}

export function runtimeAt(specVersion: number | null): Runtime | undefined {
    return specVersion == null ? undefined : runtimes.get(specVersion)
}

export function loadedSpecVersions(): number[] {
    return [...runtimes.keys()].sort((a, b) => b - a)
}

export function knownRuntime(specVersion: number): Runtime {
    const rt = runtimeAt(specVersion)
    if (!rt) throw new Error(`no metadata for spec ${specVersion}`)
    return rt
}

function constantAt(specVersion: number, name: `${string}.${string}`): unknown {
    return knownRuntime(specVersion).getConstant(name)
}

// revive keeps the H160 to account mapping in OriginalAccount, a Frontier runtime has no such map
export const runsRevive = (specVersion: number) => knownRuntime(specVersion).hasStorageItem('Revive.OriginalAccount')

// the events a pallet declares, in the order its metadata lists them
export function palletEvents(specVersion: number, pallet: string): string[] {
    const {types, event} = knownRuntime(specVersion).description
    const all = types[event]
    const own = all.kind === TypeKind.Variant ? all.variants.find(v => v.name === pallet) : undefined
    const list = own && types[own.fields[0].type]
    if (list?.kind !== TypeKind.Variant) throw new Error(`spec ${specVersion} declares no ${pallet} events`)
    return list.variants.map(v => v.name)
}

// a block count constant such as Referenda.UndecidingTimeout, as the runtime at that version declares it
export function blocksConstant(specVersion: number, name: `${string}.${string}`): number {
    const value = constantAt(specVersion, name)
    if (typeof value !== 'number') throw new Error(`${name} of spec ${specVersion} is not a block count`)
    return value
}

// the seconds a block takes as the runtime at that version targets them
export function blockTimeAt(specVersion: number): number {
    return Number(constantAt(specVersion, 'Difficulty.TargetBlockTime'))
}

// an amount constant such as BlockReward.InitialReward, in planck
export function balanceConstant(specVersion: number, name: `${string}.${string}`): bigint {
    const value = constantAt(specVersion, name)
    if (typeof value !== 'bigint') throw new Error(`${name} of spec ${specVersion} is not an amount`)
    return value
}

export function blockMaxRefTime(specVersion: number): bigint {
    const weights = constantAt(specVersion, 'System.BlockWeights') as {maxBlock?: {refTime?: bigint}} | undefined
    if (typeof weights?.maxBlock?.refTime !== 'bigint') throw new Error(`System.BlockWeights of spec ${specVersion} has no maxBlock.refTime`)
    return weights.maxBlock.refTime
}

export function blockMaxLength(specVersion: number): number {
    const length = constantAt(specVersion, 'System.BlockLength') as {max?: {normal?: number; operational?: number; mandatory?: number}} | undefined
    const max = length?.max
    if (!max || typeof max.normal !== 'number' || typeof max.operational !== 'number' || typeof max.mandatory !== 'number') {
        throw new Error(`System.BlockLength of spec ${specVersion} has no max`)
    }
    return Math.max(max.normal, max.operational, max.mandatory)
}

// every pallet any loaded runtime version lets a call target, in alphabetical order
export function callPallets(): string[] {
    const out = new Set<string>()
    for (const rt of runtimes.values()) {
        const all = rt.description.types[rt.description.call]
        if (all.kind === TypeKind.Variant) for (const v of all.variants) out.add(v.name)
    }
    return [...out].sort()
}

// H160 constants exposed by Precompiles in the newest loaded runtime, excluding BalancesErc20
export function runtimePrecompiles(): Record<string, string> {
    if (runtimes.size === 0) return {}
    const rt = runtimes.get(Math.max(...runtimes.keys()))
    const pallet = rt?.description.constants.Precompiles
    if (!rt || !pallet) return {}
    const out: Record<string, string> = {}
    for (const name of Object.keys(pallet)) {
        if (name === 'BalancesErc20') continue
        const value = rt.getConstant(`Precompiles.${name}`)
        if (typeof value === 'string' && isH160(value)) out[value.toLowerCase()] = name
    }
    return out
}
