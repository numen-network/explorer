import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {fmtInt} from '@/lib/format'
import type {NftTransferRow} from '@/lib/gql'
import {shortTokenId} from '@/lib/nft'
import {HEAD} from '../../../../../../mock/fixtures.js'
import {NFT_LONG_ID, nftTransfer} from '../../../../../../mock/fixtures/evm.js'
import {columnTexts, expectPagersFit} from '../../../../../.storybook/fit'
import {pageMeta} from '../../../../../.storybook/page'
import NftItemPage from './page'
import {badgeLong, badges, nftItemPage, stone42, stones} from './page.stories.helpers'

export default {title: 'Pages/NFT Item/Transfers', ...pageMeta(NftItemPage)}

const params = (a: Element) => Object.fromEntries(new URL((a as HTMLAnchorElement).href).searchParams)

export const Empty: StoryObj = {
    ...nftItemPage(stones, {...stone42, transferCount: 0}, {transfers: []}),
    play: async ({canvas}) => {
        await expect(canvas.getByText('No transfers yet.')).toBeVisible()
    },
}

const one721 = nftTransfer(stones, '42', HEAD - 2, 0) as NftTransferRow

export const One: StoryObj = {
    ...nftItemPage(stones, {...stone42, transferCount: 1}, {transfers: [one721]}),
    play: async ({canvas, canvasElement}) => {
        const table = canvas.getByRole('columnheader', {name: 'Transaction'}).closest('table')!
        const headers = within(table).getAllByRole('columnheader').map(h => h.textContent)
        expect(headers).toEqual(['Transaction', 'Block', 'Age | Date (UTC)', 'From', 'To', 'Token ID'])
        expect(columnTexts(table, 'Token ID')).toEqual(['42'])
        expect(within(table).queryByRole('link', {name: /42/})).toBeNull()
        expectPagersFit(canvasElement)
    },
}

const rows721 = [
    nftTransfer(stones, '42', HEAD - 2, 0),
    nftTransfer(stones, '42', HEAD - 12, 1),
] as NftTransferRow[]

export const Erc721: StoryObj = {
    ...nftItemPage(stones, {...stone42, transferCount: 2}, {transfers: rows721}),
    play: async ({canvas, canvasElement}) => {
        const table = canvas.getByRole('columnheader', {name: 'Transaction'}).closest('table')!
        const headers = within(table).getAllByRole('columnheader').map(h => h.textContent)
        expect(headers).toEqual(['Transaction', 'Block', 'Age | Date (UTC)', 'From', 'To', 'Token ID'])
        expect(columnTexts(table, 'Token ID')).toEqual(['42', '42'])
        expect(within(table).queryByRole('link', {name: /42/})).toBeNull()
        expectPagersFit(canvasElement)
    },
}

const paged721 = Array.from({length: 40}, (_, i) => nftTransfer(stones, '42', HEAD - 2 - i * 3, i)) as NftTransferRow[]

export const PageTwoCapped: StoryObj = {
    ...nftItemPage(stones, {...stone42, transferCount: 10_001}, {transfers: paged721}, {tab: 'transfers', page: '2'}),
    play: async ({canvas, canvasElement}) => {
        const table = canvas.getByRole('columnheader', {name: 'Transaction'}).closest('table')!
        const blocks = columnTexts(table, 'Block')
        expect(blocks).toHaveLength(20)
        expect(blocks[0]).toBe(`#${fmtInt(HEAD - 2 - 20 * 3)}`)
        expect(blocks[19]).toBe(`#${fmtInt(HEAD - 2 - 39 * 3)}`)
        await expect(canvas.getByRole('link', {name: 'page 2', current: 'page'})).toBeVisible()
        await expect(canvas.getByRole('link', {name: 'last page, page 500'})).toBeVisible()
        await expect(canvas.getByText('Latest 10,000')).toBeVisible()
        const pages = [...canvasElement.querySelectorAll<HTMLAnchorElement>('[data-slot=pagination] a[href]')]
        expect(pages.length).toBeGreaterThan(0)
        for (const a of pages) {
            expect(new URL(a.href).pathname).toBe(`/nft/${stones.id}/42`)
            expect(params(a)).toMatchObject({tab: 'transfers'})
        }
        expectPagersFit(canvasElement)
    },
}

export const AtTenThousandCap: StoryObj = {
    ...nftItemPage(stones, {...stone42, transferCount: 10_000}, {transfers: paged721.slice(0, 20)}, {tab: 'transfers'}),
    play: async ({canvas, canvasElement}) => {
        expect(canvas.queryByText('Latest 10,000')).toBeNull()
        await expect(canvas.getByRole('link', {name: 'last page, page 500'})).toBeVisible()
        expectPagersFit(canvasElement)
    },
}

const rows1155 = [
    nftTransfer(badges, NFT_LONG_ID, HEAD - 3, 0, {amount: '50'}),
    nftTransfer(badges, NFT_LONG_ID, HEAD - 10, 1, {amount: '10'}),
] as NftTransferRow[]

export const Erc1155: StoryObj = {
    ...nftItemPage(badges, {...badgeLong, transferCount: 2}, {transfers: rows1155}),
    play: async ({canvas}) => {
        const table = canvas.getByRole('columnheader', {name: 'Transaction'}).closest('table')!
        const headers = within(table).getAllByRole('columnheader').map(h => h.textContent)
        expect(headers).toEqual(['Transaction', 'Block', 'Age | Date (UTC)', 'From', 'To', 'Token ID', 'Amount'])
        expect(columnTexts(table, 'Token ID')).toEqual([shortTokenId(NFT_LONG_ID), shortTokenId(NFT_LONG_ID)])
        expect(columnTexts(table, 'Amount')).toEqual(['50', '10'])
    },
}
