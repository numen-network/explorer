import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {shortHash} from '@/lib/format'
import {shortTokenId} from '@/lib/nft'
import {HEAD} from '../../../../../mock/fixtures.js'
import {evmAddress, evmTx, exit, EXIT, NFT_LONG_ID, nftCollection, nftTransfer, ZERO_ADDRESS} from '../../../../../mock/fixtures/evm.js'
import {all, cardsFit, expectPagersFit, tabPanel} from '../../../../.storybook/fit'
import {lastPage, pageMeta} from '../../../../.storybook/page'
import EvmTxPage from './page'
import {alice, bob, txPage} from './page.stories.helpers'

export default {title: 'Pages/EVM Transaction/NFT transfers', ...pageMeta(EvmTxPage)}

const rows = (root: HTMLElement) => [...tabPanel(root, 'Transaction').querySelectorAll<HTMLElement>('[data-slot=card] .divide-y > *')]

const stones = nftCollection(0, 'ERC721')
const badges = nftCollection(3, 'ERC1155')
const mintTx = evmTx(HEAD - 15, 0, {from: alice, to: stones.id, input: '0x40c10f19', gasLimit: '120000', gasUsed: '84200', ...exit(EXIT.returned)})

export const OneErc721: StoryObj = {
    ...txPage(mintTx, {nftTransfers: [nftTransfer(stones, '42', mintTx.block.height, 0, {from: ZERO_ADDRESS, to: bob})], nftCollections: [stones]}),
    play: all(cardsFit, async ({canvasElement}) => {
        const panel = tabPanel(canvasElement, 'Transaction')
        const scope = within(panel)
        await expect(scope.getByText('Zero Address')).toBeVisible()
        expect(scope.getByRole('link', {name: '#42'})).toHaveAttribute('href', `/nft/${stones.id}/42`)
        expect(scope.getByRole('link', {name: 'NGS'})).toHaveAttribute('href', `/nft/${stones.id}`)
        await expect(scope.getByText('ERC721')).toBeVisible()
        expect(scope.queryByText(/^×/)).toBeNull()
        const pager = within(scope.getByRole('navigation', {name: 'pagination'}))
        expect(pager.getByRole('link', {current: 'page'})).toHaveTextContent(/^1$/)
        expect(pager.getByRole('link', {name: 'previous page'})).toHaveAttribute('aria-disabled', 'true')
        expect(pager.getByRole('link', {name: 'next page'})).toHaveAttribute('aria-disabled', 'true')
        expectPagersFit(canvasElement)
    }),
}

export const MixedStandards: StoryObj = {
    ...txPage(
        mintTx,
        {
            nftTransfers: [
                nftTransfer(stones, '7', mintTx.block.height, 0, {from: alice, to: bob}),
                nftTransfer(badges, NFT_LONG_ID, mintTx.block.height, 1, {from: alice, to: evmAddress(9), amount: '25'}),
            ],
            nftCollections: [stones, badges],
        },
        {tab: 'nfts'}
    ),
    play: all(cardsFit, async ({canvasElement}) => {
        const panel = tabPanel(canvasElement, 'Transaction')
        const scope = within(panel)
        await expect(scope.getByText('ERC721')).toBeVisible()
        expect(scope.getByRole('link', {name: `#${shortTokenId(NFT_LONG_ID)}`})).toHaveAttribute('href', `/nft/${badges.id}/${NFT_LONG_ID}`)
        await expect(scope.getByText('× 25')).toBeVisible()
        await expect(scope.getByText('ERC1155')).toBeVisible()
        expectPagersFit(canvasElement)
    }),
}

const namedOnly = nftCollection(1, 'ERC721', {symbol: null, name: 'PoScan Artifacts'})
const bareCollection = nftCollection(2, 'ERC1155', {symbol: null, name: null})

export const CollectionNameFallbacks: StoryObj = {
    ...txPage(
        mintTx,
        {
            nftTransfers: [
                nftTransfer(namedOnly, '12', mintTx.block.height, 0, {from: alice, to: bob}),
                nftTransfer(bareCollection, '99', mintTx.block.height, 1, {from: alice, to: evmAddress(9), amount: '4'}),
            ],
            nftCollections: [namedOnly, bareCollection],
        },
        {tab: 'nfts'}
    ),
    play: all(cardsFit, async ({canvasElement}) => {
        const panel = tabPanel(canvasElement, 'Transaction')
        const scope = within(panel)
        expect(scope.getByRole('link', {name: 'PoScan Artifacts'})).toHaveAttribute('href', `/nft/${namedOnly.id}`)
        expect(scope.getByRole('link', {name: shortHash(bareCollection.id)})).toHaveAttribute('href', `/nft/${bareCollection.id}`)
        expectPagersFit(canvasElement)
    }),
}

const batchTx = evmTx(HEAD - 18, 0, {from: alice, to: badges.id, input: '0x2eb2c2d6', gasLimit: '1500000', gasUsed: '980000', ...exit(EXIT.returned)})
const batchTransfers = Array.from({length: 25}, (_, i) =>
    nftTransfer(badges, String(100 + i), batchTx.block.height, i, {from: ZERO_ADDRESS, to: evmAddress(20 + i), amount: String(i + 1)})
)
const BATCH_LAST = Number(lastPage(batchTransfers.length))

const checkBatchPage = (page: number, count: number, firstTokenId: number, lastTokenId: number): StoryObj['play'] =>
    all(cardsFit, async ({canvasElement}) => {
        const panel = tabPanel(canvasElement, 'Transaction')
        const listRows = rows(canvasElement)
        expect(listRows).toHaveLength(count)
        await expect(within(listRows[0]).getByRole('link', {name: `#${firstTokenId}`})).toHaveAttribute('href', `/nft/${badges.id}/${firstTokenId}`)
        await expect(within(listRows.at(-1)!).getByRole('link', {name: `#${lastTokenId}`})).toHaveAttribute('href', `/nft/${badges.id}/${lastTokenId}`)
        const pager = within(within(panel).getByRole('navigation', {name: 'pagination'}))
        expect(pager.getByRole('link', {current: 'page'})).toHaveTextContent(new RegExp(`^${page}$`))
        expect(pager.getByRole('link', {name: 'previous page'})).toHaveAttribute('aria-disabled', String(page === 1))
        expect(pager.getByRole('link', {name: 'next page'})).toHaveAttribute('aria-disabled', String(page === BATCH_LAST))
        expectPagersFit(canvasElement)
    })

export const Many: StoryObj = {
    ...txPage(batchTx, {nftTransfers: batchTransfers, nftCollections: [badges]}, {tab: 'nfts'}),
    play: checkBatchPage(1, 20, 100, 119),
}

export const ManyPage2: StoryObj = {
    ...txPage(batchTx, {nftTransfers: batchTransfers, nftCollections: [badges]}, {tab: 'nfts', page: lastPage(batchTransfers.length)}),
    play: checkBatchPage(BATCH_LAST, 5, 120, 124),
}

export const EmptyPastLastPage: StoryObj = {
    ...txPage(batchTx, {nftTransfers: batchTransfers, nftCollections: [badges]}, {tab: 'nfts', page: '99'}),
    play: all(cardsFit, async ({canvasElement}) => {
        const panel = tabPanel(canvasElement, 'Transaction')
        const scope = within(panel)
        await expect(scope.getByText('None')).toBeVisible()
        expect(panel.querySelector('[data-slot=card]')!.getBoundingClientRect().height).toBeGreaterThan(0)
        const pager = within(scope.getByRole('navigation', {name: 'pagination'}))
        await expect(pager.getByRole('link', {name: `last page, page ${BATCH_LAST}`})).toBeVisible()
        expect(pager.queryByRole('link', {current: 'page'})).toBeNull()
        expectPagersFit(canvasElement)
    }),
}

const extremeCollection = nftCollection(9, 'ERC1155', {symbol: null, name: 'SuperLongUnbreakableNftCollectionNameWithoutSpaces'})

export const ExtremeValues: StoryObj = {
    ...txPage(
        mintTx,
        {
            nftTransfers: [nftTransfer(extremeCollection, NFT_LONG_ID, mintTx.block.height, 0, {from: alice, to: bob, amount: ((1n << 256n) - 1n).toString()})],
            nftCollections: [extremeCollection],
        },
        {tab: 'nfts'}
    ),
    play: all(cardsFit, async ({canvasElement}) => {
        const panel = tabPanel(canvasElement, 'Transaction')
        await expect(within(panel).getByRole('link', {name: 'SuperLongUnbreakableNftCollectionNameWithoutSpaces'})).toBeVisible()
        expectPagersFit(canvasElement)
    }),
}
