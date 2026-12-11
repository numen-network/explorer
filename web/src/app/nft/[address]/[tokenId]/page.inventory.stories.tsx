import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {fmtInt} from '@/lib/format'
import type {NftBalanceRow} from '@/lib/gql'
import {evmAddress, NFT_LONG_ID, nftBalance} from '../../../../../../mock/fixtures/evm.js'
import {columnTexts, expectAddressForm, expectPagersFit} from '../../../../../.storybook/fit'
import {pageMeta} from '../../../../../.storybook/page'
import NftItemPage from './page'
import {badgeLong, badges, nftItemPage, stone42, stones} from './page.stories.helpers'

export default {title: 'Pages/NFT Item/Inventory', ...pageMeta(NftItemPage)}

const INV_TAB = {tab: 'inventory'}
const params = (a: Element) => Object.fromEntries(new URL((a as HTMLAnchorElement).href).searchParams)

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

const pagedHolders1155 = Array.from({length: 40}, (_, i) =>
    nftBalance(badges, NFT_LONG_ID, evmAddress(i + 1), String(500 - i * 10), i)
) as NftBalanceRow[]

export const Erc1155PageTwoCapped: StoryObj = {
    ...nftItemPage(
        badges,
        {...badgeLong, holderCount: 10_001},
        {balances: pagedHolders1155, balanceCount: 10_001},
        {tab: 'inventory', page: '2'}
    ),
    play: async ({canvas, canvasElement}) => {
        await expect(canvasElement).toHaveTextContent('A total of 10,001 holders')
        const table = canvasElement.querySelector('table')!
        expectAddressForm(table)
        expect(columnTexts(table, '#')).toEqual(Array.from({length: 20}, (_, i) => String(21 + i)))
        await expect(canvas.getByRole('link', {name: 'page 2', current: 'page'})).toBeVisible()
        await expect(canvas.getByRole('link', {name: 'last page, page 500'})).toBeVisible()
        await expect(canvas.getByText('Latest 10,000')).toBeVisible()
        const pages = [...canvasElement.querySelectorAll<HTMLAnchorElement>('[data-slot=pagination] a[href]')]
        expect(pages.length).toBeGreaterThan(0)
        for (const a of pages) {
            expect(new URL(a.href).pathname).toBe(`/nft/${badges.id}/${NFT_LONG_ID}`)
            expect(params(a)).toMatchObject({tab: 'inventory'})
        }
        expectPagersFit(canvasElement)
    },
}

export const Erc1155AtTenThousandCap: StoryObj = {
    ...nftItemPage(
        badges,
        {...badgeLong, holderCount: 10_000},
        {balances: pagedHolders1155.slice(0, 20), balanceCount: 10_000},
        INV_TAB
    ),
    play: async ({canvas, canvasElement}) => {
        await expect(canvasElement).toHaveTextContent('A total of 10,000 holders')
        expect(canvas.queryByText('Latest 10,000')).toBeNull()
        await expect(canvas.getByRole('link', {name: 'last page, page 500'})).toBeVisible()
        expectPagersFit(canvasElement)
    },
}

const thousandHolders1155 = Array.from({length: 1_000}, (_, i) =>
    nftBalance(badges, NFT_LONG_ID, evmAddress(i + 1), String(2_000 - i), i)
) as NftBalanceRow[]

export const Erc1155RankFormatted: StoryObj = {
    ...nftItemPage(
        badges,
        {...badgeLong, holderCount: 1_000},
        {balances: thousandHolders1155, balanceCount: 1_000},
        {tab: 'inventory', page: '50'}
    ),
    play: async ({canvasElement}) => {
        const table = canvasElement.querySelector('table')!
        expect(columnTexts(table, '#')).toEqual(Array.from({length: 20}, (_, i) => fmtInt(981 + i)))
        expectPagersFit(canvasElement)
    },
}

const nullBalance1155 = {...nftBalance(badges, NFT_LONG_ID, evmAddress(9), '0', 0), balance: null} as NftBalanceRow

export const Erc1155NullBalance: StoryObj = {
    ...nftItemPage(badges, {...badgeLong, holderCount: 1}, {balances: [nullBalance1155]}, INV_TAB),
    play: async ({canvasElement}) => {
        const table = canvasElement.querySelector('table')!
        expect(columnTexts(table, 'Amount')).toEqual(['—'])
    },
}
