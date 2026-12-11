import type {StoryObj} from '@storybook/nextjs-vite'
import {getRouter} from '@storybook/nextjs-vite/navigation.mock'
import {expect, within} from 'storybook/test'
import {accountTransfers, tokenTransferCases, tokenTransferPoisoning, tokenTransferRows, tokenTransfersInOneTx} from '../../../../../mock/fixtures/accounts.js'
import {HEAD} from '../../../../../mock/fixtures.js'
import {columnTexts, filterChips, poisonedRows} from '../../../../.storybook/fit'
import {pageMeta} from '../../../../.storybook/page'
import AccountPage from './page'
import {wellKnown, story, mapped, activePage, pagerHrefs} from './page.stories.helpers'

export default {title: 'Pages/Account/Transfers | ERC20', ...pageMeta(AccountPage), decorators: [wellKnown]}

const params = (a: Element | string) => Object.fromEntries(new URL(typeof a === 'string' ? a : (a as HTMLAnchorElement).href, 'http://x').searchParams)
const tokenTable = (root: HTMLElement) => within(root).getByRole('columnheader', {name: 'Token'}).closest('table')!

export const Empty: StoryObj = {
    ...story({account: mapped(), transfers: accountTransfers(2)}, {tab: 'tokens'}),
    play: async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('No transfers yet.')).toBeInTheDocument()
        expect(filterChips(canvasElement, 'Direction')).toEqual(['[All]', 'IN', 'OUT'])
    },
}

export const One: StoryObj = {
    ...story({account: mapped(), tokenTransfers: tokenTransferRows(1)}, {tab: 'tokens'}),
    play: async ({canvasElement}) => expect(columnTexts(canvasElement, 'Token')).toEqual(['WTMR']),
}

export const Many: StoryObj = {
    ...story({account: mapped(), tokenTransfers: [...tokenTransferRows(18), ...tokenTransferCases(HEAD - 200)], counts: {tokenTransfers: 64}}, {tab: 'tokens'}),
    play: async ({canvasElement}) => {
        const table = tokenTable(canvasElement)
        expect(within(table).getAllByRole('row')).toHaveLength(21)
        expect(columnTexts(table, 'Token')[18]).toBe('0xe2e2…e2e2')
        expect(columnTexts(table, 'Amount')[18]).toBe('42')
        expect(activePage(canvasElement)).toBe('1')
        const hrefs = pagerHrefs(canvasElement)
        expect(hrefs.every(h => params(h).tab === 'tokens')).toBe(true)
        expect(hrefs.some(h => params(h).page === '2')).toBe(true)
    },
}

export const Page2: StoryObj = {
    ...story({account: mapped(), tokenTransfers: tokenTransferRows(64)}, {tab: 'tokens', page: '2'}),
    play: async ({canvasElement}) => {
        expect(activePage(canvasElement)).toBe('2')
        expect(within(tokenTable(canvasElement)).getAllByRole('row')).toHaveLength(21)
        expect(pagerHrefs(canvasElement).every(h => params(h).tab === 'tokens')).toBe(true)
    },
}

export const In: StoryObj = {
    ...story({account: mapped(), tokenTransfers: tokenTransferRows(64)}, {tab: 'tokens', dir: 'in'}),
    play: async ({canvasElement}) => {
        expect(filterChips(canvasElement, 'Direction')).toEqual(['All', '[IN]', 'OUT'])
        expect(columnTexts(tokenTable(canvasElement), 'To').every(t => t === 'self')).toBe(true)
        const hrefs = pagerHrefs(canvasElement)
        expect(hrefs.length).toBeGreaterThan(0)
        for (const h of hrefs) expect(params(h)).toMatchObject({tab: 'tokens', dir: 'in'})
    },
}

export const Out: StoryObj = {
    ...story({account: mapped(), tokenTransfers: tokenTransferRows(64)}, {tab: 'tokens', dir: 'out'}),
    play: async ({canvasElement}) => {
        expect(filterChips(canvasElement, 'Direction')).toEqual(['All', 'IN', '[OUT]'])
        expect(columnTexts(tokenTable(canvasElement), 'From').every(t => t === 'self')).toBe(true)
        const hrefs = pagerHrefs(canvasElement)
        expect(hrefs.length).toBeGreaterThan(0)
        for (const h of hrefs) expect(params(h)).toMatchObject({tab: 'tokens', dir: 'out'})
    },
}

export const FilteredEmpty: StoryObj = {
    ...story({account: mapped(), tokenTransfers: tokenTransferRows(3, 'to')}, {tab: 'tokens', dir: 'out'}),
    play: async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('No matching transfers.')).toBeInTheDocument()
        expect(filterChips(canvasElement, 'Direction')).toEqual(['All', 'IN', '[OUT]'])
    },
}

// only poisoned zero-value third-party rows exist, so hide=risky empties the list without any direction filter
export const HideRiskyEmpty: StoryObj = {
    ...story({account: mapped(), tokenTransfers: tokenTransferPoisoning().slice(1, 3)}, {tab: 'tokens', hide: 'risky'}),
    play: async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('No matching transfers.')).toBeInTheDocument()
        expect(filterChips(canvasElement, 'Direction')).toEqual(['[All]', 'IN', 'OUT'])
        expect(canvas.getByRole('switch', {name: 'Hide risky txns'})).toHaveAttribute('aria-checked', 'true')
    },
}

// the filter off lists the zero transfers too, and its switch turns it on
export const HideRiskyOff: StoryObj = {
    ...story({account: mapped(), tokenTransfers: tokenTransferPoisoning()}, {tab: 'tokens'}),
    play: async ({canvas, canvasElement, userEvent}) => {
        expect(poisonedRows([...canvasElement.querySelectorAll('tbody tr')])).toEqual([false, true, true, false, false])
        const toggle = canvas.getByRole('switch', {name: 'Hide risky txns'})
        expect(toggle).toHaveAttribute('aria-checked', 'false')
        await userEvent.click(toggle)
        expect(getRouter().push).toHaveBeenCalledWith(expect.stringMatching(/\?tab=tokens&hide=risky$/), {scroll: false})
    },
}

// the filter on excludes leading poisoned rows, preserves hide across direction and pager links, and turns back off
export const HideRisky: StoryObj = {
    ...story({account: mapped(), tokenTransfers: [...tokenTransferPoisoning(HEAD - 1), ...tokenTransferRows(64)]}, {tab: 'tokens', hide: 'risky'}),
    play: async ({canvas, canvasElement, userEvent}) => {
        expect(canvas.queryAllByRole('img', {name: 'Suspected address poisoning'})).toEqual([])
        expect(poisonedRows([...canvasElement.querySelectorAll('tbody tr')])).toEqual(Array(20).fill(false))
        expect(params(canvas.getByRole('link', {name: 'IN'}))).toEqual({tab: 'tokens', dir: 'in', hide: 'risky'})
        const hrefs = pagerHrefs(canvasElement)
        expect(hrefs.length).toBeGreaterThan(0)
        for (const h of hrefs) expect(params(h)).toMatchObject({tab: 'tokens', hide: 'risky'})
        const toggle = canvas.getByRole('switch', {name: 'Hide risky txns'})
        expect(toggle).toHaveAttribute('aria-checked', 'true')
        await userEvent.click(toggle)
        expect(getRouter().push).toHaveBeenCalledWith(expect.stringMatching(/\?tab=tokens$/), {scroll: false})
    },
}

export const InHideRisky: StoryObj = {
    ...story({account: mapped(), tokenTransfers: [...tokenTransferPoisoning(HEAD - 1), ...tokenTransferRows(64)]}, {tab: 'tokens', dir: 'in', hide: 'risky'}),
    play: async ({canvas, canvasElement, userEvent}) => {
        expect(canvas.queryAllByRole('img', {name: 'Suspected address poisoning'})).toEqual([])
        expect(filterChips(canvasElement, 'Direction')).toEqual(['All', '[IN]', 'OUT'])
        expect(params(canvas.getByRole('link', {name: 'All'}))).toEqual({tab: 'tokens', hide: 'risky'})
        const hrefs = pagerHrefs(canvasElement)
        expect(hrefs.length).toBeGreaterThan(0)
        for (const h of hrefs) expect(params(h)).toMatchObject({tab: 'tokens', dir: 'in', hide: 'risky'})
        await userEvent.click(canvas.getByRole('switch', {name: 'Hide risky txns'}))
        expect(getRouter().push).toHaveBeenCalledWith(expect.stringMatching(/\?tab=tokens&dir=in$/), {scroll: false})
    },
}

// one tx moving the account's tokens five times, newest log first like the whole list, 10,000 between 10,001 and 9,999
export const InOneTx: StoryObj = {
    ...story({account: mapped(), tokenTransfers: tokenTransfersInOneTx(HEAD - 9, [10_002, 10_001, 10_000, 9_999, 9_998])}, {tab: 'tokens'}),
    play: async ({canvas}) => {
        const table = canvas.getByRole('columnheader', {name: 'Amount'}).closest('table')!
        await expect(columnTexts(table, 'Amount')).toEqual(['10,002', '10,001', '10,000', '9,999', '9,998'])
    },
}
