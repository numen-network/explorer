import {bytesToHex, hexToBytes} from '@noble/hashes/utils.js'
import {Src} from '@subsquid/scale-codec'
import type {Runtime} from '@subsquid/substrate-runtime'
import {markArgs} from '@/lib/argMarks'
import {describeDecodedCall} from '@/lib/args'
import {fmtInt} from '@/lib/format'
import {accountRefs} from '@/lib/gql'
import {blake2_256} from '@/lib/hash'
import {loadedSpecVersions, runtimeAt} from '@/lib/runtime'
import {
    DECODE_FAILED_ERROR,
    validateDecodeHex,
    type DecodeMode,
    type DecodeResponse,
    type DecodedSignatureInfo,
    type DecodedSigner,
} from '@/lib/toolsDecode'

const withoutBigInts = (value: unknown): unknown => JSON.parse(JSON.stringify(value, (_, v) => (typeof v === 'bigint' ? String(v) : v)))

const MAX_ENCODED_CALL_DISPLAY_HEX = 2 + 2 * 4096

function decodeEraLabel(raw: unknown): string | null {
    if (!raw || typeof raw !== 'object') return null
    const era = raw as {__kind?: string; value?: unknown}
    if (era.__kind === 'Immortal') return 'Immortal'
    if (typeof era.__kind === 'string' && era.__kind.startsWith('Mortal')) {
        const first = Number(era.__kind.slice(6))
        const second = Number(era.value)
        if (!Number.isInteger(first) || first < 1 || first > 255 || !Number.isInteger(second) || second < 0 || second > 255) {
            return null
        }
        const encoded = first + (second << 8)
        const period = 2 << (encoded % 16)
        const quantizeFactor = Math.max(period >> 12, 1)
        const phase = (encoded >> 4) * quantizeFactor
        if (period >= 4 && phase < period) {
            return `Mortal · period ${fmtInt(period)} · phase ${fmtInt(phase)}`
        }
    }
    return null
}

function decodeExtrinsicStrict(rt: Runtime, raw: Uint8Array): {version: number; signature?: any; call: any; callBytes: Uint8Array} {
    const outer = new Src(raw)
    const payload = outer.bytes(outer.compactLength())
    outer.assertEOF()

    const src = new Src(payload)
    const meta = src.u8()
    const version = meta & 0b01111111
    if (version !== 4 && version !== 5) throw new Error(`Unsupported extrinsic version ${version}`)
    const preamble = meta & 0b11000000
    let signature: any
    if (preamble === 0b10000000) {
        if (version !== 4) throw new Error('Signed extrinsics are only supported for version 4')
        signature = rt.scaleCodec.decode(rt.description.signature, src)
    } else if (preamble !== 0) {
        throw new Error(`Unsupported extrinsic preamble ${preamble}`)
    }
    const call = rt.scaleCodec.decode(rt.description.call, src)
    src.assertEOF()
    const callBytes = rt.encodeCall(call)
    return {version, signature, call, callBytes}
}

function parseSigner(address: unknown): DecodedSigner {
    if (address && typeof address === 'object') {
        const a = address as {__kind?: string; value?: unknown}
        if ((a.__kind === 'Id' || a.__kind === 'Address32') && typeof a.value === 'string') {
            return {kind: 'account', id: a.value.toLowerCase(), acc: null}
        }
        if (a.__kind === 'Address20' && typeof a.value === 'string') {
            return {kind: 'evm', address: a.value.toLowerCase()}
        }
        if (a.__kind) {
            return {kind: 'other', variant: a.__kind, value: String(a.value ?? '')}
        }
    }
    return {kind: 'other', variant: 'Raw', value: String(address ?? '')}
}

function parseSignatureInfo(sig: any): DecodedSignatureInfo {
    const signer = parseSigner(sig?.address)
    const scheme = typeof sig?.signature?.__kind === 'string' ? sig.signature.__kind : 'Unknown'
    const signature = typeof sig?.signature?.value === 'string' ? sig.signature.value : JSON.stringify(withoutBigInts(sig?.signature ?? ''))
    const ext = (sig?.signedExtensions ?? {}) as Record<string, any>

    let nonce: string | null = null
    let mortality: string | null = null
    let tip: string | null = null
    let metadataHashMode: string | null = null
    const extra: Record<string, unknown> = {}

    for (const [k, v] of Object.entries(ext)) {
        if (k === 'checkNonce' && v != null) {
            nonce = String(v)
        } else if (k === 'checkMortality') {
            const label = decodeEraLabel(v)
            if (label) mortality = label
            else extra[k] = withoutBigInts(v)
        } else if (k === 'chargeTransactionPayment' && v != null) {
            tip = typeof v === 'object' && 'tip' in v ? String(v.tip) : String(v)
        } else if (k === 'checkMetadataHash' && v && typeof v === 'object' && typeof v.mode?.__kind === 'string') {
            metadataHashMode = v.mode.__kind
        } else if (v !== undefined) {
            extra[k] = withoutBigInts(v)
        }
    }

    return {
        signer,
        scheme,
        signature,
        nonce,
        mortality,
        tip,
        metadataHashMode,
        extraExtensions: Object.keys(extra).length > 0 ? extra : null,
    }
}

function summarizeEncodedCall(callBytes: Uint8Array): string {
    const hex = `0x${bytesToHex(callBytes)}`
    if (hex.length <= MAX_ENCODED_CALL_DISPLAY_HEX) return hex
    return `${hex.slice(0, 18)}…${hex.slice(-16)}`
}

export async function decodeHexPayload(rawHex: string, mode: DecodeMode = 'auto', specVersion: number | null = null): Promise<DecodeResponse> {
    const checked = validateDecodeHex(rawHex)
    if (!checked.ok) {
        return {ok: false, error: checked.empty ? DECODE_FAILED_ERROR : checked.error}
    }

    const candidates = specVersion != null ? [specVersion] : loadedSpecVersions()
    if (candidates.length === 0) {
        return {ok: false, error: 'No runtime metadata loaded.'}
    }

    const rawBytes = hexToBytes(checked.hex.slice(2))
    let lastError = ''

    for (const spec of candidates) {
        const rt = runtimeAt(spec)
        if (!rt) continue

        if (mode === 'auto' || mode === 'extrinsic') {
            try {
                const decoded = decodeExtrinsicStrict(rt, rawBytes)
                const calls = describeDecodedCall(decoded.call, spec)
                if (!calls || calls.length === 0) continue
                const sigInfo = decoded.signature ? parseSignatureInfo(decoded.signature) : null
                const signerId = sigInfo?.signer.kind === 'account' ? sigInfo.signer.id : null
                const [, refs] = await Promise.all([
                    markArgs(calls.map(c => c.view)).catch(() => undefined),
                    signerId ? accountRefs([signerId]).catch(() => ({accounts: []})) : Promise.resolve({accounts: []}),
                ])
                if (sigInfo?.signer.kind === 'account' && refs.accounts[0]) {
                    sigInfo.signer.acc = refs.accounts[0]
                }
                return {
                    ok: true,
                    kind: sigInfo ? 'signed' : 'bare',
                    version: decoded.version,
                    specVersion: spec,
                    bytes: rawBytes.length,
                    extrinsicHash: blake2_256(rawBytes),
                    callHash: blake2_256(decoded.callBytes),
                    encodedCall: summarizeEncodedCall(decoded.callBytes),
                    encodedCallBytes: decoded.callBytes.length,
                    pallet: calls[0].pallet,
                    method: calls[0].method,
                    calls,
                    signature: sigInfo,
                }
            } catch (err) {
                lastError = err instanceof Error ? err.message : String(err)
            }
        }

        if (mode === 'auto' || mode === 'call') {
            try {
                const decodedCall = rt.decodeCall(rawBytes)
                const calls = describeDecodedCall(decodedCall, spec)
                if (!calls || calls.length === 0) continue
                await markArgs(calls.map(c => c.view)).catch(() => undefined)
                return {
                    ok: true,
                    kind: 'call',
                    version: null,
                    specVersion: spec,
                    bytes: rawBytes.length,
                    extrinsicHash: null,
                    callHash: blake2_256(rawBytes),
                    encodedCall: summarizeEncodedCall(rawBytes),
                    encodedCallBytes: rawBytes.length,
                    pallet: calls[0].pallet,
                    method: calls[0].method,
                    calls,
                    signature: null,
                }
            } catch (err) {
                lastError = err instanceof Error ? err.message : String(err)
            }
        }
    }

    return {
        ok: false,
        error: DECODE_FAILED_ERROR,
        ...(lastError && {detail: lastError}),
    }
}
