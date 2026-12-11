import type {StoryObj} from '@storybook/nextjs-vite'
import {http, HttpResponse} from 'msw'
import {expect, waitFor, within} from 'storybook/test'
import NftInventoryPanel from '@/components/NftInventoryPanel'
import type {NftTokenRow} from '@/lib/gql'
import {shortTokenId} from '@/lib/nft'
import {evmAddress, NFT_LONG_ID, nftToken, UINT256_MAX} from '../../../../../mock/fixtures/evm.js'
import {all, cardsFit, columnTexts, expectAddressForm, expectPagersFit} from '../../../../.storybook/fit'
import {mockErrorUrl, mockJsonUrl, nftUriRpc, svgDataUri, utf8Base64JsonUri} from '../../../../.storybook/nftMetadata'
import {pageMeta} from '../../../../.storybook/page'
import {encodeRevert} from '../../../../.storybook/rpc'
import {urlUpdates} from '../../../../.storybook/url'
import NftCollectionPage from './page'
import {badges, nftCollectionPage, stones} from './page.stories.helpers'

export default {title: 'Pages/NFT Collection/Inventory', ...pageMeta(NftCollectionPage)}

const INV_TAB = {tab: 'inventory'}
const params = (a: Element) => Object.fromEntries(new URL((a as HTMLAnchorElement).href).searchParams)
const BROKEN_IMG = 'https://nft.test/broken-12.png'
const RAW_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" fill="#0891b2"/><circle cx="60" cy="60" r="32" fill="#ffffff"/></svg>'

const IPFS_104 = 'https://ipfs.io/ipfs/QmGenesisStones/104.json'
const IPFS_64 = 'https://ipfs.io/ipfs/QmGenesisStones/64.json'
const IPFS_33 = 'https://ipfs.io/ipfs/QmGenesisStones/33.json'
const IPFS_12 = 'https://ipfs.io/ipfs/QmGenesisStones/12.json'

const oneToken = nftToken(stones, '104', {owner: evmAddress(2)}) as NftTokenRow

const tokens721 = [
    nftToken(stones, '104', {owner: evmAddress(1)}),
    nftToken(stones, '88', {owner: evmAddress(2)}),
    nftToken(stones, '64', {owner: evmAddress(3)}),
    nftToken(stones, '33', {owner: evmAddress(4)}),
    nftToken(stones, '12', {owner: evmAddress(5)}),
] as NftTokenRow[]

const tokens721Short = [
    nftToken(stones, '104', {owner: evmAddress(1)}),
    nftToken(stones, '88', {owner: evmAddress(2)}),
    nftToken(stones, '12', {owner: evmAddress(3)}),
] as NftTokenRow[]

const erc721Handlers = (onRpcCall?: (tokenId: string) => void) => [
    nftUriRpc(
        'ERC721',
        {
            '104': 'ipfs://QmGenesisStones/104.json',
            '88': utf8Base64JsonUri({
                name: 'Spectral Stone #88 ✦',
                image: `data:image/svg+xml;utf8,${RAW_SVG}`,
            }),
            '64': 'ipfs://ipfs/QmGenesisStones/64.json',
            '33': 'ipfs://QmGenesisStones/33.json',
            '12': 'ipfs://QmGenesisStones/12.json',
        },
        tokenId => onRpcCall?.(tokenId)
    ),
    mockJsonUrl(IPFS_104, {name: 'Genesis Stone #104', image: svgDataUri('Stone #104', '#0891b2')}),
    mockJsonUrl(IPFS_64, {
        name: 'Obsidian Monolith of the Outer Rim Edition IV Special Reserve',
        image: svgDataUri('Stone #64', '#7c3aed', '#f3effe'),
    }),
    mockJsonUrl(IPFS_33, {}),
    mockJsonUrl(IPFS_12, {name: 'Broken Artwork #12', image: BROKEN_IMG}),
    http.get(BROKEN_IMG, () => new HttpResponse(null, {status: 404})),
]

export const Empty: StoryObj = {
    ...nftCollectionPage({...stones, tokenCount: 0}, {tokens: []}, INV_TAB),
    play: async ({canvas}) => {
        await expect(canvas.getByText('No token IDs held.')).toBeVisible()
    },
}

export const One: StoryObj = {
    ...nftCollectionPage({...stones, tokenCount: 1}, {tokens: [oneToken], msw: erc721Handlers()}, INV_TAB),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvasElement).toHaveTextContent('A total of 1 token ID')
        expect(canvas.getByRole('link', {name: '#104'})).toHaveAttribute('href', `/nft/${stones.id}/104`)
        await waitFor(() => expect(canvas.getByText('Genesis Stone #104')).toBeVisible())
        await expect(canvas.getByAltText('Genesis Stone #104')).toBeVisible()
        expectPagersFit(canvasElement)
    }),
}

const gridRpcCalls: string[] = []

export const Erc721Grid: StoryObj = {
    ...nftCollectionPage(
        {...stones, tokenCount: 5},
        {tokens: tokens721, msw: erc721Handlers(id => gridRpcCalls.push(id))},
        INV_TAB
    ),
    beforeEach: () => {
        gridRpcCalls.length = 0
    },
    play: all(cardsFit, async ({canvas, canvasElement, userEvent}) => {
        await expect(canvas.getByRole('tab', {name: 'Grid'})).toHaveAttribute('aria-selected', 'true')
        await expect(canvas.getByPlaceholderText('Search by Token Holder / Token ID')).toBeVisible()
        await waitFor(() => {
            expect(canvas.getByText('Genesis Stone #104')).toBeVisible()
            expect(canvas.getByText('Spectral Stone #88 ✦')).toBeVisible()
            expect(canvas.getByText('Obsidian Monolith of the Outer Rim Edition IV Special Reserve')).toBeVisible()
            expect(canvas.getByText('Broken Artwork #12')).toBeVisible()
            expect(canvas.getByText('Failed to load image')).toBeVisible()
        })
        // raw SVG with # hex colors must render through <img>, never injected into DOM
        const svg88 = canvas.getByAltText('Spectral Stone #88 ✦')
        expect(svg88.tagName).toBe('IMG')
        expect(svg88.getAttribute('src')).toContain('%230891b2')

        const callsAfterGrid = gridRpcCalls.length
        await userEvent.click(canvas.getByRole('tab', {name: 'List'}))
        const table = canvasElement.querySelector('table')!
        expectAddressForm(table)
        expect(columnTexts(table, 'Token ID')).toEqual(['#104', '#88', '#64', '#33', '#12'])
        expect(columnTexts(table, 'Name')).toEqual([
            'Genesis Stone #104',
            'Spectral Stone #88 ✦',
            'Obsidian Monolith of the Outer Rim Edition IV Special Reserve',
            '—',
            'Broken Artwork #12',
        ])
        expect(within(table).getByRole('link', {name: /Token ID/})).toHaveAttribute(
            'href',
            `/nft/${stones.id}?tab=inventory&order=asc&view=list`
        )
        expect(urlUpdates).toHaveBeenCalledWith(expect.objectContaining({queryString: expect.stringContaining('view=list')}))
        // switching views must reuse cached metadata with zero extra RPC calls
        expect(gridRpcCalls.length).toBe(callsAfterGrid)

        await userEvent.click(canvas.getByRole('tab', {name: 'Grid'}))
        await expect(canvas.getByRole('tab', {name: 'Grid'})).toHaveAttribute('aria-selected', 'true')
    }),
}

export const Erc721List: StoryObj = {
    ...nftCollectionPage(
        {...stones, tokenCount: 3},
        {tokens: tokens721Short, msw: erc721Handlers()},
        {tab: 'inventory', view: 'list'}
    ),
    play: async ({canvas, canvasElement}) => {
        await expect(canvas.getByRole('tab', {name: 'List'})).toHaveAttribute('aria-selected', 'true')
        const table = canvasElement.querySelector('table')!
        expectAddressForm(table)
        expect(columnTexts(table, 'Token ID')).toEqual(['#104', '#88', '#12'])
        await waitFor(() => expect(columnTexts(table, 'Name')).toEqual(['Genesis Stone #104', 'Spectral Stone #88 ✦', 'Broken Artwork #12']))
        const sortLink = within(table).getByRole('link', {name: /Token ID/})
        expect(sortLink).toHaveAttribute('href', `/nft/${stones.id}?tab=inventory&order=asc&view=list`)
        await expect(canvas.getByPlaceholderText('Search by Token Holder / Token ID')).toBeVisible()
    },
}

export const AscendingOrder: StoryObj = {
    ...nftCollectionPage(
        {...stones, tokenCount: 3},
        {tokens: tokens721Short, msw: erc721Handlers()},
        {tab: 'inventory', order: 'asc'}
    ),
    play: async ({canvas, canvasElement}) => {
        const links = [...canvasElement.querySelectorAll<HTMLAnchorElement>(`a[href^="/nft/${stones.id}/"]`)]
            .filter(a => /^#\d+$/.test(a.textContent ?? ''))
            .map(a => a.textContent)
        expect(links).toEqual(['#12', '#88', '#104'])
        expect(canvas.getByRole('link', {name: /Token ID/})).toHaveAttribute('href', `/nft/${stones.id}?tab=inventory`)
    },
}

const pagedTokens = Array.from({length: 40}, (_, i) => nftToken(stones, String(i + 1), {owner: evmAddress((i % 10) + 1)})) as NftTokenRow[]

export const PageTwoCapped: StoryObj = {
    ...nftCollectionPage(
        {...stones, tokenCount: 10_001},
        {tokens: pagedTokens, tokenCount: 10_001},
        {tab: 'inventory', page: '2', order: 'asc', view: 'list'}
    ),
    play: async ({canvas, canvasElement}) => {
        await expect(canvasElement).toHaveTextContent('A total of 10,001 token IDs')
        await expect(canvas.getByRole('tab', {name: 'List'})).toHaveAttribute('aria-selected', 'true')
        const table = canvasElement.querySelector('table')!
        expect(columnTexts(table, 'Token ID')).toEqual(Array.from({length: 20}, (_, i) => `#${21 + i}`))
        await expect(canvas.getByRole('link', {name: 'page 2', current: 'page'})).toBeVisible()
        await expect(canvas.getByRole('link', {name: 'last page, page 500'})).toBeVisible()
        await expect(canvas.getByText('Latest 10,000')).toBeVisible()
        const pages = [...canvasElement.querySelectorAll('[data-slot=pagination] a[href]')]
        expect(pages.length).toBeGreaterThan(0)
        for (const a of pages) expect(params(a)).toMatchObject({tab: 'inventory', order: 'asc', view: 'list'})
        expectPagersFit(canvasElement)
    },
}

export const AtTenThousandCap: StoryObj = {
    ...nftCollectionPage(
        {...stones, tokenCount: 10_000},
        {tokens: pagedTokens.slice(0, 20), tokenCount: 10_000},
        INV_TAB
    ),
    play: async ({canvas, canvasElement}) => {
        await expect(canvasElement).toHaveTextContent('A total of 10,000 token IDs')
        expect(canvas.queryByText('Latest 10,000')).toBeNull()
        await expect(canvas.getByRole('link', {name: 'last page, page 500'})).toBeVisible()
        expectPagersFit(canvasElement)
    },
}

const LONG_HEX_ID = BigInt(NFT_LONG_ID).toString(16).padStart(64, '0')
const HEX_7 = (7n).toString(16).padStart(64, '0')
const HEX_1 = (1n).toString(16).padStart(64, '0')

const tokens1155 = [
    nftToken(badges, NFT_LONG_ID, {holderCount: 42, totalSupply: '1000'}),
    nftToken(badges, '7', {holderCount: 15, totalSupply: '250'}),
    nftToken(badges, '1', {holderCount: 1, totalSupply: null}),
] as NftTokenRow[]

const erc1155Handlers = [
    nftUriRpc('ERC1155', () => 'https://nft.test/erc1155/{id}.json'),
    mockJsonUrl(`https://nft.test/erc1155/${LONG_HEX_ID}.json`, {
        name: 'Validator Pioneer Badge',
        image: svgDataUri('Badge #Long', '#ef930b', '#fdf3e2'),
    }),
    mockJsonUrl(`https://nft.test/erc1155/${HEX_7}.json`, {
        name: 'Governance Delegate Crest',
        image: svgDataUri('Badge #7', '#4caf50', '#e8f6ee'),
    }),
    mockJsonUrl(`https://nft.test/erc1155/${HEX_1}.json`, {
        name: 'Genesis Block Medallion',
        image: svgDataUri('Badge #1', '#0891b2'),
    }),
]

export const Erc1155Grid: StoryObj = {
    ...nftCollectionPage({...badges, tokenCount: 3}, {tokens: tokens1155, msw: erc1155Handlers}, INV_TAB),
    play: all(cardsFit, async ({canvas, canvasElement, userEvent}) => {
        await expect(canvas.getByPlaceholderText('Search by Token ID')).toBeVisible()
        await waitFor(() => {
            expect(canvas.getByText('Validator Pioneer Badge')).toBeVisible()
            expect(canvas.getByText('Governance Delegate Crest')).toBeVisible()
            expect(canvas.getByText('Genesis Block Medallion')).toBeVisible()
        })
        expect(canvas.getByRole('link', {name: `#${shortTokenId(NFT_LONG_ID)}`})).toHaveAttribute('href', `/nft/${badges.id}/${NFT_LONG_ID}`)
        expect(canvas.getByRole('link', {name: '42'})).toHaveAttribute('href', `/nft/${badges.id}/${NFT_LONG_ID}?tab=inventory`)

        await userEvent.click(canvas.getByRole('tab', {name: 'List'}))
        const table = canvasElement.querySelector('table')!
        expect(within(table).getByRole('link', {name: `#${shortTokenId(NFT_LONG_ID)}`})).toHaveAttribute('href', `/nft/${badges.id}/${NFT_LONG_ID}`)
        expect(within(table).getByRole('link', {name: '42'})).toHaveAttribute('href', `/nft/${badges.id}/${NFT_LONG_ID}?tab=inventory`)
        expect(columnTexts(table, 'Amount')).toEqual(['1,000', '250', '—'])
        await userEvent.click(canvas.getByRole('tab', {name: 'Grid'}))
        await expect(canvas.getByRole('tab', {name: 'Grid'})).toHaveAttribute('aria-selected', 'true')
    }),
}

export const MetadataErrors: StoryObj = {
    ...nftCollectionPage(
        {...stones, tokenCount: 3},
        {
            tokens: tokens721Short,
            msw: [
                nftUriRpc('ERC721', {
                    '104': encodeRevert('ERC721NonexistentToken'),
                    '88': 'https://nft.test/502.json',
                    '12': '',
                }),
                mockErrorUrl('https://nft.test/502.json', 502),
            ],
        },
        INV_TAB
    ),
    play: all(cardsFit, async ({canvas}) => {
        await waitFor(() => expect(canvas.getAllByText('Failed to load')).toHaveLength(2))
        expect(canvas.getByRole('link', {name: '#104'})).toHaveAttribute('href', `/nft/${stones.id}/104`)
        expect(canvas.getByRole('link', {name: '#88'})).toHaveAttribute('href', `/nft/${stones.id}/88`)
        expect(canvas.getByRole('link', {name: '#12'})).toHaveAttribute('href', `/nft/${stones.id}/12`)
    }),
}

export const InventoryRpcUnconfigured: StoryObj = {
    ...nftCollectionPage({...stones, tokenCount: 3}, {tokens: tokens721Short}, INV_TAB),
    render: () => (
        <NftInventoryPanel
            collection={stones.id}
            standard="ERC721"
            rows={tokens721Short}
            total={tokens721Short.length}
            paging={{page: 1, size: 20, offset: 0}}
            order="desc"
            query=""
            empty="No token IDs held."
            rpcUrl={null}
            ipfsGateway="https://ipfs.io/ipfs/"
        />
    ),
    play: all(cardsFit, async ({canvas, canvasElement, userEvent}) => {
        expect(canvasElement.querySelectorAll('.animate-pulse')).toHaveLength(0)
        expect(canvas.getAllByText('—')).toHaveLength(3)
        expect(canvas.getByRole('link', {name: '#104'})).toHaveAttribute('href', `/nft/${stones.id}/104`)
        expect(canvas.getByRole('link', {name: '#88'})).toHaveAttribute('href', `/nft/${stones.id}/88`)
        expect(canvas.getByRole('link', {name: '#12'})).toHaveAttribute('href', `/nft/${stones.id}/12`)

        await userEvent.click(canvas.getByRole('tab', {name: 'List'}))
        expect(canvasElement.querySelectorAll('.animate-pulse')).toHaveLength(0)
        const table = canvasElement.querySelector('table')!
        expect(columnTexts(table, 'Token ID')).toEqual(['#104', '#88', '#12'])
        expect(columnTexts(table, 'Name')).toEqual(['—', '—', '—'])
        await userEvent.click(canvas.getByRole('tab', {name: 'Grid'}))
    }),
}

export const SearchByHolder: StoryObj = {
    ...nftCollectionPage({...stones, tokenCount: 5}, {tokens: tokens721}, {tab: 'inventory', q: evmAddress(2)}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvasElement).toHaveTextContent('A total of 1 token ID')
        await expect(canvas.getByPlaceholderText('Search by Token Holder / Token ID')).toHaveValue(evmAddress(2))
        expect(canvas.getByRole('link', {name: '#88'})).toHaveAttribute('href', `/nft/${stones.id}/88`)
        expect(canvas.queryByRole('link', {name: '#104'})).toBeNull()
        expect(params(canvas.getByRole('link', {name: /Token ID/}))).toEqual({tab: 'inventory', order: 'asc', q: evmAddress(2)})
        const pages = [...canvasElement.querySelectorAll('[data-slot=pagination] a[href]')]
        expect(pages.length).toBeGreaterThan(0)
        for (const a of pages) expect(params(a)).toMatchObject({tab: 'inventory', q: evmAddress(2)})
    }),
}

export const SearchByTokenId: StoryObj = {
    ...nftCollectionPage({...stones, tokenCount: 5}, {tokens: tokens721}, {tab: 'inventory', q: '#88'}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvasElement).toHaveTextContent('A total of 1 token ID')
        await expect(canvas.getByPlaceholderText('Search by Token Holder / Token ID')).toHaveValue('#88')
        expect(canvas.getByRole('link', {name: '#88'})).toHaveAttribute('href', `/nft/${stones.id}/88`)
        expect(canvas.queryByRole('link', {name: '#104'})).toBeNull()
        expect(params(canvas.getByRole('link', {name: /Token ID/}))).toEqual({tab: 'inventory', order: 'asc', q: '#88'})
    }),
}

export const SearchNoMatches: StoryObj = {
    ...nftCollectionPage({...stones, tokenCount: 5}, {tokens: tokens721}, {tab: 'inventory', q: '999999'}),
    play: async ({canvas, canvasElement}) => {
        await expect(canvasElement).toHaveTextContent('A total of 0 token IDs')
        await expect(canvas.getByText('No matching token IDs.')).toBeVisible()
    },
}

export const InvalidSearch: StoryObj = {
    ...nftCollectionPage({...stones, tokenCount: 3}, {tokens: tokens721Short}, {tab: 'inventory', q: 'not-a-valid-id'}),
    play: async ({canvas, canvasElement}) => {
        await expect(canvasElement).toHaveTextContent('A total of 0 token IDs')
        await expect(canvas.getByText('Please enter a valid Token Holder or Token ID.')).toBeVisible()
    },
}

export const InvalidSearchOverflow: StoryObj = {
    ...nftCollectionPage(
        {...stones, tokenCount: 3},
        {tokens: tokens721Short},
        {tab: 'inventory', q: (BigInt(UINT256_MAX) + 1n).toString()}
    ),
    play: async ({canvas, canvasElement}) => {
        await expect(canvasElement).toHaveTextContent('A total of 0 token IDs')
        await expect(canvas.getByText('Please enter a valid Token Holder or Token ID.')).toBeVisible()
    },
}

export const Erc1155InvalidSearch: StoryObj = {
    ...nftCollectionPage({...badges, tokenCount: 3}, {tokens: tokens1155}, {tab: 'inventory', q: evmAddress(1)}),
    play: async ({canvas, canvasElement}) => {
        await expect(canvasElement).toHaveTextContent('A total of 0 token IDs')
        await expect(canvas.getByText('Please enter a valid Token ID.')).toBeVisible()
    },
}
