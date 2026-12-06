import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {evmAddress, nftTransfer, ZERO_ADDRESS} from '../../../../mock/fixtures/evm.js'
import {HEAD, rows} from '../../../../mock/fixtures.js'
import {all, cardsFit, columnTexts, expectPagersFit} from '../../../.storybook/fit'
import {pageMeta} from '../../../.storybook/page'
import TransfersPage from './page'
import {FOUNDING_VALIDATORS, NUMEN_BADGES, transfersStory, wellKnown} from './page.stories.helpers'

export default {title: 'Pages/Transfers/ERC1155', ...pageMeta(TransfersPage), decorators: [wellKnown]}

const ERC1155_TAB = {tab: 'erc1155'}
const params = (a: Element) => Object.fromEntries(new URL((a as HTMLAnchorElement).href).searchParams)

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
        counts: {native: 119_755, erc20: 48_311, erc721: 128, erc1155: 42},
        searchParams: ERC1155_TAB,
    }),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('A total of 42 ERC1155 transfers')).toBeVisible()
        const table = canvas.getByRole('columnheader', {name: 'Collection'}).closest('table')!
        expect(columnTexts(table, 'Amount')).toEqual(['25', '100', '1,200'])
        expect(columnTexts(table, 'Collection')).toEqual(['NBADGE', 'FVAL', 'FVAL'])
        expectPagersFit(canvasElement)
    }),
}

export const Pagination: StoryObj = {
    ...transfersStory({
        nftTransfers: rows(20, (h: number, i: number) => nftTransfer(i % 2 === 0 ? NUMEN_BADGES : FOUNDING_VALIDATORS, String(1 + i), h, i)),
        counts: {erc1155: 42},
        searchParams: {...ERC1155_TAB, page: '2'},
    }),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByRole('link', {name: 'page 2', current: 'page'})).toBeVisible()
        const pages = [...canvasElement.querySelectorAll('[data-slot=pagination] a[href]')]
        expect(pages.length).toBeGreaterThan(0)
        for (const a of pages) expect(params(a)).toMatchObject({tab: 'erc1155'})
        expectPagersFit(canvasElement)
    }),
}
