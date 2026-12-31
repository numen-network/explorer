import {encode} from '@subsquid/ss58'
import type {StoryObj} from '@storybook/nextjs-vite'
import {http, HttpResponse} from 'msw'
import {expect} from 'storybook/test'
import {shortHash} from '@/lib/format'
import {
    governanceShortcut,
    highlightRuns,
    isRawHexPayload,
    matchedIdentityField,
    matchSnippet,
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
import {
    matchCharts,
    matchPages,
    matchRuntimeConstants,
    matchStaticContracts,
    matchVerifiedContracts,
    matchWellKnownAccounts,
} from '@/lib/searchCatalog'
import {clearSourcifyContractsCache} from '@/lib/sourcify'
import {ss58Encode, ss58TryDecode} from '@/lib/ss58'
import {PEOPLE, base, chainInfo} from '../../../../mock/fixtures.js'
import {nftCollection} from '../../../../mock/fixtures/evm.js'
import {expectFits} from '../../../.storybook/fit'
import {fourbyte} from '../../../.storybook/fourbyte'
import {pageMeta, pageStory} from '../../../.storybook/page'
import {sourcifyByAddress} from '../../../.storybook/sourcify'
import SearchPage from './page'
import {AUDIT_BOUNTY, CHAIN, GRANT_REF, NOVA, childBountyAt, hexPrefixHits, hits, referendumAt, results} from './page.stories.helpers'

export default {title: 'Pages/Search/Query', ...pageMeta(SearchPage)}

const HASH = '0x' + 'ab'.repeat(32)
const CONTRACT_A = '0x000000000000000000000000000000000000c001'
const CONTRACT_B = '0x000000000000000000000000000000000000c002'
const HYPERLANE_BRIDGE = '0x0cd52bf83734f86bf3c1e74b702a816001299e96'
const HYPERLANE_HOOK = '0x35e3d979512ed11e348defdb0416b9e2c9fa5272'
const TOPIC_VERIFIED_ADDR = '0x000000000000000000000000000000000000c009'
const ERC20_TRANSFER_TOPIC = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef'
const UNKNOWN_TOPIC = '0x' + 'ef'.repeat(32)
const ERC20_TRANSFER_SEL = '0xa9059cbb'
const FOURBYTE_SEL = '0xdeadbeef'
const UNKNOWN_SEL = '0xfaceb00c'
const HEX_PREFIX = '0x123456'
const SHORT_RAW_HEX = '0x010203040506'
const RAW_CALLDATA = '0x' + '1234'.repeat(20)
const OP_ID = `${PEOPLE[0].id}-${HASH}-100-1`

export const NoQuery = pageStory({})

export const NothingFound = results('zzz', [], [])

// a query that matches one thing anywhere opens it
export const OneWellKnownAccountRedirects = pageStory(hits([], []), {
    searchParams: {q: 'su'},
    redirect: `/account/${ss58Encode(chainInfo.treasuryAccount, chainInfo.ss58)}`,
})

export const OneAccountRedirects = pageStory(hits([PEOPLE[5]], []), {searchParams: {q: 'nova fund'}, redirect: `/account/${ss58Encode(PEOPLE[5].id, chainInfo.ss58)}`})

export const OneExtraUsernameRedirects = pageStory(
    hits([], [], [], [], [], {
        usernames: [{id: 'altname.numen', status: 'Active', primary: false, owner: PEOPLE[2]}],
        usernamesConnection: {totalCount: 1},
    }),
    {searchParams: {q: 'altname'}, redirect: `/account/${ss58Encode(PEOPLE[2].id, chainInfo.ss58)}`}
)

export const OneUsernameAuthorityRedirects = pageStory(
    hits([], [], [], [], [], {usernameAuthorities: [{id: 'polaris', usernameCount: 14}]}),
    {searchParams: {q: 'polaris'}, redirect: '/usernames?suffix=polaris'}
)

export const OneTokenRedirects = pageStory(hits([], [NOVA]), {searchParams: {q: 'nova points'}, redirect: `/token/${NOVA.id}`})

const STONES_NFT = nftCollection(0, 'ERC721')

export const OneNftRedirects = pageStory(hits([], [], [STONES_NFT]), {searchParams: {q: 'genesis stones'}, redirect: `/nft/${STONES_NFT.id}`})

export const OneContractRedirects = pageStory(hits([], []), {searchParams: {q: 'hyperlane hook'}, redirect: `/address/${HYPERLANE_HOOK}`})

export const OneReferendumRedirects = pageStory(hits([], [], [], [GRANT_REF]), {searchParams: {q: 'q4 nova grants'}, redirect: `/referendum/${GRANT_REF.index}`})

export const OneBountyRedirects = pageStory(hits([], [], [], [], [AUDIT_BOUNTY]), {searchParams: {q: 'audit bounty'}, redirect: `/bounty/${AUDIT_BOUNTY.index}`})

export const OneChildBountyRedirects = pageStory(
    hits([], [], [], [], [], {
        childBounties: [childBountyAt(5, 1, 'Audit milestone')],
        childBountiesConnection: {totalCount: 1},
    }),
    {searchParams: {q: 'milestone'}, redirect: '/bounty/5?tab=children'}
)

export const OnePreimageRedirects = pageStory(
    hits([], [], [], [], [], {
        preimages: [{id: '0000010000-00000-000001', hash: HASH, status: 'Unrequested', title: 'Network manifesto', kind: 'Text'}],
        preimagesConnection: {totalCount: 1},
    }),
    {searchParams: {q: 'manifesto'}, redirect: `/preimages?q=${HASH}`}
)

export const OneCallKindRedirects = pageStory(
    hits([], [], [], [], [], {
        callKinds: [{id: 'Identity.set_identity', pallet: 'Identity', method: 'set_identity'}],
        callKindsConnection: {totalCount: 1},
    }),
    {searchParams: {q: 'set_identity'}, redirect: '/extrinsics?pallet=Identity&method=set_identity'}
)

export const OneEventKindRedirects = pageStory(
    hits([], [], [], [], [], {
        eventKinds: [{id: 'Identity.IdentitySet', pallet: 'Identity', method: 'IdentitySet'}],
        eventKindsConnection: {totalCount: 1},
    }),
    {searchParams: {q: 'identity_set'}, redirect: '/events?pallet=Identity&method=IdentitySet'}
)

export const OneTrackRedirects = pageStory(
    hits([], [], [], [], [], {tracks: [{id: '32', index: 32, name: 'big_spender', maxSpend: null}]}),
    {searchParams: {q: 'big_spender'}, redirect: '/governance?track=32'}
)

export const OneRuntimeVersionRedirects = pageStory(
    hits([], [], [], [], [], {runtimeVersions: [{specVersion: 10200, specName: 'numen-spec', firstBlock: 500_000}]}),
    {searchParams: {q: 'numen-spec'}, redirect: '/runtime?tab=upgrades'}
)

export const OneRuntimeConstantRedirects = pageStory(hits([], []), {
    searchParams: {q: 'Treasury.SpendPeriod'},
    redirect: '/runtime?pallet=Treasury&q=SpendPeriod',
})

export const OneChartRedirects = pageStory(hits([], []), {
    searchParams: {q: 'block-fullness'},
    redirect: '/charts/block-fullness',
})

export const OnePageRedirects = pageStory(hits([], []), {
    searchParams: {q: 'rich list'},
    redirect: '/accounts',
})

export const H160TokenRedirects = pageStory(
    {tokens: [{id: NOVA.id}], nftCollections: []},
    {searchParams: {q: NOVA.id}, redirect: `/token/${NOVA.id}`}
)

export const H160NftRedirects = pageStory(
    {tokens: [], nftCollections: [{id: STONES_NFT.id}]},
    {searchParams: {q: STONES_NFT.id}, redirect: `/nft/${STONES_NFT.id}`}
)

export const H160HybridAddressRedirects = pageStory(
    {tokens: [{id: CONTRACT_A}], nftCollections: [{id: CONTRACT_A}]},
    {searchParams: {q: CONTRACT_A}, redirect: `/address/${CONTRACT_A}`}
)

export const BareH160Redirects = pageStory(
    {tokens: [], nftCollections: []},
    {searchParams: {q: CONTRACT_A.slice(2)}, redirect: `/address/${CONTRACT_A}`}
)

export const HashPrefixRedirects = pageStory({}, {searchParams: {q: '#12'}, redirect: '/referendum/12'})

export const BountyShortcutRedirects = pageStory({}, {searchParams: {q: 'bounty 3'}, redirect: '/bounty/3'})

export const ExtrinsicShortcutRedirects = pageStory({}, {searchParams: {q: 'ext 69254-1'}, redirect: '/extrinsic/69254-1'})

export const SpendShortcutReferendumRedirects = pageStory(
    {treasurySpends: [{id: 'local-5', amount: '1000', status: 'Approved', referendum: {index: 18}}]},
    {searchParams: {q: 'local-5'}, redirect: '/referendum/18'}
)

export const SpendShortcutAmbiguousTreasuryRedirects = pageStory(
    {
        treasurySpends: [
            {id: 'local-5', amount: '1000', status: 'Approved', referendum: {index: 18}},
            {id: 'spend-5', amount: '2000', status: 'Paid', referendum: {index: 22}},
        ],
    },
    {searchParams: {q: 'spend 5'}, redirect: '/treasury'}
)

export const SpendShortcutNullReferendumTreasuryRedirects = pageStory(
    {treasurySpends: [{id: 'spend-5', amount: '2000', status: 'Paid', referendum: null}]},
    {searchParams: {q: 'spend-5'}, redirect: '/treasury'}
)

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

export const ExtrinsicHashRedirects = pageStory(
    lookups({extrinsics: [{id: '0000069254-00000-000001', indexInBlock: 1, pallet: 'Balances', method: 'transfer_keep_alive', success: true, block: {height: 69254}}]}),
    {searchParams: {q: HASH}, redirect: `/extrinsic/${HASH}`}
)

export const EvmTxHashRedirects = pageStory(
    lookups({evmTransactions: [{id: HASH, success: true, block: {height: 50001}, inputSelector: null}]}),
    {searchParams: {q: HASH}, redirect: `/tx/${HASH}`}
)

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

export const HashCommaHeightRedirects = pageStory({}, {searchParams: {q: '#732,817'}, redirect: '/block/732817'})

export const BlockShortcutRedirects = pageStory({}, {searchParams: {q: 'block #123,456'}, redirect: '/block/123456'})

export const EventShortcutRedirects = pageStory({}, {searchParams: {q: 'event 69254-12'}, redirect: '/event/69254-12'})

export const HeightIndexEventRedirects = pageStory(
    {extrinsics: [], events: [{id: '0000069254-00000-000012', indexInBlock: 12, pallet: 'Balances', method: 'Deposit', phase: 'Finalization', block: {height: 69254}}]},
    {searchParams: {q: '69254-12'}, redirect: '/event/69254-12'}
)

export const HeightIndexChildBountyRedirects = pageStory(
    {extrinsics: [], events: [], childBountyById: childBountyAt(5, 1, 'Milestone')},
    {searchParams: {q: '5-1'}, redirect: '/bounty/5?tab=children'}
)

export const HeightIndexFallbackExtrinsicRedirects = pageStory(
    {extrinsics: [], events: [], childBountyById: null},
    {searchParams: {q: '69254-99'}, redirect: '/extrinsic/69254-99'}
)

export const SquidPaddedExtrinsicRedirects = pageStory(
    {extrinsics: [{id: '0000069254-47905-000001', indexInBlock: 1, pallet: 'Balances', method: 'transfer_keep_alive', success: true, block: {height: 69254}}], events: []},
    {searchParams: {q: '0000069254-47905-000001'}, redirect: '/extrinsic/69254-1'}
)

export const SquidPaddedMissingNothingFound: StoryObj = {
    ...pageStory({extrinsics: [], events: [], childBountyById: null, ...hits([], [])}, {searchParams: {q: '0000069254-47905-000099'}}),
    play: async ({canvas}) => {
        expect(canvas.getByText(/^Nothing found/)).toBeVisible()
        expectFits(canvas.getByRole('heading', {level: 1}))
    },
}

export const ChildBountyShortcutRedirects = pageStory({}, {searchParams: {q: 'child bounty 3-1'}, redirect: '/bounty/3?tab=children'})

export const TrackShortcutRedirects = pageStory({}, {searchParams: {q: 'track 30'}, redirect: '/governance?track=30'})

export const RuntimeShortcutRedirects = pageStory({}, {searchParams: {q: 'v10200'}, redirect: '/runtime?tab=upgrades'})

export const SessionShortcutRedirects = pageStory({}, {searchParams: {q: 'session 42'}, redirect: '/validators?tab=sessions'})

export const RegistrarShortcutRedirects = pageStory({}, {searchParams: {q: 'registrar #0'}, redirect: '/identity?tab=registrars'})

export const NftItemRedirects = pageStory(
    {nftCollectionById: {id: STONES_NFT.id, standard: 'ERC721', name: 'Genesis Stones', symbol: 'STONE'}, nftTokenById: {tokenId: '42', owner: CONTRACT_A, totalSupply: null, holderCount: 1, transferCount: 3}},
    {searchParams: {q: `${STONES_NFT.id}/42`}, redirect: `/nft/${STONES_NFT.id}/42`}
)

export const NftItemMissingNotRedirected: StoryObj = {
    ...pageStory(
        {
            nftCollectionById: {id: STONES_NFT.id, standard: 'ERC721', name: 'Genesis Stones', symbol: 'STONE'},
            nftTokenById: null,
            ...hits([], []),
        },
        {searchParams: {q: `${STONES_NFT.id}/999`}}
    ),
    play: async ({canvas}) => {
        expect(canvas.getByText(/^Nothing found/)).toBeVisible()
        expectFits(canvas.getByRole('heading', {level: 1}))
    },
}

export const MultisigOpIdRedirects = pageStory({}, {searchParams: {q: OP_ID.toUpperCase().replace(/^0X/, '0x').replace(/-0X/, '-0x')}, redirect: `/multisig/${encodeURIComponent(OP_ID)}`})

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

export const RuntimeCodeHashReferendumRedirects = pageStory(
    lookups({runtimeCodeById: {id: HASH, specName: 'numen-runtime', specVersion: 10200, referenda: [{index: 21, title: 'Upgrade runtime to v10200'}]}}),
    {searchParams: {q: HASH}, redirect: '/referendum/21'}
)

export const ScheduledTaskHashRedirects = pageStory(
    lookups({scheduledTasks: [{id: '0000010000-00000-000001', when: 12000, index: 0, status: 'Scheduled', callPallet: 'System', callMethod: 'set_code', referendum: null}]}),
    {searchParams: {q: HASH}, redirect: '/scheduler'}
)

export const ScheduledTaskReferendumRedirects = pageStory(
    lookups({scheduledTasks: [{id: '0000010000-00000-000001', when: 12000, index: 0, status: 'Scheduled', callPallet: 'System', callMethod: 'set_code', referendum: {index: 19}}]}),
    {searchParams: {q: HASH}, redirect: '/referendum/19'}
)

export const ExecutedTaskHashRedirects = pageStory(
    lookups({scheduledTasks: [{id: '0000010000-00000-000002', when: 12000, index: 0, status: 'Dispatched', callPallet: 'System', callMethod: 'set_code', referendum: null}]}),
    {searchParams: {q: HASH}, redirect: '/scheduler?tab=executed'}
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

export const EvmLogTopic0UnknownAndResolved: StoryObj = {
    ...pageStory(lookups({evmLogs: [{address: HYPERLANE_BRIDGE}, {address: TOPIC_VERIFIED_ADDR}, {address: CONTRACT_B}]}), {
        searchParams: {q: UNKNOWN_TOPIC},
        msw: [
            sourcifyByAddress({
                [TOPIC_VERIFIED_ADDR]: {
                    body: {
                        compilation: {
                            name: 'TopicVault',
                            fullyQualifiedName: 'contracts/TopicVault.sol:TopicVault',
                        },
                    },
                },
            }),
        ],
    }),
    play: async ({canvas, canvasElement}) => {
        const links = [...canvasElement.querySelectorAll<HTMLAnchorElement>('a[href^="/address/"]')]
        expect(links.map(a => a.getAttribute('href'))).toEqual([
            `/address/${HYPERLANE_BRIDGE}?tab=events&event=${UNKNOWN_TOPIC}`,
            `/address/${TOPIC_VERIFIED_ADDR}?tab=events&event=${UNKNOWN_TOPIC}`,
            `/address/${CONTRACT_B}?tab=events&event=${UNKNOWN_TOPIC}`,
        ])
        expect(links.map(l => l.querySelector('[data-slot=badge]')?.textContent)).toEqual(['Event topic', 'Event topic', 'Event topic'])
        expect(canvas.getByText('Hyperlane Bridge')).toBeVisible()
        expect(canvas.getByText('TopicVault')).toBeVisible()
        expect(canvas.getByLabelText('Verified')).toBeVisible()
        expect(links[0].textContent).toContain(shortHash(HYPERLANE_BRIDGE))
        expect(links[1].textContent).toContain(shortHash(TOPIC_VERIFIED_ADDR))
        expect((links[2].textContent ?? '').split(shortHash(CONTRACT_B)).length - 1).toBe(1)
        expectFits(...links)
    },
}

export const SelectorSearchTransactions: StoryObj = {
    ...pageStory(
        hexPrefixHits({
            evmTransactions: [
                {id: '0x' + 'aa'.repeat(32), success: true, block: {height: 50001}, inputSelector: ERC20_TRANSFER_SEL},
                {id: '0x' + 'bb'.repeat(32), success: false, block: {height: 50000}, inputSelector: ERC20_TRANSFER_SEL},
            ],
            evmTransactionsConnection: {totalCount: 2},
        }),
        {searchParams: {q: ERC20_TRANSFER_SEL}}
    ),
    play: async ({canvas, canvasElement}) => {
        const links = [...canvasElement.querySelectorAll<HTMLAnchorElement>('a[href^="/tx/"]')]
        expect(links).toHaveLength(2)
        expect(canvas.getByText('Failed')).toBeVisible()
        expect(canvas.getByText('Block #50,001')).toBeVisible()
        expect(canvas.getByText('Block #50,000')).toBeVisible()
        const labels = canvas.getAllByText('transfer(address to, uint256 value)')
        expect(labels).toHaveLength(2)
        const wide = matchMedia('(width >= 40rem)').matches
        for (const el of labels) {
            if (wide) expect(el).toBeVisible()
            else expect(el).not.toBeVisible()
        }
        expectFits(...links)
    },
}

export const SelectorSearchFourByte: StoryObj = {
    ...pageStory(
        hexPrefixHits({
            evmTransactions: [
                {id: '0x' + 'cc'.repeat(32), success: true, block: {height: 50010}, inputSelector: FOURBYTE_SEL},
                {id: '0x' + 'dd'.repeat(32), success: true, block: {height: 50009}, inputSelector: FOURBYTE_SEL},
            ],
            evmTransactionsConnection: {totalCount: 2},
        }),
        {
            searchParams: {q: FOURBYTE_SEL},
            msw: [fourbyte({functions: {[FOURBYTE_SEL]: [{name: 'claimDrop(uint256)', hasVerifiedContract: true}]}})],
        }
    ),
    play: async ({canvas, canvasElement}) => {
        const links = [...canvasElement.querySelectorAll<HTMLAnchorElement>('a[href^="/tx/"]')]
        expect(links).toHaveLength(2)
        expect(canvas.getByText('Block #50,010')).toBeVisible()
        expect(canvas.getByText('Block #50,009')).toBeVisible()
        const labels = canvas.getAllByText('claimDrop(uint256)')
        expect(labels).toHaveLength(2)
        const wide = matchMedia('(width >= 40rem)').matches
        for (const el of labels) {
            if (wide) expect(el).toBeVisible()
            else expect(el).not.toBeVisible()
        }
        expectFits(...links)
    },
}

export const SelectorSearchUnknown: StoryObj = {
    ...pageStory(
        hexPrefixHits({
            evmTransactions: [
                {id: '0x' + 'ee'.repeat(32), success: true, block: {height: 50020}, inputSelector: UNKNOWN_SEL},
                {id: '0x' + 'ff'.repeat(32), success: false, block: {height: 50019}, inputSelector: UNKNOWN_SEL},
            ],
            evmTransactionsConnection: {totalCount: 2},
        }),
        {searchParams: {q: UNKNOWN_SEL}}
    ),
    play: async ({canvas, canvasElement}) => {
        const links = [...canvasElement.querySelectorAll<HTMLAnchorElement>('a[href^="/tx/"]')]
        expect(links).toHaveLength(2)
        expect(links.map(l => l.children.length)).toEqual([2, 2])
        expect(canvas.getByText('Block #50,020')).toBeVisible()
        expect(canvas.getByText('Block #50,019')).toBeVisible()
        expect(canvas.getByText('Failed')).toBeVisible()
        expectFits(...links)
    },
}

export const HexPrefixResults: StoryObj = {
    ...pageStory(
        hexPrefixHits({
            accounts: [PEOPLE[2]],
            accountsConnection: {totalCount: 1},
            tokens: [NOVA],
            tokensConnection: {totalCount: 1},
            nftCollections: [STONES_NFT],
            nftCollectionsConnection: {totalCount: 1},
            evmAddresses: [
                {id: CONTRACT_A, isContract: true},
                {id: CONTRACT_B, isContract: false},
            ],
            evmAddressesConnection: {totalCount: 2},
            preimages: [{id: '0000010000-00000-000001', hash: `${HEX_PREFIX}${'a'.repeat(58)}`, status: 'Requested', title: null, kind: 'Call'}],
            preimagesConnection: {totalCount: 1},
            evmTransactions: [{id: `${HEX_PREFIX}${'b'.repeat(58)}`, success: true, block: {height: 50001}, inputSelector: null}],
            evmTransactionsConnection: {totalCount: 1},
        }),
        {searchParams: {q: HEX_PREFIX, tab: 'contracts'}}
    ),
    play: async ({canvasElement}) => {
        const tabs = [...canvasElement.querySelectorAll<HTMLAnchorElement>('nav[aria-label="Search"] a[href]')].map(a => [
            new URL(a.getAttribute('href')!, 'http://x').searchParams.get('tab'),
            a.querySelector('[data-slot=badge]')!.textContent,
        ])
        expect(tabs).toEqual([
            ['accounts', '1'],
            ['tokens', '2'],
            ['contracts', '2'],
            ['preimages', '1'],
            ['transactions', '1'],
        ])
        const links = [...canvasElement.querySelectorAll<HTMLAnchorElement>('a[href^="/address/"]')]
        expect(links.map(a => a.getAttribute('href'))).toEqual([`/address/${CONTRACT_A}`, `/address/${CONTRACT_B}`])
        expect(links.map(l => l.querySelector('[data-slot=badge]')?.textContent)).toEqual(['Contract', 'EVM Address'])
        expect((links[0].textContent ?? '').split(shortHash(CONTRACT_A)).length - 1).toBe(1)
        expect((links[1].textContent ?? '').split(shortHash(CONTRACT_B)).length - 1).toBe(1)
        expectFits(...links)
    },
}

export const HexPrefixSingleHitDoesNotRedirect: StoryObj = {
    ...pageStory(
        hexPrefixHits({
            evmTransactions: [{id: `${HEX_PREFIX}${'d'.repeat(58)}`, success: true, block: {height: 50001}, inputSelector: null}],
            evmTransactionsConnection: {totalCount: 1},
        }),
        {searchParams: {q: HEX_PREFIX}}
    ),
    play: async ({canvas, canvasElement}) => {
        const links = [...canvasElement.querySelectorAll<HTMLAnchorElement>('a[href^="/tx/"]')]
        expect(links).toHaveLength(1)
        expect(links[0].getAttribute('href')).toBe(`/tx/${HEX_PREFIX}${'d'.repeat(58)}`)
        expect(links[0].children).toHaveLength(2)
        expect(canvas.getByText('Block #50,001')).toBeVisible()
        expectFits(...links)
    },
}

export const HexPrefixBlockFallbackRedirects = pageStory(
    hexPrefixHits({
        blocks: ({where}: {where?: {OR?: object}}) => (where?.OR ? [{height: 77777, hash: `${HEX_PREFIX}${'0'.repeat(58)}`, evmHash: null, workHash: null}] : base.blocks({where})),
    }),
    {searchParams: {q: HEX_PREFIX}, redirect: '/block/77777'}
)

export const HexPrefixExtrinsicFallbackRedirects = pageStory(
    hexPrefixHits({
        extrinsics: [{id: '0000077778-00000-000003', indexInBlock: 3, pallet: 'Balances', method: 'transfer_keep_alive', success: true, block: {height: 77778}}],
    }),
    {searchParams: {q: HEX_PREFIX}, redirect: '/extrinsic/77778-3'}
)

export const HexPrefixShortRawHexDecodeRedirects = pageStory(hexPrefixHits(), {
    searchParams: {q: SHORT_RAW_HEX},
    redirect: `/tools?tab=decode&hex=${encodeURIComponent(SHORT_RAW_HEX)}`,
})

export const RawHexRedirectsToDecode = pageStory(
    {},
    {searchParams: {q: RAW_CALLDATA}, redirect: `/tools?tab=decode&hex=${encodeURIComponent(RAW_CALLDATA)}`}
)

const CAP_CHAIN_OK = 99200
const CAP_CHAIN_OVER = 99201
const CAP_ADDR = '0x000000000000000000000000000000000000ca01'
const capEntries = (count: number) =>
    Array.from({length: count}, (_, i) => ({
        address: i === 0 ? CAP_ADDR : `0x${(0xca02 + i).toString(16).padStart(40, '0')}`,
        match: 'exact_match',
        matchId: String(i + 1),
    }))
const CAP_200 = capEntries(200)
const CAP_201 = capEntries(201)

export const ParserBoundaries: StoryObj = {
    ...pageStory(hits([], []), {
        searchParams: {q: 'ref12'},
        msw: [
            http.get('https://sourcify.dev/server/v2/contracts/:chainId', ({params, request}) => {
                const cid = Number(params.chainId)
                const all = cid === CAP_CHAIN_OK ? CAP_200 : cid === CAP_CHAIN_OVER ? CAP_201 : []
                const url = new URL(request.url)
                const limit = Number(url.searchParams.get('limit') ?? 200)
                const after = url.searchParams.get('afterMatchId')
                const idx = after ? all.findIndex(r => r.matchId === after) : -1
                if (after && idx < 0) return HttpResponse.json({results: []})
                const start = idx + 1
                return HttpResponse.json({results: all.slice(start, start + limit)})
            }),
            http.get('https://sourcify.dev/server/v2/contract/:chainId/:address', ({params}) => {
                if (Number(params.chainId) === CAP_CHAIN_OK && String(params.address).toLowerCase() === CAP_ADDR) {
                    return HttpResponse.json({compilation: {name: 'VaultCap', fullyQualifiedName: 'contracts/VaultCap.sol:VaultCap'}})
                }
                return HttpResponse.json({})
            }),
        ],
    }),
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
        expect(
            matchedIdentityField({identitySuper: {identityDisplay: 'Polaris Guild'}, identitySubName: 'payouts', identityBio: 'Polaris / payouts treasury'}, 'Polaris / payouts')
        ).toBeNull()
        expect(
            matchedIdentityField({identitySuper: {identityDisplay: 'Polaris Guild'}, identitySubName: 'vault', identityBio: 'Polaris / payouts treasury'}, 'Polaris / payouts')
        ).toEqual({label: 'Bio', value: 'Polaris / payouts treasury'})

        expect(highlightRuns('Numen numen NUMEN', 'numen')).toEqual([
            {text: 'Numen', match: true},
            {text: ' ', match: false},
            {text: 'numen', match: true},
            {text: ' ', match: false},
            {text: 'NUMEN', match: true},
        ])
        expect(highlightRuns('Hello', '')).toEqual([{text: 'Hello', match: false}])
        expect(highlightRuns('', 'a')).toEqual([])

        expect(matchSnippet(null, 'term')).toBeNull()
        expect(matchSnippet('   \n\t  ', 'term')).toBeNull()
        expect(matchSnippet(`${'a'.repeat(60)}term tail`, 'term')).toBe(`${'a'.repeat(60)}term tail`)
        expect(matchSnippet(`${'a'.repeat(61)}term tail`, 'term')).toBe(`…${'a'.repeat(24)}term tail`)
        expect(matchSnippet('x'.repeat(140), 'zzz')).toBe('x'.repeat(140))
        expect(matchSnippet('x'.repeat(141), 'zzz')).toBe(`${'x'.repeat(140)}…`)
        expect(matchSnippet(`${'a'.repeat(68)} ${'b'.repeat(11)}term`, 'term')).toBe(`…${'b'.repeat(11)}term`)
        expect(matchSnippet(`${'a'.repeat(69)} ${'b'.repeat(10)}term`, 'term')).toBe(`…${'a'.repeat(13)} ${'b'.repeat(10)}term`)

        expect(matchWellKnownAccounts('t', CHAIN.evmChainId)).toEqual([])
        expect(matchWellKnownAccounts('tr', CHAIN.evmChainId).map(hit => hit.label)).toEqual(['Treasury', 'Automated Registrar'])
        expect(matchStaticContracts('h', CHAIN)).toEqual([])
        expect(matchStaticContracts('hy', CHAIN).length).toBeGreaterThan(0)
        expect(matchRuntimeConstants('sp', CHAIN)).toEqual([])
        expect(matchRuntimeConstants('spe', CHAIN).length).toBeGreaterThan(0)
        expect(matchRuntimeConstants('bef', CHAIN)).toEqual([])
        expect(matchRuntimeConstants('befo', CHAIN).length).toBeGreaterThan(0)
        expect(matchCharts('tr')).toEqual([])
        expect(matchCharts('tre')).toEqual([{slug: 'treasury', title: 'Treasury Pot', group: 'Supply'}])
        expect(matchPages('tr')).toEqual([])
        expect(matchPages('tre').map(p => p.href)).toEqual(['/treasury'])

        clearSourcifyContractsCache()
        expect(await matchVerifiedContracts('v', CAP_CHAIN_OK)).toEqual([])
        expect(await matchVerifiedContracts('va', CAP_CHAIN_OK)).toEqual([{address: CAP_ADDR, label: 'VaultCap', verified: true}])
        expect(await matchVerifiedContracts('va', CAP_CHAIN_OVER)).toEqual([])
        clearSourcifyContractsCache()
    },
}
