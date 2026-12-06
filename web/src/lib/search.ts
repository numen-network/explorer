const MAX_INT32 = 2_147_483_647
const REF_SHORTCUT = /^(?:#|(?:ref|referendum)(?:\s+#?|\s*#))\s*(\d+)$/i
const BOUNTY_SHORTCUT = /^bounty(?:\s+#?|\s*#)\s*(\d+)$/i
const EXTRINSIC_ID = /^(\d+)-(\d+)$/

export interface GovernanceShortcut {
    kind: 'referendum' | 'bounty'
    index: number
}

export function parseInt32(raw: string): number | null {
    if (!/^\d+$/.test(raw)) return null
    const n = Number(raw)
    return Number.isSafeInteger(n) && n <= MAX_INT32 ? n : null
}

export function parseExtrinsicId(raw: string): {height: number; index: number} | null {
    const m = EXTRINSIC_ID.exec(raw)
    if (!m) return null
    const height = parseInt32(m[1])
    const index = parseInt32(m[2])
    return height != null && index != null ? {height, index} : null
}

export function parseGovernanceShortcut(raw: string): GovernanceShortcut | null {
    const q = raw.trim()
    const ref = REF_SHORTCUT.exec(q)
    if (ref) {
        const index = parseInt32(ref[1])
        return index != null ? {kind: 'referendum', index} : null
    }
    const bounty = BOUNTY_SHORTCUT.exec(q)
    if (bounty) {
        const index = parseInt32(bounty[1])
        return index != null ? {kind: 'bounty', index} : null
    }
    return null
}

export function governanceShortcut(raw: string): string | null {
    const hit = parseGovernanceShortcut(raw)
    return hit ? `/${hit.kind}/${hit.index}` : null
}

export interface TextRun {
    text: string
    match: boolean
}

export function highlightRuns(text: string, query: string): TextRun[] {
    const q = query.trim().toLowerCase()
    if (!q || !text) return text ? [{text, match: false}] : []
    const lower = text.toLowerCase()
    const runs: TextRun[] = []
    let pos = 0
    while (pos < text.length) {
        const hit = lower.indexOf(q, pos)
        if (hit === -1) {
            runs.push({text: text.slice(pos), match: false})
            break
        }
        if (hit > pos) runs.push({text: text.slice(pos, hit), match: false})
        runs.push({text: text.slice(hit, hit + q.length), match: true})
        pos = hit + q.length
    }
    return runs
}

// collapse whitespace and slide a window over the first match when it sits deep
// in a long description so the matched term stays visible even on a phone
export function matchSnippet(text: string | null | undefined, query: string, max = 140, lead = 24): string | null {
    if (!text) return null
    const flat = text.replace(/\s+/g, ' ').trim()
    if (!flat) return null
    const q = query.trim().toLowerCase()
    const hit = q ? flat.toLowerCase().indexOf(q) : -1
    if (hit === -1 || hit + q.length <= 64) {
        return flat.length > max ? `${flat.slice(0, max).trimEnd()}…` : flat
    }
    let start = Math.max(0, hit - lead)
    if (start > 0) {
        const space = flat.indexOf(' ', start)
        if (space !== -1 && space - start <= 12 && space < hit) start = space + 1
    }
    const end = Math.min(flat.length, start + max)
    const body = flat.slice(start, end).trim()
    return `${start > 0 ? '…' : ''}${body}${end < flat.length ? '…' : ''}`
}
