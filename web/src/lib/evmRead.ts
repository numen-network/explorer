import {
    decodeErrorResult,
    decodeFunctionResult,
    encodeFunctionData,
    isAddress,
    toFunctionSelector,
    type Abi,
    type AbiFunction,
    type AbiParameter,
    type Hex,
} from 'viem'
import {formatParamType, toDecodedValue} from './evmAbi'
import type {DecodedValue} from './evmCallData'

export type ReadAbiError = Extract<Abi[number], {type: 'error'}>

export interface ReadParam {
    name: string
    type: string
    displayType: string
    raw: AbiParameter
}

export interface ReadFunction {
    index: number
    name: string
    selector: Hex
    item: AbiFunction
    inputs: ReadParam[]
    outputs: ReadParam[]
}

export interface ReadOutputValue {
    name: string
    type: string
    value: DecodedValue
}

export type ReadCallOutcome =
    | {ok: true; outputs: ReadOutputValue[]}
    | {ok: false; error: string}

const RPC_TIMEOUT_MS = 15_000

const PANIC_REASONS: Record<number, string> = {
    0x00: 'Generic compiler panic',
    0x01: 'Assertion failed',
    0x11: 'Arithmetic overflow or underflow',
    0x12: 'Division or modulo by zero',
    0x21: 'Invalid enum value',
    0x22: 'Storage byte array incorrectly encoded',
    0x31: 'Pop on empty array',
    0x32: 'Array index out of bounds',
    0x41: 'Memory allocation overflow',
    0x51: 'Zero-initialized function pointer call',
}

function isHex(s: string): s is Hex {
    return /^0x([0-9a-fA-F]{2})*$/.test(s)
}

function isReadFunction(raw: unknown): raw is AbiFunction {
    if (!raw || typeof raw !== 'object') return false
    const item = raw as {type?: unknown; stateMutability?: unknown; constant?: unknown; name?: unknown}
    if (item.type !== 'function' || typeof item.name !== 'string' || !item.name) return false
    if (item.stateMutability === 'view' || item.stateMutability === 'pure') return true
    return !item.stateMutability && item.constant === true
}

function toReadParam(p: AbiParameter): ReadParam {
    return {
        name: p.name ?? '',
        type: p.type,
        displayType: formatParamType(p),
        raw: p,
    }
}

export function extractReadFunctions(abi: readonly unknown[] | null | undefined): ReadFunction[] {
    if (!Array.isArray(abi)) return []
    const out: ReadFunction[] = []
    const seen = new Set<string>()
    for (const raw of abi) {
        if (!isReadFunction(raw)) continue
        let selector: Hex
        try {
            selector = toFunctionSelector(raw).toLowerCase() as Hex
        } catch {
            continue
        }
        if (seen.has(selector)) continue
        seen.add(selector)
        out.push({
            index: out.length + 1,
            name: raw.name,
            selector,
            item: raw,
            inputs: (raw.inputs ?? []).map(toReadParam),
            outputs: (raw.outputs ?? []).map(toReadParam),
        })
    }
    return out
}

export function extractAbiErrors(abi: readonly unknown[] | null | undefined): ReadAbiError[] {
    if (!Array.isArray(abi)) return []
    const out: ReadAbiError[] = []
    for (const raw of abi) {
        if (raw && typeof raw === 'object' && (raw as {type?: unknown}).type === 'error') {
            out.push(raw as ReadAbiError)
        }
    }
    return out
}

export function matchesMethodSearch(fn: ReadFunction, query: string): boolean {
    const q = query.trim().toLowerCase()
    if (!q) return true
    const bareSelector = fn.selector.slice(2)
    return fn.name.toLowerCase().includes(q) || fn.selector.includes(q) || bareSelector.includes(q)
}

export function appendZeroes(raw: string, zeroes: number): string {
    const trimmed = raw.trim()
    if (!Number.isInteger(zeroes) || zeroes <= 0) return trimmed
    if (!trimmed) return `1${'0'.repeat(zeroes)}`
    if (!/^\d+(\.\d+)?$/.test(trimmed)) return trimmed
    const [whole, frac = ''] = trimmed.split('.')
    if (zeroes >= frac.length) {
        const digits = `${whole}${frac}${'0'.repeat(zeroes - frac.length)}`.replace(/^0+/, '')
        return digits || '0'
    }
    const shiftedWhole = `${whole}${frac.slice(0, zeroes)}`.replace(/^0+/, '') || '0'
    const shiftedFrac = frac.slice(zeroes).replace(/0+$/, '')
    return shiftedFrac ? `${shiftedWhole}.${shiftedFrac}` : shiftedWhole
}

function paramLabel(param: AbiParameter): string {
    const display = formatParamType(param)
    return param.name ? `${param.name} (${display})` : display
}

function coerceScalar(param: AbiParameter, value: unknown): unknown {
    const label = paramLabel(param)
    const t = param.type

    if (t === 'string') return typeof value === 'string' ? value : String(value ?? '')

    if (t === 'bool') {
        if (typeof value === 'boolean') return value
        const s = String(value ?? '').trim().toLowerCase()
        if (s === 'true' || s === '1') return true
        if (s === 'false' || s === '0') return false
        throw new Error(`Expected true or false for ${label}`)
    }

    if (t === 'address') {
        const s = String(value ?? '').trim()
        if (!isAddress(s, {strict: false})) throw new Error(`Invalid address for ${label}`)
        return s
    }

    if (/^u?int\d*$/.test(t)) {
        if (typeof value === 'bigint') {
            if (t.startsWith('uint') && value < 0n) throw new Error(`Expected non-negative integer for ${label}`)
            return value
        }
        const s = String(value ?? '').trim()
        if (!/^(-?\d+|0x[0-9a-fA-F]+)$/.test(s)) throw new Error(`Invalid integer for ${label}`)
        const n = BigInt(s)
        if (t.startsWith('uint') && n < 0n) throw new Error(`Expected non-negative integer for ${label}`)
        return n
    }

    if (t === 'bytes' || /^bytes\d+$/.test(t)) {
        const s = String(value ?? '').trim()
        if (!isHex(s)) throw new Error(`Expected 0x-prefixed hex bytes for ${label}`)
        if (t !== 'bytes') {
            const expectedLen = Number(t.slice(5))
            if ((s.length - 2) / 2 !== expectedLen) {
                throw new Error(`Expected ${expectedLen} bytes (${expectedLen * 2} hex chars) for ${label}`)
            }
        }
        return s
    }

    return value
}

function coerceValue(param: AbiParameter, value: unknown): unknown {
    const label = paramLabel(param)

    if (param.type.endsWith(']')) {
        if (!Array.isArray(value)) throw new Error(`Expected JSON array for ${label}`)
        const fixed = /\[(\d+)\]$/.exec(param.type)
        if (fixed && value.length !== Number(fixed[1])) {
            throw new Error(`Expected array of length ${fixed[1]} for ${label}`)
        }
        const elemParam = {...param, type: param.type.replace(/\[[^\]]*\]$/, '')} as AbiParameter
        return value.map(item => coerceValue(elemParam, item))
    }

    if (param.type === 'tuple' && 'components' in param && Array.isArray(param.components)) {
        const comps = param.components
        if (Array.isArray(value)) {
            if (value.length !== comps.length) throw new Error(`Expected ${comps.length} tuple elements for ${label}`)
            return comps.map((c, i) => coerceValue(c, value[i]))
        }
        if (value && typeof value === 'object') {
            const obj = value as Record<string, unknown>
            return comps.map((c, i) => {
                const raw = c.name && c.name in obj ? obj[c.name] : obj[String(i)]
                if (raw === undefined) throw new Error(`Missing tuple field ${c.name || i} for ${label}`)
                return coerceValue(c, raw)
            })
        }
        throw new Error(`Expected JSON array or object for ${label}`)
    }

    return coerceScalar(param, value)
}

export function parseParamValue(param: AbiParameter, raw: string): unknown {
    if (param.type === 'string') return raw
    const text = raw.trim()
    const label = paramLabel(param)
    if (!text) throw new Error(`Missing value for ${label}`)

    if (param.type.endsWith(']')) {
        const elemType = param.type.replace(/\[[^\]]*\]$/, '')
        if (!text.startsWith('[') && !elemType.startsWith('tuple') && !elemType.endsWith(']')) {
            const items = text.split(',').map(s => s.trim())
            return coerceValue(param, items)
        }
        let parsed: unknown
        try {
            parsed = JSON.parse(text)
        } catch {
            throw new Error(`Invalid JSON array for ${label}`)
        }
        return coerceValue(param, parsed)
    }

    if (param.type === 'tuple') {
        let parsed: unknown
        try {
            parsed = JSON.parse(text)
        } catch {
            throw new Error(`Invalid JSON tuple for ${label}`)
        }
        return coerceValue(param, parsed)
    }

    return coerceScalar(param, text)
}

function formatErrorArg(arg: unknown): string {
    if (typeof arg === 'bigint') return arg.toString()
    if (Array.isArray(arg)) return `[${arg.map(formatErrorArg).join(', ')}]`
    if (arg && typeof arg === 'object') {
        return JSON.stringify(arg, (_, v) => (typeof v === 'bigint' ? v.toString() : v))
    }
    return String(arg)
}

function decodeRevertData(data: Hex, errors: readonly ReadAbiError[]): string | null {
    if (data.length < 10) return null
    try {
        const decoded = decodeErrorResult({abi: errors, data})
        if (decoded.errorName === 'Error' && decoded.args && decoded.args.length > 0) {
            return `Execution reverted: ${String(decoded.args[0])}`
        }
        if (decoded.errorName === 'Panic' && decoded.args && decoded.args.length > 0) {
            const code = Number(decoded.args[0])
            const hex = `0x${code.toString(16).padStart(2, '0')}`
            const reason = PANIC_REASONS[code]
            return reason ? `Execution reverted: Panic(${hex}) (${reason})` : `Execution reverted: Panic(${hex})`
        }
        const args = decoded.args?.length ? `(${decoded.args.map(formatErrorArg).join(', ')})` : ''
        return `Execution reverted: ${decoded.errorName}${args}`
    } catch {
        return null
    }
}

function extractRpcErrorData(error: {data?: unknown}): Hex | null {
    if (typeof error.data === 'string' && isHex(error.data)) return error.data
    if (error.data && typeof error.data === 'object' && 'data' in error.data) {
        const inner = (error.data as {data?: unknown}).data
        if (typeof inner === 'string' && isHex(inner)) return inner
    }
    return null
}

function formatRpcError(error: {message?: string; data?: unknown}, errors: readonly ReadAbiError[]): string {
    const data = extractRpcErrorData(error)
    if (data) {
        const decoded = decodeRevertData(data, errors)
        if (decoded) return decoded
    }
    const cleaned = (error.message ?? 'RPC call failed').trim().replace(/:\s*$/, '')
    return cleaned || 'Execution reverted'
}

function combinedSignal(caller?: AbortSignal): AbortSignal {
    const timeout = AbortSignal.timeout(RPC_TIMEOUT_MS)
    if (!caller) return timeout
    if (typeof AbortSignal.any === 'function') return AbortSignal.any([caller, timeout])
    return caller
}

export async function callReadFunction({
    rpcUrl,
    contractAddress,
    fn,
    rawArgs,
    errors,
    signal,
}: {
    rpcUrl: string
    contractAddress: string
    fn: ReadFunction
    rawArgs: readonly string[]
    errors: readonly ReadAbiError[]
    signal?: AbortSignal
}): Promise<ReadCallOutcome> {
    let calldata: Hex
    try {
        const args = fn.inputs.map((p, i) => parseParamValue(p.raw, rawArgs[i] ?? ''))
        calldata = encodeFunctionData({abi: [fn.item], functionName: fn.name, args})
    } catch (e) {
        return {ok: false, error: e instanceof Error ? e.message : String(e)}
    }

    let res: Response
    try {
        res = await fetch(rpcUrl, {
            method: 'POST',
            headers: {'content-type': 'application/json'},
            body: JSON.stringify({
                jsonrpc: '2.0',
                id: 1,
                method: 'eth_call',
                params: [{to: contractAddress, data: calldata}, 'latest'],
            }),
            signal: combinedSignal(signal),
        })
    } catch (e) {
        if (signal?.aborted) return {ok: false, error: 'Request cancelled'}
        const msg = e instanceof Error ? e.message : String(e)
        return {ok: false, error: `RPC request failed: ${msg}`}
    }

    if (!res.ok) return {ok: false, error: `RPC HTTP ${res.status}`}

    let payload: {result?: unknown; error?: {message?: string; data?: unknown}}
    try {
        payload = await res.json()
    } catch {
        return {ok: false, error: 'Invalid JSON response from RPC'}
    }

    if (payload.error) {
        return {ok: false, error: formatRpcError(payload.error, errors)}
    }

    if (typeof payload.result !== 'string' || !isHex(payload.result)) {
        return {ok: false, error: 'Unexpected RPC result format'}
    }

    if (fn.outputs.length === 0) {
        return {ok: true, outputs: []}
    }

    if (payload.result === '0x') {
        return {ok: false, error: 'No data returned (0x)'}
    }

    try {
        const decoded = decodeFunctionResult({abi: [fn.item], functionName: fn.name, data: payload.result})
        const values = fn.outputs.length === 1 ? [decoded] : (decoded as readonly unknown[])
        const outputs: ReadOutputValue[] = fn.outputs.map((p, i) => ({
            name: p.name,
            type: p.displayType,
            value: toDecodedValue(p.raw, values[i]),
        }))
        return {ok: true, outputs}
    } catch (e) {
        return {ok: false, error: e instanceof Error ? `Failed to decode output: ${e.message}` : 'Failed to decode output'}
    }
}
