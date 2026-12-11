import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, screen, within} from 'storybook/test'
import type {NftTransferRow} from '@/lib/gql'
import {shortTokenId} from '@/lib/nft'
import {HEAD} from '../../../../../mock/fixtures.js'
import {evmAddress, NFT_LONG_ID, nftTransfer, ZERO_ADDRESS} from '../../../../../mock/fixtures/evm.js'
import {columnTexts, expectPagersFit} from '../../../../.storybook/fit'
import {pageMeta} from '../../../../.storybook/page'
import NftCollectionPage from './page'
import {badges, nftCollectionPage, stones} from './page.stories.helpers'

export default {title: 'Pages/NFT Collection/Transfers', ...pageMeta(NftCollectionPage)}

const params = (a: Element) => Object.fromEntries(new URL((a as HTMLAnchorElement).href).searchParams)
const EXACT_14 = '12345678901234'
const SHORTENED_15 = '123456789012345'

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
    nftTransfer(stones, EXACT_14, HEAD - 12, 2),
    nftTransfer(stones, SHORTENED_15, HEAD - 16, 3),
    ...Array.from({length: 16}, (_, i) => nftTransfer(stones, String(50 - i), HEAD - 20 - i * 4, i + 4)),
] as NftTransferRow[]

export const Erc721Many: StoryObj = {
    ...nftCollectionPage({...stones, transferCount: 10_000}, {transfers: many721, contracts: [vault]}),
    play: async ({canvas, canvasElement, userEvent}) => {
        const table = canvas.getByRole('columnheader', {name: 'Transaction'}).closest('table')!
        await expect(within(table).getByText('Zero Address')).toBeVisible()
        expect(within(table).getAllByText('SC').length).toBeGreaterThan(0)
        expect(columnTexts(table, 'Token ID').slice(0, 4)).toEqual(['#104', '#88', `#${EXACT_14}`, '#123456…012345'])
        const exact = within(table).getByRole('link', {name: `#${EXACT_14}`})
        expect(exact).not.toHaveAttribute('data-slot', 'tooltip-trigger')
        const shortened = within(table).getByRole('link', {name: '#123456…012345'})
        shortened.scrollIntoView({inline: 'center', block: 'nearest'})
        await userEvent.hover(shortened)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent(`#${SHORTENED_15}`)
        await userEvent.unhover(shortened)
        expect(canvas.queryByText('Latest 10,000')).toBeNull()
        await expect(canvas.getByRole('link', {name: 'last page, page 500'})).toBeVisible()
        expectPagersFit(canvasElement)
    },
}

const paged721 = Array.from({length: 40}, (_, i) => nftTransfer(stones, String(200 - i), HEAD - 2 - i * 3, i)) as NftTransferRow[]

export const PageTwoCapped: StoryObj = {
    ...nftCollectionPage({...stones, transferCount: 10_001}, {transfers: paged721}, {tab: 'transfers', page: '2'}),
    play: async ({canvas, canvasElement}) => {
        const table = canvas.getByRole('columnheader', {name: 'Transaction'}).closest('table')!
        const tokenIds = columnTexts(table, 'Token ID')
        expect(tokenIds).toHaveLength(20)
        expect(tokenIds[0]).toBe('#180')
        expect(tokenIds[19]).toBe('#161')
        await expect(canvas.getByRole('link', {name: 'page 2', current: 'page'})).toBeVisible()
        await expect(canvas.getByRole('link', {name: 'last page, page 500'})).toBeVisible()
        await expect(canvas.getByText('Latest 10,000')).toBeVisible()
        const pages = [...canvasElement.querySelectorAll('[data-slot=pagination] a[href]')]
        expect(pages.length).toBeGreaterThan(0)
        for (const a of pages) expect(params(a)).toMatchObject({tab: 'transfers'})
        expectPagersFit(canvasElement)
    },
}

export const Sources: StoryObj = {
    ...nftCollectionPage(
        {...stones, transferCount: 3},
        {
            transfers: [
                nftTransfer(stones, '104', HEAD - 3, 0),
                nftTransfer(stones, '88', HEAD - 4, 1, {transaction: null}),
                nftTransfer(stones, '12', HEAD - 5, 2, {transaction: null, extrinsic: null}),
            ] as NftTransferRow[],
        }
    ),
    play: async ({canvas}) => {
        const table = canvas.getByRole('columnheader', {name: 'Transaction'}).closest('table')!
        const bodyRows = [...table.querySelectorAll('tbody tr')]
        expect(bodyRows.map(tr => tr.children[0].querySelector('a')?.getAttribute('href')?.split('/')[1] ?? tr.children[0].textContent)).toEqual([
            'tx',
            'extrinsic',
            '—',
        ])
        expect(bodyRows.map(tr => tr.children[1].querySelector('a')?.getAttribute('href')?.split('/')[1])).toEqual(['block', 'block', 'block'])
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
