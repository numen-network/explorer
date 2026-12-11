import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {MAX_U128, PLANCK, TREASURY} from '../../../../mock/fixtures/accounts.js'
import {acct, issuance, numn, PEOPLE} from '../../../../mock/fixtures.js'
import {columnTexts, expectAddressForm, expectFits, expectPagersFit} from '../../../.storybook/fit'
import {pageMeta, pageStory} from '../../../.storybook/page'
import AccountsPage from './page'
import {dayWindowStory, genesisBlocks, pinnedBlocks, transferAllRow, transferDay, wellKnown} from './page.stories.helpers'

export default {title: 'Pages/Accounts/Sent', ...pageMeta(AccountsPage), decorators: [wellKnown]}

export const Empty: StoryObj = {
    ...dayWindowStory([], {tab: 'sent'}),
    play: async ({canvas}) => {
        await expect(canvas.getByText('No transfers in this window.')).toBeVisible()
        await expect(canvas.getByText('window boundaries are UTC days')).toBeVisible()
        await expect(canvas.queryByText('Top Accounts by NUMN Transfer Volume')).not.toBeInTheDocument()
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
        {searchParams: {tab: 'sent', w: 'all'}}
    ),
    play: async ({canvas}) => {
        await expect(canvas.getByText('No transfers yet.')).toBeVisible()
        await expect(canvas.queryByText('window boundaries are UTC days')).not.toBeInTheDocument()
        await expect(canvas.queryByText('Top Accounts by NUMN Transfer Volume')).not.toBeInTheDocument()
    },
}

export const One: StoryObj = {
    ...dayWindowStory([transferDay(PEOPLE[0], '2026-11-20', {outVol: numn(120_000), outCnt: 5})], {tab: 'sent'}),
    play: async ({canvas}) => {
        await expect(canvas.getByText('Top Accounts by NUMN Transfer Volume')).toBeVisible()
        await expect(canvas.queryByText('All other accounts')).not.toBeInTheDocument()
    },
}

// multi-day rows in 1D window (2026-11-19 and 2026-11-20) sum per account across 25 unique accounts
const SENT_DAYS = [
    transferDay(TREASURY, '2026-11-20', {outVol: numn(8_000_000), outCnt: 2}),
    transferDay(TREASURY, '2026-11-19', {outVol: numn(4_000_000), outCnt: 2}),
    transferDay(PEOPLE[0], '2026-11-20', {outVol: numn(2_100_000), outCnt: 420}),
    transferDay(PEOPLE[0], '2026-11-19', {outVol: numn(1_320_000), outCnt: 828}),
    transferDay(PEOPLE[1], '2026-11-20', {outVol: numn(1_580_000), outCnt: 392}),
    ...Array.from({length: 22}, (_, i) => transferDay(acct(60 + i), '2026-11-20', {outVol: numn(900_000 / (i + 1)), outCnt: 100 - i * 4})),
    // older day outside 1D window should be excluded on 1D and included on 7D
    transferDay(PEOPLE[4], '2026-11-15', {outVol: numn(25_000_000), outCnt: 9}),
]

export const Many: StoryObj = {
    ...dayWindowStory(SENT_DAYS, {tab: 'sent'}),
    play: async ({canvas, canvasElement}) => {
        const [ring, table] = canvasElement.querySelectorAll('[data-slot=card]')
        expectFits(ring, table)
        expectAddressForm(table)
        expectPagersFit(canvasElement)
        await expect(canvas.getByText('All other accounts')).toBeVisible()
        expect(columnTexts(canvasElement, 'Transfer Volume')[0]).toBe('12M NUMN')
        expect(columnTexts(canvasElement, 'Transfers')[1]).toBe('1,248')
    },
}

export const Page2: StoryObj = {
    ...dayWindowStory(SENT_DAYS, {tab: 'sent', page: '2'}),
    play: async ({canvas, canvasElement}) => {
        const [ring, table] = canvasElement.querySelectorAll('[data-slot=card]')
        expectFits(ring, table)
        expectAddressForm(table)
        expectPagersFit(canvasElement)
        expect(columnTexts(table as HTMLElement, '#')).toEqual(['21', '22', '23', '24', '25'])
        const ringList = canvas.getByRole('list', {name: 'Top Accounts by NUMN Transfer Volume'})
        expect(within(ringList).getAllByRole('listitem')).toHaveLength(6)
        await expect(within(ringList).getByText('Treasury')).toBeVisible()
        await expect(within(ringList).getByText('Polaris Guild')).toBeVisible()
        await expect(within(ringList).getByText('All other accounts')).toBeVisible()
        await expect(canvas.getByRole('link', {name: /page 2$/})).toHaveAttribute('aria-current', 'page')
        const pagerLinks = [...canvasElement.querySelectorAll<HTMLAnchorElement>('[data-slot=pagination] a[href]')]
        expect(pagerLinks.length).toBeGreaterThan(0)
        for (const a of pagerLinks) expect(new URL(a.getAttribute('href')!, 'http://x').searchParams.get('tab')).toBe('sent')
    },
}

export const ByTransfers: StoryObj = {
    ...dayWindowStory(SENT_DAYS, {tab: 'sent', by: 'transfers'}),
    play: async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('Top Accounts by NUMN Transfers')).toBeVisible()
        const headers = [...canvasElement.querySelectorAll('thead th')].map(th => th.textContent)
        expect(headers).toEqual(['#', 'Account', 'Transfers', 'Percentage', 'Transfer Volume'])
        expect(columnTexts(canvasElement, 'Transfers')[0]).toBe('1,248')
    },
}

export const Week: StoryObj = {
    ...dayWindowStory(SENT_DAYS, {tab: 'sent', w: '7d'}),
    play: async ({canvasElement}) => {
        await expect(canvasElement.querySelector('nav[aria-label="Window"] [aria-current="page"]')?.textContent).toBe('7D')
        expect(columnTexts(canvasElement, 'Transfer Volume')[0]).toBe('25M NUMN')
    },
}

const ALL_SENT = [
    transferAllRow(TREASURY, {outVol: numn(40_000_000), outCnt: 14}),
    transferAllRow(PEOPLE[0], {outVol: numn(18_500_000), outCnt: 4_210}),
    transferAllRow(PEOPLE[1], {outVol: numn(9_200_000), outCnt: 1_850}),
    ...Array.from({length: 5}, (_, i) => transferAllRow(acct(70 + i), {outVol: numn(3_000_000 / (i + 1)), outCnt: 500 - i * 40})),
]

export const AllTime: StoryObj = {
    ...pageStory(
        {
            blocks: pinnedBlocks,
            accounts: ({limit = 20, offset = 0}: {limit?: number; offset?: number} = {}) => ALL_SENT.slice(offset, offset + limit),
            accountsConnection: {totalCount: 184},
            dailyStats: [{cumTransfers: issuance.cumTransfers, cumTransferVolume: issuance.cumTransferVolume}],
        },
        {searchParams: {tab: 'sent', w: 'all'}}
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

const ALL_SENT_BY_TRANSFERS = [...ALL_SENT].sort((a, b) => b.transferOutCount - a.transferOutCount)

export const AllTimeByTransfers: StoryObj = {
    ...pageStory(
        {
            blocks: pinnedBlocks,
            accounts: ({limit = 20, offset = 0}: {limit?: number; offset?: number} = {}) => ALL_SENT_BY_TRANSFERS.slice(offset, offset + limit),
            accountsConnection: {totalCount: 184},
            dailyStats: [{cumTransfers: issuance.cumTransfers, cumTransferVolume: issuance.cumTransferVolume}],
        },
        {searchParams: {tab: 'sent', w: 'all', by: 'transfers'}}
    ),
    play: async ({canvas, canvasElement}) => {
        const [ring, table] = canvasElement.querySelectorAll('[data-slot=card]')
        expectFits(ring, table)
        expectPagersFit(canvasElement)
        await expect(canvas.getByText('Top Accounts by NUMN Transfers')).toBeVisible()
        await expect(within(ring as HTMLElement).getByText('114,665')).toBeVisible()
        const headers = [...canvasElement.querySelectorAll('thead th')].map(th => th.textContent)
        expect(headers).toEqual(['#', 'Account', 'Transfers', 'Percentage', 'Transfer Volume'])
        expect(columnTexts(canvasElement, 'Transfers')[0]).toBe('4,210')
        await expect(canvas.queryByText('window boundaries are UTC days')).not.toBeInTheDocument()
        await expect(canvas.getByText('All other accounts')).toBeVisible()
    },
}

// unrecognized window and metric query values fall back to 1D and Transfer Volume
export const UnknownWindowAndMetric: StoryObj = {
    ...dayWindowStory(SENT_DAYS, {tab: 'sent', w: 'bogus', by: 'bogus'}),
    play: async ({canvas, canvasElement}) => {
        await expect(canvasElement.querySelector('nav[aria-label="Window"] [aria-current="page"]')?.textContent).toBe('1D')
        await expect(canvasElement.querySelector('nav[aria-label="Rank by"] [aria-current="page"]')?.textContent).toBe('Transfer Volume')
        await expect(canvas.getByText('window boundaries are UTC days')).toBeVisible()
    },
}

export const ExtremeNumbers: StoryObj = {
    ...dayWindowStory(
        [
            transferDay(PEOPLE[7], '2026-11-20', {outVol: MAX_U128, outCnt: 999_999}),
            transferDay(acct(79), '2026-11-20', {outVol: PLANCK, outCnt: 1}),
        ],
        {tab: 'sent'}
    ),
    play: async ({canvasElement}) => {
        const [ring, table] = canvasElement.querySelectorAll('[data-slot=card]')
        expectFits(ring, table)
        expect(columnTexts(canvasElement, 'Percentage')).toEqual(['99.99%', '<0.01%'])
    },
}

// zero-volume transfers with count > 0 hide the volume ring and dash shares while still ranking in the table
export const ZeroVolumeTransfers: StoryObj = {
    ...dayWindowStory(
        [
            transferDay(PEOPLE[0], '2026-11-20', {outVol: '0', outCnt: 5}),
            transferDay(PEOPLE[1], '2026-11-20', {outVol: '0', outCnt: 2}),
        ],
        {tab: 'sent'}
    ),
    play: async ({canvas, canvasElement}) => {
        await expect(canvas.queryByText('Top Accounts by NUMN Transfer Volume')).not.toBeInTheDocument()
        expect(columnTexts(canvasElement, 'Transfer Volume')).toEqual(['0 NUMN', '0 NUMN'])
        expect(columnTexts(canvasElement, 'Percentage')).toEqual(['—', '—'])
        expect(columnTexts(canvasElement, 'Transfers')).toEqual(['5', '2'])
    },
}

// all-time view without daily stats keeps the ranked table while hiding the ring and dashing Percentage
export const AllTimeMissingDailyStats: StoryObj = {
    ...pageStory(
        {
            blocks: pinnedBlocks,
            accounts: ({limit = 20, offset = 0}: {limit?: number; offset?: number} = {}) => ALL_SENT.slice(offset, offset + limit),
            accountsConnection: {totalCount: ALL_SENT.length},
            dailyStats: [],
        },
        {searchParams: {tab: 'sent', w: 'all'}}
    ),
    play: async ({canvas, canvasElement}) => {
        const [table] = canvasElement.querySelectorAll('[data-slot=card]')
        expectFits(table)
        await expect(canvas.queryByText('Top Accounts by NUMN Transfer Volume')).not.toBeInTheDocument()
        expect(columnTexts(canvasElement, 'Percentage').every(p => p === '—')).toBe(true)
    },
}

// a genesis-only chain has no head timestamp, so bounded windows render empty cleanly
export const GenesisHead: StoryObj = {
    ...pageStory(
        {
            blocks: genesisBlocks,
            accountDays: SENT_DAYS,
        },
        {searchParams: {tab: 'sent'}}
    ),
    play: async ({canvas}) => {
        await expect(canvas.getByText('No transfers in this window.')).toBeVisible()
        await expect(canvas.queryByText('Top Accounts by NUMN Transfer Volume')).not.toBeInTheDocument()
    },
}

export const EmptyPastLastPage: StoryObj = {
    ...dayWindowStory(SENT_DAYS, {tab: 'sent', page: '99'}),
    play: async ({canvas, canvasElement}) => {
        const [ring, table] = canvasElement.querySelectorAll('[data-slot=card]')
        expectFits(ring, table)
        await expect(canvas.getByText('No transfers in this window.')).toBeVisible()
        expectPagersFit(canvasElement)
    },
}
