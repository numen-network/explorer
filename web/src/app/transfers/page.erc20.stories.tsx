import type {StoryObj} from '@storybook/nextjs-vite'
import {getRouter} from '@storybook/nextjs-vite/navigation.mock'
import {expect, within} from 'storybook/test'
import {shortHash} from '@/lib/format'
import {evmAddress, token, tokenTransfer, UINT256_MAX, units, WTMR, ZERO_ADDRESS} from '../../../../mock/fixtures/evm.js'
import {HEAD, rows} from '../../../../mock/fixtures.js'
import {all, cardsFit, columnTexts, expectPagersFit, poisonedRows} from '../../../.storybook/fit'
import {pageMeta} from '../../../.storybook/page'
import TransfersPage from './page'
import {CONTRACT_ADDR, HYPERLANE_BRIDGE, ORBIT_TOKEN, POLARIS_TOKEN, transfersStory, wellKnown} from './page.stories.helpers'

export default {title: 'Pages/Transfers/ERC20', ...pageMeta(TransfersPage), decorators: [wellKnown]}

const ERC20_TAB = {tab: 'erc20'}
const params = (a: Element) => Object.fromEntries(new URL((a as HTMLAnchorElement).href).searchParams)

const BARE_TOKEN = token(9, {name: null, symbol: null, decimals: null})

const MIXED_ROWS = [
    tokenTransfer(WTMR, HEAD - 1, 0, {from: HYPERLANE_BRIDGE, to: evmAddress(2), amount: units(1_250.5, 1), timestamp: '2026-11-20T11:59:20.000Z'}),
    tokenTransfer(ORBIT_TOKEN, HEAD - 2, 1, {from: evmAddress(3), to: CONTRACT_ADDR, amount: units(82.804576, 6), timestamp: '2026-11-20T11:58:40.000Z'}),
    tokenTransfer(POLARIS_TOKEN, HEAD - 3, 2, {from: ZERO_ADDRESS, to: evmAddress(4), amount: units(500, 18), timestamp: '2026-11-20T11:57:50.000Z'}),
    tokenTransfer(WTMR, HEAD - 4, 3, {from: evmAddress(5), to: ZERO_ADDRESS, amount: units(42.1, 1), timestamp: '2026-11-20T11:57:00.000Z'}),
    tokenTransfer(BARE_TOKEN, HEAD - 5, 4, {from: evmAddress(6), to: evmAddress(7), amount: '12345', timestamp: '2026-11-20T11:56:10.000Z'}),
]

const POISONING_ROWS = [
    tokenTransfer(WTMR, HEAD - 1, 0, {from: evmAddress(1), to: evmAddress(2), amount: units(120, 1), timestamp: '2026-11-20T11:59:20.000Z'}),
    tokenTransfer(WTMR, HEAD - 2, 1, {from: evmAddress(1), to: evmAddress(12), amount: '0', thirdParty: true, timestamp: '2026-11-20T11:58:40.000Z'}),
    tokenTransfer(ORBIT_TOKEN, HEAD - 3, 2, {from: evmAddress(13), to: evmAddress(1), amount: '0', thirdParty: true, timestamp: '2026-11-20T11:57:50.000Z'}),
    tokenTransfer(WTMR, HEAD - 4, 3, {from: evmAddress(1), to: evmAddress(2), amount: '0', thirdParty: false, timestamp: '2026-11-20T11:57:00.000Z'}),
    tokenTransfer(POLARIS_TOKEN, HEAD - 5, 4, {from: evmAddress(2), to: evmAddress(1), amount: units(5, 18), thirdParty: true, timestamp: '2026-11-20T11:56:10.000Z'}),
]

export const Empty: StoryObj = {
    ...transfersStory({counts: {native: 12, erc20: 0}, searchParams: ERC20_TAB}),
    play: all(cardsFit, async ({canvas}) => {
        await expect(canvas.getByText('A total of 0 ERC20 transfers')).toBeVisible()
        await expect(canvas.getByText('No transfers yet.')).toBeVisible()
        expect(canvas.getByRole('switch', {name: 'Hide risky txns'})).toHaveAttribute('aria-checked', 'false')
    }),
}

export const One: StoryObj = {
    ...transfersStory({
        tokenTransfers: [MIXED_ROWS[0]],
        counts: {native: 12, erc20: 1},
        searchParams: ERC20_TAB,
    }),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('A total of 1 ERC20 transfer')).toBeVisible()
        const table = canvas.getByRole('columnheader', {name: 'Token'}).closest('table')!
        expect(within(table).getAllByRole('columnheader').map(h => h.textContent)).toEqual([
            'Transaction',
            'Block',
            'Age | Date (UTC)',
            'From',
            'To',
            'Amount',
            'Token',
        ])
        expect(columnTexts(table, 'Amount')).toEqual(['1,250.5'])
        expect(columnTexts(table, 'Token')).toEqual(['wWTMR'])
        expect(columnTexts(table, 'From')[0]).toContain('Hyperlane Bridge')
        expectPagersFit(canvasElement)
    }),
}

export const Many: StoryObj = {
    ...transfersStory({
        tokenTransfers: MIXED_ROWS,
        counts: {native: 119_755, erc20: 48_311, erc721: 128, erc1155: 42},
        searchParams: ERC20_TAB,
    }),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('A total of 48,311 ERC20 transfers')).toBeVisible()
        const table = canvas.getByRole('columnheader', {name: 'Token'}).closest('table')!
        expect(columnTexts(table, 'Token')).toEqual(['wWTMR', 'oUSD', 'PLRS', 'wWTMR', shortHash(BARE_TOKEN.id)])
        expect(columnTexts(table, 'Amount')[4]).toBe('12,345')
        await expect(canvas.getByText('Latest 10,000')).toBeVisible()
        await expect(canvas.getByRole('link', {name: 'last page, page 500'})).toBeVisible()
        expectPagersFit(canvasElement)
    }),
}

// EVM tx, substrate extrinsic, and a transfer with neither (dash beside the Block column)
export const Sources: StoryObj = {
    ...transfersStory({
        tokenTransfers: [
            tokenTransfer(WTMR, HEAD - 1, 0, {timestamp: '2026-11-20T11:59:20.000Z'}),
            tokenTransfer(ORBIT_TOKEN, HEAD - 2, 1, {transaction: null, timestamp: '2026-11-20T11:58:40.000Z'}),
            tokenTransfer(POLARIS_TOKEN, HEAD - 3, 2, {transaction: null, extrinsic: null, timestamp: '2026-11-20T11:57:50.000Z'}),
        ],
        counts: {erc20: 3},
        searchParams: ERC20_TAB,
    }),
    play: all(cardsFit, async ({canvas}) => {
        const table = canvas.getByRole('columnheader', {name: 'Transaction'}).closest('table')!
        const bodyRows = [...table.querySelectorAll('tbody tr')]
        expect(bodyRows.map(tr => tr.children[0].querySelector('a')?.getAttribute('href')?.split('/')[1] ?? tr.children[0].textContent)).toEqual([
            'tx',
            'extrinsic',
            '—',
        ])
    }),
}

// zero transfers from a third party are dimmed and marked, and the switch routes to hide=risky
export const Poisoning: StoryObj = {
    ...transfersStory({
        tokenTransfers: POISONING_ROWS,
        counts: {erc20: 5},
        searchParams: ERC20_TAB,
    }),
    play: all(cardsFit, async ({canvas, canvasElement, userEvent}) => {
        expect(poisonedRows([...canvasElement.querySelectorAll('tbody tr')])).toEqual([false, true, true, false, false])
        expect(canvas.getAllByRole('img', {name: 'Suspected address poisoning'})).toHaveLength(2)
        const toggle = canvas.getByRole('switch', {name: 'Hide risky txns'})
        expect(toggle).toHaveAttribute('aria-checked', 'false')
        await userEvent.click(toggle)
        expect(getRouter().push).toHaveBeenCalledWith('/transfers?tab=erc20&hide=risky', {scroll: false})
    }),
}

// hide=risky keeps the unfiltered count on the tab badge while filtering the total line and pager
export const HideRisky: StoryObj = {
    ...transfersStory({
        tokenTransfers: rows(20, (h: number, i: number) => tokenTransfer([WTMR, ORBIT_TOKEN, POLARIS_TOKEN][i % 3], h, i)),
        counts: {native: 100, erc20: 85, erc20Filtered: 64},
        searchParams: {...ERC20_TAB, hide: 'risky'},
    }),
    play: all(cardsFit, async ({canvas, canvasElement, userEvent}) => {
        const nav = within(canvas.getByRole('navigation', {name: 'Transfers'}))
        await expect(nav.getByRole('link', {name: /^ERC20\s*85$/})).toBeVisible()
        await expect(canvas.getByText('A total of 64 ERC20 transfers')).toBeVisible()
        const pages = [...canvasElement.querySelectorAll('[data-slot=pagination] a[href]')]
        expect(pages.length).toBeGreaterThan(0)
        for (const a of pages) expect(params(a)).toMatchObject({tab: 'erc20', hide: 'risky'})
        expect(canvas.getByRole('link', {name: 'last page, page 4'})).toBeVisible()

        const toggle = canvas.getByRole('switch', {name: 'Hide risky txns'})
        expect(toggle).toHaveAttribute('aria-checked', 'true')
        await userEvent.click(toggle)
        expect(getRouter().push).toHaveBeenCalledWith('/transfers?tab=erc20', {scroll: false})
    }),
}

export const FilteredEmpty: StoryObj = {
    ...transfersStory({
        tokenTransfers: [],
        counts: {native: 12, erc20: 4, erc20Filtered: 0},
        searchParams: {...ERC20_TAB, hide: 'risky'},
    }),
    play: all(cardsFit, async ({canvas}) => {
        const nav = within(canvas.getByRole('navigation', {name: 'Transfers'}))
        await expect(nav.getByRole('link', {name: /^ERC20\s*4$/})).toBeVisible()
        await expect(canvas.getByText('A total of 0 ERC20 transfers')).toBeVisible()
        await expect(canvas.getByText('No matching transfers.')).toBeVisible()
    }),
}

// exact 10,000 total stays uncapped without the Latest 10,000 notice
export const Pagination: StoryObj = {
    ...transfersStory({
        tokenTransfers: rows(20, (h: number, i: number) => tokenTransfer([WTMR, ORBIT_TOKEN, POLARIS_TOKEN][i % 3], h, i)),
        counts: {erc20: 10_000},
        searchParams: {...ERC20_TAB, page: '2'},
    }),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('A total of 10,000 ERC20 transfers')).toBeVisible()
        await expect(canvas.getByRole('link', {name: 'page 2', current: 'page'})).toBeVisible()
        await expect(canvas.getByRole('link', {name: 'last page, page 500'})).toBeVisible()
        await expect(canvas.queryByText(/^Latest /)).toBeNull()
        const pages = [...canvasElement.querySelectorAll('[data-slot=pagination] a[href]')]
        expect(pages.length).toBeGreaterThan(0)
        for (const a of pages) expect(params(a)).toMatchObject({tab: 'erc20'})
        expectPagersFit(canvasElement)
    }),
}

export const EmptyPastLastPage: StoryObj = {
    ...transfersStory({
        tokenTransfers: [],
        counts: {erc20: 40},
        searchParams: {...ERC20_TAB, page: '5'},
    }),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('A total of 40 ERC20 transfers')).toBeVisible()
        await expect(canvas.getByText('No transfers yet.')).toBeVisible()
        await expect(canvas.getByRole('link', {name: 'last page, page 2'})).toBeVisible()
        expect(canvasElement.querySelector('[data-slot=pagination] [aria-current="page"]')).toBeNull()
        expectPagersFit(canvasElement)
    }),
}

export const Extremes: StoryObj = {
    ...transfersStory({
        tokenTransfers: [
            tokenTransfer(BARE_TOKEN, HEAD - 1, 0, {
                from: evmAddress(6),
                to: evmAddress(7),
                amount: UINT256_MAX,
                timestamp: '2026-11-20T11:56:10.000Z',
            }),
        ],
        counts: {erc20: 1},
        searchParams: ERC20_TAB,
    }),
    play: all(cardsFit, async ({canvas}) => {
        const table = canvas.getByRole('columnheader', {name: 'Amount'}).closest('table')!
        expect(columnTexts(table, 'Amount')).toEqual(['115,792,089,237,316,195,423,570,985,008,687,907,853,269,984,665,640,564,039,457,584,007,913,129,639,935'])
        expect(columnTexts(table, 'Token')).toEqual([shortHash(BARE_TOKEN.id)])
    }),
}
