import {ACCENT, GRAY, tint} from './chartColors'

export const RANK_WINDOWS = ['1d', '3d', '7d', '30d', 'all'] as const
export type RankWindow = (typeof RANK_WINDOWS)[number]

export const RANK_WINDOW_DAYS: Record<RankWindow, number | null> = {
    '1d': 1,
    '3d': 3,
    '7d': 7,
    '30d': 30,
    all: null,
}

export const RANK_WINDOW_LABEL: Record<RankWindow, string> = {
    '1d': '1D',
    '3d': '3D',
    '7d': '7D',
    '30d': '30D',
    all: 'All',
}

export const RANK_RING_TOP = 5
export const RANK_SHADES = [1, 0.78, 0.58, 0.4, 0.24].map(share => tint(ACCENT, share))

export const rankWindowOf = (v: unknown): RankWindow => (RANK_WINDOWS.includes(v as RankWindow) ? (v as RankWindow) : '1d')

export interface GenericRingSlice<T> {
    item: T | null
    value: bigint
    color: string
}

// top few entries each get a tint of the accent, the rest pool into the trailing "other" slice
export function buildRankSlices<T>(top: {item: T; value: bigint}[], totalCount: number, totalValue: bigint): GenericRingSlice<T>[] {
    if (totalValue <= 0n || top.length === 0) return []
    const shown = top.slice(0, RANK_RING_TOP).filter(r => r.value > 0n)
    if (shown.length === 0) return []
    const slices: GenericRingSlice<T>[] = shown.map((r, i) => ({item: r.item, value: r.value, color: RANK_SHADES[i]}))
    if (totalCount > shown.length) {
        const covered = slices.reduce((n, s) => n + s.value, 0n)
        const rest = totalValue > covered ? totalValue - covered : 0n
        if (rest > 0n) slices.push({item: null, value: rest, color: GRAY})
    }
    return slices
}
