import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import type {NftBalanceRow} from '@/lib/gql'
import {evmAddress, NFT_LONG_ID, nftBalance} from '../../../../../../mock/fixtures/evm.js'
import {columnTexts, expectAddressForm, expectPagersFit} from '../../../../../.storybook/fit'
import {pageMeta} from '../../../../../.storybook/page'
import NftItemPage from './page'
import {badgeLong, badges, nftItemPage, stone42, stones} from './page.stories.helpers'

export default {title: 'Pages/NFT Item/Inventory', ...pageMeta(NftItemPage)}

const INV_TAB = {tab: 'inventory'}

export const Empty: StoryObj = {
    ...nftItemPage(stones, {...stone42, owner: null, holderCount: 0}, {balances: []}, INV_TAB),
    play: async ({canvas}) => {
        await expect(canvas.getByText('No current holders.')).toBeVisible()
    },
}

const holder721 = nftBalance(stones, '42', stone42.owner!, '1', 0) as NftBalanceRow

export const Erc721Holder: StoryObj = {
    ...nftItemPage(stones, stone42, {balances: [holder721]}, INV_TAB),
    play: async ({canvasElement}) => {
        await expect(canvasElement).toHaveTextContent('A total of 1 holder')
        const table = canvasElement.querySelector('table')!
        expectAddressForm(table)
        const headers = within(table).getAllByRole('columnheader').map(h => h.textContent)
        expect(headers.slice(0, 2)).toEqual(['Token ID', 'Holder'])
        expect(columnTexts(table, 'Token ID')).toEqual(['#42'])
        expectPagersFit(canvasElement)
    },
}

const holders1155 = [
    nftBalance(badges, NFT_LONG_ID, evmAddress(1), '400', 0),
    nftBalance(badges, NFT_LONG_ID, evmAddress(2), '250', 1),
    nftBalance(badges, NFT_LONG_ID, evmAddress(3), '100', 2),
] as NftBalanceRow[]

export const Erc1155Holders: StoryObj = {
    ...nftItemPage(badges, {...badgeLong, holderCount: 3}, {balances: holders1155}, INV_TAB),
    play: async ({canvasElement}) => {
        await expect(canvasElement).toHaveTextContent('A total of 3 holders')
        const table = canvasElement.querySelector('table')!
        expectAddressForm(table)
        const headers = within(table).getAllByRole('columnheader').map(h => h.textContent)
        expect(headers.slice(0, 3)).toEqual(['#', 'Holder', 'Amount'])
        expect(columnTexts(table, 'Amount')).toEqual(['400', '250', '100'])
    },
}
