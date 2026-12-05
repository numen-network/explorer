import {wellKnownAccount, type WellKnown} from './config'
import {isH160} from './evm'
import type {DecodedCall, DecodedEventLog, DecodedParam, DecodedValue} from './evmCallData'
import {shortHash} from './format'
import type {TokenHit, TokenPair} from './gql'

export const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000'
export const RECEIPT_TOKEN_TIP = 'This is a receipt token, which is minted when the user adds liquidity'

export type EvmTokenRef = TokenHit

export interface EvmLabelContext {
    evmChainId: number
    nativeErc20: string
    symbol: string
    precompiles: Record<string, string>
    tokens?: Record<string, EvmTokenRef>
}

export type EvmLabel =
    | {kind: 'zero'; text: 'Zero Address'}
    | {kind: 'wellKnown'; known: WellKnown}
    | {kind: 'native'; text: string}
    | {kind: 'precompile'; text: string}
    | {kind: 'pair'; text: string; token: EvmTokenRef}
    | {kind: 'token'; text: string; name?: string; token: EvmTokenRef}

export function pairLabel(token: TokenPair): string | null {
    if (token.token0 == null || token.token1 == null) return null
    return `LP ${token.token0Symbol ?? shortHash(token.token0)}/${token.token1Symbol ?? shortHash(token.token1)}`
}

export function resolveEvmLabel(addr: string, ctx: EvmLabelContext): EvmLabel | null {
    const key = addr.toLowerCase()
    if (key === ZERO_ADDRESS) return {kind: 'zero', text: 'Zero Address'}
    const known = wellKnownAccount(key, ctx.evmChainId)
    if (known) return {kind: 'wellKnown', known}
    if (ctx.nativeErc20 && ctx.symbol && key === ctx.nativeErc20.toLowerCase()) {
        return {kind: 'native', text: `${ctx.symbol} (native)`}
    }
    const precompile = ctx.precompiles[key]
    if (precompile) return {kind: 'precompile', text: `${precompile} precompile`}
    const token = ctx.tokens?.[key]
    if (!token) return null
    const pair = pairLabel(token)
    if (pair) return {kind: 'pair', text: pair, token}
    const text = token.symbol ?? token.name
    if (!text) return null
    return {kind: 'token', text, name: token.name && token.name !== text ? token.name : undefined, token}
}

export function plainEvmLabel(addr: string, ctx: EvmLabelContext): string {
    const label = resolveEvmLabel(addr, ctx)
    if (!label) return shortHash(addr)
    switch (label.kind) {
        case 'wellKnown':
            return label.known.label
        case 'zero':
        case 'native':
        case 'precompile':
        case 'pair':
        case 'token':
            return label.text
    }
}

function pushDecodedValue(out: string[], value: DecodedValue): void {
    switch (value.kind) {
        case 'address':
            out.push(value.address)
            break
        case 'scalar':
            break
        case 'list':
            for (const item of value.items) pushDecodedValue(out, item)
            break
        case 'tuple':
            for (const [, field] of value.fields) pushDecodedValue(out, field)
            break
    }
}

export function collectDecodedLogAddresses(logs: readonly DecodedEventLog[]): string[] {
    const out: string[] = []
    for (const log of logs) {
        out.push(log.address)
        for (const topic of log.topics) {
            if (topic.decoded) pushDecodedValue(out, topic.decoded)
        }
        if (log.event?.dataParams) {
            for (const param of log.event.dataParams) pushDecodedValue(out, param.value)
        }
    }
    return out
}

export function collectDecodedParamAddresses(params: readonly DecodedParam[] | null | undefined): string[] {
    if (!params) return []
    const out: string[] = []
    for (const param of params) pushDecodedValue(out, param.value)
    return out
}

export function collectDecodedCallAddresses(call: DecodedCall | null): string[] {
    return collectDecodedParamAddresses(call?.params)
}

export function uniqueEvmAddresses(addrs: Iterable<string | null | undefined>, skip?: Iterable<string | null | undefined>): string[] {
    const excluded = new Set<string>([ZERO_ADDRESS])
    if (skip) {
        for (const a of skip) if (a) excluded.add(a.toLowerCase())
    }
    const seen = new Set<string>()
    for (const a of addrs) {
        if (!a || !isH160(a)) continue
        const low = a.toLowerCase()
        if (!excluded.has(low)) seen.add(low)
    }
    return [...seen]
}

export function tokenMapOf(tokens: readonly EvmTokenRef[]): Record<string, EvmTokenRef> {
    const out: Record<string, EvmTokenRef> = {}
    for (const t of tokens) out[t.id.toLowerCase()] = t
    return out
}
