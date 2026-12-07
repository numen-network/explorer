import {encode} from '@subsquid/ss58'
import type {StoryObj} from '@storybook/nextjs-vite'
import {expect} from 'storybook/test'
import {governanceShortcut} from '@/lib/search'
import {ss58Encode, ss58TryDecode} from '@/lib/ss58'
import {PEOPLE, base, chainInfo} from '../../../../mock/fixtures.js'
import {nftCollection} from '../../../../mock/fixtures/evm.js'
import {expectFits} from '../../../.storybook/fit'
import {pageMeta, pageStory} from '../../../.storybook/page'
import SearchPage from './page'
import {AUDIT_BOUNTY, GRANT_REF, NOVA, hits, referendumAt, results} from './page.stories.helpers'

export default {title: 'Pages/Search/Query', ...pageMeta(SearchPage)}

export const NoQuery = pageStory({})

export const NothingFound = results('zzz', [], [])

// a query that matches one thing anywhere opens it
export const OneAccountRedirects = pageStory(hits([PEOPLE[5]], []), {searchParams: {q: 'nova fund'}, redirect: `/account/${ss58Encode(PEOPLE[5].id, chainInfo.ss58)}`})

export const OneTokenRedirects = pageStory(hits([], [NOVA]), {searchParams: {q: 'nova points'}, redirect: `/token/${NOVA.id}`})

const STONES_NFT = nftCollection(0, 'ERC721')

export const OneNftRedirects = pageStory(hits([], [], [STONES_NFT]), {searchParams: {q: 'genesis stones'}, redirect: `/nft/${STONES_NFT.id}`})

export const OneReferendumRedirects = pageStory(hits([], [], [], [GRANT_REF]), {searchParams: {q: 'q4 nova grants'}, redirect: `/referendum/${GRANT_REF.index}`})

export const OneBountyRedirects = pageStory(hits([], [], [], [], [AUDIT_BOUNTY]), {searchParams: {q: 'audit bounty'}, redirect: `/bounty/${AUDIT_BOUNTY.index}`})

export const H160NftRedirects = pageStory(
    {tokens: [], nftCollections: [{id: STONES_NFT.id}]},
    {searchParams: {q: STONES_NFT.id}, redirect: `/nft/${STONES_NFT.id}`}
)

export const HashPrefixRedirects = pageStory({}, {searchParams: {q: '#12'}, redirect: '/referendum/12'})

export const RefShortcutRedirects = pageStory({}, {searchParams: {q: 'ref 12'}, redirect: '/referendum/12'})

export const BountyShortcutRedirects = pageStory({}, {searchParams: {q: 'bounty 3'}, redirect: '/bounty/3'})

export const ShortcutParsing: StoryObj = {
    ...results('ref12', [], []),
    play: async ({canvas}) => {
        expect(canvas.getByText(/^Nothing found/)).toBeVisible()
        expect(governanceShortcut('#12')).toBe('/referendum/12')
        expect(governanceShortcut('#012')).toBe('/referendum/12')
        expect(governanceShortcut('ref 12')).toBe('/referendum/12')
        expect(governanceShortcut('Ref #12')).toBe('/referendum/12')
        expect(governanceShortcut('referendum #0')).toBe('/referendum/0')
        expect(governanceShortcut('bounty 3')).toBe('/bounty/3')
        expect(governanceShortcut('Bounty #3')).toBe('/bounty/3')
        expect(governanceShortcut('ref12')).toBeNull()
        expect(governanceShortcut('bounty3')).toBeNull()
        expect(governanceShortcut('#999999999999')).toBeNull()
    },
}

const HASH = '0x' + 'ab'.repeat(32)
const lookups = (overrides: object = {}) => ({
    blocks: ({where}: {where?: {OR?: object}}) => (where?.OR ? [] : base.blocks({where})),
    extrinsics: [],
    evmTransactions: [],
    accountById: null,
    ...hits([], []),
    ...overrides,
})

const REF_A = referendumAt(19, 'Resubmitted treasury proposal', {description: 'Second attempt with the same proposal call.'})
const REF_B = referendumAt(14, 'Original treasury proposal', {status: 'Rejected', description: 'First attempt rejected during voting.'})

export const ProposalHashRedirects = pageStory(lookups({referendums: [REF_A]}), {searchParams: {q: HASH}, redirect: `/referendum/${REF_A.index}`})

export const ProposalHashMultiple: StoryObj = {
    ...pageStory(lookups({referendums: [REF_A, REF_B]}), {searchParams: {q: HASH}}),
    play: async ({canvasElement}) => {
        const links = [...canvasElement.querySelectorAll<HTMLAnchorElement>('a[href^="/referendum/"]')]
        expect(links.map(a => a.getAttribute('href'))).toEqual(['/referendum/19', '/referendum/14'])
        expectFits(...links)
    },
}

// repeated metadata actions on the same referendum still resolve to that one referendum
export const TextHashRedirects = pageStory(
    lookups({metadataActions: [{referendum: REF_A}, {referendum: REF_A}]}),
    {searchParams: {q: HASH}, redirect: `/referendum/${REF_A.index}?tab=text`}
)

export const TextHashMultiple: StoryObj = {
    ...pageStory(lookups({metadataActions: [{referendum: REF_B}, {referendum: REF_A}, {referendum: REF_B}]}), {searchParams: {q: HASH}}),
    play: async ({canvasElement}) => {
        const links = [...canvasElement.querySelectorAll<HTMLAnchorElement>('a[href^="/referendum/"]')]
        expect(links.map(a => a.getAttribute('href'))).toEqual(['/referendum/19?tab=text', '/referendum/14?tab=text'])
    },
}

// a single multisig operation sharing the call hash goes straight to its operation page
export const MultisigCallHashSingleRedirects = pageStory(
    lookups({multisigOps: [{id: `${PEOPLE[0].id}-${HASH}-100-1`, multisig: PEOPLE[0]}]}),
    {searchParams: {q: HASH}, redirect: `/multisig/${PEOPLE[0].id}-${HASH}-100-1`}
)

// repeated operations on the same multisig account still resolve directly to that account's multisig tab
export const MultisigCallHashRedirects = pageStory(
    lookups({multisigOps: [{id: 'op-1', multisig: PEOPLE[0]}, {id: 'op-2', multisig: PEOPLE[0]}]}),
    {searchParams: {q: HASH}, redirect: `/account/${ss58Encode(PEOPLE[0].id, chainInfo.ss58)}?tab=multisig`}
)

export const MultisigCallHashMultiple: StoryObj = {
    ...pageStory(lookups({multisigOps: [{id: 'op-1', multisig: PEOPLE[0]}, {id: 'op-2', multisig: PEOPLE[1]}]}), {searchParams: {q: HASH}}),
    play: async ({canvasElement}) => {
        const links = [...canvasElement.querySelectorAll<HTMLAnchorElement>('a[href^="/account/"]')]
        expect(links.map(a => a.getAttribute('href'))).toEqual([
            `/account/${ss58Encode(PEOPLE[0].id, chainInfo.ss58)}?tab=multisig`,
            `/account/${ss58Encode(PEOPLE[1].id, chainInfo.ss58)}?tab=multisig`,
        ])
    },
}

export const PreimageHashRedirects = pageStory(lookups({preimages: [{id: '0000100000-00000-000001'}]}), {
    searchParams: {q: HASH},
    redirect: `/preimages?q=${HASH}`,
})

// a 32 byte hex that is no block, extrinsic, governance hash or transaction opens the account it names
export const HashOfAnAccountRedirects = pageStory(lookups({accountById: {id: HASH}}), {searchParams: {q: HASH}, redirect: `/account/${ss58Encode(HASH, chainInfo.ss58)}`})

export const HashNothingFound: StoryObj = {
    ...pageStory(lookups(), {searchParams: {q: HASH}}),
    play: async ({canvas}) => {
        expect(canvas.getByText(/^Nothing found/)).toBeVisible()
        expectFits(canvas.getByRole('heading', {level: 1}))
    },
}

// a 32-byte ss58 address under any prefix redirects to the canonical Numen account url
export const ForeignSs58Redirects = pageStory(hits([], []), {
    searchParams: {q: ss58Encode(PEOPLE[5].id, 42)},
    redirect: `/account/${ss58Encode(PEOPLE[5].id, chainInfo.ss58)}`,
})

const SS58_33_BYTES = encode({prefix: chainInfo.ss58, bytes: new Uint8Array(33).fill(0x22)})

// valid-checksum ss58 payloads other than 32 bytes do not redirect to an account page
export const Non32ByteSs58NotRedirected: StoryObj = {
    ...results(SS58_33_BYTES, [], []),
    play: async ({canvas}) => {
        expect(canvas.getByText(/^Nothing found/)).toBeVisible()
        expectFits(canvas.getByRole('heading', {level: 1}))
        for (const prefix of [0, 2, 42, chainInfo.ss58]) {
            const addr = ss58Encode(PEOPLE[5].id, prefix)
            expect(ss58TryDecode(addr)).toBe(PEOPLE[5].id)
            expect(ss58TryDecode(addr, prefix)).toBe(PEOPLE[5].id)
            expect(ss58TryDecode(addr, prefix === 0 ? 42 : 0)).toBeNull()
        }
        for (const len of [1, 2, 4, 8, 33]) {
            const payload = new Uint8Array(len).fill(0x22)
            for (const prefix of [42, chainInfo.ss58]) {
                const shortOrLong = encode({prefix, bytes: payload})
                expect(ss58TryDecode(shortOrLong)).toBeNull()
                expect(ss58TryDecode(shortOrLong, prefix)).toBeNull()
            }
        }
    },
}
