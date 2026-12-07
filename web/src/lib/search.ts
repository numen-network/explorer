import {parseUint256} from './nft'

const MAX_INT32 = 2_147_483_647
const REF_SHORTCUT = /^(?:#|(?:ref|referendum)(?:\s+#?|\s*#))\s*(\d+)$/i
const BOUNTY_SHORTCUT = /^bounty(?:\s+#?|\s*#)\s*(\d+)$/i
const CHILD_BOUNTY_SHORTCUT = /^(?:child\s*bounty|bounty)(?:\s+#?|\s*#)\s*(\d+)-(\d+)$/i
const BLOCK_SHORTCUT = /^(?:block|blk)(?:\s+#?|\s*#)\s*([\d,]+)$/i
const EXTRINSIC_SHORTCUT = /^(?:ext|extrinsic)\s+(\d+(?:-[0-9a-fA-F]{5})?-\d+)$/i
const EVENT_SHORTCUT = /^(?:ev|event)\s+(\d+(?:-[0-9a-fA-F]{5})?-\d+)$/i
const TRACK_SHORTCUT = /^track(?:\s+#?|\s*#)\s*(\d+)$/i
const RUNTIME_SHORTCUT = /^(?:(?:spec|runtime)(?:\s+#?|\s*#)|\bv)\s*(\d+)$/i
const SESSION_SHORTCUT = /^session(?:\s+#?|\s*#)\s*(\d+)$/i
const REGISTRAR_SHORTCUT = /^registrar(?:\s+#?|\s*#)\s*(\d+)$/i
const SPEND_SHORTCUT = /^(?:spend(?:\s+#?|\s*#)|(local|spend)-)\s*(\d+)$/i
const EXTRINSIC_ID = /^(\d+)-(\d+)$/
const SQUID_PADDED_ID = /^(\d{10})-[0-9a-fA-F]{5}-(\d{6})$/
const COMMA_INT = /^#?(\d{1,3}(?:,\d{3})+)$/
const NFT_ITEM_QUERY = /^(?:0x)?([0-9a-fA-F]{40})\s*(?:\/|#|-)\s*(\d+)$/
const MULTISIG_OP_ID = /^(0x[0-9a-fA-F]{64})-(0x[0-9a-fA-F]{64})-(\d+)-(\d+)$/
const BARE_H160 = /^[0-9a-fA-F]{40}$/
const BARE_H256 = /^[0-9a-fA-F]{64}$/
const SELECTOR_HEX = /^0x[0-9a-fA-F]{8}$/
const PREFIX_HEX = /^0x[0-9a-fA-F]{6,63}$/
const RAW_HEX_BYTES = /^0x(?:[0-9a-fA-F]{2}){4,}$/

export interface GovernanceShortcut {
    kind: 'referendum' | 'bounty'
    index: number
}

export type SearchShortcut =
    | {kind: 'block'; height: number}
    | {kind: 'extrinsic'; height: number; index: number}
    | {kind: 'event'; height: number; index: number}
    | {kind: 'referendum'; index: number; hashOnly: boolean}
    | {kind: 'bounty'; index: number}
    | {kind: 'childBounty'; parent: number; child: number}
    | {kind: 'track'; index: number}
    | {kind: 'runtime'; specVersion: number}
    | {kind: 'session'; index: number}
    | {kind: 'registrar'; index: number}
    | {kind: 'spend'; index: number; family: 'local' | 'spend' | null}

export function parseInt32(raw: string): number | null {
    if (!/^\d+$/.test(raw)) return null
    const n = Number(raw)
    return Number.isSafeInteger(n) && n <= MAX_INT32 ? n : null
}

/** Parses plain integers or thousand-separated integers like 732,817 and #732,817. */
export function parseFormattedInt32(raw: string): {value: number; formatted: boolean} | null {
    const plain = parseInt32(raw)
    if (plain != null) return {value: plain, formatted: false}
    const comma = COMMA_INT.exec(raw)
    if (!comma) return null
    const value = parseInt32(comma[1].replace(/,/g, ''))
    return value != null ? {value, formatted: true} : null
}

export function parseHeightIndex(raw: string): {height: number; index: number} | null {
    const m = EXTRINSIC_ID.exec(raw) ?? SQUID_PADDED_ID.exec(raw)
    if (!m) return null
    const height = parseInt32(m[1])
    const index = parseInt32(m[2])
    return height != null && index != null ? {height, index} : null
}

export function parseExtrinsicId(raw: string): {height: number; index: number} | null {
    return parseHeightIndex(raw)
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

export function parseSearchShortcut(raw: string): SearchShortcut | null {
    const q = raw.trim()

    const block = BLOCK_SHORTCUT.exec(q)
    if (block) {
        const height = parseInt32(block[1].replace(/,/g, ''))
        return height != null ? {kind: 'block', height} : null
    }

    const ext = EXTRINSIC_SHORTCUT.exec(q)
    if (ext) {
        const parsed = parseHeightIndex(ext[1])
        return parsed ? {kind: 'extrinsic', ...parsed} : null
    }

    const ev = EVENT_SHORTCUT.exec(q)
    if (ev) {
        const parsed = parseHeightIndex(ev[1])
        return parsed ? {kind: 'event', ...parsed} : null
    }

    const child = CHILD_BOUNTY_SHORTCUT.exec(q)
    if (child) {
        const parent = parseInt32(child[1])
        const sub = parseInt32(child[2])
        return parent != null && sub != null ? {kind: 'childBounty', parent, child: sub} : null
    }

    const ref = REF_SHORTCUT.exec(q)
    if (ref) {
        const index = parseInt32(ref[1])
        return index != null ? {kind: 'referendum', index, hashOnly: q.startsWith('#')} : null
    }

    const bounty = BOUNTY_SHORTCUT.exec(q)
    if (bounty) {
        const index = parseInt32(bounty[1])
        return index != null ? {kind: 'bounty', index} : null
    }

    const track = TRACK_SHORTCUT.exec(q)
    if (track) {
        const index = parseInt32(track[1])
        return index != null ? {kind: 'track', index} : null
    }

    const runtime = RUNTIME_SHORTCUT.exec(q)
    if (runtime) {
        const specVersion = parseInt32(runtime[1])
        return specVersion != null ? {kind: 'runtime', specVersion} : null
    }

    const session = SESSION_SHORTCUT.exec(q)
    if (session) {
        const index = parseInt32(session[1])
        return index != null ? {kind: 'session', index} : null
    }

    const registrar = REGISTRAR_SHORTCUT.exec(q)
    if (registrar) {
        const index = parseInt32(registrar[1])
        return index != null ? {kind: 'registrar', index} : null
    }

    const spend = SPEND_SHORTCUT.exec(q)
    if (spend) {
        const index = parseInt32(spend[2])
        const fam = spend[1]?.toLowerCase()
        const family = fam === 'local' || fam === 'spend' ? fam : null
        return index != null ? {kind: 'spend', index, family} : null
    }

    return null
}

export function parseNftItemQuery(raw: string): {address: string; tokenId: string} | null {
    const m = NFT_ITEM_QUERY.exec(raw.trim())
    if (!m) return null
    const tokenId = parseUint256(m[2])
    if (tokenId == null) return null
    return {address: `0x${m[1].toLowerCase()}`, tokenId}
}

export function parseMultisigOpQuery(raw: string): string | null {
    const m = MULTISIG_OP_ID.exec(raw.trim())
    if (!m) return null
    return `${m[1].toLowerCase()}-${m[2].toLowerCase()}-${m[3]}-${m[4]}`
}

export function normalizeH160(raw: string): string | null {
    if (/^0x[0-9a-fA-F]{40}$/.test(raw)) return raw.toLowerCase()
    if (BARE_H160.test(raw)) return `0x${raw.toLowerCase()}`
    return null
}

export function normalizeH256(raw: string): string | null {
    if (/^0x[0-9a-fA-F]{64}$/.test(raw)) return raw.toLowerCase()
    if (BARE_H256.test(raw)) return `0x${raw.toLowerCase()}`
    return null
}

export function parseSelector(raw: string): string | null {
    return SELECTOR_HEX.test(raw) ? raw.toLowerCase() : null
}

export function parseHexPrefix(raw: string): string | null {
    if (!PREFIX_HEX.test(raw) || raw.length === 42) return null
    return raw.toLowerCase()
}

/** Upper exclusive bound for a lowercase hex prefix B-tree range scan. */
export function nextHexPrefix(prefix: string): string {
    const last = prefix.slice(-1)
    const next = last === '9' ? 'a' : String.fromCharCode(last.charCodeAt(0) + 1)
    return `${prefix.slice(0, -1)}${next}`
}

export function isRawHexPayload(raw: string): boolean {
    return RAW_HEX_BYTES.test(raw) && raw.length !== 42 && raw.length !== 66
}

export function splitSubIdentityQuery(raw: string): {superPart: string; subPart: string} | null {
    const slash = raw.indexOf('/')
    if (slash <= 0 || slash === raw.length - 1) return null
    const superPart = raw.slice(0, slash).trim()
    const subPart = raw.slice(slash + 1).trim()
    if (!superPart || !subPart) return null
    return {superPart, subPart}
}

export interface AccountIdentityFields {
    identityDisplay?: string | null
    identitySubName?: string | null
    identitySuper?: {identityDisplay?: string | null} | null
    username?: string | null
    identityBio?: string | null
    identityWeb?: string | null
    identityEmail?: string | null
    identityGithub?: string | null
    identityMatrix?: string | null
    identityX?: string | null
    identityTelegram?: string | null
    identityDiscord?: string | null
}

const EXTRA_IDENTITY_FIELDS: [key: keyof AccountIdentityFields, label: string][] = [
    ['identityEmail', 'Email'],
    ['identityWeb', 'Web'],
    ['identityGithub', 'GitHub'],
    ['identityX', 'X'],
    ['identityTelegram', 'Telegram'],
    ['identityDiscord', 'Discord'],
    ['identityMatrix', 'Matrix'],
    ['identityBio', 'Bio'],
]

export function matchedIdentityField(acc: AccountIdentityFields, query: string): {label: string; value: string} | null {
    const q = query.trim().toLowerCase()
    if (!q) return null
    const primary = [acc.identityDisplay, acc.identitySubName, acc.identitySuper?.identityDisplay, acc.username]
    if (primary.some(v => typeof v === 'string' && v.toLowerCase().includes(q))) return null
    const split = splitSubIdentityQuery(q)
    if (
        split &&
        acc.identitySuper?.identityDisplay?.toLowerCase().includes(split.superPart) &&
        acc.identitySubName?.toLowerCase().includes(split.subPart)
    ) {
        return null
    }
    for (const [key, label] of EXTRA_IDENTITY_FIELDS) {
        const val = acc[key]
        if (typeof val === 'string' && val.toLowerCase().includes(q)) {
            return {label, value: matchSnippet(val, query, 80, 16) ?? val}
        }
    }
    return null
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
