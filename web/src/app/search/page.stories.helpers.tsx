import {expect} from 'storybook/test'
import type {ChainProps} from '@/lib/chain'
import {GENESIS_HASH, PEOPLE, acct, base, chainInfo, identity, numn, paged} from '../../../../mock/fixtures.js'
import {type Play} from '../../../.storybook/fit'
import {pageStory} from '../../../.storybook/page'

export const CHAIN: ChainProps = {...chainInfo, chain: chainInfo.name, genesis: GENESIS_HASH}

interface Token {
    id: string
    name: string | null
    symbol: string | null
}

export interface NftHit {
    id: string
    standard: string
    name: string | null
    symbol: string | null
}

export interface ReferendumHit {
    index: number
    title: string | null
    description: string | null
    status: string
    decidingSince: number | null
    confirmingSince: number | null
    inQueue: boolean | null
    timeline: unknown
    track: {id: string; name: string}
}

export interface BountyHit {
    index: number
    description: string | null
    value: string
    status: string
}

export interface ChildBountyHit {
    id: string
    childIndex: number
    description: string | null
    value: string
    status: string
    parent: {index: number; description: string | null}
}

export const hits = (
    accounts: object[],
    tokens: Token[],
    nftCollections: NftHit[] = [],
    referendums: ReferendumHit[] = [],
    bounties: BountyHit[] = [],
    extra: Record<string, unknown> = {}
) => ({
    accounts: paged(accounts),
    accountsConnection: {totalCount: accounts.length},
    tokens: paged(tokens),
    tokensConnection: {totalCount: tokens.length},
    nftCollections: paged(nftCollections),
    nftCollectionsConnection: {totalCount: nftCollections.length},
    referendums: paged(referendums),
    referendumsConnection: {totalCount: referendums.length},
    bounties: paged(bounties),
    bountiesConnection: {totalCount: bounties.length},
    ...extra,
})

export const hexPrefixHits = (overrides: Record<string, unknown> = {}) => ({
    blocks: ({where}: {where?: {OR?: object}}) => (where?.OR ? [] : base.blocks({where})),
    extrinsics: [],
    evmAddresses: [],
    evmAddressesConnection: {totalCount: 0},
    evmTransactions: [],
    evmTransactionsConnection: {totalCount: 0},
    preimages: [],
    preimagesConnection: {totalCount: 0},
    ...hits([], []),
    ...overrides,
})

export const results = (
    q: string,
    accounts: object[],
    tokens: Token[],
    searchParams = {},
    nftCollections: NftHit[] = [],
    referendums: ReferendumHit[] = [],
    bounties: BountyHit[] = [],
    extra: Record<string, unknown> = {}
) => pageStory(hits(accounts, tokens, nftCollections, referendums, bounties, extra), {searchParams: {q, ...searchParams}})

export const tokenAt = (n: number, name: string | null, symbol: string | null): Token => ({id: '0x' + n.toString(16).padStart(40, '0'), name, symbol})

export const referendumAt = (index: number, title: string | null, traits: Partial<ReferendumHit> = {}): ReferendumHit => ({
    index,
    title,
    description: null,
    status: 'Ongoing',
    decidingSince: 100_000,
    confirmingSince: null,
    inQueue: false,
    timeline: [],
    track: {id: '31', name: 'medium_spender'},
    ...traits,
})

export const bountyAt = (index: number, description: string | null, traits: Partial<BountyHit> = {}): BountyHit => ({
    index,
    description,
    value: numn(20_000 + index * 2_500),
    status: 'Active',
    ...traits,
})

export const childBountyAt = (parentIndex: number, childIndex: number, description: string | null, traits: Partial<ChildBountyHit> = {}): ChildBountyHit => ({
    id: `${parentIndex}-${childIndex}`,
    childIndex,
    description,
    value: numn(10_000 + childIndex * 1_500),
    status: 'Active',
    parent: {index: parentIndex, description: null},
    ...traits,
})

export const WTMR: Token = {id: '0xa1795b3c6f74866c7def1df390f9e2e403dca2e9', name: 'Wrapped WTMR', symbol: 'wWTMR'}
export const NOVA = tokenAt(0x0a7a, 'Nova Points', 'NOVA')
export const GRANT_REF = referendumAt(18, 'Fund Q4 Nova Grants', {description: 'Allocate treasury funds for Nova developer grants.'})
export const AUDIT_BOUNTY = bountyAt(5, 'Nova security and audit bounty', {value: numn(120_000)})

export const named = (n: number, display: string) => acct(100 + n, identity(display))

export const WTMRS = [WTMR, tokenAt(0x5c4a, 'WTMR Liquidity Share', 'WTMR-LP')]

// more of each kind than one page holds, and a different number of pages each
export const SCANNERS = Array.from({length: 45}, (_, i) => named(10 + i, `Scanner ${String(i + 1).padStart(2, '0')}`))
export const SCAN_TOKENS = Array.from({length: 65}, (_, i) => tokenAt(0x1000 + i, `Scan Token ${i + 1}`, `SCN${i + 1}`))
export const SCAN_REFERENDA = Array.from({length: 45}, (_, i) =>
    referendumAt(100 - i, `Scan Proposal ${String(i + 1).padStart(2, '0')}`, {
        description: `Details for scan proposal ${i + 1} across network nodes.`,
        status: i % 3 === 0 ? 'Ongoing' : i % 3 === 1 ? 'Approved' : 'Rejected',
        timeline: i % 3 === 1 ? [{name: 'Scheduler.Dispatched', error: null}] : [],
    })
)
export const SCAN_BOUNTIES = Array.from({length: 45}, (_, i) =>
    bountyAt(50 - i, `Scan Bounty ${String(i + 1).padStart(2, '0')}`, {
        status: i % 3 === 0 ? 'Active' : i % 3 === 1 ? 'PendingPayout' : 'Proposed',
    })
)

// every link on the pager keeps the query and the tab it pages
export const pagesTab = (tab: string, pages: number): Play => async ({canvas, canvasElement}) => {
    const links = [...canvasElement.querySelectorAll<HTMLAnchorElement>('[data-slot=pagination] a[href]')]
    expect(links.length).toBeGreaterThan(0)
    for (const link of links) expect(Object.fromEntries(new URL(link.href).searchParams)).toMatchObject({q: 'scan', tab})
    expect(canvas.getByRole('link', {name: `last page, page ${pages}`})).toBeVisible()
}

export const long = (searchParams = {}) =>
    results(
        'display',
        [{...PEOPLE[7], username: 'longestdisplayusernamehere.numen'}, named(4, 'thirtytwobytedisplaywithnospaces'), acct(205, {username: 'displaythirtytwobyteusername.nmn'})],
        [tokenAt(0x10, 'A token name long enough to push the address off the row on a phone', 'LONGSYMBOLTOKEN')],
        searchParams
    )
