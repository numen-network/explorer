import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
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

const fresh = token(7, {totalSupply: null, holderCount: 0, transferCount: 0})

export const NoMetadata: StoryObj = {
    ...tokenPage(bare, {transfers: rows(5, (h: number, i: number) => tokenTransfer(token(1), h, i, {token: bare}))}, TRANSFERS_TAB),
    play: async ({canvas}) => {
        const table = canvas.getByRole('columnheader', {name: 'Transaction'}).closest('table')!
        expect(within(table).getAllByRole('columnheader').map(h => h.textContent)).toEqual(['Transaction', 'Block', 'Age | Date (UTC)', 'From', 'To', 'Amount'])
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

// the oldest transfers sit on the last page and end with the mint at the token's first block
export const LastPage = tokenPage(
    WTMR,
    {transfers: Array.from({length: 11}, (_, i) => tokenTransfer(WTMR, WTMR.firstBlock + 70 - i * 7, i, i === 10 ? {from: ZERO_ADDRESS} : {}))},
    {...TRANSFERS_TAB, page: '2416'}
)

export const One = tokenPage(solo, {transfers: [tokenTransfer(solo, 999_990, 0, {from: ZERO_ADDRESS, to: evmAddress(0), amount: solo.totalSupply})]}, TRANSFERS_TAB)

export const Empty = tokenPage(fresh, {}, TRANSFERS_TAB)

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
// side sent is not, and neither is one moving value that neither side sent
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
    },
}

// the filter off lists the zero transfers too, and its chip turns it on
export const HideRiskyOff: StoryObj = {
    ...tokenPage(
        WTMR,
        {
            transfers: [
                tokenTransfer(WTMR, HEAD - 3, 0),
                tokenTransfer(WTMR, HEAD - 4, 1, {amount: '0', thirdParty: true}),
            ],
        },
        TRANSFERS_TAB
    ),
    play: async ({canvas}) => expect(params(canvas.getByRole('link', {name: 'Hide risky txns'}))).toEqual({tab: 'transfers', hide: 'risky'}),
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
