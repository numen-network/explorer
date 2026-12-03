import type {StoryObj} from '@storybook/nextjs-vite'
import {expect} from 'storybook/test'
import {acct, issuance, numn, PEOPLE} from '../../../../mock/fixtures.js'
import {columnTexts, expectAddressForm, expectFits} from '../../../.storybook/fit'
import {pageMeta, pageStory} from '../../../.storybook/page'
import AccountsPage from './page'
import {dayWindowStory, pinnedBlocks, transferAllRow, transferDay, wellKnown} from './page.stories.helpers'

export default {title: 'Pages/Accounts/Received', ...pageMeta(AccountsPage), decorators: [wellKnown]}

export const Empty: StoryObj = {
    ...dayWindowStory([], {tab: 'received'}),
    play: async ({canvas}) => {
        await expect(canvas.getByText('No transfers in this window.')).toBeVisible()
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
    ...Array.from({length: 8}, (_, i) => transferDay(acct(80 + i), '2026-11-20', {inVol: numn(1_200_000 / (i + 1)), inCnt: 90 - i * 8})),
]

export const Many: StoryObj = {
    ...dayWindowStory(RECV_DAYS, {tab: 'received'}),
    play: async ({canvas, canvasElement}) => {
        const [ring, table] = canvasElement.querySelectorAll('[data-slot=card]')
        expectFits(ring, table)
        expectAddressForm(table)
        await expect(canvas.getByText('All other accounts')).toBeVisible()
        expect(columnTexts(canvasElement, 'Transfer Volume')[0]).toBe('7M NUMN')
        expect(columnTexts(canvasElement, 'Transfers')[0]).toBe('120')
    },
}

export const ByTransfers: StoryObj = {
    ...dayWindowStory(RECV_DAYS, {tab: 'received', by: 'transfers'}),
    play: async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('Top Accounts by NUMN Transfers')).toBeVisible()
        expect(columnTexts(canvasElement, 'Transfers')[0]).toBe('810')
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
        await expect(canvasElement.querySelector('nav[aria-label="Window"] [aria-current="page"]')?.textContent).toBe('All')
        await expect(canvas.queryByText('window boundaries are UTC days')).not.toBeInTheDocument()
    },
}
