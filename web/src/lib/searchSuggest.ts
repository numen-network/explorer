import type {Verdict} from '@/components/JudgementBadge'
import type {Phase} from '@/lib/referendum'

export const SUGGEST_LIMIT = 5

export type SuggestItem =
    | {kind: 'block'; id: string; href: string; height: number; hash: string; note?: string}
    | {kind: 'extrinsic'; id: string; href: string; height: number; indexInBlock: number; pallet: string; method: string; success: boolean}
    | {kind: 'event'; id: string; href: string; height: number; indexInBlock: number; pallet: string; method: string; phase: string}
    | {kind: 'evmTx'; id: string; href: string; hash: string; height: number; success: boolean; method?: string | null}
    | {
          kind: 'account'
          id: string
          href: string
          hex: string
          addr: string
          label: string | null
          username: string | null
          verdict: Verdict | null
          emoji?: string
          note?: string
          matchedField?: {label: string; value: string} | null
      }
    | {kind: 'usernameAuthority'; id: string; href: string; suffix: string; usernameCount: number}
    | {kind: 'evmAddress'; id: string; href: string; address: string; isContract: boolean; label?: string | null; emoji?: string; verified?: boolean; note?: string}
    | {kind: 'token'; id: string; href: string; address: string; name: string | null; symbol: string | null; pairLabel: string | null}
    | {kind: 'nft'; id: string; href: string; address: string; name: string | null; symbol: string | null; standard: string}
    | {kind: 'nftItem'; id: string; href: string; address: string; tokenId: string; collectionName: string | null; standard: string}
    | {kind: 'referendum'; id: string; href: string; index: number; title: string; excerpt: string | null; track: string; phase: Phase; note?: string}
    | {kind: 'bounty'; id: string; href: string; index: number; childIndex?: number; label: string; value: string; status: string}
    | {kind: 'spend'; id: string; href: string; spendId: string; amount: string; status: string; referendumIndex: number | null}
    | {kind: 'preimage'; id: string; href: string; hash: string; title?: string | null; status?: string}
    | {kind: 'scheduledTask'; id: string; href: string; when: number; index: number; status: string; call: string | null; referendumIndex: number | null}
    | {kind: 'multisigOp'; id: string; href: string; opId: string; status: string; threshold: number; approvals: number; call: string | null}
    | {kind: 'track'; id: string; href: string; index: number; name: string; maxSpend: string | null}
    | {kind: 'session'; id: string; href: string; index: number; startBlock: number; endBlock: number | null; validatorCount: number}
    | {kind: 'registrar'; id: string; href: string; index: number; accountLabel: string | null; addr: string | null; retired: boolean}
    | {kind: 'callKind'; id: string; href: string; pallet: string; method: string}
    | {kind: 'eventKind'; id: string; href: string; pallet: string; method: string}
    | {kind: 'runtimeVersion'; id: string; href: string; specVersion: number; specName: string; firstBlock: number | null; note?: string}
    | {kind: 'runtimeConstant'; id: string; href: string; pallet: string; name: string; value: string}
    | {kind: 'chart'; id: string; href: string; slug: string; title: string; group: string}
    | {kind: 'page'; id: string; href: string; title: string; section: string}
    | {kind: 'decodeTool'; id: string; href: string; hex: string}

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
