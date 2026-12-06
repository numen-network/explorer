const DAY_MS = 86_400_000

// a YYYY-MM-DD string is a day only if Date reads it back unchanged, 2026-02-30 would roll into March
export const isDay = (s: string) => new Date(s).toJSON()?.slice(0, 10) === s

export interface UtcDayBounds {
    dayId: string
    startMs: number
    endMs: number
    startIso: string
    endIso: string
}

// UTC yesterday relative to the indexed head timestamp, half-open [startIso, endIso)
export function utcYesterdayBounds(headIso: string | null): UtcDayBounds | null {
    if (headIso == null) return null
    const ms = Date.parse(headIso)
    if (!Number.isFinite(ms)) return null
    const endMs = Math.floor(ms / DAY_MS) * DAY_MS
    const startMs = endMs - DAY_MS
    const startIso = new Date(startMs).toISOString()
    return {dayId: startIso.slice(0, 10), startMs, endMs, startIso, endIso: new Date(endMs).toISOString()}
}
