import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import type {NftTransferRow} from '@/lib/gql'
import {shortTokenId} from '@/lib/nft'
import {HEAD} from '../../../../../mock/fixtures.js'
import {evmAddress, NFT_LONG_ID, nftTransfer, ZERO_ADDRESS} from '../../../../../mock/fixtures/evm.js'
import {columnTexts, expectPagersFit} from '../../../../.storybook/fit'
import {pageMeta} from '../../../../.storybook/page'
import NftCollectionPage from './page'
import {badges, nftCollectionPage, stones} from './page.stories.helpers'

export default {title: 'Pages/NFT Collection/Transfers', ...pageMeta(NftCollectionPage)}

const one721 = nftTransfer(stones, '42', HEAD - 5, 0) as NftTransferRow

export const Empty: StoryObj = {
    ...nftCollectionPage({...stones, transferCount: 0}, {transfers: []}),
    play: async ({canvas}) => {
        await expect(canvas.getByText('No transfers yet.')).toBeVisible()
    },
}

export const One: StoryObj = {
    ...nftCollectionPage({...stones, transferCount: 1}, {transfers: [one721]}),
    play: async ({canvas, canvasElement}) => {
        const table = canvas.getByRole('columnheader', {name: 'Transaction'}).closest('table')!
        const headers = within(table).getAllByRole('columnheader').map(h => h.textContent)
        expect(headers).toEqual(['Transaction', 'Block', 'Age | Date (UTC)', 'From', 'To', 'Token ID'])
        expect(within(table).getByRole('link', {name: '#42'})).toHaveAttribute('href', `/nft/${stones.id}/42`)
        expectPagersFit(canvasElement)
    },
}

const vault = evmAddress(60)
const many721 = [
    nftTransfer(stones, '104', HEAD - 2, 0, {from: ZERO_ADDRESS, to: evmAddress(1)}),
    nftTransfer(stones, '88', HEAD - 8, 1, {from: evmAddress(1), to: vault}),
    nftTransfer(stones, '12', HEAD - 15, 2),
] as NftTransferRow[]

export const Erc721Many: StoryObj = {
    ...nftCollectionPage({...stones, transferCount: 3}, {transfers: many721, contracts: [vault]}),
    play: async ({canvas}) => {
        const table = canvas.getByRole('columnheader', {name: 'Transaction'}).closest('table')!
        await expect(within(table).getByText('Zero Address')).toBeVisible()
        expect(within(table).getAllByText('SC').length).toBeGreaterThan(0)
        expect(columnTexts(table, 'Token ID')).toEqual(['#104', '#88', '#12'])
    },
}

const many1155 = [
    nftTransfer(badges, '1', HEAD - 3, 0, {amount: '25'}),
    nftTransfer(badges, NFT_LONG_ID, HEAD - 9, 1, {amount: '5'}),
] as NftTransferRow[]

export const Erc1155: StoryObj = {
    ...nftCollectionPage({...badges, transferCount: 2}, {transfers: many1155}),
    play: async ({canvas}) => {
        const table = canvas.getByRole('columnheader', {name: 'Transaction'}).closest('table')!
        const headers = within(table).getAllByRole('columnheader').map(h => h.textContent)
        expect(headers).toEqual(['Transaction', 'Block', 'Age | Date (UTC)', 'From', 'To', 'Token ID', 'Amount'])
        expect(columnTexts(table, 'Amount')).toEqual(['25', '5'])
        const longLink = within(table).getByRole('link', {name: `#${shortTokenId(NFT_LONG_ID)}`})
        expect(longLink).toHaveAttribute('href', `/nft/${badges.id}/${NFT_LONG_ID}`)
    },
}
