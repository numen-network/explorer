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
    play: async ({canvas, canvasElement}) => {
        expect(canvas.queryByText(TITLE)).toBeNull()
        await expect(canvasElement).toHaveTextContent('A total of 0 holders')
        await expect(canvas.getByText('No Data')).toBeVisible()
    },
}

const solo721 = {...stones, holderCount: 1, tokenCount: 10, totalSupply: '10'}
const soloHolder = nftHolder(solo721, evmAddress(0), 0, {balance: '10', tokenTypeCount: 10}) as NftHolderRow

export const One: StoryObj = {
    ...nftCollectionPage(solo721, {holders: [soloHolder]}, HOLDERS_TAB),
    play: async ({canvas, canvasElement}) => {
        await expect(canvasElement).toHaveTextContent('A total of 1 holder')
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
        await expect(canvasElement).toHaveTextContent('A total of 6 holders')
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

export const Erc721LookupFound: StoryObj = {
    ...nftCollectionPage({...stones, holderCount: 6}, {holders: holders721}, {tab: 'holders', q: holders721[3].address}),
    play: async ({canvas, canvasElement}) => {
        await expect(canvasElement).toHaveTextContent('A total of 1 holder')
        await expect(canvas.getByRole('textbox', {name: 'Search by Token Holder'})).toHaveValue(holders721[3].address)
        const table = canvasElement.querySelector('table')!
        expect(columnTexts(table, '#')).toEqual(['4'])
        expect(columnTexts(table, 'Amount')).toEqual(['153'])
        expect(columnTexts(table, 'Percentage')).toEqual(['1.53%'])
    },
}

// when an ERC721 contract omits balanceOf, balance is null and ranking falls back to tokenTypeCount after non-null balances
const nullBalanceHolders = [
    nftHolder(stones, evmAddress(50), 0, {balance: '5', tokenTypeCount: 5}) as NftHolderRow,
    nftHolder(stones, evmAddress(51), 1, {balance: null, tokenTypeCount: 12}) as NftHolderRow,
    nftHolder(stones, evmAddress(52), 2, {balance: null, tokenTypeCount: 4}) as NftHolderRow,
]

export const Erc721LookupNullBalance: StoryObj = {
    ...nftCollectionPage({...stones, holderCount: 3}, {holders: nullBalanceHolders}, {tab: 'holders', q: nullBalanceHolders[2].address}),
    play: async ({canvasElement}) => {
        const table = canvasElement.querySelector('table')!
        expect(columnTexts(table, '#')).toEqual(['3'])
        expect(columnTexts(table, 'Amount')).toEqual(['4'])
    },
}

export const Erc1155LookupFound: StoryObj = {
    ...nftCollectionPage({...badges, holderCount: 4}, {holders: holders1155}, {tab: 'holders', q: holders1155[2].address}),
    play: async ({canvas, canvasElement}) => {
        expect(canvas.queryByText(TITLE)).toBeNull()
        await expect(canvasElement).toHaveTextContent('A total of 1 holder')
        const table = canvasElement.querySelector('table')!
        expect(columnTexts(table, '#')).toEqual(['3'])
        expect(columnTexts(table, 'ID Type')).toEqual(['20'])
    },
}

const missingHolder = evmAddress(99)

export const LookupNotFound: StoryObj = {
    ...nftCollectionPage({...stones, holderCount: 6}, {holders: holders721}, {tab: 'holders', q: missingHolder}),
    play: async ({canvas, canvasElement}) => {
        await expect(canvasElement).toHaveTextContent('A total of 0 holders')
        await expect(canvas.getByRole('textbox', {name: 'Search by Token Holder'})).toHaveValue(missingHolder)
        expect(canvas.queryByRole('alert')).toBeNull()
        await expect(canvas.getByText('No Data')).toBeVisible()
    },
}

export const LookupInvalidAddress: StoryObj = {
    ...nftCollectionPage({...stones, holderCount: 6}, {holders: holders721}, {tab: 'holders', q: '0xdeadbeef'}),
    play: async ({canvas, canvasElement}) => {
        await expect(canvasElement).toHaveTextContent('A total of 0 holders')
        const input = canvas.getByRole('textbox', {name: 'Search by Token Holder'})
        await expect(input).toHaveValue('0xdeadbeef')
        await expect(input).toHaveAttribute('aria-invalid', 'true')
        await expect(canvas.getByRole('alert')).toHaveTextContent('Please enter a valid address.')
        await expect(canvas.getByText('No Data')).toBeVisible()
    },
}
