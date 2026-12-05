import {
    builtinEvent,
    builtinEvents,
    builtinFunction,
    decodeCallWithAbi,
    decodeCallWithFourByte,
    decodeCallWithFunction,
    decodeLogWithAbi,
    decodeLogWithEvents,
    decodeLogWithFourByte,
    eventNameFromSignature,
    extractAbiEvents,
    findFunctionInAbi,
    formatEventSignature,
    formatFunctionSignature,
    rawLog,
    type RawEvmLog,
} from './evmAbi'
import type {AbiSource, DecodedCall, DecodedEventLog, EvmTxMethod} from './evmCallData'
import {lookupFourByte} from './fourbyte'
import {sourcifyAbi} from './sourcify'

const MAX_TX_SOURCIFY_CONTRACTS = 8
const MAX_LIST_SOURCIFY_CONTRACTS = 5

async function fetchAbis(chainId: number, addresses: string[], cap: number): Promise<Map<string, unknown[]>> {
    const unique = [...new Set(addresses.map(a => a.toLowerCase()))].slice(0, cap)
    const pairs = await Promise.all(unique.map(async addr => [addr, await sourcifyAbi(chainId, addr)] as const))
    const map = new Map<string, unknown[]>()
    for (const [addr, abi] of pairs) if (abi) map.set(addr, abi)
    return map
}

export async function decodeEvmTx(
    chainId: number,
    tx: {to: string | null; input: string; inputSelector: string | null},
    logs: RawEvmLog[]
): Promise<{call: DecodedCall | null; logs: DecodedEventLog[]}> {
    const isCall = tx.to != null && tx.inputSelector != null
    const targets: string[] = []
    if (isCall) targets.push(tx.to!)
    for (const log of logs) if (log.topics.length > 0) targets.push(log.address)

    const abis = await fetchAbis(chainId, targets, MAX_TX_SOURCIFY_CONTRACTS)

    let call: DecodedCall | null = null
    let needCallSelector: string | null = null
    if (isCall) {
        const toAbi = abis.get(tx.to!.toLowerCase())
        call = toAbi ? decodeCallWithAbi(toAbi, tx.input, 'sourcify') : null
        if (!call) {
            const built = builtinFunction(tx.inputSelector!)
            call = built ? decodeCallWithFunction(built, tx.input, 'builtin') : null
        }
        if (!call) needCallSelector = tx.inputSelector!.toLowerCase()
    }

    const decodedLogs: (DecodedEventLog | null)[] = []
    const needEventTopics = new Set<string>()
    for (const log of logs) {
        if (log.topics.length === 0) {
            decodedLogs.push(rawLog(log))
            continue
        }
        const addrAbi = abis.get(log.address.toLowerCase())
        let decoded = addrAbi ? decodeLogWithAbi(addrAbi, log, 'sourcify') : null
        if (!decoded) {
            decoded = decodeLogWithEvents(builtinEvents(log.topics[0]), log, 'builtin')
        }
        decodedLogs.push(decoded)
        if (!decoded) needEventTopics.add(log.topics[0].toLowerCase())
    }

    if (needCallSelector || needEventTopics.size > 0) {
        const fb = await lookupFourByte({
            functions: needCallSelector ? [needCallSelector] : [],
            events: [...needEventTopics],
        })
        if (needCallSelector) {
            call = decodeCallWithFourByte(fb.functions[needCallSelector] ?? [], tx.input)
        }
        for (let i = 0; i < logs.length; i++) {
            if (decodedLogs[i]) continue
            const topic0 = logs[i].topics[0].toLowerCase()
            decodedLogs[i] = decodeLogWithFourByte(fb.events[topic0] ?? [], logs[i]) ?? rawLog(logs[i])
        }
    }

    return {call, logs: decodedLogs.map((d, i) => d ?? rawLog(logs[i]))}
}

export async function decodeEvmTxMethods(
    chainId: number,
    pageAddress: string,
    isContract: boolean,
    txs: {id: string; to: string | null; input: string; inputSelector: string | null}[]
): Promise<Record<string, EvmTxMethod>> {
    const out: Record<string, EvmTxMethod> = {}
    const unresolved: {id: string; to: string; input: string; selector: string}[] = []
    const selfAddr = pageAddress.toLowerCase()

    // fetch the contract's own verified ABI once when viewing a contract address
    const needSelf = isContract && txs.some(tx => tx.to?.toLowerCase() === selfAddr && tx.inputSelector != null)
    const selfAbi = needSelf ? await sourcifyAbi(chainId, selfAddr) : null

    for (const tx of txs) {
        if (tx.to == null) {
            out[tx.id] = {kind: 'create', label: 'Create Contract', signature: null, selector: null, source: null}
            continue
        }
        if (tx.input === '0x') {
            out[tx.id] = {kind: 'transfer', label: 'Transfer', signature: null, selector: null, source: null}
            continue
        }
        if (tx.inputSelector == null) {
            out[tx.id] = {kind: 'none', label: '—', signature: null, selector: null, source: null}
            continue
        }
        const selector = tx.inputSelector.toLowerCase()
        if (selfAbi && tx.to.toLowerCase() === selfAddr) {
            const fn = findFunctionInAbi(selfAbi, selector)
            if (fn) {
                out[tx.id] = {kind: 'call', label: fn.name, signature: formatFunctionSignature(fn), selector, source: 'sourcify'}
                continue
            }
        }
        const built = builtinFunction(selector)
        if (built) {
            out[tx.id] = {kind: 'call', label: built.name, signature: formatFunctionSignature(built), selector, source: 'builtin'}
            continue
        }
        unresolved.push({id: tx.id, to: tx.to.toLowerCase(), input: tx.input, selector})
    }

    if (unresolved.length === 0) return out

    const otherTargets = unresolved.map(u => u.to).filter(a => a !== selfAddr)
    const otherAbis = otherTargets.length > 0 ? await fetchAbis(chainId, otherTargets, MAX_LIST_SOURCIFY_CONTRACTS) : new Map<string, unknown[]>()

    const needFourByte: typeof unresolved = []
    for (const u of unresolved) {
        const abi = otherAbis.get(u.to)
        const fn = abi ? findFunctionInAbi(abi, u.selector) : null
        if (fn) {
            out[u.id] = {kind: 'call', label: fn.name, signature: formatFunctionSignature(fn), selector: u.selector, source: 'sourcify'}
        } else {
            needFourByte.push(u)
        }
    }

    if (needFourByte.length > 0) {
        const fb = await lookupFourByte({functions: needFourByte.map(u => u.selector)})
        for (const u of needFourByte) {
            const decoded = decodeCallWithFourByte(fb.functions[u.selector] ?? [], u.input)
            if (decoded) {
                out[u.id] = {kind: 'call', label: decoded.name, signature: decoded.signature, selector: u.selector, source: '4byte'}
            } else {
                out[u.id] = {kind: 'unknown', label: u.selector, signature: null, selector: u.selector, source: null}
            }
        }
    }

    return out
}

export interface ResolvedContractMethod {
    selector: string
    name: string | null
    signature: string | null
    source: AbiSource | null
}

// resolves display labels for a contract's 4-byte selectors using its verified
// ABI, built-in functions, and one batched 4byte lookup for the rest
export async function resolveContractMethods(
    selfAbi: readonly unknown[] | null,
    selectors: readonly string[]
): Promise<Map<string, ResolvedContractMethod>> {
    const out = new Map<string, ResolvedContractMethod>()
    const unresolved: string[] = []

    for (const raw of selectors) {
        const selector = raw.toLowerCase()
        if (out.has(selector)) continue
        const fromAbi = selfAbi ? findFunctionInAbi(selfAbi, selector) : null
        if (fromAbi) {
            out.set(selector, {selector, name: fromAbi.name, signature: formatFunctionSignature(fromAbi), source: 'sourcify'})
            continue
        }
        const built = builtinFunction(selector)
        if (built) {
            out.set(selector, {selector, name: built.name, signature: formatFunctionSignature(built), source: 'builtin'})
            continue
        }
        unresolved.push(selector)
    }

    if (unresolved.length > 0) {
        const fb = await lookupFourByte({functions: unresolved})
        for (const selector of unresolved) {
            const first = fb.functions[selector]?.[0] ?? null
            const name = first ? eventNameFromSignature(first) : null
            out.set(selector, {selector, name, signature: first, source: name ? '4byte' : null})
        }
    }

    return out
}

export interface ResolvedEventType {
    topic0: string
    name: string | null
    signature: string | null
    source: AbiSource | null
}

// resolves display labels for every candidate topic0 on a contract using its
// verified ABI, built-in events, and one batched 4byte lookup for the rest
export async function resolveContractEventTypes(
    selfAbi: readonly unknown[] | null,
    topic0s: readonly string[]
): Promise<{types: Map<string, ResolvedEventType>; fourByteEvents: Record<string, string[]>}> {
    const types = new Map<string, ResolvedEventType>()
    const abiByTopic = new Map(selfAbi ? extractAbiEvents(selfAbi).map(e => [e.topic0, e] as const) : [])
    const unresolved: string[] = []

    for (const raw of topic0s) {
        const topic0 = raw.toLowerCase()
        if (types.has(topic0)) continue
        const fromAbi = abiByTopic.get(topic0)
        if (fromAbi) {
            types.set(topic0, {topic0, name: fromAbi.name, signature: fromAbi.signature, source: 'sourcify'})
            continue
        }
        const built = builtinEvent(topic0)
        if (built) {
            types.set(topic0, {topic0, name: built.name, signature: formatEventSignature(built), source: 'builtin'})
            continue
        }
        unresolved.push(topic0)
    }

    let fourByteEvents: Record<string, string[]> = {}
    if (unresolved.length > 0) {
        const fb = await lookupFourByte({events: unresolved})
        fourByteEvents = fb.events
        for (const topic0 of unresolved) {
            const sigs = fb.events[topic0] ?? []
            const first = sigs[0] ?? null
            const name = first ? eventNameFromSignature(first) : null
            types.set(topic0, {topic0, name, signature: first, source: name ? '4byte' : null})
        }
    }

    return {types, fourByteEvents}
}

export async function decodeContractLogs(
    selfAbi: readonly unknown[] | null,
    logs: RawEvmLog[],
    prefetchedFourByte: Record<string, string[]> = {}
): Promise<DecodedEventLog[]> {
    const decodedLogs: (DecodedEventLog | null)[] = []
    const needEventTopics = new Set<string>()

    for (const log of logs) {
        if (log.topics.length === 0) {
            decodedLogs.push(rawLog(log))
            continue
        }
        const topic0 = log.topics[0].toLowerCase()
        let decoded = selfAbi ? decodeLogWithAbi(selfAbi, log, 'sourcify') : null
        if (!decoded) {
            decoded = decodeLogWithEvents(builtinEvents(topic0), log, 'builtin')
        }
        if (!decoded && topic0 in prefetchedFourByte) {
            decoded = decodeLogWithFourByte(prefetchedFourByte[topic0], log) ?? rawLog(log)
        }
        decodedLogs.push(decoded)
        if (!decoded) needEventTopics.add(topic0)
    }

    if (needEventTopics.size > 0) {
        const fb = await lookupFourByte({events: [...needEventTopics]})
        for (let i = 0; i < logs.length; i++) {
            if (decodedLogs[i]) continue
            const topic0 = logs[i].topics[0].toLowerCase()
            decodedLogs[i] = decodeLogWithFourByte(fb.events[topic0] ?? [], logs[i]) ?? rawLog(logs[i])
        }
    }

    return decodedLogs.map((d, i) => d ?? rawLog(logs[i]))
}
