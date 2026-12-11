import type {StoryObj} from '@storybook/nextjs-vite'
import {getRouter} from '@storybook/nextjs-vite/navigation.mock'
import {expect, within} from 'storybook/test'
import {HEAD, rows} from '../../../../../mock/fixtures.js'
import {evmAddress, token, tokenTransfer, units, WTMR} from '../../../../../mock/fixtures/evm.js'
import {all, cardsFit, columnTexts, expectPagersFit, filterChips, poisonedRows, tabCount} from '../../../../.storybook/fit'
import {lastPage, pageMeta} from '../../../../.storybook/page'
import EvmAddressPage from './page'
import {addressPage, alice, bob} from './page.stories.helpers'

export default {title: 'Pages/EVM Address/Transfers', ...pageMeta(EvmAddressPage)}

const TRANSFERS_TAB = {tab: 'transfers'}

const params = (a: Element) => Object.fromEntries(new URL((a as HTMLAnchorElement).href).searchParams)

const ousd = token(0)
const plrs = token(1)

const transferFor = (h: number, i: number, traits = {}) => {
    const tok = [WTMR, ousd, plrs][i % 3]
    const peer = evmAddress(10 + (i % 7))
    return tokenTransfer(tok, h, i, i % 2 === 0 ? {from: alice, to: peer, ...traits} : {from: peer, to: alice, ...traits})
}

const manyTransfers = rows(63, transferFor)

const poisoningTransfers = (height = HEAD - 3) => [
    tokenTransfer(WTMR, height, 0, {from: alice, to: bob, amount: units(120, 1)}),
    tokenTransfer(WTMR, height - 1, 1, {from: alice, to: evmAddress(12), amount: '0', thirdParty: true}),
    tokenTransfer(ousd, height - 2, 2, {from: evmAddress(13), to: alice, amount: '0', thirdParty: true}),
    tokenTransfer(WTMR, height - 3, 3, {from: alice, to: bob, amount: '0'}),
    tokenTransfer(plrs, height - 4, 4, {from: bob, to: alice, amount: units(5, 18), thirdParty: true}),
]

const activePage = (root: Element) => within(root.querySelector<HTMLElement>('[data-slot=pagination]')!).getByRole('link', {current: 'page'}).textContent

const manyWithPoisoning = [
    tokenTransfer(WTMR, HEAD, 1, {from: alice, to: evmAddress(12), amount: '0', thirdParty: true}),
    tokenTransfer(ousd, HEAD - 1, 2, {from: evmAddress(13), to: alice, amount: '0', thirdParty: true}),
    ...manyTransfers.slice(0, 60),
]

export const Empty: StoryObj = {
    ...addressPage(alice, {}, TRANSFERS_TAB),
    play: async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('No transfers yet.')).toBeInTheDocument()
        expect(tabCount(canvasElement, 'transfers')).toBe('0')
        expect(filterChips(canvasElement, 'Direction')).toEqual(['[All]', 'IN', 'OUT'])
        expect(canvas.getByRole('switch', {name: 'Hide risky txns'})).toHaveAttribute('aria-checked', 'false')
    },
}

export const One: StoryObj = {
    ...addressPage(alice, {transfers: [transferFor(HEAD - 2, 0)]}, TRANSFERS_TAB),
    play: async ({canvas, canvasElement}) => {
        const table = canvas.getByRole('columnheader', {name: 'Token'}).closest('table')!
        expect(within(table).getAllByRole('columnheader').map(h => h.textContent)).toEqual(['Transaction', 'Age | Date (UTC)', 'From', 'To', 'Token', 'Amount'])
        expect(columnTexts(table, 'From')).toEqual(['self'])
        expect(columnTexts(table, 'Token')).toEqual(['wWTMR'])
        expect(tabCount(canvasElement, 'transfers')).toBe('1')
    },
}

export const Many: StoryObj = {
    ...addressPage(alice, {transfers: manyTransfers}, TRANSFERS_TAB),
    play: async ({canvasElement}) => {
        expect(tabCount(canvasElement, 'transfers')).toBe('63')
        expectPagersFit(canvasElement)
    },
}

export const In: StoryObj = {
    ...addressPage(alice, {transfers: manyTransfers}, {...TRANSFERS_TAB, dir: 'in'}),
    play: async ({canvas, canvasElement, userEvent}) => {
        expect(tabCount(canvasElement, 'transfers')).toBe('63')
        expect(filterChips(canvasElement, 'Direction')).toEqual(['All', '[IN]', 'OUT'])
        const table = canvas.getByRole('columnheader', {name: 'Token'}).closest('table')!
        expect(columnTexts(table, 'To').every(t => t === 'self')).toBe(true)
        const pages = [...canvasElement.querySelectorAll('[data-slot=pagination] a[href]')]
        expect(pages.length).toBeGreaterThan(0)
        for (const a of pages) expect(params(a)).toMatchObject({tab: 'transfers', dir: 'in'})
        await userEvent.click(canvas.getByRole('switch', {name: 'Hide risky txns'}))
        expect(getRouter().push).toHaveBeenCalledWith(`/address/${alice}?tab=transfers&dir=in&hide=risky`, {scroll: false})
    },
}

export const Out: StoryObj = {
    ...addressPage(alice, {transfers: manyTransfers}, {...TRANSFERS_TAB, dir: 'out'}),
    play: async ({canvas, canvasElement}) => {
        expect(tabCount(canvasElement, 'transfers')).toBe('63')
        expect(filterChips(canvasElement, 'Direction')).toEqual(['All', 'IN', '[OUT]'])
        const table = canvas.getByRole('columnheader', {name: 'Token'}).closest('table')!
        expect(columnTexts(table, 'From').every(t => t === 'self')).toBe(true)
    },
}

export const HideRiskyOff: StoryObj = {
    ...addressPage(alice, {transfers: poisoningTransfers()}, TRANSFERS_TAB),
    play: async ({canvas, canvasElement, userEvent}) => {
        expect(poisonedRows([...canvasElement.querySelectorAll('tbody tr')])).toEqual([false, true, true, false, false])
        const toggle = canvas.getByRole('switch', {name: 'Hide risky txns'})
        expect(toggle).toHaveAttribute('aria-checked', 'false')
        await userEvent.click(toggle)
        expect(getRouter().push).toHaveBeenCalledWith(`/address/${alice}?tab=transfers&hide=risky`, {scroll: false})
    },
}

export const HideRisky: StoryObj = {
    ...addressPage(alice, {transfers: manyWithPoisoning}, {...TRANSFERS_TAB, hide: 'risky'}),
    play: async ({canvas, canvasElement, userEvent}) => {
        expect(tabCount(canvasElement, 'transfers')).toBe('62')
        expect(params(canvas.getByRole('link', {name: 'IN'}))).toEqual({tab: 'transfers', dir: 'in', hide: 'risky'})
        const rowsOnPage = [...canvasElement.querySelectorAll('tbody tr')]
        expect(rowsOnPage).toHaveLength(20)
        expect(poisonedRows(rowsOnPage).every(p => !p)).toBe(true)
        const pages = [...canvasElement.querySelectorAll('[data-slot=pagination] a[href]')]
        expect(pages.length).toBeGreaterThan(0)
        for (const a of pages) expect(params(a)).toMatchObject({tab: 'transfers', hide: 'risky'})
        expect(canvas.getByRole('link', {name: 'last page, page 3'})).toBeVisible()
        const toggle = canvas.getByRole('switch', {name: 'Hide risky txns'})
        expect(toggle).toHaveAttribute('aria-checked', 'true')
        await userEvent.click(toggle)
        expect(getRouter().push).toHaveBeenCalledWith(`/address/${alice}?tab=transfers`, {scroll: false})
    },
}

export const InHideRisky: StoryObj = {
    ...addressPage(alice, {transfers: manyWithPoisoning}, {...TRANSFERS_TAB, dir: 'in', hide: 'risky'}),
    play: async ({canvas, canvasElement, userEvent}) => {
        expect(tabCount(canvasElement, 'transfers')).toBe('62')
        expect(filterChips(canvasElement, 'Direction')).toEqual(['All', '[IN]', 'OUT'])
        expect(params(canvas.getByRole('link', {name: 'All'}))).toEqual({tab: 'transfers', hide: 'risky'})
        expect(params(canvas.getByRole('link', {name: 'OUT'}))).toEqual({tab: 'transfers', dir: 'out', hide: 'risky'})
        const table = canvas.getByRole('columnheader', {name: 'Token'}).closest('table')!
        expect(columnTexts(table, 'To').every(t => t === 'self')).toBe(true)
        expect(poisonedRows([...canvasElement.querySelectorAll('tbody tr')]).every(p => !p)).toBe(true)
        const pages = [...canvasElement.querySelectorAll('[data-slot=pagination] a[href]')]
        expect(pages.length).toBeGreaterThan(0)
        for (const a of pages) expect(params(a)).toMatchObject({tab: 'transfers', dir: 'in', hide: 'risky'})
        await userEvent.click(canvas.getByRole('switch', {name: 'Hide risky txns'}))
        expect(getRouter().push).toHaveBeenCalledWith(`/address/${alice}?tab=transfers&dir=in`, {scroll: false})
    },
}

export const FilteredEmpty: StoryObj = {
    ...addressPage(alice, {transfers: rows(3, (h: number, i: number) => tokenTransfer(WTMR, h, i, {from: evmAddress(10 + i), to: alice}))}, {...TRANSFERS_TAB, dir: 'out'}),
    play: async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('No matching transfers.')).toBeInTheDocument()
        expect(tabCount(canvasElement, 'transfers')).toBe('3')
        expect(filterChips(canvasElement, 'Direction')).toEqual(['All', 'IN', '[OUT]'])
    },
}

// hiding risky transfers alone can empty the list while Direction stays on All
export const HideRiskyEmpty: StoryObj = {
    ...addressPage(
        alice,
        {
            transfers: [
                tokenTransfer(WTMR, HEAD - 1, 1, {from: alice, to: evmAddress(12), amount: '0', thirdParty: true}),
                tokenTransfer(ousd, HEAD - 2, 2, {from: evmAddress(13), to: alice, amount: '0', thirdParty: true}),
            ],
        },
        {...TRANSFERS_TAB, hide: 'risky'}
    ),
    play: async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('No matching transfers.')).toBeInTheDocument()
        expect(tabCount(canvasElement, 'transfers')).toBe('2')
        expect(filterChips(canvasElement, 'Direction')).toEqual(['[All]', 'IN', 'OUT'])
        expect(canvas.getByRole('switch', {name: 'Hide risky txns'})).toHaveAttribute('aria-checked', 'true')
    },
}

export const Page2: StoryObj = {
    ...addressPage(alice, {transfers: manyTransfers}, {...TRANSFERS_TAB, page: '2'}),
    play: async ({canvasElement}) => {
        expect(canvasElement.querySelectorAll('tbody tr')).toHaveLength(20)
        expect(activePage(canvasElement)).toBe('2')
        expectPagersFit(canvasElement)
    },
}

export const LastPage: StoryObj = {
    ...addressPage(alice, {transfers: manyTransfers}, {...TRANSFERS_TAB, page: lastPage(manyTransfers.length)}),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(canvasElement.querySelectorAll('tbody tr')).toHaveLength(3)
        expect(activePage(canvasElement)).toBe('4')
        expectPagersFit(canvasElement)
    }),
}

export const EmptyPastLastPage: StoryObj = {
    ...addressPage(alice, {transfers: manyTransfers}, {...TRANSFERS_TAB, page: '99'}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('No transfers yet.')).toBeVisible()
        expectPagersFit(canvasElement)
    }),
}

// unrecognised dir and hide query values fall back to All with risky txns visible
export const InvalidFiltersFallback: StoryObj = {
    ...addressPage(alice, {transfers: poisoningTransfers()}, {...TRANSFERS_TAB, dir: 'bogus', hide: 'bogus'}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        expect(filterChips(canvasElement, 'Direction')).toEqual(['[All]', 'IN', 'OUT'])
        expect(canvas.getByRole('switch', {name: 'Hide risky txns'})).toHaveAttribute('aria-checked', 'false')
        expect(canvasElement.querySelectorAll('tbody tr')).toHaveLength(5)
    }),
}
