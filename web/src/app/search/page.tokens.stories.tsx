import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {PEOPLE, chainInfo} from '../../../../mock/fixtures.js'
import {nftCollection} from '../../../../mock/fixtures/evm.js'
import {all, cardsFit, expectFits, expectPagersFit} from '../../../.storybook/fit'
import {lastPage, pageMeta, pageStory} from '../../../.storybook/page'
import SearchPage from './page'
import {results, tokenAt, WTMR, NOVA, named, WTMRS, SCANNERS, SCAN_TOKENS, hexPrefixHits, hits, pagesTab, long} from './page.stories.helpers'

export default {title: 'Pages/Search/Tokens', ...pageMeta(SearchPage)}

const POOL = {...tokenAt(0x5c4b, 'NumenDEX LP Token', 'NDEX-LP'), token0: chainInfo.nativeErc20, token1: WTMR.id, token0Symbol: 'NUMN', token1Symbol: 'wWTMR'}

const tokenRows = (root: Element) => [...root.querySelectorAll<HTMLElement>('a[href^="/token/"]')]

const hrefs = (tokens: {id: string}[]) => tokens.map(t => `/token/${t.id}`)

export const One: StoryObj = {
    ...results('nova', [PEOPLE[5]], [NOVA], {tab: 'tokens'}),
    play: async ({canvasElement}) => expect(tokenRows(canvasElement).map(r => r.getAttribute('href'))).toEqual(hrefs([NOVA])),
}

const GUILDS = [PEOPLE[0], named(1, 'Guild of Scanners'), named(2, 'guildhall')]

export const Empty: StoryObj = {...results('guild', GUILDS, [], {tab: 'tokens'}), play: async ({canvas}) => expect(canvas.getByText('None')).toBeVisible()}

export const Many: StoryObj = {
    ...results('scan', SCANNERS, SCAN_TOKENS, {tab: 'tokens'}),
    play: all(cardsFit, pagesTab('tokens', 4), async ({canvasElement}) => {
        const rows = tokenRows(canvasElement)
        expect(rows.map(r => r.getAttribute('href'))).toEqual(hrefs(SCAN_TOKENS.slice(0, 20)))
        expectPagersFit(canvasElement)
        expectFits(...rows)
    }),
}

// a share token that only calls itself LP shows no badge, a pair's shows the two tokens it pools
export const Pairs: StoryObj = {
    ...results('lp', [], [WTMRS[1], POOL]),
    play: async ({canvasElement}) => expect(tokenRows(canvasElement).map(row => row.querySelector('[data-variant]')?.textContent ?? null)).toEqual([null, 'LP NUMN/wWTMR']),
}

export const PageTwo: StoryObj = {
    ...results('scan', SCANNERS, SCAN_TOKENS, {tab: 'tokens', page: '2'}),
    play: all(pagesTab('tokens', 4), async ({canvasElement}) => expect(tokenRows(canvasElement).map(r => r.getAttribute('href'))).toEqual(hrefs(SCAN_TOKENS.slice(20, 40)))),
}

export const LastPage: StoryObj = {
    ...results('scan', SCANNERS, SCAN_TOKENS, {tab: 'tokens', page: lastPage(SCAN_TOKENS.length)}),
    play: all(cardsFit, async ({canvasElement}) => {
        const rows = tokenRows(canvasElement)
        expect(rows.map(r => r.getAttribute('href'))).toEqual(hrefs(SCAN_TOKENS.slice(60)))
        expectPagersFit(canvasElement)
        expectFits(...rows)
    }),
}

export const EmptyPastLastPage: StoryObj = {
    ...results('scan', SCANNERS, SCAN_TOKENS, {tab: 'tokens', page: '99'}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('None')).toBeVisible()
        await expect(canvas.getByRole('link', {name: 'last page, page 4'})).toBeVisible()
        expect(within(canvas.getByRole('navigation', {name: 'pagination'})).queryByRole('link', {current: 'page'})).toBeNull()
        expectPagersFit(canvasElement)
    }),
}

export const WithMissingMetadata: StoryObj = {
    ...results(
        'token',
        [],
        [tokenAt(0xbeef, null, null), tokenAt(0xcafe, 'Token Without Symbol', null), tokenAt(0xf00d, null, 'NOSYM')],
        {tab: 'tokens'},
        [nftCollection(10, 'ERC721', {name: null, symbol: null}), nftCollection(11, 'ERC1155', {name: null, symbol: 'MYST'})]
    ),
    play: async ({canvas, canvasElement}) => {
        const erc20 = tokenRows(canvasElement)
        expect(erc20.map(r => [...r.children].slice(0, -1).map(c => c.textContent))).toEqual([['Unknown'], ['Token Without Symbol'], ['Unknown', 'NOSYM']])
        const nfts = [...canvasElement.querySelectorAll<HTMLElement>('a[href^="/nft/"]')]
        expect(nfts.map(r => [...r.children].slice(0, -1).map(c => c.textContent))).toEqual([
            ['Unknown', 'ERC721'],
            ['Unknown', 'MYST', 'ERC1155'],
        ])
        expect(canvas.getByText('ERC721')).toBeVisible()
        expect(canvas.getByText('ERC1155')).toBeVisible()
        expectFits(...erc20, ...nfts)
    },
}

export const LongName: StoryObj = {...long({tab: 'tokens'}), play: async ({canvasElement}) => expectFits(...tokenRows(canvasElement))}

const stonesNft = nftCollection(0, 'ERC721')
const badgesNft = nftCollection(3, 'ERC1155')

export const WithNftCollections: StoryObj = {
    ...results('numen', [], [NOVA], {tab: 'tokens'}, [stonesNft, badgesNft]),
    play: async ({canvas, canvasElement}) => {
        expect(tokenRows(canvasElement).map(r => r.getAttribute('href'))).toEqual([`/token/${NOVA.id}`])
        const nftLinks = [...canvasElement.querySelectorAll<HTMLElement>('a[href^="/nft/"]')]
        expect(nftLinks.map(r => r.getAttribute('href'))).toEqual([`/nft/${stonesNft.id}`, `/nft/${badgesNft.id}`])
        await expect(canvas.getByText('ERC721')).toBeVisible()
        await expect(canvas.getByText('ERC1155')).toBeVisible()
    },
}

const SCAN_NFTS = Array.from({length: 20}, (_, i) => nftCollection(i, i % 2 === 0 ? 'ERC721' : 'ERC1155'))

export const MixedAssetsPageTwo: StoryObj = {
    ...results('scan', [], SCAN_TOKENS.slice(0, 25), {tab: 'tokens', page: '2'}, SCAN_NFTS),
    play: all(pagesTab('tokens', 3), async ({canvasElement}) => {
        const erc20 = tokenRows(canvasElement)
        const nfts = [...canvasElement.querySelectorAll<HTMLElement>('a[href^="/nft/"]')]
        expect(erc20.map(r => r.getAttribute('href'))).toEqual(hrefs(SCAN_TOKENS.slice(20, 25)))
        expect(nfts.map(r => r.getAttribute('href'))).toEqual(SCAN_NFTS.slice(0, 15).map(c => `/nft/${c.id}`))
        expect(canvasElement.querySelector('nav[aria-label="Search"] a[href*="tab=tokens"] [data-slot=badge]')!.textContent).toBe('45')
        expectPagersFit(canvasElement)
        expectFits(...erc20, ...nfts)
    }),
}

export const MixedAssetsLastPage: StoryObj = {
    ...results('scan', [], SCAN_TOKENS.slice(0, 25), {tab: 'tokens', page: '3'}, SCAN_NFTS),
    play: async ({canvasElement}) => {
        expect(tokenRows(canvasElement)).toHaveLength(0)
        const nfts = [...canvasElement.querySelectorAll<HTMLElement>('a[href^="/nft/"]')]
        expect(nfts.map(r => r.getAttribute('href'))).toEqual(SCAN_NFTS.slice(15).map(c => `/nft/${c.id}`))
        expectFits(...nfts)
    },
}

const HEX_PREFIX = '0x123456'

export const HexPrefixMixedAssetsPageTwo: StoryObj = {
    ...pageStory(hexPrefixHits(hits([], SCAN_TOKENS.slice(0, 25), SCAN_NFTS)), {searchParams: {q: HEX_PREFIX, tab: 'tokens', page: '2'}}),
    play: async ({canvas, canvasElement}) => {
        const erc20 = tokenRows(canvasElement)
        const nfts = [...canvasElement.querySelectorAll<HTMLElement>('a[href^="/nft/"]')]
        expect(erc20.map(r => r.getAttribute('href'))).toEqual(hrefs(SCAN_TOKENS.slice(20, 25)))
        expect(nfts.map(r => r.getAttribute('href'))).toEqual(SCAN_NFTS.slice(0, 15).map(c => `/nft/${c.id}`))
        expect(canvasElement.querySelector('nav[aria-label="Search"] a[href*="tab=tokens"] [data-slot=badge]')!.textContent).toBe('45')
        await expect(canvas.getByRole('link', {name: 'last page, page 3'})).toBeVisible()
        expectPagersFit(canvasElement)
        expectFits(...erc20, ...nfts)
    },
}

export const HexPrefixMixedAssetsLastPage: StoryObj = {
    ...pageStory(hexPrefixHits(hits([], SCAN_TOKENS.slice(0, 25), SCAN_NFTS)), {searchParams: {q: HEX_PREFIX, tab: 'tokens', page: '3'}}),
    play: async ({canvasElement}) => {
        expect(tokenRows(canvasElement)).toHaveLength(0)
        const nfts = [...canvasElement.querySelectorAll<HTMLElement>('a[href^="/nft/"]')]
        expect(nfts.map(r => r.getAttribute('href'))).toEqual(SCAN_NFTS.slice(15).map(c => `/nft/${c.id}`))
        expectPagersFit(canvasElement)
        expectFits(...nfts)
    },
}

const LONG_PAIR = {
    ...tokenAt(0x5c4c, 'SuperLongUnbreakableLiquidityPoolTokenNameWithoutBreaks', 'UNBREAKABLELPSYMBOLNAME123456789'),
    token0: chainInfo.nativeErc20,
    token1: WTMR.id,
    token0Symbol: 'VERYLONGUNBREAKABLEZERO',
    token1Symbol: 'VERYLONGUNBREAKABLEONE',
}

export const UnbreakableLongTokensAndPairs: StoryObj = {
    ...results(
        'long',
        [],
        [
            tokenAt(0x11, 'SuperLongUnbreakableTokenNameWithoutAnySpacesAtAll', 'UNBREAKABLELONGTOKENSYMBOL123456'),
            LONG_PAIR,
        ],
        {tab: 'tokens'},
        [
            nftCollection(12, 'ERC721', {
                name: 'SuperLongUnbreakableNftCollectionNameWithoutSpaces',
                symbol: 'UNBREAKABLELONGNFTSYMBOL12345678',
            }),
        ]
    ),
    play: async ({canvasElement}) => {
        const erc20 = tokenRows(canvasElement)
        const nfts = [...canvasElement.querySelectorAll<HTMLElement>('a[href^="/nft/"]')]
        expect(erc20).toHaveLength(2)
        expect(nfts).toHaveLength(1)
        expectFits(...erc20, ...nfts)
    },
}
