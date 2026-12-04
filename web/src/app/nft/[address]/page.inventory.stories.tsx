import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import type {NftTokenRow} from '@/lib/gql'
import {shortTokenId} from '@/lib/nft'
import {evmAddress, NFT_LONG_ID, nftToken} from '../../../../../mock/fixtures/evm.js'
import {columnTexts, expectAddressForm, expectPagersFit} from '../../../../.storybook/fit'
import {pageMeta} from '../../../../.storybook/page'
import NftCollectionPage from './page'
import {badges, nftCollectionPage, stones} from './page.stories.helpers'

export default {title: 'Pages/NFT Collection/Inventory', ...pageMeta(NftCollectionPage)}

const INV_TAB = {tab: 'inventory'}

export const Empty: StoryObj = {
    ...nftCollectionPage({...stones, tokenCount: 0}, {tokens: []}, INV_TAB),
    play: async ({canvas}) => {
        await expect(canvas.getByText('No token IDs held.')).toBeVisible()
    },
}

const oneToken = nftToken(stones, '104', {owner: evmAddress(2)}) as NftTokenRow

export const One: StoryObj = {
    ...nftCollectionPage({...stones, tokenCount: 1}, {tokens: [oneToken]}, INV_TAB),
    play: async ({canvas, canvasElement}) => {
        await expect(canvasElement).toHaveTextContent('A total of 1 token ID')
        expect(canvas.getByRole('link', {name: '#104'})).toHaveAttribute('href', `/nft/${stones.id}/104`)
        expectPagersFit(canvasElement)
    },
}

const tokens721 = [
    nftToken(stones, '104', {owner: evmAddress(1)}),
    nftToken(stones, '88', {owner: evmAddress(2)}),
    nftToken(stones, '12', {owner: evmAddress(3)}),
] as NftTokenRow[]

export const Erc721Many: StoryObj = {
    ...nftCollectionPage({...stones, tokenCount: 3}, {tokens: tokens721}, INV_TAB),
    play: async ({canvas, canvasElement}) => {
        const table = canvasElement.querySelector('table')!
        expectAddressForm(table)
        expect(columnTexts(table, 'Token ID')).toEqual(['#104', '#88', '#12'])
        const sortLink = within(table).getByRole('link', {name: /Token ID/})
        expect(sortLink).toHaveAttribute('href', `/nft/${stones.id}?tab=inventory&order=asc`)
        await expect(canvas.getByPlaceholderText('Search by Token Holder / Token ID')).toBeVisible()
    },
}

export const AscendingOrder: StoryObj = {
    ...nftCollectionPage({...stones, tokenCount: 3}, {tokens: tokens721}, {tab: 'inventory', order: 'asc'}),
    play: async ({canvasElement}) => {
        const table = canvasElement.querySelector('table')!
        expect(columnTexts(table, 'Token ID')).toEqual(['#12', '#88', '#104'])
        const sortLink = within(table).getByRole('link', {name: /Token ID/})
        expect(sortLink).toHaveAttribute('href', `/nft/${stones.id}?tab=inventory`)
    },
}

const tokens1155 = [
    nftToken(badges, NFT_LONG_ID, {holderCount: 42}),
    nftToken(badges, '7', {holderCount: 15}),
    nftToken(badges, '1', {holderCount: 1}),
] as NftTokenRow[]

export const Erc1155: StoryObj = {
    ...nftCollectionPage({...badges, tokenCount: 3}, {tokens: tokens1155}, INV_TAB),
    play: async ({canvas, canvasElement}) => {
        const table = canvasElement.querySelector('table')!
        expect(within(table).getByRole('link', {name: `#${shortTokenId(NFT_LONG_ID)}`})).toHaveAttribute('href', `/nft/${badges.id}/${NFT_LONG_ID}`)
        expect(within(table).getByRole('link', {name: '42'})).toHaveAttribute('href', `/nft/${badges.id}/${NFT_LONG_ID}?tab=inventory`)
        await expect(canvas.getByPlaceholderText('Search by Token ID')).toBeVisible()
    },
}

export const InvalidSearch: StoryObj = {
    ...nftCollectionPage({...stones, tokenCount: 3}, {tokens: tokens721}, {tab: 'inventory', q: 'not-a-valid-id'}),
    play: async ({canvas}) => {
        await expect(canvas.getByText('Please enter a valid Token Holder or Token ID.')).toBeVisible()
    },
}
