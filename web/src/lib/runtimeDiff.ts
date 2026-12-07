import {TypeKind} from '@subsquid/scale-codec'
import type {Runtime} from '@subsquid/substrate-runtime'
import {constantDisplayText, decodeConstantValue, firstDocSentence} from '@/lib/runtimeConstants'

export type Change = 'Added' | 'Removed' | 'Changed'

export interface ConstantRow {
    name: string
    doc: string
    previous: string | null
    next: string | null
}

export interface PalletRow {
    name: string
    change: Change
    calls: number
}

export interface CallRow {
    name: string
    doc: string
    change: Change
    args: string[]
}

export interface RuntimeDiff {
    constants: ConstantRow[]
    pallets: PalletRow[]
    calls: CallRow[]
}

interface CallShape {
    doc: string
    args: string[]
}

// the wasm's version sits in the Spec table, this constant only repeats it
const SPEC_CONSTANT = 'System.Version'

function palletCalls(rt: Runtime): Map<string, Map<string, CallShape>> {
    const {types, call} = rt.description
    const pallets = types[call]
    if (pallets.kind !== TypeKind.Variant) throw new Error(`spec ${rt.specVersion} has no call enum`)
    return new Map(
        pallets.variants.map(pallet => {
            const list = types[pallet.fields[0].type]
            if (list.kind !== TypeKind.Variant) throw new Error(`${pallet.name} calls of spec ${rt.specVersion} are not an enum`)
            return [pallet.name, new Map(list.variants.map(v => [v.name, {doc: firstDocSentence(v.docs), args: v.fields.map(f => f.name ?? '')}]))]
        })
    )
}

// a pallet with neither calls nor constants still sits in this list
function palletNames(rt: Runtime): string[] {
    if (rt.metadata.__kind !== 'V14') throw new Error(`spec ${rt.specVersion} has metadata ${rt.metadata.__kind}`)
    return rt.metadata.value.pallets.map(p => p.name)
}

function constantRows(previous: Runtime, next: Runtime, decimals: number, symbol: string): ConstantRow[] {
    const read = (rt: Runtime) =>
        new Map(
            Object.entries(rt.description.constants).flatMap(([pallet, items]) =>
                Object.entries(items).map(([item, c]) => {
                    const name = `${pallet}.${item}` as const
                    const decoded = decodeConstantValue(rt, pallet, item, c.type, decimals, symbol)
                    const text = constantDisplayText(decoded)
                    const val: unknown = rt.getConstant(name)
                    const raw = JSON.stringify(val, (_, v) => (typeof v === 'bigint' ? `${v}n` : v))
                    const json = JSON.stringify(val, (_, v) => (typeof v === 'bigint' ? String(v) : typeof v === 'string' ? v.replace(/\0+$/, '') : v))
                    return [name, {text, raw, json, doc: firstDocSentence(c.docs)}] as const
                })
            )
        )
    const [before, after] = [read(previous), read(next)]
    return [...new Set([...before.keys(), ...after.keys()])]
        .filter(name => name !== SPEC_CONSTANT && before.get(name)?.raw !== after.get(name)?.raw)
        .map(name => {
            const prev = before.get(name)
            const cur = after.get(name)
            const sameSummary = prev != null && cur != null && prev.text === cur.text
            return {
                name,
                doc: (cur ?? prev)!.doc,
                previous: prev ? (sameSummary ? prev.json : prev.text) : null,
                next: cur ? (sameSummary ? cur.json : cur.text) : null,
            }
        })
}

function callRows(before: Map<string, Map<string, CallShape>>, after: Map<string, Map<string, CallShape>>): CallRow[] {
    return [...new Set([...before.keys(), ...after.keys()])].flatMap(pallet => {
        const [was, is] = [before.get(pallet) ?? new Map<string, CallShape>(), after.get(pallet) ?? new Map<string, CallShape>()]
        return [...new Set([...was.keys(), ...is.keys()])].flatMap((method): CallRow[] => {
            const [old, now] = [was.get(method), is.get(method)]
            const row = (now ?? old)!
            const change: Change | null = !old ? 'Added' : !now ? 'Removed' : old.args.join() !== now.args.join() ? 'Changed' : null
            return change ? [{name: `${pallet}.${method}`, doc: row.doc, change, args: row.args}] : []
        })
    })
}

export function runtimeDiff(previous: Runtime, next: Runtime, decimals: number, symbol: string): RuntimeDiff {
    const [before, after] = [palletCalls(previous), palletCalls(next)]
    const [was, is] = [palletNames(previous), palletNames(next)]
    const pallets = [
        ...is.filter(name => !was.includes(name)).map((name): PalletRow => ({name, change: 'Added', calls: after.get(name)?.size ?? 0})),
        ...was.filter(name => !is.includes(name)).map((name): PalletRow => ({name, change: 'Removed', calls: before.get(name)?.size ?? 0})),
    ]
    return {constants: constantRows(previous, next, decimals, symbol), pallets, calls: callRows(before, after)}
}
