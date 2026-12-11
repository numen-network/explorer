import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {WTMR} from '../../../../mock/fixtures/evm.js'
import {numn} from '../../../../mock/fixtures.js'
import {columnTexts, expectFits, expectPagersFit} from '../../../.storybook/fit'
import {lastPage, pageMeta} from '../../../.storybook/page'
import ContractsPage from './page'
import {
    allTimeStory,
    callerDays,
    contractAllRow,
    contractDay,
    HYPERLANE_BRIDGE,
    LP_TOKEN,
    NATIVE_ERC20,
    ORBIT_TOKEN,
    plainContract,
    wellKnown,
    windowStory,
} from './page.stories.helpers'

export default {title: 'Pages/Contracts/Callers', ...pageMeta(ContractsPage), decorators: [wellKnown]}

export const Empty: StoryObj = {
    ...windowStory([], [], {tab: 'callers'}),
    play: async ({canvas}) => {
        await expect(canvas.getByText('No calling accounts in this window.')).toBeVisible()
        await expect(canvas.getByText('window boundaries are UTC days')).toBeVisible()
    },
}

export const AllTimeEmpty: StoryObj = {
    ...allTimeStory([], {searchParams: {tab: 'callers', w: 'all'}}),
    play: async ({canvas, canvasElement}) => {
        expectFits(...canvasElement.querySelectorAll('[data-slot=card]'))
        await expect(canvasElement.querySelector('nav[aria-label="Window"] [aria-current="page"]')?.textContent).toBe('All')
        await expect(canvas.getByText('No calling accounts yet.')).toBeVisible()
        expect(canvas.queryByText('Top Contracts by Calling Accounts')).toBeNull()
        expect(canvas.queryByText('window boundaries are UTC days')).toBeNull()
    },
}

export const One: StoryObj = {
    ...windowStory(
        [contractDay(WTMR.id, '2026-11-20', {calls: 14, callers: 3, gasUsed: '700000', fees: numn(2.1)})],
        callerDays(WTMR.id, '2026-11-20', [1, 2, 3]),
        {tab: 'callers'}
    ),
    play: async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('Top Contracts by Calling Accounts')).toBeVisible()
        await expect(canvas.getByText('Total Calling Accounts')).toBeVisible()
        expect(columnTexts(canvasElement, 'Calling Accounts')).toEqual(['3'])
        expect(columnTexts(canvasElement, 'Percentage')).toEqual(['100.00%'])
    },
}

// 5 distinct network callers [1..5] overlap heavily across contracts:
// Hyperlane Bridge: 4/5 (80.00%), wWTMR: 3/5 (60.00%), native ERC20: 3/5 (60.00%) -> sum > 100%
const OVERLAP_DAYS = [
    contractDay(HYPERLANE_BRIDGE, '2026-11-20', {calls: 42, callers: 4, gasUsed: '2100000', fees: numn(6.4)}),
    contractDay(WTMR.id, '2026-11-20', {calls: 35, callers: 3, gasUsed: '1800000', fees: numn(5.2)}),
    contractDay(NATIVE_ERC20, '2026-11-20', {calls: 28, callers: 3, gasUsed: '900000', fees: numn(2.8)}),
    contractDay(LP_TOKEN.id, '2026-11-20', {calls: 15, callers: 2, gasUsed: '1200000', fees: numn(3.1)}),
    contractDay(ORBIT_TOKEN.id, '2026-11-20', {calls: 8, callers: 1, gasUsed: '0', fees: numn(0.3)}),
    contractDay(plainContract(1), '2026-11-20', {calls: 4, callers: 1, gasUsed: '220000', fees: numn(0.4)}),
    contractDay(plainContract(9), '2026-11-16', {calls: 90, callers: 6, gasUsed: '5000000', fees: numn(12)}),
]

const OVERLAP_CALLERS = [
    ...callerDays(HYPERLANE_BRIDGE, '2026-11-20', [1, 2, 3, 4]),
    ...callerDays(WTMR.id, '2026-11-20', [1, 2, 5]),
    ...callerDays(NATIVE_ERC20, '2026-11-20', [1, 3, 5]),
    ...callerDays(LP_TOKEN.id, '2026-11-20', [2, 4]),
    ...callerDays(ORBIT_TOKEN.id, '2026-11-20', [5]),
    ...callerDays(plainContract(1), '2026-11-20', [3]),
    ...callerDays(plainContract(9), '2026-11-16', [10, 11, 12, 13, 14, 15]),
]

export const Many: StoryObj = {
    ...windowStory(OVERLAP_DAYS, OVERLAP_CALLERS, {tab: 'callers'}),
    play: async ({canvas, canvasElement}) => {
        const cards = [...canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')]
        const [, table] = cards.slice(-2)
        expectFits(...cards)
        await expect(canvas.getByText('Top Contracts by Calling Accounts')).toBeVisible()
        await expect(canvas.queryByText('All other contracts')).not.toBeInTheDocument()
        expect(columnTexts(table, 'Calling Accounts').slice(0, 3)).toEqual(['4', '3', '3'])
        expect(columnTexts(table, 'Percentage').slice(0, 3)).toEqual(['80.00%', '60.00%', '60.00%'])
        expectPagersFit(canvasElement)
    },
}

export const Week: StoryObj = {
    ...windowStory(OVERLAP_DAYS, OVERLAP_CALLERS, {tab: 'callers', w: '7d'}),
    play: async ({canvasElement}) => {
        await expect(canvasElement.querySelector('nav[aria-label="Window"] [aria-current="page"]')?.textContent).toBe('7D')
        expect(columnTexts(canvasElement, 'Calling Accounts')[0]).toBe('6')
    },
}

const ALL_CALLERS = [
    contractAllRow(HYPERLANE_BRIDGE, {calls: 2_400, callers: 195, gasUsed: '140000000', fees: numn(48)}),
    contractAllRow(WTMR.id, {calls: 1_500, callers: 160, gasUsed: '92000000', fees: numn(31)}),
    contractAllRow(NATIVE_ERC20, {calls: 920, callers: 120, gasUsed: '41000000', fees: numn(18)}),
    contractAllRow(LP_TOKEN.id, {calls: 610, callers: 80, gasUsed: '38000000', fees: numn(12)}),
    contractAllRow(ORBIT_TOKEN.id, {calls: 340, callers: 45, gasUsed: '0', fees: numn(4.5)}),
]

export const AllTime: StoryObj = {
    ...allTimeStory(ALL_CALLERS, {total: 24, cumContractCallers: 312, searchParams: {tab: 'callers', w: 'all'}}),
    play: async ({canvas, canvasElement}) => {
        await expect(canvasElement.querySelector('nav[aria-label="Window"] [aria-current="page"]')?.textContent).toBe('All')
        await expect(canvas.queryByText('window boundaries are UTC days')).not.toBeInTheDocument()
        expect(columnTexts(canvasElement, 'Percentage')[0]).toBe('62.50%')
        expectPagersFit(canvasElement)
    },
}

const PAGED_CALLERS = [
    ...ALL_CALLERS,
    ...Array.from({length: 19}, (_, i) =>
        contractAllRow(plainContract(10 + i), {calls: 200 - i * 8, callers: 40 - i * 2, gasUsed: '2000000', fees: numn(1)})
    ),
]

export const LastPage: StoryObj = {
    ...allTimeStory(PAGED_CALLERS, {
        total: PAGED_CALLERS.length,
        cumContractCallers: 500,
        searchParams: {tab: 'callers', w: 'all', page: lastPage(PAGED_CALLERS.length)},
    }),
    play: async ({canvas, canvasElement}) => {
        const cards = [...canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')]
        const table = cards.at(-1)!
        expectFits(...cards)
        expectPagersFit(canvasElement)
        expect(columnTexts(table, '#')).toEqual(['21', '22', '23', '24'])
        expect(columnTexts(table, 'Calling Accounts')).toEqual(['10', '8', '6', '4'])
        await expect(canvas.getByRole('link', {name: /page 2$/})).toHaveAttribute('aria-current', 'page')
    },
}

export const ExtremeNumbers: StoryObj = {
    ...allTimeStory(
        [
            contractAllRow(HYPERLANE_BRIDGE, {calls: 999_999, callers: 999_999, gasUsed: '999999999999', fees: numn(1000)}),
            contractAllRow(plainContract(1), {calls: 1, callers: 1, gasUsed: '21000', fees: numn(0.001)}),
        ],
        {total: 2, cumContractCallers: 1_000_000, searchParams: {tab: 'callers', w: 'all'}}
    ),
    play: async ({canvasElement}) => {
        const cards = [...canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')]
        const [barCard, table] = cards.slice(-2)
        expectFits(...cards)
        expect(barCard).toHaveTextContent('1,000,000')
        const items = within(barCard).getAllByRole('listitem')
        expect(items[0]).toHaveTextContent('999,999 (99.99%)')
        expect(items[1]).toHaveTextContent('1 (<0.01%)')
        expect(items[1].querySelector<HTMLElement>('div > div')?.style.minWidth).toBe('2px')
        expect(columnTexts(table, 'Percentage')).toEqual(['99.99%', '<0.01%'])
    },
}
