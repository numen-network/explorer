import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import type {NftHolderRow} from '@/lib/gql'
import {HOLDER_DIST_LIMIT} from '@/lib/holderDistribution'
import {evmAddress, nftHolder} from '../../../../../mock/fixtures/evm.js'
import {all, cardsFit, columnTexts, expectAddressForm, expectFits, expectPagersFit, tooltipsInView} from '../../../../.storybook/fit'
import {pageMeta} from '../../../../.storybook/page'
import NftCollectionPage from './page'
import {badges, nftCollectionPage, stones} from './page.stories.helpers'

export default {title: 'Pages/NFT Collection/Holders', ...pageMeta(NftCollectionPage)}

const TITLE = 'Asset Breakdown by Holders'
const HOLDERS_TAB = {tab: 'holders'}
const params = (a: Element) => Object.fromEntries(new URL((a as HTMLAnchorElement).href).searchParams)
const breakdownLabels = (root: HTMLElement) =>
    within(within(root).getByRole('list', {name: TITLE}))
        .getAllByRole('listitem')
        .map(li => li.children[1].textContent)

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
    play: all(cardsFit, tooltipsInView, async ({canvas, canvasElement}) => {
        const dist = canvas.getByRole('list', {name: TITLE}).closest('[data-slot=card]')!
        expectFits(dist)
        await expect(canvasElement).toHaveTextContent('A total of 6 holders')
        const table = canvasElement.querySelector('table')!
        expectAddressForm(table)
        const headers = within(table).getAllByRole('columnheader').map(h => h.textContent)
        expect(headers.slice(0, 4)).toEqual(['#', 'Holders', 'Amount', 'Percentage'])
        expect(columnTexts(table, 'Amount')).toEqual(['612', '306', '204', '153', '122', '102'])
        await expect(canvas.getByPlaceholderText('Search by Token Holder')).toBeVisible()
    }),
}

const cappedCol = {...stones, holderCount: 10_001, totalSupply: '20000'}
const cappedTopHolders = Array.from({length: HOLDER_DIST_LIMIT}, (_, i) =>
    nftHolder(cappedCol, evmAddress(i), i, {balance: i < 10 ? '100' : i < 50 ? '20' : i < 100 ? '10' : '5', tokenTypeCount: 1})
) as NftHolderRow[]

export const PageTwoCapped: StoryObj = {
    ...nftCollectionPage(
        cappedCol,
        {holders: cappedTopHolders.slice(0, 40), topHolders: cappedTopHolders, holderCount: 10_001},
        {tab: 'holders', page: '2'}
    ),
    play: async ({canvas, canvasElement}) => {
        const dist = canvas.getByRole('list', {name: TITLE}).closest('[data-slot=card]')!
        expectFits(dist)
        expect(breakdownLabels(canvasElement)).toEqual(['Top 10', '11-50', '51-100', '101-500', 'Others'])
        await expect(canvasElement).toHaveTextContent('A total of 10,001 holders')
        const table = canvasElement.querySelector('table')!
        expectAddressForm(table)
        expect(columnTexts(table, '#')).toEqual(Array.from({length: 20}, (_, i) => String(21 + i)))
        await expect(canvas.getByRole('link', {name: 'page 2', current: 'page'})).toBeVisible()
        await expect(canvas.getByRole('link', {name: 'last page, page 500'})).toBeVisible()
        await expect(canvas.getByText('Latest 10,000')).toBeVisible()
        const pages = [...canvasElement.querySelectorAll('[data-slot=pagination] a[href]')]
        expect(pages.length).toBeGreaterThan(0)
        for (const a of pages) expect(params(a)).toMatchObject({tab: 'holders'})
        expectPagersFit(canvasElement)
    },
}

export const AtTenThousandCap: StoryObj = {
    ...nftCollectionPage(
        {...cappedCol, holderCount: 10_000},
        {holders: cappedTopHolders.slice(0, 20), topHolders: cappedTopHolders, holderCount: 10_000},
        HOLDERS_TAB
    ),
    play: async ({canvas, canvasElement}) => {
        await expect(canvasElement).toHaveTextContent('A total of 10,000 holders')
        expect(canvas.queryByText('Latest 10,000')).toBeNull()
        await expect(canvas.getByRole('link', {name: 'last page, page 500'})).toBeVisible()
        expectPagersFit(canvasElement)
    },
}

const fallbackSupplyCol = {...stones, totalSupply: null, tokenCount: 1_000, holderCount: 3}
const fallbackSupplyHolders = [
    nftHolder(fallbackSupplyCol, evmAddress(20), 0, {balance: '500', tokenTypeCount: 500}),
    nftHolder(fallbackSupplyCol, evmAddress(21), 1, {balance: '300', tokenTypeCount: 300}),
    nftHolder(fallbackSupplyCol, evmAddress(22), 2, {balance: '200', tokenTypeCount: 200}),
] as NftHolderRow[]

export const Erc721SupplyFallbackToTokenCount: StoryObj = {
    ...nftCollectionPage(fallbackSupplyCol, {holders: fallbackSupplyHolders}, HOLDERS_TAB),
    play: async ({canvas, canvasElement}) => {
        const list = canvas.getByRole('list', {name: TITLE})
        await expect(within(list).getByText('100.00%')).toBeVisible()
        const table = canvasElement.querySelector('table')!
        expect(columnTexts(table, 'Percentage')).toEqual(['50.00%', '30.00%', '20.00%'])
    },
}

const zeroSupplyCol = {...stones, totalSupply: '0', holderCount: 2}
const zeroSupplyHolders = [
    nftHolder(zeroSupplyCol, evmAddress(25), 0, {balance: '5', tokenTypeCount: 5}),
    nftHolder(zeroSupplyCol, evmAddress(26), 1, {balance: '3', tokenTypeCount: 3}),
] as NftHolderRow[]

export const Erc721SupplyZero: StoryObj = {
    ...nftCollectionPage(zeroSupplyCol, {holders: zeroSupplyHolders}, HOLDERS_TAB),
    play: async ({canvas, canvasElement}) => {
        expect(canvas.queryByText(TITLE)).toBeNull()
        await expect(canvasElement).toHaveTextContent('A total of 2 holders')
        const table = canvasElement.querySelector('table')!
        expect(columnTexts(table, 'Percentage')).toEqual(['—', '—'])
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

export const LookupZeroBalance: StoryObj = {
    ...nftCollectionPage(
        {...stones, holderCount: 6},
        {holders: holders721, holderLookup: nftHolder(stones, missingHolder, 0, {balance: '0', tokenTypeCount: 0}) as NftHolderRow},
        {tab: 'holders', q: missingHolder}
    ),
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
