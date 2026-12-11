import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, screen, within} from 'storybook/test'
import {shortHash} from '@/lib/format'
import {evmAddress, NFT_LONG_ID, nftCollection, nftTransfer, UINT256_MAX, ZERO_ADDRESS} from '../../../../mock/fixtures/evm.js'
import {HEAD, rows} from '../../../../mock/fixtures.js'
import {all, cardsFit, columnTexts, expectPagersFit} from '../../../.storybook/fit'
import {pageMeta} from '../../../.storybook/page'
import TransfersPage from './page'
import {GENESIS_STONES, POSCAN_ARTIFACTS, transfersStory, wellKnown} from './page.stories.helpers'

export default {title: 'Pages/Transfers/ERC721', ...pageMeta(TransfersPage), decorators: [wellKnown]}

const ERC721_TAB = {tab: 'erc721'}
const params = (a: Element) => Object.fromEntries(new URL((a as HTMLAnchorElement).href).searchParams)
const txSources = (table: Element) => [...table.querySelectorAll('tbody tr')].map(tr => tr.children[0].querySelector('a')?.getAttribute('href')?.split('/')[1] ?? tr.children[0].textContent)

const NAMED_ONLY = nftCollection(10, 'ERC721', {symbol: null, name: 'Unnamed Stones'})
const BARE_COLLECTION = nftCollection(11, 'ERC721', {symbol: null, name: null})

const ONE_ROW = nftTransfer(GENESIS_STONES, '42', HEAD - 1, 0, {
    from: ZERO_ADDRESS,
    to: evmAddress(2),
    timestamp: '2026-11-20T11:59:20.000Z',
})

const MANY_ROWS = [
    ONE_ROW,
    nftTransfer(POSCAN_ARTIFACTS, NFT_LONG_ID, HEAD - 3, 1, {
        from: evmAddress(2),
        to: evmAddress(4),
        timestamp: '2026-11-20T11:58:10.000Z',
    }),
    nftTransfer(GENESIS_STONES, '108', HEAD - 5, 2, {
        from: evmAddress(4),
        to: ZERO_ADDRESS,
        transaction: null,
        timestamp: '2026-11-20T11:57:00.000Z',
    }),
]

const EDGE_ROWS = [
    nftTransfer(GENESIS_STONES, '12345678901234', HEAD - 1, 0, {
        from: evmAddress(2),
        to: evmAddress(3),
        timestamp: '2026-11-20T11:59:20.000Z',
    }),
    nftTransfer(NAMED_ONLY, '123456789012345', HEAD - 2, 1, {
        from: evmAddress(3),
        to: evmAddress(4),
        transaction: null,
        timestamp: '2026-11-20T11:58:10.000Z',
    }),
    nftTransfer(BARE_COLLECTION, UINT256_MAX, HEAD - 3, 2, {
        from: evmAddress(4),
        to: evmAddress(5),
        transaction: null,
        extrinsic: null,
        timestamp: '2026-11-20T11:57:00.000Z',
    }),
]

export const Empty: StoryObj = {
    ...transfersStory({counts: {native: 12, erc721: 0}, searchParams: ERC721_TAB}),
    play: all(cardsFit, async ({canvas}) => {
        await expect(canvas.getByText('A total of 0 ERC721 transfers')).toBeVisible()
        await expect(canvas.getByText('No transfers yet.')).toBeVisible()
    }),
}

export const One: StoryObj = {
    ...transfersStory({
        nftTransfers: [ONE_ROW],
        counts: {native: 12, erc721: 1},
        searchParams: ERC721_TAB,
    }),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('A total of 1 ERC721 transfer')).toBeVisible()
        const table = canvas.getByRole('columnheader', {name: 'Collection'}).closest('table')!
        expect(within(table).getAllByRole('columnheader').map(h => h.textContent)).toEqual([
            'Transaction',
            'Block',
            'Age | Date (UTC)',
            'From',
            'To',
            'Token ID',
            'Collection',
        ])
        expect(columnTexts(table, 'Token ID')).toEqual(['#42'])
        expect(columnTexts(table, 'Collection')).toEqual(['NGS'])
        expectPagersFit(canvasElement)
    }),
}

export const Many: StoryObj = {
    ...transfersStory({
        nftTransfers: MANY_ROWS,
        counts: {native: 119_755, erc20: 48_311, erc721: 12_345, erc1155: 42},
        searchParams: ERC721_TAB,
    }),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('A total of 12,345 ERC721 transfers')).toBeVisible()
        const table = canvas.getByRole('columnheader', {name: 'Collection'}).closest('table')!
        expect(columnTexts(table, 'Collection')).toEqual(['NGS', 'PSA', 'NGS'])
        expect(columnTexts(table, 'Token ID')).toEqual(['#42', '#996881…000000', '#108'])
        expect(txSources(table)).toEqual(['tx', 'tx', 'extrinsic'])
        await expect(canvas.getByText('Latest 10,000')).toBeVisible()
        await expect(canvas.getByRole('link', {name: 'last page, page 500'})).toBeVisible()
        expectPagersFit(canvasElement)
    }),
}

// collection fallbacks (symbol, name, bare hash), tx source fallbacks, and the 14-vs-15 digit tokenId cutoff
export const EdgeCases: StoryObj = {
    ...transfersStory({
        nftTransfers: EDGE_ROWS,
        nftCollections: [GENESIS_STONES, POSCAN_ARTIFACTS, NAMED_ONLY, BARE_COLLECTION],
        counts: {erc721: 3},
        searchParams: ERC721_TAB,
    }),
    play: all(cardsFit, async ({canvas, userEvent}) => {
        const table = canvas.getByRole('columnheader', {name: 'Collection'}).closest('table')!
        expect(txSources(table)).toEqual(['tx', 'extrinsic', '—'])
        expect(columnTexts(table, 'Collection')).toEqual(['NGS', 'Unnamed Stones', shortHash(BARE_COLLECTION.id)])
        expect(columnTexts(table, 'Token ID')).toEqual(['#12345678901234', '#123456…012345', '#115792…639935'])
        const exact = canvas.getByRole('link', {name: '#12345678901234'})
        expect(exact).not.toHaveAttribute('data-slot', 'tooltip-trigger')
        const shortened = canvas.getByRole('link', {name: '#123456…012345'})
        shortened.scrollIntoView({inline: 'center', block: 'nearest'})
        await userEvent.hover(shortened)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent('#123456789012345')
        await userEvent.unhover(shortened)
    }),
}

// exact 10,000 total stays uncapped without the Latest 10,000 notice
export const Pagination: StoryObj = {
    ...transfersStory({
        nftTransfers: rows(20, (h: number, i: number) => nftTransfer(i % 2 === 0 ? GENESIS_STONES : POSCAN_ARTIFACTS, String(100 + i), h, i)),
        counts: {erc721: 10_000},
        searchParams: {...ERC721_TAB, page: '2'},
    }),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('A total of 10,000 ERC721 transfers')).toBeVisible()
        await expect(canvas.getByRole('link', {name: 'page 2', current: 'page'})).toBeVisible()
        await expect(canvas.getByRole('link', {name: 'last page, page 500'})).toBeVisible()
        await expect(canvas.queryByText(/^Latest /)).toBeNull()
        const pages = [...canvasElement.querySelectorAll('[data-slot=pagination] a[href]')]
        expect(pages.length).toBeGreaterThan(0)
        for (const a of pages) expect(params(a)).toMatchObject({tab: 'erc721'})
        expectPagersFit(canvasElement)
    }),
}

export const EmptyPastLastPage: StoryObj = {
    ...transfersStory({
        nftTransfers: [],
        counts: {erc721: 40},
        searchParams: {...ERC721_TAB, page: '5'},
    }),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('A total of 40 ERC721 transfers')).toBeVisible()
        await expect(canvas.getByText('No transfers yet.')).toBeVisible()
        await expect(canvas.getByRole('link', {name: 'last page, page 2'})).toBeVisible()
        expect(canvasElement.querySelector('[data-slot=pagination] [aria-current="page"]')).toBeNull()
        expectPagersFit(canvasElement)
    }),
}
