import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {MAX_U128, PLANCK} from '../../../../mock/fixtures/accounts.js'
import {acct, issuance, numn, PEOPLE} from '../../../../mock/fixtures.js'
import {columnTexts, expectAddressForm, expectFits, expectPagersFit} from '../../../.storybook/fit'
import {pageMeta, pageStory} from '../../../.storybook/page'
import AccountsPage from './page'
import {dayWindowStory, genesisBlocks, pinnedBlocks, transferAllRow, transferDay, wellKnown} from './page.stories.helpers'

export default {title: 'Pages/Accounts/Received', ...pageMeta(AccountsPage), decorators: [wellKnown]}

export const Empty: StoryObj = {
    ...dayWindowStory([], {tab: 'received'}),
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
        {searchParams: {tab: 'received', w: 'all'}}
    ),
    play: async ({canvas}) => {
        await expect(canvas.getByText('No transfers yet.')).toBeVisible()
        await expect(canvas.queryByText('window boundaries are UTC days')).not.toBeInTheDocument()
        await expect(canvas.queryByText('Top Accounts by NUMN Transfer Volume')).not.toBeInTheDocument()
    },
}

export const One: StoryObj = {
    ...dayWindowStory([transferDay(PEOPLE[1], '2026-11-20', {inVol: numn(85_000), inCnt: 12})], {tab: 'received'}),
    play: async ({canvas}) => {
        await expect(canvas.getByText('Top Accounts by NUMN Transfer Volume')).toBeVisible()
        await expect(canvas.queryByText('All other accounts')).not.toBeInTheDocument()
    },
}

const RECV_DAYS = [
    transferDay(PEOPLE[0], '2026-11-20', {inVol: numn(5_400_000), inCnt: 95}),
    transferDay(PEOPLE[0], '2026-11-19', {inVol: numn(1_600_000), inCnt: 25}),
    transferDay(PEOPLE[2], '2026-11-20', {inVol: numn(3_200_000), inCnt: 810}),
    ...Array.from({length: 23}, (_, i) => transferDay(acct(80 + i), '2026-11-20', {inVol: numn(1_200_000 / (i + 1)), inCnt: 100 - i * 4})),
    // older day outside 1D window should be excluded on 1D and included on 7D
    transferDay(PEOPLE[5], '2026-11-15', {inVol: numn(15_000_000), inCnt: 15}),
]

export const Many: StoryObj = {
    ...dayWindowStory(RECV_DAYS, {tab: 'received'}),
    play: async ({canvas, canvasElement}) => {
        const [ring, table] = canvasElement.querySelectorAll('[data-slot=card]')
        expectFits(ring, table)
        expectAddressForm(table)
        expectPagersFit(canvasElement)
        await expect(canvas.getByText('All other accounts')).toBeVisible()
        expect(columnTexts(canvasElement, 'Transfer Volume')[0]).toBe('7M NUMN')
        expect(columnTexts(canvasElement, 'Transfers')[0]).toBe('120')
    },
}

export const Page2: StoryObj = {
    ...dayWindowStory(RECV_DAYS, {tab: 'received', page: '2'}),
    play: async ({canvas, canvasElement}) => {
        const [ring, table] = canvasElement.querySelectorAll('[data-slot=card]')
        expectFits(ring, table)
        expectAddressForm(table)
        expectPagersFit(canvasElement)
        expect(columnTexts(table as HTMLElement, '#')).toEqual(['21', '22', '23', '24', '25'])
        const ringList = canvas.getByRole('list', {name: 'Top Accounts by NUMN Transfer Volume'})
        expect(within(ringList).getAllByRole('listitem')).toHaveLength(6)
        await expect(within(ringList).getByText('Polaris Guild')).toBeVisible()
        await expect(within(ringList).getByText('All other accounts')).toBeVisible()
        await expect(canvas.getByRole('link', {name: /page 2$/})).toHaveAttribute('aria-current', 'page')
        const pagerLinks = [...canvasElement.querySelectorAll<HTMLAnchorElement>('[data-slot=pagination] a[href]')]
        expect(pagerLinks.length).toBeGreaterThan(0)
        for (const a of pagerLinks) expect(new URL(a.getAttribute('href')!, 'http://x').searchParams.get('tab')).toBe('received')
    },
}

export const ByTransfers: StoryObj = {
    ...dayWindowStory(RECV_DAYS, {tab: 'received', by: 'transfers'}),
    play: async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('Top Accounts by NUMN Transfers')).toBeVisible()
        expect(columnTexts(canvasElement, 'Transfers')[0]).toBe('810')
    },
}

export const Week: StoryObj = {
    ...dayWindowStory(RECV_DAYS, {tab: 'received', w: '7d'}),
    play: async ({canvasElement}) => {
        await expect(canvasElement.querySelector('nav[aria-label="Window"] [aria-current="page"]')?.textContent).toBe('7D')
        expect(columnTexts(canvasElement, 'Transfer Volume')[0]).toBe('15M NUMN')
    },
}

const ALL_RECV = [
    transferAllRow(PEOPLE[0], {inVol: numn(24_000_000), inCnt: 3_420}),
    transferAllRow(PEOPLE[1], {inVol: numn(11_200_000), inCnt: 1_900}),
    ...Array.from({length: 5}, (_, i) => transferAllRow(acct(90 + i), {inVol: numn(2_500_000 / (i + 1)), inCnt: 300 - i * 25})),
]

export const AllTime: StoryObj = {
    ...pageStory(
        {
            blocks: pinnedBlocks,
            accounts: ({limit = 20, offset = 0}: {limit?: number; offset?: number} = {}) => ALL_RECV.slice(offset, offset + limit),
            accountsConnection: {totalCount: 240},
            dailyStats: [{cumTransfers: issuance.cumTransfers, cumTransferVolume: issuance.cumTransferVolume}],
        },
        {searchParams: {tab: 'received', w: 'all'}}
    ),
    play: async ({canvas, canvasElement}) => {
        const [ring, table] = canvasElement.querySelectorAll('[data-slot=card]')
        expectFits(ring, table)
        expectPagersFit(canvasElement)
        await expect(canvasElement.querySelector('nav[aria-label="Window"] [aria-current="page"]')?.textContent).toBe('All')
        await expect(canvas.queryByText('window boundaries are UTC days')).not.toBeInTheDocument()
    },
}

export const AllTimeByTransfers: StoryObj = {
    ...pageStory(
        {
            blocks: pinnedBlocks,
            accounts: ({limit = 20, offset = 0}: {limit?: number; offset?: number} = {}) => ALL_RECV.slice(offset, offset + limit),
            accountsConnection: {totalCount: 240},
            dailyStats: [{cumTransfers: issuance.cumTransfers, cumTransferVolume: issuance.cumTransferVolume}],
        },
        {searchParams: {tab: 'received', w: 'all', by: 'transfers'}}
    ),
    play: async ({canvas, canvasElement}) => {
        const [ring, table] = canvasElement.querySelectorAll('[data-slot=card]')
        expectFits(ring, table)
        expectPagersFit(canvasElement)
        await expect(canvas.getByText('Top Accounts by NUMN Transfers')).toBeVisible()
        await expect(within(ring as HTMLElement).getByText('114,665')).toBeVisible()
        const headers = [...canvasElement.querySelectorAll('thead th')].map(th => th.textContent)
        expect(headers).toEqual(['#', 'Account', 'Transfers', 'Percentage', 'Transfer Volume'])
        expect(columnTexts(canvasElement, 'Transfers')[0]).toBe('3,420')
        await expect(canvas.queryByText('window boundaries are UTC days')).not.toBeInTheDocument()
        await expect(canvas.getByText('All other accounts')).toBeVisible()
    },
}

export const ExtremeNumbers: StoryObj = {
    ...dayWindowStory(
        [
            transferDay(PEOPLE[7], '2026-11-20', {inVol: MAX_U128, inCnt: 999_999}),
            transferDay(acct(99), '2026-11-20', {inVol: PLANCK, inCnt: 1}),
        ],
        {tab: 'received'}
    ),
    play: async ({canvasElement}) => {
        const [ring, table] = canvasElement.querySelectorAll('[data-slot=card]')
        expectFits(ring, table)
        expect(columnTexts(canvasElement, 'Percentage')).toEqual(['99.99%', '<0.01%'])
    },
}

// a genesis-only chain has no head timestamp, so bounded windows render empty cleanly
export const GenesisHead: StoryObj = {
    ...pageStory(
        {
            blocks: genesisBlocks,
            accountDays: RECV_DAYS,
        },
        {searchParams: {tab: 'received'}}
    ),
    play: async ({canvas}) => {
        await expect(canvas.getByText('No transfers in this window.')).toBeVisible()
        await expect(canvas.queryByText('Top Accounts by NUMN Transfer Volume')).not.toBeInTheDocument()
    },
}

export const EmptyPastLastPage: StoryObj = {
    ...dayWindowStory(RECV_DAYS, {tab: 'received', page: '99'}),
    play: async ({canvas, canvasElement}) => {
        const [ring, table] = canvasElement.querySelectorAll('[data-slot=card]')
        expectFits(ring, table)
        await expect(canvas.getByText('No transfers in this window.')).toBeVisible()
        expectPagersFit(canvasElement)
    },
}
