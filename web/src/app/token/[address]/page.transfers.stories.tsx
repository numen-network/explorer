import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {fmtBalance} from '@/lib/format'
import {HEAD, rows} from '../../../../../mock/fixtures.js'
import {evmAddress, token, tokenTransfer, tokenTransfersInOneTx, UINT256_MAX, units, WTMR, ZERO_ADDRESS} from '../../../../../mock/fixtures/evm.js'
import {columnTexts, expectPagersFit, poisonedRows} from '../../../../.storybook/fit'
import {pageMeta} from '../../../../.storybook/page'
import TokenPage from './page'
import {tokenPage, solo, bare} from './page.stories.helpers'

// pages get the chain's EVM id from the root layout, token logos are keyed by it
export default {title: 'Pages/Token/Transfers', ...pageMeta(TokenPage)}

const TRANSFERS_TAB = {tab: 'transfers'}

const params = (a: Element) => Object.fromEntries(new URL((a as HTMLAnchorElement).href).searchParams)
const pagerIn = (root: HTMLElement) => within(within(root).getByRole('navigation', {name: 'pagination'}))

const fresh = token(7, {totalSupply: null, holderCount: 0, transferCount: 0})
const medium = token(8, {transferCount: 251})
const noMetaTransfers = rows(5, (h: number, i: number) => tokenTransfer(token(1), h, i, {token: bare}))

export const NoMetadata: StoryObj = {
    ...tokenPage(bare, {transfers: noMetaTransfers}, TRANSFERS_TAB),
    play: async ({canvas}) => {
        const table = canvas.getByRole('columnheader', {name: 'Transaction'}).closest('table')!
        expect(within(table).getAllByRole('columnheader').map(h => h.textContent)).toEqual(['Transaction', 'Block', 'Age | Date (UTC)', 'From', 'To', 'Amount'])
        expect(columnTexts(table, 'Amount')).toEqual(noMetaTransfers.map(t => fmtBalance(t.amount, 0)))
    },
}

export const Many: StoryObj = {
    ...tokenPage(WTMR, {transfers: rows(20, (h: number, i: number) => tokenTransfer(WTMR, h, i))}, TRANSFERS_TAB),
    play: async ({canvas, canvasElement}) => {
        const table = canvas.getByRole('columnheader', {name: 'Transaction'}).closest('table')!
        expect(within(table).getAllByRole('columnheader').map(h => h.textContent)).toEqual(['Transaction', 'Block', 'Age | Date (UTC)', 'From', 'To', 'Amount (wWTMR)'])
        const bodyRows = [...table.querySelectorAll('tbody tr')]
        for (const tr of bodyRows) {
            expect(tr.children[3].querySelector('a')?.getAttribute('href')).toMatch(/^\/address\/0x[0-9a-f]{40}$/)
            expect(tr.children[4].querySelector('a')?.getAttribute('href')).toMatch(/^\/address\/0x[0-9a-f]{40}$/)
        }
        expectPagersFit(canvasElement)
    },
}

// the oldest transfers sit on the uncapped last page and end with the mint at the token's first block
export const LastPage: StoryObj = {
    ...tokenPage(
        medium,
        {transfers: Array.from({length: 11}, (_, i) => tokenTransfer(medium, medium.firstBlock + 70 - i * 7, i, i === 10 ? {from: ZERO_ADDRESS} : {}))},
        {...TRANSFERS_TAB, page: '13'}
    ),
    play: async ({canvas, canvasElement}) => {
        const table = canvas.getByRole('columnheader', {name: 'Transaction'}).closest('table')!
        expect(table.querySelectorAll('tbody tr')).toHaveLength(11)
        expect(columnTexts(table, 'From').at(-1)).toBe('Zero Address')
        const pager = pagerIn(canvasElement)
        expect(pager.getByRole('link', {current: 'page'})).toHaveTextContent(/^13$/)
        expect(pager.getByRole('link', {name: 'next page'})).toHaveAttribute('aria-disabled', 'true')
        expect(canvas.queryByText('Latest 10,000')).toBeNull()
        expectPagersFit(canvasElement)
    },
}

// lists over MAX_LIST_ROWS clamp requests past page 500 back to the 10,000-row cap
export const CappedAtMaxRows: StoryObj = {
    ...tokenPage(
        WTMR,
        {transfers: rows(20, (h: number, i: number) => tokenTransfer(WTMR, h, i))},
        {...TRANSFERS_TAB, page: '2416'}
    ),
    play: async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('Latest 10,000')).toBeVisible()
        const pager = pagerIn(canvasElement)
        expect(pager.getByRole('link', {current: 'page'})).toHaveTextContent(/^500$/)
        expect(pager.getByRole('link', {name: 'next page'})).toHaveAttribute('aria-disabled', 'true')
        expectPagersFit(canvasElement)
    },
}

export const One: StoryObj = {
    ...tokenPage(solo, {transfers: [tokenTransfer(solo, 999_990, 0, {from: ZERO_ADDRESS, to: evmAddress(0), amount: solo.totalSupply})]}, TRANSFERS_TAB),
    play: async ({canvas, canvasElement}) => {
        const table = canvas.getByRole('columnheader', {name: 'Transaction'}).closest('table')!
        expect(table.querySelectorAll('tbody tr')).toHaveLength(1)
        expect(columnTexts(table, 'From')).toEqual(['Zero Address'])
        expect(columnTexts(table, 'Amount (RSC)')).toEqual(['21,000,000'])
        const pager = pagerIn(canvasElement)
        expect(pager.getByRole('link', {name: 'previous page'})).toHaveAttribute('aria-disabled', 'true')
        expect(pager.getByRole('link', {name: 'next page'})).toHaveAttribute('aria-disabled', 'true')
        expectPagersFit(canvasElement)
    },
}

export const Empty: StoryObj = {
    ...tokenPage(fresh, {}, TRANSFERS_TAB),
    play: async ({canvas}) => {
        await expect(canvas.getByText('No transfers yet.')).toBeVisible()
    },
}

// one tx moving the token five times, newest log first like the whole list, 10,000 between 10,001 and 9,999
export const InOneTx: StoryObj = {
    ...tokenPage(WTMR, {transfers: tokenTransfersInOneTx(WTMR, HEAD - 5, [10_002, 10_001, 10_000, 9_999, 9_998])}, TRANSFERS_TAB),
    play: async ({canvas}) => {
        const table = canvas.getByRole('columnheader', {name: 'Amount (wWTMR)'}).closest('table')!
        expect(columnTexts(table, 'Amount (wWTMR)')).toEqual(['10,002', '10,001', '10,000', '9,999', '9,998'])
    },
}

// the transaction column links the Ethereum transaction or extrinsic, and shows a dash when neither made it since Block already sits beside it
export const Sources: StoryObj = {
    ...tokenPage(
        WTMR,
        {
            transfers: [
                tokenTransfer(WTMR, HEAD - 3, 0),
                tokenTransfer(WTMR, HEAD - 4, 1, {transaction: null}),
                tokenTransfer(WTMR, HEAD - 5, 2, {transaction: null, extrinsic: null}),
            ],
        },
        TRANSFERS_TAB
    ),
    play: async ({canvas}) => {
        const table = canvas.getByRole('columnheader', {name: 'Transaction'}).closest('table')!
        const bodyRows = [...table.querySelectorAll('tbody tr')]
        expect(bodyRows.map(tr => tr.children[0].querySelector('a')?.getAttribute('href')?.split('/')[1] ?? tr.children[0].textContent)).toEqual(['tx', 'extrinsic', '—'])
        expect(bodyRows.map(tr => tr.children[1].querySelector('a')?.getAttribute('href')?.split('/')[1])).toEqual(['block', 'block', 'block'])
    },
}

// the zero transfer neither side sent is marked as poisoning, the zero one a
// side sent is not, neither is one moving value that neither side sent, and the
// inactive filter chip turns hiding on
export const EveryKind: StoryObj = {
    ...tokenPage(
        WTMR,
        {
            transfers: rows(10, (h: number, i: number) =>
                tokenTransfer(WTMR, h, i, [
                    {from: ZERO_ADDRESS, to: evmAddress(1), amount: units(500, 1)},
                    {from: evmAddress(2), to: ZERO_ADDRESS, amount: units(120.5, 1)},
                    {from: evmAddress(3), to: evmAddress(4), amount: units(42, 1)},
                    {from: evmAddress(5), to: evmAddress(5), amount: units(7, 1)},
                    {from: evmAddress(6), to: evmAddress(7), amount: '0', thirdParty: true},
                    {from: evmAddress(12), to: evmAddress(13), amount: '0'},
                    {from: evmAddress(8), to: evmAddress(9), amount: '1'},
                    {from: evmAddress(10), to: evmAddress(11), amount: UINT256_MAX},
                    {from: evmAddress(14), to: evmAddress(15), amount: units(3, 1), thirdParty: true},
                    {from: evmAddress(16), to: evmAddress(17), amount: '0', thirdParty: true, transaction: null, extrinsic: null},
                ][i])
            ),
        },
        TRANSFERS_TAB
    ),
    play: async ({canvas}) => {
        const table = canvas.getByRole('columnheader', {name: 'Transaction'}).closest('table')!
        expect(poisonedRows([...table.querySelectorAll('tbody tr')])).toEqual([false, false, false, false, true, false, false, false, false, true])
        expect(canvas.getAllByRole('img', {name: 'Suspected address poisoning'})).toHaveLength(2)
        expect(params(canvas.getByRole('link', {name: 'Hide risky txns'}))).toEqual({tab: 'transfers', hide: 'risky'})
    },
}

// the filter on turns it back off, sizes the pager to the filtered count, and keeps hide=risky in every pager link
export const HideRisky: StoryObj = {
    ...tokenPage(
        WTMR,
        {transfers: rows(20, (h: number, i: number) => tokenTransfer(WTMR, h, i)), transferCount: 64},
        {...TRANSFERS_TAB, hide: 'risky'}
    ),
    play: async ({canvas, canvasElement}) => {
        expect(params(canvas.getByRole('link', {name: 'Hide risky txns'}))).toEqual({tab: 'transfers'})
        const pages = [...canvasElement.querySelectorAll('[data-slot=pagination] a[href]')]
        expect(pages.length).toBeGreaterThan(0)
        for (const a of pages) expect(params(a)).toMatchObject({tab: 'transfers', hide: 'risky'})
        expect(canvas.getByRole('link', {name: 'last page, page 4'})).toBeVisible()
    },
}

export const HideRiskyEmpty: StoryObj = {
    ...tokenPage(WTMR, {transfers: [], transferCount: 0}, {...TRANSFERS_TAB, hide: 'risky'}),
    play: async ({canvas, canvasElement}) => {
        const chip = canvas.getByRole('link', {name: 'Hide risky txns'})
        expect(params(chip)).toEqual({tab: 'transfers'})
        expect(chip).toHaveAttribute('data-variant', 'solid')
        await expect(canvas.getByText('No matching transfers.')).toBeVisible()
        const pager = pagerIn(canvasElement)
        expect(pager.getByRole('link', {name: 'previous page'})).toHaveAttribute('aria-disabled', 'true')
        expect(pager.getByRole('link', {name: 'next page'})).toHaveAttribute('aria-disabled', 'true')
        const pages = [...canvasElement.querySelectorAll('[data-slot=pagination] a[href]')]
        expect(pages.length).toBeGreaterThan(0)
        for (const a of pages) expect(params(a)).toMatchObject({tab: 'transfers', hide: 'risky'})
    },
}
