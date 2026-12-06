import type {Verdict} from '@/components/JudgementBadge'
import type {Phase} from '@/lib/referendum'

export const SUGGEST_LIMIT = 5

export type SuggestItem =
    | {kind: 'block'; id: string; href: string; height: number; hash: string}
    | {kind: 'extrinsic'; id: string; href: string; height: number; indexInBlock: number; pallet: string; method: string; success: boolean}
    | {kind: 'evmTx'; id: string; href: string; hash: string; height: number; success: boolean}
    | {kind: 'account'; id: string; href: string; hex: string; addr: string; label: string | null; username: string | null; verdict: Verdict | null; note?: string}
    | {kind: 'evmAddress'; id: string; href: string; address: string; isContract: boolean}
    | {kind: 'token'; id: string; href: string; address: string; name: string | null; symbol: string | null; pairLabel: string | null}
    | {kind: 'nft'; id: string; href: string; address: string; name: string | null; symbol: string | null; standard: string}
    | {kind: 'referendum'; id: string; href: string; index: number; title: string; excerpt: string | null; track: string; phase: Phase; note?: string}
    | {kind: 'bounty'; id: string; href: string; index: number; label: string; value: string; status: string}
    | {kind: 'preimage'; id: string; href: string; hash: string}

export interface SuggestGroup {
    key: string
    label: string
    total: number
    moreHref: string | null
    items: SuggestItem[]
}

export interface SearchSuggestResponse {
    query: string
    highlight: string
    groups: SuggestGroup[]
    total: number
    allHref: string | null
    decimals: number
    symbol: string
}
