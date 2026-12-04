import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import type {NftHolderRow} from '@/lib/gql'
import {evmAddress, nftHolder} from '../../../../../mock/fixtures/evm.js'
import {columnTexts, expectAddressForm, expectFits, expectPagersFit} from '../../../../.storybook/fit'
import {pageMeta} from '../../../../.storybook/page'
import NftCollectionPage from './page'
import {badges, nftCollectionPage, stones} from './page.stories.helpers'

export default {title: 'Pages/NFT Collection/Holders', ...pageMeta(NftCollectionPage)}

const TITLE = 'Asset Breakdown by Holders'
const HOLDERS_TAB = {tab: 'holders'}

export const Empty: StoryObj = {
    ...nftCollectionPage({...stones, holderCount: 0, tokenCount: 0, totalSupply: '0'}, {holders: []}, HOLDERS_TAB),
    play: async ({canvas}) => {
        expect(canvas.queryByText(TITLE)).toBeNull()
        await expect(canvas.getByText('No token holders yet.')).toBeVisible()
    },
}

const solo721 = {...stones, holderCount: 1, tokenCount: 10, totalSupply: '10'}
const soloHolder = nftHolder(solo721, evmAddress(0), 0, {balance: '10', tokenTypeCount: 10}) as NftHolderRow

export const One: StoryObj = {
    ...nftCollectionPage(solo721, {holders: [soloHolder]}, HOLDERS_TAB),
    play: async ({canvas, canvasElement}) => {
        await expect(canvasElement).toHaveTextContent('A total of 1 token holder')
        const list = canvas.getByRole('list', {name: TITLE})
        expect(within(list).getByText('100.00%')).toBeVisible()
        expectPagersFit(canvasElement)
    },
}

const holders721 = Array.from({length: 6}, (_, i) => nftHolder(stones, evmAddress(i), i)) as NftHolderRow[]

export const Erc721Many: StoryObj = {
    ...nftCollectionPage({...stones, holderCount: 6}, {holders: holders721}, HOLDERS_TAB),
    play: async ({canvas, canvasElement}) => {
        const dist = canvas.getByRole('list', {name: TITLE}).closest('[data-slot=card]')!
        expectFits(dist)
        const table = canvasElement.querySelector('table')!
        expectAddressForm(table)
        const headers = within(table).getAllByRole('columnheader').map(h => h.textContent)
        expect(headers.slice(0, 4)).toEqual(['#', 'Holders', 'Amount', 'Percentage'])
        expect(columnTexts(table, 'Amount')).toEqual(['612', '306', '204', '153', '122', '102'])
        await expect(canvas.getByPlaceholderText('Search by Token Holder')).toBeVisible()
    },
}

const holders1155 = Array.from({length: 4}, (_, i) => nftHolder(badges, evmAddress(i + 10), i)) as NftHolderRow[]

export const Erc1155: StoryObj = {
    ...nftCollectionPage({...badges, holderCount: 4}, {holders: holders1155}, HOLDERS_TAB),
    play: async ({canvas, canvasElement}) => {
        expect(canvas.queryByText(TITLE)).toBeNull()
        const table = canvasElement.querySelector('table')!
        const headers = within(table).getAllByRole('columnheader').map(h => h.textContent)
        expect(headers.slice(0, 3)).toEqual(['#', 'Holders', 'ID Type'])
        expect(columnTexts(table, 'ID Type')).toEqual(['24', '22', '20', '18'])
    },
}

export const FilteredEmpty: StoryObj = {
    ...nftCollectionPage({...stones, holderCount: 6}, {holders: holders721}, {tab: 'holders', q: '0xdeadbeef'}),
    play: async ({canvas}) => {
        await expect(canvas.getByText('No matching token holders.')).toBeVisible()
    },
}
