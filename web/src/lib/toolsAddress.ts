import {hexToBytes} from '@noble/hashes/utils.js'
import {decode} from '@subsquid/ss58'
import {getAddress} from 'viem'
import {publicKeyToAddress} from 'viem/accounts'
import {evmMappedAccount, isH160, isH256, isRevivePaddedAccount, reviveEvmAddress} from '@/lib/evm'
import {blake2_256} from '@/lib/hash'
import {ss58Encode} from '@/lib/ss58'

export const BATCH_LIMIT = 1_000
export const BATCH_LIMIT_ERROR = 'A maximum of 1,000 pieces of data can be converted at a time'
export const INVALID_ADDRESS_ERROR = 'The address format is invalid'

export interface Ss58Preset {
    prefix: number
    label: string
}

export function ss58Presets(chainSs58: number): Ss58Preset[] {
    const base: Ss58Preset[] = [
        {prefix: chainSs58, label: `Numen (${chainSs58})`},
        {prefix: 42, label: 'Substrate (42)'},
        {prefix: 0, label: 'Polkadot (0)'},
        {prefix: 2, label: 'Kusama (2)'},
    ]
    const seen = new Set<number>()
    return base.filter(p => {
        if (seen.has(p.prefix)) return false
        seen.add(p.prefix)
        return true
    })
}

export type AddressInputKind = 'ss58' | 'accountId' | 'ecdsaPubkey' | 'evmPubkey' | 'evm'
export type AccountIdNote = 'direct' | 'oneWayEvm' | 'oneWayEcdsa' | 'fallback'
export type EvmAddressNote = 'direct' | 'oneWayEvmPubkey' | 'numenOnly' | 'fallbackReversible' | 'unavailableFrontier'

export interface ConvertedAddressRow {
    ok: true
    line: number
    input: string
    kind: AddressInputKind
    inputPrefix?: number
    numenAddress: string
    targetAddress: string
    accountId: string
    accountIdNote: AccountIdNote
    evmAddress: string | null
    evmNote: EvmAddressNote
}

export interface InvalidAddressRow {
    ok: false
    line: number
    input: string
    error: string
}

export type BatchAddressRow = ConvertedAddressRow | InvalidAddressRow

export interface BatchConvertResult {
    rows: BatchAddressRow[]
    converted: number
    invalid: number
    error: string | null
}

const COMPRESSED_ECDSA_PUBKEY = /^0x0[23][0-9a-fA-F]{64}$/
const UNCOMPRESSED_EVM_PUBKEY = /^0x04[0-9a-fA-F]{128}$/

function evmForAccount(accountId: string, revive: boolean): {evmAddress: string | null; evmNote: EvmAddressNote} {
    if (!revive) return {evmAddress: null, evmNote: 'unavailableFrontier'}
    const padded = isRevivePaddedAccount(accountId)
    return {
        evmAddress: getAddress(reviveEvmAddress(accountId)),
        evmNote: padded ? 'fallbackReversible' : 'numenOnly',
    }
}

export function convertAddressLine(raw: string, line: number, chainSs58: number, targetPrefix: number, revive: boolean): BatchAddressRow {
    if (isH160(raw)) {
        const lower = raw.toLowerCase()
        const accountId = evmMappedAccount(lower, revive)
        return {
            ok: true,
            line,
            input: raw,
            kind: 'evm',
            numenAddress: ss58Encode(accountId, chainSs58),
            targetAddress: ss58Encode(accountId, targetPrefix),
            accountId,
            accountIdNote: revive ? 'fallback' : 'oneWayEvm',
            evmAddress: getAddress(lower),
            evmNote: 'direct',
        }
    }

    if (isH256(raw)) {
        const accountId = raw.toLowerCase()
        const {evmAddress, evmNote} = evmForAccount(accountId, revive)
        return {
            ok: true,
            line,
            input: raw,
            kind: 'accountId',
            numenAddress: ss58Encode(accountId, chainSs58),
            targetAddress: ss58Encode(accountId, targetPrefix),
            accountId,
            accountIdNote: 'direct',
            evmAddress,
            evmNote,
        }
    }

    if (COMPRESSED_ECDSA_PUBKEY.test(raw)) {
        const accountId = blake2_256(hexToBytes(raw.slice(2)))
        const {evmAddress, evmNote} = evmForAccount(accountId, revive)
        return {
            ok: true,
            line,
            input: raw,
            kind: 'ecdsaPubkey',
            numenAddress: ss58Encode(accountId, chainSs58),
            targetAddress: ss58Encode(accountId, targetPrefix),
            accountId,
            accountIdNote: 'oneWayEcdsa',
            evmAddress,
            evmNote,
        }
    }

    if (UNCOMPRESSED_EVM_PUBKEY.test(raw)) {
        const evmAddress = publicKeyToAddress(raw as `0x04${string}`)
        const accountId = evmMappedAccount(evmAddress.toLowerCase(), revive)
        return {
            ok: true,
            line,
            input: raw,
            kind: 'evmPubkey',
            numenAddress: ss58Encode(accountId, chainSs58),
            targetAddress: ss58Encode(accountId, targetPrefix),
            accountId,
            accountIdNote: revive ? 'fallback' : 'oneWayEvm',
            evmAddress,
            evmNote: 'oneWayEvmPubkey',
        }
    }

    try {
        const decoded = decode(raw)
        if (decoded.bytes.length === 66) {
            const accountId = decoded.bytes.toLowerCase()
            const {evmAddress, evmNote} = evmForAccount(accountId, revive)
            return {
                ok: true,
                line,
                input: raw,
                kind: 'ss58',
                inputPrefix: decoded.prefix,
                numenAddress: ss58Encode(accountId, chainSs58),
                targetAddress: ss58Encode(accountId, targetPrefix),
                accountId,
                accountIdNote: 'direct',
                evmAddress,
                evmNote,
            }
        }
    } catch {}

    return {ok: false, line, input: raw, error: INVALID_ADDRESS_ERROR}
}

export function nonEmptyLines(text: string): string[] {
    return text
        .split(/\r?\n/)
        .map(l => l.trim())
        .filter(Boolean)
}

export function convertAddressBatch(text: string, chainSs58: number, targetPrefix: number, revive: boolean): BatchConvertResult {
    const lines = nonEmptyLines(text)
    if (lines.length === 0) return {rows: [], converted: 0, invalid: 0, error: null}
    if (lines.length > BATCH_LIMIT) return {rows: [], converted: 0, invalid: 0, error: BATCH_LIMIT_ERROR}

    const rows = lines.map((line, i) => convertAddressLine(line, i + 1, chainSs58, targetPrefix, revive))
    let converted = 0
    let invalid = 0
    for (const row of rows) {
        if (row.ok) converted++
        else invalid++
    }
    return {rows, converted, invalid, error: null}
}

export function collectConvertedColumn(rows: BatchAddressRow[], field: 'numenAddress' | 'targetAddress' | 'accountId' | 'evmAddress'): string {
    const out: string[] = []
    for (const row of rows) {
        if (!row.ok) continue
        const value = row[field]
        if (value) out.push(value)
    }
    return out.join('\n')
}
