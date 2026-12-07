import {keccak_256} from '@noble/hashes/sha3.js'
import {bytesToHex, hexToBytes} from '@noble/hashes/utils.js'
import {blake2_256} from './hash'
import {variantName, variantValue} from './variant'

export function isH160(s: string): boolean {
    return /^0x[0-9a-fA-F]{40}$/.test(s)
}

export function isH256(s: string): boolean {
    return /^0x[0-9a-fA-F]{64}$/.test(s)
}

// the TransactionV2 variant names read as the eips they implement
export const evmTxTypeLabel = (t: string) => t.replace(/^EIP(\d+)$/, 'EIP-$1')

/** What a failed call reported below its ExitReason variant, the ExitError or ExitFatal name. */
export const exitDetail = (reason: unknown) => variantName(variantValue(reason))

/** The name a failed transaction goes by, its ExitReason variant under Frontier and Revert under revive, which reports EthExtrinsicRevert alone. */
export const evmFailure = (tx: {exitReason: unknown}) => (tx.exitReason == null ? 'Revert' : variantName(tx.exitReason))

const PRINTABLE = /^[^\p{Cc}]+$/u
const ERROR_SELECTOR = '0x08c379a0'

function abiErrorBytes(hex: string, raw: Uint8Array): Uint8Array | null {
    if (!hex.toLowerCase().startsWith(ERROR_SELECTOR) || raw.length < 68) return raw
    const offset = BigInt('0x' + hex.slice(10, 74))
    if (offset > BigInt(raw.length - 36)) return null
    const start = 4 + Number(offset) + 32
    const len = BigInt('0x' + hex.slice(2 + (start - 32) * 2, 2 + start * 2))
    if (len > BigInt(raw.length - start)) return null
    return raw.subarray(start, start + Number(len))
}

/** The Error(string) message a reverted EVM call left in Ethereum.Executed, either stripped by Frontier or ABI encoded. */
export function evmRevertReason(extraData: unknown): string | null {
    if (typeof extraData !== 'string' || !/^0x([0-9a-fA-F]{2})+$/.test(extraData)) return null
    const body = abiErrorBytes(extraData, hexToBytes(extraData.slice(2)))
    if (!body || body.length === 0) return null
    try {
        const text = new TextDecoder('utf-8', {fatal: true, ignoreBOM: true}).decode(body)
        return PRINTABLE.test(text.replace(/[\n\r\t]/g, ' ')) ? text : null
    } catch {
        return null
    }
}

const REVIVE_PAD = 'ee'.repeat(12)

export function isRevivePaddedAccount(hex: string): boolean {
    return isH256(hex) && hex.toLowerCase().endsWith(REVIVE_PAD)
}

// Frontier hashes an H160 into its account one way. revive pads it with 0xEE
// unless OriginalAccount maps it back to an SS58 account, which only the index knows
export function evmMappedAccount(h160: string, revive: boolean): string {
    if (revive) return h160 + REVIVE_PAD
    const prefix = new TextEncoder().encode('evm:')
    const addr = hexToBytes(h160.slice(2))
    const data = new Uint8Array(prefix.length + addr.length)
    data.set(prefix)
    data.set(addr, prefix.length)
    return blake2_256(data)
}

// AccountId32Mapper::to_address under pallet-revive drops 0xEE padding from
// fallback accounts and takes the last 20 bytes of keccak256 for all others
export function reviveEvmAddress(accountHex: string): string {
    const lower = accountHex.toLowerCase()
    return isRevivePaddedAccount(lower) ? lower.slice(0, 42) : '0x' + bytesToHex(keccak_256(hexToBytes(lower.slice(2)))).slice(24)
}
