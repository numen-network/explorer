import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, screen, within} from 'storybook/test'
import {shortHash} from '@/lib/format'
import {evmAddress, nftCollection, nftTransfer, UINT256_MAX, ZERO_ADDRESS} from '../../../../mock/fixtures/evm.js'
import {HEAD, rows} from '../../../../mock/fixtures.js'
import {all, cardsFit, columnTexts, expectPagersFit} from '../../../.storybook/fit'
import {pageMeta} from '../../../.storybook/page'
import TransfersPage from './page'
import {FOUNDING_VALIDATORS, NUMEN_BADGES, transfersStory, wellKnown} from './page.stories.helpers'

export default {title: 'Pages/Transfers/ERC1155', ...pageMeta(TransfersPage), decorators: [wellKnown]}

const ERC1155_TAB = {tab: 'erc1155'}
const params = (a: Element) => Object.fromEntries(new URL((a as HTMLAnchorElement).href).searchParams)
const txSources = (table: Element) => [...table.querySelectorAll('tbody tr')].map(tr => tr.children[0].querySelector('a')?.getAttribute('href')?.split('/')[1] ?? tr.children[0].textContent)

const NAMED_ONLY = nftCollection(12, 'ERC1155', {symbol: null, name: 'Guild Emblems'})
const BARE_COLLECTION = nftCollection(13, 'ERC1155', {symbol: null, name: null})

const ONE_ROW = nftTransfer(NUMEN_BADGES, '7', HEAD - 1, 0, {
    from: ZERO_ADDRESS,
    to: evmAddress(2),
    amount: '25',
    timestamp: '2026-11-20T11:59:20.000Z',
})

const MANY_ROWS = [
    ONE_ROW,
    nftTransfer(FOUNDING_VALIDATORS, '3', HEAD - 2, 1, {
        from: evmAddress(2),
        to: evmAddress(5),
        amount: '100',
        batchIndex: 0,
        timestamp: '2026-11-20T11:58:10.000Z',
    }),
    nftTransfer(FOUNDING_VALIDATORS, '4', HEAD - 2, 2, {
        from: evmAddress(2),
        to: evmAddress(5),
        amount: '1200',
        batchIndex: 1,
        timestamp: '2026-11-20T11:58:10.000Z',
    }),
]

const EDGE_ROWS = [
    nftTransfer(NUMEN_BADGES, '12345678901234', HEAD - 1, 0, {
        from: evmAddress(2),
        to: ZERO_ADDRESS,
        amount: '0',
        timestamp: '2026-11-20T11:59:20.000Z',
    }),
    nftTransfer(NAMED_ONLY, '123456789012345', HEAD - 2, 1, {
        from: evmAddress(3),
        to: evmAddress(4),
        amount: '4200',
        transaction: null,
        timestamp: '2026-11-20T11:58:10.000Z',
    }),
    nftTransfer(BARE_COLLECTION, UINT256_MAX, HEAD - 3, 2, {
        from: evmAddress(5),
        to: evmAddress(6),
        amount: UINT256_MAX,
        transaction: null,
        extrinsic: null,
        timestamp: '2026-11-20T11:57:00.000Z',
    }),
]

export const Empty: StoryObj = {
    ...transfersStory({counts: {native: 12, erc1155: 0}, searchParams: ERC1155_TAB}),
    play: all(cardsFit, async ({canvas}) => {
        await expect(canvas.getByText('A total of 0 ERC1155 transfers')).toBeVisible()
        await expect(canvas.getByText('No transfers yet.')).toBeVisible()
    }),
}

export const One: StoryObj = {
    ...transfersStory({
        nftTransfers: [ONE_ROW],
        counts: {native: 12, erc1155: 1},
        searchParams: ERC1155_TAB,
    }),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('A total of 1 ERC1155 transfer')).toBeVisible()
        const table = canvas.getByRole('columnheader', {name: 'Collection'}).closest('table')!
        expect(within(table).getAllByRole('columnheader').map(h => h.textContent)).toEqual([
            'Transaction',
            'Block',
            'Age | Date (UTC)',
            'From',
            'To',
            'Token ID',
            'Amount',
            'Collection',
        ])
        expect(columnTexts(table, 'Token ID')).toEqual(['#7'])
        expect(columnTexts(table, 'Amount')).toEqual(['25'])
        expect(columnTexts(table, 'Collection')).toEqual(['NBADGE'])
        expectPagersFit(canvasElement)
    }),
}

export const Many: StoryObj = {
    ...transfersStory({
        nftTransfers: MANY_ROWS,
        counts: {native: 119_755, erc20: 48_311, erc721: 128, erc1155: 12_345},
        searchParams: ERC1155_TAB,
    }),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('A total of 12,345 ERC1155 transfers')).toBeVisible()
        const table = canvas.getByRole('columnheader', {name: 'Collection'}).closest('table')!
        expect(columnTexts(table, 'Amount')).toEqual(['25', '100', '1,200'])
        expect(columnTexts(table, 'Collection')).toEqual(['NBADGE', 'FVAL', 'FVAL'])
        await expect(canvas.getByText('Latest 10,000')).toBeVisible()
        await expect(canvas.getByRole('link', {name: 'last page, page 500'})).toBeVisible()
        expectPagersFit(canvasElement)
    }),
}

// collection fallbacks, tx sources, 14-vs-15 tokenId cutoff, zero-amount burn, and UINT256_MAX amount
export const EdgeCases: StoryObj = {
    ...transfersStory({
        nftTransfers: EDGE_ROWS,
        nftCollections: [NUMEN_BADGES, FOUNDING_VALIDATORS, NAMED_ONLY, BARE_COLLECTION],
        counts: {erc1155: 3},
        searchParams: ERC1155_TAB,
    }),
    play: all(cardsFit, async ({canvas, userEvent}) => {
        const table = canvas.getByRole('columnheader', {name: 'Collection'}).closest('table')!
        expect(txSources(table)).toEqual(['tx', 'extrinsic', '—'])
        expect(columnTexts(table, 'Collection')).toEqual(['NBADGE', 'Guild Emblems', shortHash(BARE_COLLECTION.id)])
        expect(columnTexts(table, 'Token ID')).toEqual(['#12345678901234', '#123456…012345', '#115792…639935'])
        expect(columnTexts(table, 'Amount')).toEqual([
            '0',
            '4,200',
            '115,792,089,237,316,195,423,570,985,008,687,907,853,269,984,665,640,564,039,457,584,007,913,129,639,935',
        ])
        expect(columnTexts(table, 'To')[0]).toContain('Zero Address')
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
        nftTransfers: rows(20, (h: number, i: number) => nftTransfer(i % 2 === 0 ? NUMEN_BADGES : FOUNDING_VALIDATORS, String(1 + i), h, i)),
        counts: {erc1155: 10_000},
        searchParams: {...ERC1155_TAB, page: '2'},
    }),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('A total of 10,000 ERC1155 transfers')).toBeVisible()
        await expect(canvas.getByRole('link', {name: 'page 2', current: 'page'})).toBeVisible()
        await expect(canvas.getByRole('link', {name: 'last page, page 500'})).toBeVisible()
        await expect(canvas.queryByText(/^Latest /)).toBeNull()
        const pages = [...canvasElement.querySelectorAll('[data-slot=pagination] a[href]')]
        expect(pages.length).toBeGreaterThan(0)
        for (const a of pages) expect(params(a)).toMatchObject({tab: 'erc1155'})
        expectPagersFit(canvasElement)
    }),
}

export const EmptyPastLastPage: StoryObj = {
    ...transfersStory({
        nftTransfers: [],
        counts: {erc1155: 40},
        searchParams: {...ERC1155_TAB, page: '5'},
    }),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('A total of 40 ERC1155 transfers')).toBeVisible()
        await expect(canvas.getByText('No transfers yet.')).toBeVisible()
        await expect(canvas.getByRole('link', {name: 'last page, page 2'})).toBeVisible()
        expect(canvasElement.querySelector('[data-slot=pagination] [aria-current="page"]')).toBeNull()
        expectPagersFit(canvasElement)
    }),
}
