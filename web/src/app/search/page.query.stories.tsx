import {encode} from '@subsquid/ss58'
import type {StoryObj} from '@storybook/nextjs-vite'
import {expect} from 'storybook/test'
import {ss58Encode, ss58TryDecode} from '@/lib/ss58'
import {PEOPLE, base, chainInfo} from '../../../../mock/fixtures.js'
import {nftCollection} from '../../../../mock/fixtures/evm.js'
import {expectFits} from '../../../.storybook/fit'
import {pageMeta, pageStory} from '../../../.storybook/page'
import SearchPage from './page'
import {hits, results, NOVA} from './page.stories.helpers'

export default {title: 'Pages/Search/Query', ...pageMeta(SearchPage)}

export const NoQuery = pageStory({})

export const NothingFound = results('zzz', [], [])

// a query that matches one thing anywhere opens it
export const OneAccountRedirects = pageStory(hits([PEOPLE[5]], []), {searchParams: {q: 'nova fund'}, redirect: `/account/${ss58Encode(PEOPLE[5].id, chainInfo.ss58)}`})

export const OneTokenRedirects = pageStory(hits([], [NOVA]), {searchParams: {q: 'nova points'}, redirect: `/token/${NOVA.id}`})

const STONES_NFT = nftCollection(0, 'ERC721')

export const OneNftRedirects = pageStory(hits([], [], [STONES_NFT]), {searchParams: {q: 'genesis stones'}, redirect: `/nft/${STONES_NFT.id}`})

export const H160NftRedirects = pageStory(
    {tokens: [], nftCollections: [{id: STONES_NFT.id}]},
    {searchParams: {q: STONES_NFT.id}, redirect: `/nft/${STONES_NFT.id}`}
)

const HASH = '0x' + 'ab'.repeat(32)
const lookups = (account: object | null) => ({blocks: ({where}: {where?: {OR?: object}}) => (where?.OR ? [] : base.blocks({where})), extrinsics: [], evmTransactions: [], accountById: account, ...hits([], [])})

// a 32 byte hex that is no block, extrinsic or transaction opens the account it names
export const HashOfAnAccountRedirects = pageStory(lookups({id: HASH}), {searchParams: {q: HASH}, redirect: `/account/${ss58Encode(HASH, chainInfo.ss58)}`})

export const HashNothingFound: StoryObj = {
    ...pageStory(lookups(null), {searchParams: {q: HASH}}),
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
