import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {MAX_U128, PLANCK} from '../../../../mock/fixtures/accounts.js'
import {acct, issuance, numn, PEOPLE} from '../../../../mock/fixtures.js'
import {columnTexts, expectAddressForm, expectFits, expectPagersFit} from '../../../.storybook/fit'
import {pageMeta, pageStory} from '../../../.storybook/page'
import AccountsPage from './page'
import {dayWindowStory, feeAllRow, feeDay, genesisBlocks, pinnedBlocks, wellKnown} from './page.stories.helpers'

export default {title: 'Pages/Accounts/Fees', ...pageMeta(AccountsPage), decorators: [wellKnown]}

export const Empty: StoryObj = {
    ...dayWindowStory([], {tab: 'fees'}),
    play: async ({canvas}) => {
        await expect(canvas.getByText('No fees in this window.')).toBeVisible()
        await expect(canvas.getByText('window boundaries are UTC days')).toBeVisible()
        await expect(canvas.queryByText('Top Accounts by NUMN Fees')).not.toBeInTheDocument()
    },
}

export const AllTimeEmpty: StoryObj = {
    ...pageStory(
        {
            blocks: pinnedBlocks,
            accounts: [],
            accountsConnection: {totalCount: 0},
            dailyStats: [],
        },
        {searchParams: {tab: 'fees', w: 'all'}}
    ),
    play: async ({canvas}) => {
        await expect(canvas.getByText('No fees yet.')).toBeVisible()
        await expect(canvas.queryByText('window boundaries are UTC days')).not.toBeInTheDocument()
        await expect(canvas.queryByText('Top Accounts by NUMN Fees')).not.toBeInTheDocument()
    },
}

export const One: StoryObj = {
    ...dayWindowStory([feeDay(PEOPLE[0], '2026-11-20', {treasury: numn(8), miner: numn(2), tip: numn(0.5)})], {tab: 'fees'}),
    play: async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('Top Accounts by NUMN Fees')).toBeVisible()
        await expect(canvas.queryByText('All other accounts')).not.toBeInTheDocument()
        expect(columnTexts(canvasElement, 'Fees')).toEqual(['10.5 NUMN'])
        expect(columnTexts(canvasElement, 'Tip')).toEqual(['0.5 NUMN'])
    },
}

const FEE_DAYS = [
    feeDay(PEOPLE[0], '2026-11-20', {treasury: numn(8), miner: numn(2)}),
    feeDay(PEOPLE[0], '2026-11-19', {treasury: numn(3.84), miner: numn(0.96)}),
    feeDay(PEOPLE[1], '2026-11-20', {treasury: numn(5.6), miner: numn(1.4), tip: numn(0.42)}),
    ...Array.from({length: 23}, (_, i) => feeDay(acct(100 + i), '2026-11-20', {treasury: numn(3.2 / (i + 1)), miner: numn(0.8 / (i + 1))})),
    // older day outside 1D window
    feeDay(PEOPLE[5], '2026-11-16', {treasury: numn(40), miner: numn(10), tip: numn(5)}),
]

export const Many: StoryObj = {
    ...dayWindowStory(FEE_DAYS, {tab: 'fees'}),
    play: async ({canvas, canvasElement}) => {
        const [ring, table] = canvasElement.querySelectorAll('[data-slot=card]')
        expectFits(ring, table)
        expectAddressForm(table)
        expectPagersFit(canvasElement)
        await expect(canvas.getByText('All other accounts')).toBeVisible()
        expect(columnTexts(canvasElement, 'Fees')[0]).toBe('14.8 NUMN')
        expect(columnTexts(canvasElement, 'To treasury')[0]).toBe('11.84 NUMN')
        expect(columnTexts(canvasElement, 'To miner')[0]).toBe('2.96 NUMN')
        expect(columnTexts(canvasElement, 'Tip')[1]).toBe('0.42 NUMN')
    },
}

export const Page2: StoryObj = {
    ...dayWindowStory(FEE_DAYS, {tab: 'fees', page: '2'}),
    play: async ({canvas, canvasElement}) => {
        const [ring, table] = canvasElement.querySelectorAll('[data-slot=card]')
        expectFits(ring, table)
        expectAddressForm(table)
        expectPagersFit(canvasElement)
        expect(columnTexts(table as HTMLElement, '#')).toEqual(['21', '22', '23', '24', '25'])
        const ringList = canvas.getByRole('list', {name: 'Top Accounts by NUMN Fees'})
        expect(within(ringList).getAllByRole('listitem')).toHaveLength(6)
        await expect(within(ringList).getByText('Polaris Guild')).toBeVisible()
        await expect(within(ringList).getByText('Orbit Labs')).toBeVisible()
        await expect(within(ringList).getByText('All other accounts')).toBeVisible()
        await expect(canvas.getByRole('link', {name: /page 2$/})).toHaveAttribute('aria-current', 'page')
        const pagerLinks = [...canvasElement.querySelectorAll<HTMLAnchorElement>('[data-slot=pagination] a[href]')]
        expect(pagerLinks.length).toBeGreaterThan(0)
        for (const a of pagerLinks) expect(new URL(a.getAttribute('href')!, 'http://x').searchParams.get('tab')).toBe('fees')
    },
}

export const Week: StoryObj = {
    ...dayWindowStory(FEE_DAYS, {tab: 'fees', w: '7d'}),
    play: async ({canvasElement}) => {
        await expect(canvasElement.querySelector('nav[aria-label="Window"] [aria-current="page"]')?.textContent).toBe('7D')
        expect(columnTexts(canvasElement, 'Fees')[0]).toBe('55 NUMN')
    },
}

const ALL_FEES = [
    feeAllRow(PEOPLE[0], {treasury: numn(240), miner: numn(60), tip: numn(12)}),
    feeAllRow(PEOPLE[1], {treasury: numn(120), miner: numn(30)}),
    ...Array.from({length: 5}, (_, i) => feeAllRow(acct(110 + i), {treasury: numn(40 / (i + 1)), miner: numn(10 / (i + 1))})),
]

export const AllTime: StoryObj = {
    ...pageStory(
        {
            blocks: pinnedBlocks,
            accounts: ({limit = 20, offset = 0}: {limit?: number; offset?: number} = {}) => ALL_FEES.slice(offset, offset + limit),
            accountsConnection: {totalCount: 128},
            dailyStats: [{cumFees: issuance.cumFees}],
        },
        {searchParams: {tab: 'fees', w: 'all'}}
    ),
    play: async ({canvas, canvasElement}) => {
        const [ring, table] = canvasElement.querySelectorAll('[data-slot=card]')
        expectFits(ring, table)
        expectPagersFit(canvasElement)
        await expect(canvasElement.querySelector('nav[aria-label="Window"] [aria-current="page"]')?.textContent).toBe('All')
        await expect(canvas.queryByText('window boundaries are UTC days')).not.toBeInTheDocument()
        await expect(canvas.getByText('All other accounts')).toBeVisible()
    },
}

export const ExtremeNumbers: StoryObj = {
    ...dayWindowStory(
        [
            feeDay(PEOPLE[7], '2026-11-20', {treasury: MAX_U128, miner: '0'}),
            feeDay(acct(119), '2026-11-20', {treasury: PLANCK, miner: '0'}),
        ],
        {tab: 'fees'}
    ),
    play: async ({canvasElement}) => {
        const [ring, table] = canvasElement.querySelectorAll('[data-slot=card]')
        expectFits(ring, table)
        expect(columnTexts(canvasElement, 'Percentage')).toEqual(['99.99%', '<0.01%'])
        const ringShares = [...ring.querySelectorAll('li > span:last-child')].map(el => el.textContent)
        expect(ringShares).toEqual(['99.99%', '<0.01%'])
    },
}

// all-time fees without daily stats keeps the ranked table while hiding the ring and dashing Percentage
export const AllTimeMissingDailyStats: StoryObj = {
    ...pageStory(
        {
            blocks: pinnedBlocks,
            accounts: ({limit = 20, offset = 0}: {limit?: number; offset?: number} = {}) => ALL_FEES.slice(offset, offset + limit),
            accountsConnection: {totalCount: ALL_FEES.length},
            dailyStats: [],
        },
        {searchParams: {tab: 'fees', w: 'all'}}
    ),
    play: async ({canvas, canvasElement}) => {
        const [table] = canvasElement.querySelectorAll('[data-slot=card]')
        expectFits(table)
        await expect(canvas.queryByText('Top Accounts by NUMN Fees')).not.toBeInTheDocument()
        expect(columnTexts(canvasElement, 'Percentage').every(p => p === '—')).toBe(true)
    },
}

// a genesis-only chain has no head timestamp, so bounded windows render empty cleanly
export const GenesisHead: StoryObj = {
    ...pageStory(
        {
            blocks: genesisBlocks,
            accountDays: FEE_DAYS,
        },
        {searchParams: {tab: 'fees'}}
    ),
    play: async ({canvas}) => {
        await expect(canvas.getByText('No fees in this window.')).toBeVisible()
        await expect(canvas.queryByText('Top Accounts by NUMN Fees')).not.toBeInTheDocument()
    },
}

export const EmptyPastLastPage: StoryObj = {
    ...dayWindowStory(FEE_DAYS, {tab: 'fees', page: '99'}),
    play: async ({canvas, canvasElement}) => {
        const [ring, table] = canvasElement.querySelectorAll('[data-slot=card]')
        expectFits(ring, table)
        await expect(canvas.getByText('No fees in this window.')).toBeVisible()
        expectPagersFit(canvasElement)
    },
}
