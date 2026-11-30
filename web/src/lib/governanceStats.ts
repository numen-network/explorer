import type {Share} from './format'
import type {GovernanceStatRow} from './gql'
import {activeIssuanceOf} from './referendum'

const TURNOUT_SCALE = 10n ** 18n

export interface TrackCountRow {
    id: string
    name: string
    count: number
}

export interface TrackTurnoutRow {
    id: string
    name: string
    share: Share
}

export interface ReferendumStatPoint {
    index: number
    directVoters: number
    delegatedVoters: number
    directCapital: string
    delegatedCapital: string
    directVotes: string
    delegatedVotes: string
    turnout: Share
}

export interface GovernanceStatsView {
    all: number
    counts: Record<string, number>
    trackCounts: TrackCountRow[]
    trackTurnouts: TrackTurnoutRow[]
    finishedCount: number
    finished: ReferendumStatPoint[]
}

export function buildGovernanceStats(tracks: {id: string; name: string}[], rows: GovernanceStatRow[], selectedTrack: string): GovernanceStatsView {
    const counts: Record<string, number> = Object.fromEntries(tracks.map(t => [t.id, 0]))
    for (const r of rows) counts[r.track.id] = (counts[r.track.id] ?? 0) + 1

    const trackCounts = tracks
        .map(t => ({id: t.id, name: t.name, count: counts[t.id] ?? 0}))
        .sort((a, b) => b.count - a.count)

    const ended = rows.filter(r => r.status !== 'Ongoing').reverse()
    const byTrack = new Map<string, bigint[]>()
    for (const r of ended) {
        const electorate = activeIssuanceOf(r)
        const capital = BigInt(r.directCapital) + BigInt(r.delegatedCapital)
        const scaled = electorate > 0n ? (capital * TURNOUT_SCALE) / electorate : 0n
        const list = byTrack.get(r.track.id)
        if (list) list.push(scaled)
        else byTrack.set(r.track.id, [scaled])
    }

    const trackTurnouts: TrackTurnoutRow[] = tracks.map(t => {
        const list = byTrack.get(t.id)
        if (!list || list.length === 0) return {id: t.id, name: t.name, share: [0n, 1n]}
        return {id: t.id, name: t.name, share: [list.reduce((s, v) => s + v, 0n), BigInt(list.length) * TURNOUT_SCALE]}
    })

    const toPoint = (r: GovernanceStatRow): ReferendumStatPoint => {
        const electorate = activeIssuanceOf(r)
        const capital = BigInt(r.directCapital) + BigInt(r.delegatedCapital)
        return {
            index: r.index,
            directVoters: r.directVoters,
            delegatedVoters: r.delegatedVoters,
            directCapital: r.directCapital,
            delegatedCapital: r.delegatedCapital,
            directVotes: r.directVotes,
            delegatedVotes: r.delegatedVotes,
            turnout: electorate > 0n ? [capital, electorate] : [0n, 1n],
        }
    }

    const filtered = selectedTrack ? ended.filter(r => r.track.id === selectedTrack) : ended
    return {
        all: rows.length,
        counts,
        trackCounts,
        trackTurnouts,
        finishedCount: ended.length,
        finished: filtered.map(toPoint),
    }
}
