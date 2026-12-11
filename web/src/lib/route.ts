export const PG_INT32_MAX = 2_147_483_647

export function parseInt32(s: string): number | null {
    if (!/^\d+$/.test(s)) return null
    const n = Number(s)
    return Number.isSafeInteger(n) && n <= PG_INT32_MAX ? n : null
}

export function parseCanonicalId(s: string): [height: number, index: number] | null {
    const match = /^(\d+)-(\d+)$/.exec(s)
    if (!match) return null
    const height = parseInt32(match[1])
    const index = parseInt32(match[2])
    return height != null && index != null ? [height, index] : null
}
