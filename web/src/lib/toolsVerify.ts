import {hexToBytes} from '@noble/hashes/utils.js'
import {getAddress, recoverMessageAddress} from 'viem'
import {isH160, isH256} from '@/lib/evm'
import {ss58Encode, ss58TryDecode} from '@/lib/ss58'

export const VERIFY_SUCCESS_MSG = 'Message Signature Verified!'
export const VERIFY_FAIL_MSG = 'Failed to verify message signature!'
export const VERIFY_INVALID_ADDRESS = 'The address format is invalid'
export const VERIFY_INVALID_SIGNATURE = 'Signature must be a 0x hex string with an even length'

export type VerifiedSigner =
    | {kind: 'substrate'; ss58: string; accountId: string}
    | {kind: 'evm'; address: string}

export type VerifyResult =
    | {
          ok: true
          valid: boolean
          scheme: string
          messageFormat?: string
          signer: VerifiedSigner
          recoveredAddress?: string
      }
    | {
          ok: false
          error: string
      }

const HEX_SIGNATURE = /^0x([0-9a-fA-F]{2})+$/
const WRAP_PREFIX = new TextEncoder().encode('<Bytes>')
const WRAP_POSTFIX = new TextEncoder().encode('</Bytes>')

function hasBytesWrap(bytes: Uint8Array): boolean {
    if (bytes.length < WRAP_PREFIX.length + WRAP_POSTFIX.length) return false
    for (let i = 0; i < WRAP_PREFIX.length; i++) if (bytes[i] !== WRAP_PREFIX[i]) return false
    const tail = bytes.length - WRAP_POSTFIX.length
    for (let i = 0; i < WRAP_POSTFIX.length; i++) if (bytes[tail + i] !== WRAP_POSTFIX[i]) return false
    return true
}

function wrapBytes(bytes: Uint8Array): Uint8Array {
    if (hasBytesWrap(bytes)) return bytes
    const out = new Uint8Array(WRAP_PREFIX.length + bytes.length + WRAP_POSTFIX.length)
    out.set(WRAP_PREFIX, 0)
    out.set(bytes, WRAP_PREFIX.length)
    out.set(WRAP_POSTFIX, WRAP_PREFIX.length + bytes.length)
    return out
}

function normalizeEvmSignature(signature: string): `0x${string}` {
    const lower = signature.toLowerCase()
    const v = lower.slice(-2)
    if (v === '00') return `${lower.slice(0, -2)}1b` as `0x${string}`
    if (v === '01') return `${lower.slice(0, -2)}1c` as `0x${string}`
    return lower as `0x${string}`
}

export async function verifyToolSignature(address: string, message: string, signature: string, chainSs58: number): Promise<VerifyResult> {
    const addr = address.trim()
    const sig = signature.trim()

    if (!addr) return {ok: false, error: VERIFY_INVALID_ADDRESS}
    if (!HEX_SIGNATURE.test(sig)) return {ok: false, error: VERIFY_INVALID_SIGNATURE}

    const sigBytes = hexToBytes(sig.slice(2))

    if (isH160(addr)) {
        if (sigBytes.length !== 65) {
            return {ok: false, error: `An EVM signature must be 65 bytes (got ${sigBytes.length})`}
        }
        const checksummed = getAddress(addr.toLowerCase())
        try {
            const recovered = await recoverMessageAddress({message, signature: normalizeEvmSignature(sig)})
            const valid = recovered.toLowerCase() === checksummed.toLowerCase()
            return {
                ok: true,
                valid,
                scheme: 'EIP-191',
                messageFormat: 'EIP-191 personal_sign',
                signer: {kind: 'evm', address: checksummed},
                ...(valid ? {} : {recoveredAddress: getAddress(recovered.toLowerCase())}),
            }
        } catch {
            return {
                ok: true,
                valid: false,
                scheme: 'EIP-191',
                messageFormat: 'EIP-191 personal_sign',
                signer: {kind: 'evm', address: checksummed},
            }
        }
    }

    const accountId = isH256(addr) ? addr.toLowerCase() : ss58TryDecode(addr)?.toLowerCase() ?? null
    if (!accountId) return {ok: false, error: VERIFY_INVALID_ADDRESS}

    if (![64, 65, 66].includes(sigBytes.length)) {
        return {ok: false, error: `A Substrate signature must be 64, 65, or 66 bytes (got ${sigBytes.length})`}
    }

    const {cryptoWaitReady, ed25519Verify, secp256k1Verify, signatureVerify, sr25519Verify} = await import('@polkadot/util-crypto')
    await cryptoWaitReady()

    const msgBytes = new TextEncoder().encode(message)
    const verdict = signatureVerify(msgBytes, sigBytes, accountId)
    let messageFormat: string | undefined
    if (verdict.isValid) {
        const wrapped = wrapBytes(msgBytes)
        let matchedWrapped = false
        try {
            switch (verdict.crypto) {
                case 'sr25519':
                    matchedWrapped = sr25519Verify(wrapped, sigBytes.length === 65 ? sigBytes.subarray(1) : sigBytes, accountId)
                    break
                case 'ed25519':
                    matchedWrapped = ed25519Verify(wrapped, sigBytes.length === 65 ? sigBytes.subarray(1) : sigBytes, accountId)
                    break
                case 'ecdsa':
                    matchedWrapped = secp256k1Verify(wrapped, sigBytes.length === 66 ? sigBytes.subarray(1) : sigBytes, accountId, 'blake2', true)
                    break
                case 'ethereum':
                    matchedWrapped = secp256k1Verify(wrapped, sigBytes.length === 66 ? sigBytes.subarray(1) : sigBytes, accountId, 'keccak', true)
                    break
            }
        } catch {
            matchedWrapped = false
        }
        messageFormat = matchedWrapped ? 'Wrapped (<Bytes>…</Bytes>)' : 'Raw'
    }
    return {
        ok: true,
        valid: verdict.isValid,
        scheme: verdict.crypto === 'none' ? 'Substrate' : verdict.crypto,
        ...(messageFormat ? {messageFormat} : {}),
        signer: {kind: 'substrate', ss58: ss58Encode(accountId, chainSs58), accountId},
    }
}
