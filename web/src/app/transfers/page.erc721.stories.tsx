import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {evmAddress, NFT_LONG_ID, nftTransfer, ZERO_ADDRESS} from '../../../../mock/fixtures/evm.js'
import {HEAD, rows} from '../../../../mock/fixtures.js'
import {all, cardsFit, columnTexts, expectPagersFit} from '../../../.storybook/fit'
import {pageMeta} from '../../../.storybook/page'
import TransfersPage from './page'
import {GENESIS_STONES, POSCAN_ARTIFACTS, transfersStory, wellKnown} from './page.stories.helpers'

export default {title: 'Pages/Transfers/ERC721', ...pageMeta(TransfersPage), decorators: [wellKnown]}

const ERC721_TAB = {tab: 'erc721'}
const params = (a: Element) => Object.fromEntries(new URL((a as HTMLAnchorElement).href).searchParams)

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
        counts: {native: 119_755, erc20: 48_311, erc721: 128, erc1155: 42},
        searchParams: ERC721_TAB,
    }),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('A total of 128 ERC721 transfers')).toBeVisible()
        const table = canvas.getByRole('columnheader', {name: 'Collection'}).closest('table')!
        expect(columnTexts(table, 'Collection')).toEqual(['NGS', 'PSA', 'NGS'])
        expectPagersFit(canvasElement)
    }),
}

export const Pagination: StoryObj = {
    ...transfersStory({
        nftTransfers: rows(20, (h: number, i: number) => nftTransfer(i % 2 === 0 ? GENESIS_STONES : POSCAN_ARTIFACTS, String(100 + i), h, i)),
        counts: {erc721: 128},
        searchParams: {...ERC721_TAB, page: '2'},
    }),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByRole('link', {name: 'page 2', current: 'page'})).toBeVisible()
        const pages = [...canvasElement.querySelectorAll('[data-slot=pagination] a[href]')]
        expect(pages.length).toBeGreaterThan(0)
        for (const a of pages) expect(params(a)).toMatchObject({tab: 'erc721'})
        expectPagersFit(canvasElement)
    }),
}
