import {codec, decode} from '@subsquid/ss58'

export function ss58Encode(hex: string, prefix: number): string {
    return codec(prefix).encode(hex)
}

export function ss58TryDecode(s: string, prefix?: number): string | null {
    try {
        const a = decode(s)
        if (prefix != null && a.prefix !== prefix) return null
        return a.bytes.length === 66 ? a.bytes : null
    } catch {
        return null
    }
}
