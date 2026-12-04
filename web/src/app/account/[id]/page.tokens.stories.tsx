import type {StoryObj} from '@storybook/nextjs-vite'
import {getRouter} from '@storybook/nextjs-vite/navigation.mock'
import {expect} from 'storybook/test'
import {accountTransfers, tokenTransferCases, tokenTransferPoisoning, tokenTransferRows, tokenTransfersInOneTx} from '../../../../../mock/fixtures/accounts.js'
import {HEAD} from '../../../../../mock/fixtures.js'
import {columnTexts, filterChips, poisonedRows} from '../../../../.storybook/fit'
import {pageMeta} from '../../../../.storybook/page'
import AccountPage from './page'
import {wellKnown, story, mapped} from './page.stories.helpers'

export default {title: 'Pages/Account/Transfers | Tokens', ...pageMeta(AccountPage), decorators: [wellKnown]}

const params = (a: Element) => Object.fromEntries(new URL((a as HTMLAnchorElement).href).searchParams)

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

export const Many = story({account: mapped(), tokenTransfers: [...tokenTransferRows(18), ...tokenTransferCases(HEAD - 200)], counts: {tokenTransfers: 64}}, {tab: 'tokens'})

export const In: StoryObj = {
    ...story({account: mapped(), tokenTransfers: tokenTransferRows(64)}, {tab: 'tokens', dir: 'in'}),
    play: async ({canvas, canvasElement}) => {
        expect(filterChips(canvasElement, 'Direction')).toEqual(['All', '[IN]', 'OUT'])
        const table = canvas.getByRole('columnheader', {name: 'Token'}).closest('table')!
        expect(columnTexts(table, 'To').every(t => t === 'self')).toBe(true)
        const pages = [...canvasElement.querySelectorAll('[data-slot=pagination] a[href]')]
        expect(pages.length).toBeGreaterThan(0)
        for (const a of pages) expect(params(a)).toMatchObject({tab: 'tokens', dir: 'in'})
    },
}

export const Out: StoryObj = {
    ...story({account: mapped(), tokenTransfers: tokenTransferRows(64)}, {tab: 'tokens', dir: 'out'}),
    play: async ({canvas, canvasElement}) => {
        expect(filterChips(canvasElement, 'Direction')).toEqual(['All', 'IN', '[OUT]'])
        const table = canvas.getByRole('columnheader', {name: 'Token'}).closest('table')!
        expect(columnTexts(table, 'From').every(t => t === 'self')).toBe(true)
    },
}

export const FilteredEmpty: StoryObj = {
    ...story({account: mapped(), tokenTransfers: tokenTransferRows(3, 'to')}, {tab: 'tokens', dir: 'out'}),
    play: async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('No matching transfers.')).toBeInTheDocument()
        expect(filterChips(canvasElement, 'Direction')).toEqual(['All', 'IN', '[OUT]'])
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

// the filter on turns it back off, preserves hide across direction links, and keeps it on every pager link
export const HideRisky: StoryObj = {
    ...story({account: mapped(), tokenTransfers: [...tokenTransferRows(64), ...tokenTransferPoisoning(HEAD - 400)]}, {tab: 'tokens', hide: 'risky'}),
    play: async ({canvas, canvasElement, userEvent}) => {
        expect(params(canvas.getByRole('link', {name: 'IN'}))).toEqual({tab: 'tokens', dir: 'in', hide: 'risky'})
        const pages = [...canvasElement.querySelectorAll('[data-slot=pagination] a[href]')]
        expect(pages.length).toBeGreaterThan(0)
        for (const a of pages) expect(params(a)).toMatchObject({tab: 'tokens', hide: 'risky'})
        const toggle = canvas.getByRole('switch', {name: 'Hide risky txns'})
        expect(toggle).toHaveAttribute('aria-checked', 'true')
        await userEvent.click(toggle)
        expect(getRouter().push).toHaveBeenCalledWith(expect.stringMatching(/\?tab=tokens$/), {scroll: false})
    },
}

export const InHideRisky: StoryObj = {
    ...story({account: mapped(), tokenTransfers: [...tokenTransferRows(64), ...tokenTransferPoisoning(HEAD - 400)]}, {tab: 'tokens', dir: 'in', hide: 'risky'}),
    play: async ({canvas, canvasElement, userEvent}) => {
        expect(filterChips(canvasElement, 'Direction')).toEqual(['All', '[IN]', 'OUT'])
        expect(params(canvas.getByRole('link', {name: 'All'}))).toEqual({tab: 'tokens', hide: 'risky'})
        const pages = [...canvasElement.querySelectorAll('[data-slot=pagination] a[href]')]
        expect(pages.length).toBeGreaterThan(0)
        for (const a of pages) expect(params(a)).toMatchObject({tab: 'tokens', dir: 'in', hide: 'risky'})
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
