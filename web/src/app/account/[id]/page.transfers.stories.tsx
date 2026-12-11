import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {fmtBalance} from '@/lib/format'
import {ss58Encode} from '@/lib/ss58'
import {accountTransferCases, accountTransfers, MAX_U128, ME, subject, SUBJECT} from '../../../../../mock/fixtures/accounts.js'
import {chainInfo, HEAD, numn, transfer} from '../../../../../mock/fixtures.js'
import {columnTexts, filterChips} from '../../../../.storybook/fit'
import {pageMeta} from '../../../../.storybook/page'
import AccountPage from './page'
import {wellKnown, story, activePage, pagerHrefs} from './page.stories.helpers'

export default {title: 'Pages/Account/Transfers | Native', ...pageMeta(AccountPage), decorators: [wellKnown]}

const SUBJECT_ADDR = ss58Encode(SUBJECT, chainInfo.ss58)
const params = (href: string) => Object.fromEntries(new URL(href, 'http://x').searchParams)
const transferTable = (root: HTMLElement) => within(root).getByRole('columnheader', {name: 'Call'}).closest('table')!

export const Empty: StoryObj = {
    ...story({account: subject({nonce: 0, firstSeenBlock: 0, firstSeenTimestamp: null, lastActiveBlock: 0})}),
    play: async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('No transfers yet.')).toBeInTheDocument()
        expect(filterChips(canvasElement, 'Direction')).toEqual(['[All]', 'IN', 'OUT'])
    },
}

export const One: StoryObj = {
    ...story({transfers: accountTransfers(1)}),
    play: async ({canvasElement}) => {
        expect(filterChips(canvasElement, 'Direction')).toEqual(['[All]', 'IN', 'OUT'])
        expect(within(transferTable(canvasElement)).getAllByRole('row')).toHaveLength(2)
        expect(activePage(canvasElement)).toBe('1')
        expect(pagerHrefs(canvasElement).every(h => params(h).tab === 'transfers')).toBe(true)
    },
}

const SELF_TRANSFER = transfer(HEAD - 99, 0, {from: ME, to: ME, amount: numn(42)})

// mixes ordinary rows with a self-transfer, a treasury payout with no extrinsic or call, EVM/vesting calls, one planck and the u128 ceiling
export const Many: StoryObj = {
    ...story({transfers: [...accountTransfers(13), SELF_TRANSFER, ...accountTransferCases(HEAD - 100)], counts: {transfers: 137}}),
    play: async ({canvasElement}) => {
        const table = transferTable(canvasElement)
        expect(within(table).getAllByRole('row')).toHaveLength(21)
        const extrinsics = columnTexts(table, 'Extrinsic')
        const calls = columnTexts(table, 'Call')
        const froms = columnTexts(table, 'From')
        const tos = columnTexts(table, 'To')
        const amounts = columnTexts(table, 'Amount')
        // self-transfer
        expect([froms[13], tos[13], amounts[13]]).toEqual(['self', 'self', '42 NUMN'])
        // null extrinsic and call (treasury payout)
        expect([extrinsics[14], calls[14], froms[14], tos[14], amounts[14]]).toEqual(['—', '—', '🏛️Treasury', 'self', '120,000 NUMN'])
        // 1 planck and MAX_U128
        expect([froms[18], amounts[18]]).toEqual(['self', '0.000000000000000001 NUMN'])
        expect([tos[19], amounts[19]]).toEqual(['self', fmtBalance(MAX_U128, chainInfo.decimals, chainInfo.symbol)])
        expect(activePage(canvasElement)).toBe('1')
        const hrefs = pagerHrefs(canvasElement)
        expect(hrefs.every(h => h.startsWith(`/account/${SUBJECT_ADDR}?tab=transfers&`))).toBe(true)
        expect(hrefs).toContain(`/account/${SUBJECT_ADDR}?tab=transfers&page=2&size=20`)
    },
}

export const Page2: StoryObj = {
    ...story({transfers: accountTransfers(20), counts: {transfers: 137}}, {tab: 'transfers', page: '2'}),
    play: async ({canvasElement}) => {
        expect(activePage(canvasElement)).toBe('2')
        expect(pagerHrefs(canvasElement).every(h => h.startsWith(`/account/${SUBJECT_ADDR}?tab=transfers&`))).toBe(true)
    },
}

export const Out: StoryObj = {
    ...story({transfers: accountTransfers(20, 'from'), counts: {transfers: 137, from: 46}}, {tab: 'transfers', dir: 'out'}),
    play: async ({canvasElement}) => {
        expect(filterChips(canvasElement, 'Direction')).toEqual(['All', 'IN', '[OUT]'])
        expect(columnTexts(transferTable(canvasElement), 'From').every(t => t === 'self')).toBe(true)
        const hrefs = pagerHrefs(canvasElement)
        expect(hrefs.length).toBeGreaterThan(0)
        for (const h of hrefs) expect(params(h)).toMatchObject({tab: 'transfers', dir: 'out'})
    },
}

export const In: StoryObj = {
    ...story({transfers: accountTransfers(20, 'to'), counts: {transfers: 137, to: 91}}, {tab: 'transfers', dir: 'in'}),
    play: async ({canvasElement}) => {
        expect(filterChips(canvasElement, 'Direction')).toEqual(['All', '[IN]', 'OUT'])
        expect(columnTexts(transferTable(canvasElement), 'To').every(t => t === 'self')).toBe(true)
        const hrefs = pagerHrefs(canvasElement)
        expect(hrefs.length).toBeGreaterThan(0)
        for (const h of hrefs) expect(params(h)).toMatchObject({tab: 'transfers', dir: 'in'})
    },
}

export const FilteredEmpty: StoryObj = {
    ...story({transfers: accountTransfers(3, 'to')}, {tab: 'transfers', dir: 'out'}),
    play: async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('No matching transfers.')).toBeInTheDocument()
        expect(filterChips(canvasElement, 'Direction')).toEqual(['All', 'IN', '[OUT]'])
    },
}

// an unrecognised dir parameter falls back to All and drops dir from pager links
export const InvalidDirFallback: StoryObj = {
    ...story({transfers: accountTransfers(5)}, {tab: 'transfers', dir: 'bogus'}),
    play: async ({canvasElement}) => {
        expect(filterChips(canvasElement, 'Direction')).toEqual(['[All]', 'IN', 'OUT'])
        expect(within(transferTable(canvasElement)).getAllByRole('row')).toHaveLength(6)
        for (const h of pagerHrefs(canvasElement)) expect(params(h).dir).toBeUndefined()
    },
}
