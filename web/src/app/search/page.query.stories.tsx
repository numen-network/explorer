import {encode} from '@subsquid/ss58'
import type {StoryObj} from '@storybook/nextjs-vite'
import {expect} from 'storybook/test'
import {
    governanceShortcut,
    isRawHexPayload,
    matchedIdentityField,
    nextHexPrefix,
    normalizeH160,
    normalizeH256,
    parseFormattedInt32,
    parseHeightIndex,
    parseHexPrefix,
    parseMultisigOpQuery,
    parseNftItemQuery,
    parseSearchShortcut,
    parseSelector,
    splitSubIdentityQuery,
} from '@/lib/search'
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

const CONTRACT_A = '0x000000000000000000000000000000000000c001'
const CONTRACT_B = '0x000000000000000000000000000000000000c002'
const ERC20_TRANSFER_TOPIC = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef'
const ERC20_TRANSFER_SEL = '0xa9059cbb'
const RAW_CALLDATA = '0x' + '1234'.repeat(20)
const OP_ID = `${PEOPLE[0].id}-${HASH}-100-1`

export const CommaHeightRedirects = pageStory({}, {searchParams: {q: '732,817'}, redirect: '/block/732817'})

export const HashCommaHeightRedirects = pageStory({}, {searchParams: {q: '#732,817'}, redirect: '/block/732817'})

export const BlockShortcutRedirects = pageStory({}, {searchParams: {q: 'block #123,456'}, redirect: '/block/123456'})

export const EventShortcutRedirects = pageStory({}, {searchParams: {q: 'event 69254-12'}, redirect: '/event/69254-12'})

export const HeightIndexEventRedirects = pageStory(
    {extrinsics: [], events: [{id: '0000069254-00000-000012', indexInBlock: 12, pallet: 'Balances', method: 'Deposit', phase: 'Finalization', block: {height: 69254}}]},
    {searchParams: {q: '69254-12'}, redirect: '/event/69254-12'}
)

export const SquidPaddedExtrinsicRedirects = pageStory(
    {extrinsics: [{id: '0000069254-47905-000001', indexInBlock: 1, pallet: 'Balances', method: 'transfer_keep_alive', success: true, block: {height: 69254}}], events: []},
    {searchParams: {q: '0000069254-47905-000001'}, redirect: '/extrinsic/69254-1'}
)

export const ChildBountyShortcutRedirects = pageStory({}, {searchParams: {q: 'child bounty 3-1'}, redirect: '/bounty/3?tab=children'})

export const TrackShortcutRedirects = pageStory({}, {searchParams: {q: 'track 30'}, redirect: '/governance?track=30'})

export const RuntimeShortcutRedirects = pageStory({}, {searchParams: {q: 'v10200'}, redirect: '/runtime?tab=upgrades'})

export const SessionShortcutRedirects = pageStory({}, {searchParams: {q: 'session 42'}, redirect: '/validators?tab=sessions'})

export const RegistrarShortcutRedirects = pageStory({}, {searchParams: {q: 'registrar #0'}, redirect: '/identity?tab=registrars'})

export const NftItemRedirects = pageStory(
    {nftCollectionById: {id: STONES_NFT.id, standard: 'ERC721', name: 'Genesis Stones', symbol: 'STONE'}, nftTokenById: {tokenId: '42', owner: CONTRACT_A, totalSupply: null, holderCount: 1, transferCount: 3}},
    {searchParams: {q: `${STONES_NFT.id}/42`}, redirect: `/nft/${STONES_NFT.id}/42`}
)

export const MultisigOpIdRedirects = pageStory({}, {searchParams: {q: OP_ID.toUpperCase().replace(/^0X/, '0x').replace(/-0X/, '-0x')}, redirect: `/multisig/${encodeURIComponent(OP_ID)}`})

export const BareH160Redirects = pageStory(
    {tokens: [], nftCollections: []},
    {searchParams: {q: CONTRACT_A.slice(2)}, redirect: `/address/${CONTRACT_A}`}
)

export const WorkHashRedirects = pageStory(
    lookups({
        blocks: ({where}: {where?: {OR?: object}}) => (where?.OR ? [{height: 8181, hash: '0x' + '11'.repeat(32), workHash: HASH}] : base.blocks({where})),
    }),
    {searchParams: {q: HASH}, redirect: '/block/8181'}
)

export const RuntimeCodeHashRedirects = pageStory(
    lookups({runtimeCodeById: {id: HASH, specName: 'numen-runtime', specVersion: 10200, referenda: []}}),
    {searchParams: {q: HASH}, redirect: '/runtime?tab=upgrades'}
)

export const ScheduledTaskHashRedirects = pageStory(
    lookups({scheduledTasks: [{id: '0000010000-00000-000001', when: 12000, index: 0, status: 'Scheduled', callPallet: 'System', callMethod: 'set_code', referendum: null}]}),
    {searchParams: {q: HASH}, redirect: '/scheduler'}
)

export const EvmLogTopic0SingleRedirects = pageStory(
    lookups({evmLogs: [{address: CONTRACT_A}]}),
    {searchParams: {q: ERC20_TRANSFER_TOPIC}, redirect: `/address/${CONTRACT_A}?tab=events&event=${ERC20_TRANSFER_TOPIC}`}
)

export const EvmLogTopic0Multiple: StoryObj = {
    ...pageStory(lookups({evmLogs: [{address: CONTRACT_A}, {address: CONTRACT_B}, {address: CONTRACT_A}]}), {searchParams: {q: ERC20_TRANSFER_TOPIC}}),
    play: async ({canvas, canvasElement}) => {
        const links = [...canvasElement.querySelectorAll<HTMLAnchorElement>('a[href^="/address/"]')]
        expect(links.map(a => a.getAttribute('href'))).toEqual([
            `/address/${CONTRACT_A}?tab=events&event=${ERC20_TRANSFER_TOPIC}`,
            `/address/${CONTRACT_B}?tab=events&event=${ERC20_TRANSFER_TOPIC}`,
        ])
        expect(canvas.getAllByText('Transfer(address indexed from, address indexed to, uint256 value)')).toHaveLength(2)
        expectFits(...links)
    },
}

export const SelectorSearchTransactions: StoryObj = {
    ...pageStory(
        {
            ...hits([], []),
            evmTransactions: [
                {id: '0x' + 'aa'.repeat(32), success: true, block: {height: 50001}, inputSelector: ERC20_TRANSFER_SEL},
                {id: '0x' + 'bb'.repeat(32), success: false, block: {height: 50000}, inputSelector: ERC20_TRANSFER_SEL},
            ],
            evmTransactionsConnection: {totalCount: 2},
        },
        {searchParams: {q: ERC20_TRANSFER_SEL}}
    ),
    play: async ({canvas, canvasElement}) => {
        const links = [...canvasElement.querySelectorAll<HTMLAnchorElement>('a[href^="/tx/"]')]
        expect(links).toHaveLength(2)
        expect(canvas.getByText('Failed')).toBeVisible()
        expectFits(...links)
    },
}

export const RawHexRedirectsToDecode = pageStory(
    {},
    {searchParams: {q: RAW_CALLDATA}, redirect: `/tools?tab=decode&hex=${encodeURIComponent(RAW_CALLDATA)}`}
)

export const ParserBoundaries: StoryObj = {
    ...results('zzz', [], []),
    play: async () => {
        expect(parseFormattedInt32('0')).toEqual({value: 0, formatted: false})
        expect(parseFormattedInt32('2147483647')).toEqual({value: 2147483647, formatted: false})
        expect(parseFormattedInt32('2147483648')).toBeNull()
        expect(parseFormattedInt32('732,817')).toEqual({value: 732817, formatted: true})
        expect(parseFormattedInt32('#732,817')).toEqual({value: 732817, formatted: true})
        expect(parseFormattedInt32('#12')).toBeNull()
        expect(parseFormattedInt32('73,2817')).toBeNull()

        expect(parseHeightIndex('69254-12')).toEqual({height: 69254, index: 12})
        expect(parseHeightIndex('0000700000-47905-000001')).toEqual({height: 700000, index: 1})
        expect(parseHeightIndex('69254-')).toBeNull()

        expect(parseSearchShortcut('block #732,817')).toEqual({kind: 'block', height: 732817})
        expect(parseSearchShortcut('ev 69254-12')).toEqual({kind: 'event', height: 69254, index: 12})
        expect(parseSearchShortcut('ext 0000700000-47905-000001')).toEqual({kind: 'extrinsic', height: 700000, index: 1})
        expect(parseSearchShortcut('#12')).toEqual({kind: 'referendum', index: 12, hashOnly: true})
        expect(parseSearchShortcut('ref 12')).toEqual({kind: 'referendum', index: 12, hashOnly: false})
        expect(parseSearchShortcut('child bounty 3-1')).toEqual({kind: 'childBounty', parent: 3, child: 1})
        expect(parseSearchShortcut('bounty 3-1')).toEqual({kind: 'childBounty', parent: 3, child: 1})
        expect(parseSearchShortcut('track #30')).toEqual({kind: 'track', index: 30})
        expect(parseSearchShortcut('v10200')).toEqual({kind: 'runtime', specVersion: 10200})
        expect(parseSearchShortcut('spec 10200')).toEqual({kind: 'runtime', specVersion: 10200})
        expect(parseSearchShortcut('session 42')).toEqual({kind: 'session', index: 42})
        expect(parseSearchShortcut('registrar 0')).toEqual({kind: 'registrar', index: 0})
        expect(parseSearchShortcut('spend 5')).toEqual({kind: 'spend', index: 5, family: null})
        expect(parseSearchShortcut('local-5')).toEqual({kind: 'spend', index: 5, family: 'local'})

        expect(parseNftItemQuery(`${CONTRACT_A}/0`)).toEqual({address: CONTRACT_A, tokenId: '0'})
        expect(parseNftItemQuery(`${CONTRACT_A.slice(2)} #99`)).toEqual({address: CONTRACT_A, tokenId: '99'})
        expect(parseNftItemQuery(`${CONTRACT_A}-7`)).toEqual({address: CONTRACT_A, tokenId: '7'})
        expect(parseNftItemQuery(`${CONTRACT_A}/abc`)).toBeNull()

        expect(parseMultisigOpQuery(OP_ID)).toBe(OP_ID)
        expect(normalizeH160(CONTRACT_A.slice(2).toUpperCase())).toBe(CONTRACT_A)
        expect(normalizeH160('0x1234')).toBeNull()
        expect(normalizeH256(HASH.slice(2).toUpperCase())).toBe(HASH)
        expect(parseSelector('0xA9059CBB')).toBe(ERC20_TRANSFER_SEL)
        expect(parseSelector('0xa9059cb')).toBeNull()

        expect(parseHexPrefix('0x12345')).toBeNull()
        expect(parseHexPrefix('0x123456')).toBe('0x123456')
        expect(parseHexPrefix(CONTRACT_A)).toBeNull()
        expect(nextHexPrefix('0x123458')).toBe('0x123459')
        expect(nextHexPrefix('0x123459')).toBe('0x12345a')
        expect(nextHexPrefix('0x12345f')).toBe('0x12345g')

        expect(isRawHexPayload('0x010203')).toBe(false)
        expect(isRawHexPayload('0x01020304')).toBe(true)
        expect(isRawHexPayload('0x010203040')).toBe(false)
        expect(isRawHexPayload(CONTRACT_A)).toBe(false)
        expect(isRawHexPayload(HASH)).toBe(false)

        expect(splitSubIdentityQuery('Polaris Guild / payouts')).toEqual({superPart: 'Polaris Guild', subPart: 'payouts'})
        expect(splitSubIdentityQuery('/payouts')).toBeNull()
        expect(splitSubIdentityQuery('Polaris/')).toBeNull()

        expect(matchedIdentityField({identityDisplay: 'FD', identityDiscord: 'fd3dpass'}, 'fd3dpass')).toEqual({label: 'Discord', value: 'fd3dpass'})
        expect(matchedIdentityField({identityDisplay: 'FD', identityDiscord: 'fd3dpass'}, 'fd')).toBeNull()
    },
}
