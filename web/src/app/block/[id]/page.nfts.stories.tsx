import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import type {NftTransferRow} from '@/lib/gql'
import {shortTokenId} from '@/lib/nft'
import {NFT_LONG_ID, nftCollection, nftTransfer} from '../../../../../mock/fixtures/evm.js'
import {columnTexts, expectPagersFit} from '../../../../.storybook/fit'
import {pageMeta} from '../../../../.storybook/page'
import BlockPage from './page'
import {BUSY, detail} from './page.stories.helpers'

export default {title: 'Pages/Block/Transfers | NFTs', ...pageMeta(BlockPage)}

const H = BUSY.block.height
const stones = nftCollection(0, 'ERC721')
const badges = nftCollection(3, 'ERC1155')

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

const mixed = [
    nftTransfer(stones, '42', H, 0),
    nftTransfer(badges, NFT_LONG_ID, H, 1, {amount: '25'}),
    nftTransfer(nftCollection(2, 'ERC721', {name: null, symbol: null}), '7', H, 2),
] as NftTransferRow[]

export const Many: StoryObj = {
    ...detail(BUSY, {tab: 'nfts', nftTransfers: mixed}),
    play: async ({canvas}) => {
        const table = canvas.getByRole('columnheader', {name: 'Transaction'}).closest('table')!
        expect(columnTexts(table, 'Amount')).toEqual(['1', '25', '1'])
        expect(within(table).getByRole('link', {name: `#${shortTokenId(NFT_LONG_ID)}`})).toHaveAttribute('href', `/nft/${badges.id}/${NFT_LONG_ID}`)
    },
}
