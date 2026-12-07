import type {CallNode} from '@/lib/args'
import type {AccountRef} from '@/lib/gql'

export const DECODE_MODES = ['auto', 'extrinsic', 'call'] as const
export type DecodeMode = (typeof DECODE_MODES)[number]

export const MAX_DECODE_HEX_BYTES = 256 * 1024
export const DECODE_HEX_ERROR = 'The input characters can only be 0-9, a-f with an even length'
export const DECODE_TOO_LARGE_ERROR = 'Input exceeds the 256 KiB decoding limit'
export const DECODE_FAILED_ERROR = 'Could not decode this input with the selected runtime metadata. Please make sure the hex is a valid Substrate extrinsic or call data.'

export type HexValidation =
    | {ok: true; hex: string; bytes: number}
    | {ok: false; empty: true}
    | {ok: false; empty: false; error: string}

export function validateDecodeHex(raw: string): HexValidation {
    const clean = raw.replace(/\s+/g, '')
    if (!clean) return {ok: false, empty: true}
    const body = clean.startsWith('0x') || clean.startsWith('0X') ? clean.slice(2) : clean
    if (body.length < 2 || body.length % 2 !== 0 || !/^[0-9a-fA-F]+$/.test(body)) {
        return {ok: false, empty: false, error: DECODE_HEX_ERROR}
    }
    const bytes = body.length / 2
    if (bytes > MAX_DECODE_HEX_BYTES) {
        return {ok: false, empty: false, error: DECODE_TOO_LARGE_ERROR}
    }
    return {ok: true, hex: `0x${body.toLowerCase()}`, bytes}
}

export type DecodedSigner =
    | {kind: 'account'; id: string; acc: AccountRef | null}
    | {kind: 'evm'; address: string}
    | {kind: 'other'; variant: string; value: string}

export interface DecodedSignatureInfo {
    signer: DecodedSigner
    scheme: string
    signature: string
    nonce: string | null
    mortality: string | null
    tip: string | null
    metadataHashMode: string | null
    extraExtensions: Record<string, unknown> | null
}

export interface DecodeSuccess {
    ok: true
    kind: 'signed' | 'bare' | 'call'
    version: number | null
    specVersion: number
    bytes: number
    extrinsicHash: string | null
    callHash: string
    encodedCall: string
    encodedCallBytes: number
    pallet: string
    method: string
    calls: CallNode[]
    signature: DecodedSignatureInfo | null
}

export interface DecodeFailure {
    ok: false
    error: string
    detail?: string
}

export type DecodeResponse = DecodeSuccess | DecodeFailure

export interface DecodeRequest {
    hex: string
    mode?: DecodeMode
    specVersion?: number | null
}
