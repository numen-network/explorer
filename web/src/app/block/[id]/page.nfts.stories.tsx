import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {shortHash} from '@/lib/format'
import type {NftTransferRow} from '@/lib/gql'
import {shortTokenId} from '@/lib/nft'
import {NFT_LONG_ID, nftCollection, nftTransfer, token} from '../../../../../mock/fixtures/evm.js'
import {all, cardsFit, columnTexts, expectPagersFit, tabPanel} from '../../../../.storybook/fit'
import {lastPage, pageMeta} from '../../../../.storybook/page'
import BlockPage from './page'
import {BUSY, detail} from './page.stories.helpers'

export default {title: 'Pages/Block/Transfers | NFTs', ...pageMeta(BlockPage)}

const H = BUSY.block.height
const stones = nftCollection(0, 'ERC721')
const badges = nftCollection(3, 'ERC1155')
const COLLECTIONS = [stones, badges, nftCollection(1, 'ERC721'), nftCollection(4, 'ERC1155')]
const CROWD = Array.from({length: 45}, (_, i) =>
    i === 0
        ? nftTransfer(stones, '42', H, 0)
        : i === 1
          ? nftTransfer(badges, NFT_LONG_ID, H, 1, {amount: '25'})
          : nftTransfer(COLLECTIONS[i % COLLECTIONS.length], String(100 + i), H, i)
) as NftTransferRow[]

const NAMED_ONLY = nftCollection(1, 'ERC1155', {symbol: null})
const UNNAMED = nftCollection(2, 'ERC721', {name: null, symbol: null})
const EDGE_ROWS = [
    nftTransfer(stones, '42', H, 0),
    nftTransfer(NAMED_ONLY, '9', H, 1, {transaction: null, amount: '5'}),
    nftTransfer(UNNAMED, NFT_LONG_ID, H, 2, {transaction: null, extrinsic: null}),
] as NftTransferRow[]

export const One: StoryObj = {
    ...detail(BUSY, {tab: 'nfts', nftTransfers: [nftTransfer(stones, '42', H, 0) as NftTransferRow]}),
    play: async ({canvas, canvasElement}) => {
        const table = canvas.getByRole('columnheader', {name: 'Transaction'}).closest('table')!
        const headers = within(table).getAllByRole('columnheader').map(h => h.textContent)
        expect(headers).toEqual(['Transaction', 'From', 'To', 'Collection', 'Token ID', 'Amount'])
        expect(within(table).getByRole('link', {name: 'NGS'})).toHaveAttribute('href', `/nft/${stones.id}`)
        expect(within(table).getByRole('link', {name: '#42'})).toHaveAttribute('href', `/nft/${stones.id}/42`)
        expect(columnTexts(table, 'Amount')).toEqual(['1'])
        expectPagersFit(canvasElement)
    },
}

export const Many: StoryObj = {
    ...detail(BUSY, {tab: 'nfts', nftTransfers: CROWD}),
    play: async ({canvas, canvasElement}) => {
        const table = canvas.getByRole('columnheader', {name: 'Transaction'}).closest('table')!
        const amounts = columnTexts(table, 'Amount')
        expect(amounts).toHaveLength(20)
        expect(amounts.slice(0, 2)).toEqual(['1', '25'])
        expect(within(table).getByRole('link', {name: `#${shortTokenId(NFT_LONG_ID)}`})).toHaveAttribute('href', `/nft/${badges.id}/${NFT_LONG_ID}`)
        expectPagersFit(canvasElement)
    },
}

export const ManyLastPage: StoryObj = {
    ...detail(BUSY, {tab: 'nfts', page: Number(lastPage(CROWD.length)), nftTransfers: CROWD}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        const table = canvas.getByRole('columnheader', {name: 'Transaction'}).closest('table')!
        expect(columnTexts(table, 'Amount')).toHaveLength(5)
        expectPagersFit(canvasElement)
    }),
}

export const EmptyPastLastPage: StoryObj = {
    ...detail(BUSY, {tab: 'nfts', page: 99, nftTransfers: CROWD}),
    play: all(cardsFit, async ({canvasElement}) => {
        const panel = tabPanel(canvasElement, 'Transfers')
        const scope = within(panel)
        await expect(scope.getByText('No transfers yet.')).toBeVisible()
        const pager = within(scope.getByRole('navigation', {name: 'pagination'}))
        await expect(pager.getByRole('link', {name: 'last page, page 3'})).toBeVisible()
        expect(pager.queryByRole('link', {current: 'page'})).toBeNull()
        expectPagersFit(canvasElement)
    }),
}

const LABELED_TO = EDGE_ROWS[0].to
const CONTRACT_FROM = EDGE_ROWS[1].from

export const EdgeCases: StoryObj = {
    ...detail(BUSY, {
        tab: 'nfts',
        nftTransfers: EDGE_ROWS,
        tokens: [token(0, {id: LABELED_TO})],
        evmAddresses: [{id: CONTRACT_FROM}],
    }),
    play: all(cardsFit, async ({canvas}) => {
        const table = canvas.getByRole('columnheader', {name: 'Transaction'}).closest('table')!
        const cells = [...table.querySelectorAll('tbody tr')].map(tr => tr.firstElementChild!)
        expect(cells.map(td => td.querySelector('a')?.getAttribute('href')?.split('/')[1] ?? td.textContent)).toEqual(['tx', 'extrinsic', '—'])
        await expect(within(table).getByRole('link', {name: 'NGS'})).toHaveAttribute('href', `/nft/${stones.id}`)
        await expect(within(table).getByRole('link', {name: NAMED_ONLY.name!})).toHaveAttribute('href', `/nft/${NAMED_ONLY.id}`)
        await expect(within(table).getByRole('link', {name: shortHash(UNNAMED.id)})).toHaveAttribute('href', `/nft/${UNNAMED.id}`)
        await expect(within(table).getByRole('link', {name: 'oUSD'})).toHaveAttribute('href', `/address/${LABELED_TO}`)
        await expect(within(table).getByText('SC')).toBeVisible()
        expect([...table.querySelectorAll('tbody [data-slot=badge]')].map(b => b.textContent)).toEqual(['ERC721', 'ERC1155', 'ERC721'])
        expect(columnTexts(table, 'Amount')).toEqual(['1', '5', '1'])
    }),
}
