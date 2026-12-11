import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {MAX_U128, PLANCK} from '../../../../mock/fixtures/accounts.js'
import {WTMR} from '../../../../mock/fixtures/evm.js'
import {numn} from '../../../../mock/fixtures.js'
import {all, cardsFit, columnTexts, expectFits, expectPagersFit, tooltipsInView} from '../../../.storybook/fit'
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

export default {title: 'Pages/Contracts/Calls', ...pageMeta(ContractsPage), decorators: [wellKnown]}

export const Empty: StoryObj = {
    ...windowStory([], [], {tab: 'calls'}),
    play: async ({canvas}) => {
        await expect(canvas.getByText('No contract calls in this window.')).toBeVisible()
        await expect(canvas.getByText('window boundaries are UTC days')).toBeVisible()
    },
}

export const AllTimeEmpty: StoryObj = {
    ...allTimeStory([], {searchParams: {tab: 'calls', w: 'all'}}),
    play: async ({canvas, canvasElement}) => {
        expectFits(...canvasElement.querySelectorAll('[data-slot=card]'))
        await expect(canvasElement.querySelector('nav[aria-label="Window"] [aria-current="page"]')?.textContent).toBe('All')
        await expect(canvas.getByText('No contract calls yet.')).toBeVisible()
        expect(canvas.queryByText('Top Contracts by Calls')).toBeNull()
        expect(canvas.queryByText('window boundaries are UTC days')).toBeNull()
    },
}

export const One: StoryObj = {
    ...windowStory(
        [contractDay(WTMR.id, '2026-11-20', {calls: 18, callers: 4, gasUsed: '980000', fees: numn(3.2)})],
        callerDays(WTMR.id, '2026-11-20', [1, 2, 3, 4]),
        {tab: 'calls'}
    ),
    play: async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('Top Contracts by Calls')).toBeVisible()
        await expect(canvas.queryByText('All other contracts')).not.toBeInTheDocument()
        expect(columnTexts(canvasElement, 'Calls')).toEqual(['18'])
        expect(columnTexts(canvasElement, 'Calling Accounts')).toEqual(['4'])
    },
}

const TOP_FIVE_DAYS = [
    contractDay(HYPERLANE_BRIDGE, '2026-11-20', {calls: 80, callers: 4, gasUsed: '4200000', fees: numn(12)}),
    contractDay(WTMR.id, '2026-11-20', {calls: 65, callers: 5, gasUsed: '3500000', fees: numn(9.5)}),
    contractDay(NATIVE_ERC20, '2026-11-20', {calls: 50, callers: 4, gasUsed: '1800000', fees: numn(4.2)}),
    contractDay(LP_TOKEN.id, '2026-11-20', {calls: 35, callers: 3, gasUsed: '2600000', fees: numn(5.1)}),
    contractDay(ORBIT_TOKEN.id, '2026-11-20', {calls: 20, callers: 2, gasUsed: '0', fees: numn(0.4)}),
]

const TOP_FIVE_CALLERS = [
    ...callerDays(HYPERLANE_BRIDGE, '2026-11-20', [1, 2, 3, 4]),
    ...callerDays(WTMR.id, '2026-11-20', [1, 3, 6, 7, 8]),
    ...callerDays(NATIVE_ERC20, '2026-11-20', [2, 4, 9, 10]),
    ...callerDays(LP_TOKEN.id, '2026-11-20', [1, 6, 11]),
    ...callerDays(ORBIT_TOKEN.id, '2026-11-20', [12, 13]),
]

export const TopFiveBoundary: StoryObj = {
    ...windowStory(TOP_FIVE_DAYS, TOP_FIVE_CALLERS, {tab: 'calls'}),
    play: async ({canvas, canvasElement}) => {
        const cards = [...canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')]
        const table = cards.at(-1)!
        expectFits(...cards)
        const legend = canvas.getByRole('list', {name: 'Top Contracts by Calls'})
        expect(within(legend).getAllByRole('listitem')).toHaveLength(5)
        expect(canvas.queryByText('All other contracts')).toBeNull()
        expect(columnTexts(table, '#')).toEqual(['1', '2', '3', '4', '5'])
    },
}

const CALL_DAYS = [
    contractDay(HYPERLANE_BRIDGE, '2026-11-20', {calls: 80, callers: 4, gasUsed: '4200000', fees: numn(12)}),
    contractDay(HYPERLANE_BRIDGE, '2026-11-19', {calls: 40, callers: 3, gasUsed: '2100000', fees: numn(6)}),
    contractDay(WTMR.id, '2026-11-20', {calls: 65, callers: 5, gasUsed: '3500000', fees: numn(9.5)}),
    contractDay(NATIVE_ERC20, '2026-11-20', {calls: 50, callers: 4, gasUsed: '1800000', fees: numn(4.2)}),
    contractDay(LP_TOKEN.id, '2026-11-20', {calls: 35, callers: 3, gasUsed: '2600000', fees: numn(5.1)}),
    contractDay(ORBIT_TOKEN.id, '2026-11-20', {calls: 20, callers: 2, gasUsed: '0', fees: numn(0.4)}),
    ...Array.from({length: 4}, (_, i) =>
        contractDay(plainContract(i), '2026-11-20', {calls: 10 - i, callers: 1, gasUsed: String(300_000 * (4 - i)), fees: numn(0.5 * (4 - i))})
    ),
    // older day outside 1D window
    contractDay(plainContract(9), '2026-11-16', {calls: 300, callers: 8, gasUsed: '15000000', fees: numn(42)}),
]

// callers [1, 2] called Hyperlane Bridge on BOTH 11-19 and 11-20, so deduplicated count is 5 (not 4 + 3 = 7)
const CALL_CALLERS = [
    ...callerDays(HYPERLANE_BRIDGE, '2026-11-20', [1, 2, 3, 4]),
    ...callerDays(HYPERLANE_BRIDGE, '2026-11-19', [1, 2, 5]),
    ...callerDays(WTMR.id, '2026-11-20', [1, 3, 6, 7, 8]),
    ...callerDays(NATIVE_ERC20, '2026-11-20', [2, 4, 9, 10]),
    ...callerDays(LP_TOKEN.id, '2026-11-20', [1, 6, 11]),
    ...callerDays(ORBIT_TOKEN.id, '2026-11-20', [12, 13]),
    ...Array.from({length: 4}, (_, i) => callerDays(plainContract(i), '2026-11-20', [20 + i])).flat(),
    ...callerDays(plainContract(9), '2026-11-16', [30, 31, 32, 33, 34, 35, 36, 37]),
]

export const Many: StoryObj = {
    ...windowStory(CALL_DAYS, CALL_CALLERS, {tab: 'calls'}),
    play: all(cardsFit, tooltipsInView, async ({canvas, canvasElement}) => {
        const cards = [...canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')]
        const [ring, table] = cards.slice(-2)
        expectFits(...cards)
        await expect(canvas.getByText('All other contracts')).toBeVisible()
        expect(columnTexts(table, 'Calls')[0]).toBe('120')
        expect(columnTexts(table, 'Calling Accounts')[0]).toBe('5')
        expect(columnTexts(table, 'Gas Used')[4]).toBe('0')
        await expect(canvas.getAllByText('NUMN (native)').length).toBeGreaterThan(0)
        await expect(canvas.getAllByText('wWTMR').length).toBeGreaterThan(0)
        await expect(canvas.getAllByText('LP NUMN/wWTMR').length).toBeGreaterThan(0)
        expect(within(ring).queryByText('SC')).toBeNull()
        expect(within(table).getAllByText('SC')).toHaveLength(table.querySelectorAll('tbody tr').length)
        expectPagersFit(canvasElement)
    }),
}

const PAGED_CALL_DAYS = Array.from({length: 25}, (_, i) =>
    contractDay(plainContract(10 + i), '2026-11-20', {calls: 250 - i * 10, callers: 1, gasUsed: '100000', fees: numn(1)})
)

const PAGED_CALL_CALLERS = Array.from({length: 25}, (_, i) => callerDays(plainContract(10 + i), '2026-11-20', [i + 1])).flat()

export const LastPage: StoryObj = {
    ...windowStory(PAGED_CALL_DAYS, PAGED_CALL_CALLERS, {tab: 'calls', page: lastPage(PAGED_CALL_DAYS.length)}),
    play: async ({canvas, canvasElement}) => {
        const cards = [...canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')]
        const table = cards.at(-1)!
        expectFits(...cards)
        expectPagersFit(canvasElement)
        expect(columnTexts(table, '#')).toEqual(['21', '22', '23', '24', '25'])
        expect(columnTexts(table, 'Calls')).toEqual(['50', '40', '30', '20', '10'])
        await expect(canvas.getByRole('link', {name: /page 2$/})).toHaveAttribute('aria-current', 'page')
    },
}

export const Week: StoryObj = {
    ...windowStory(CALL_DAYS, CALL_CALLERS, {tab: 'calls', w: '7d'}),
    play: async ({canvasElement}) => {
        await expect(canvasElement.querySelector('nav[aria-label="Window"] [aria-current="page"]')?.textContent).toBe('7D')
        expect(columnTexts(canvasElement, 'Calls')[0]).toBe('300')
    },
}

const ALL_CONTRACTS = [
    contractAllRow(HYPERLANE_BRIDGE, {calls: 2_400, callers: 120, gasUsed: '140000000', fees: numn(48)}),
    contractAllRow(WTMR.id, {calls: 1_500, callers: 95, gasUsed: '92000000', fees: numn(31)}),
    contractAllRow(NATIVE_ERC20, {calls: 920, callers: 68, gasUsed: '41000000', fees: numn(18)}),
    contractAllRow(LP_TOKEN.id, {calls: 610, callers: 44, gasUsed: '38000000', fees: numn(12)}),
    contractAllRow(ORBIT_TOKEN.id, {calls: 340, callers: 28, gasUsed: '0', fees: numn(4.5)}),
    ...Array.from({length: 5}, (_, i) =>
        contractAllRow(plainContract(i), {calls: 120 - i * 15, callers: 10 - i, gasUsed: String(5_000_000 - i * 500_000), fees: numn(2.5 - i * 0.3)})
    ),
]

export const AllTime: StoryObj = {
    ...allTimeStory(ALL_CONTRACTS, {total: 42}),
    play: async ({canvas, canvasElement}) => {
        await expect(canvasElement.querySelector('nav[aria-label="Window"] [aria-current="page"]')?.textContent).toBe('All')
        await expect(canvas.queryByText('window boundaries are UTC days')).not.toBeInTheDocument()
        await expect(canvas.getByText('All other contracts')).toBeVisible()
        expectPagersFit(canvasElement)
    },
}

export const ExtremeNumbers: StoryObj = {
    ...windowStory(
        [
            contractDay(HYPERLANE_BRIDGE, '2026-11-20', {calls: 999_999, callers: 50_000, gasUsed: '999999999999', fees: MAX_U128}),
            contractDay(plainContract(1), '2026-11-20', {calls: 1, callers: 1, gasUsed: '21000', fees: PLANCK}),
        ],
        [...callerDays(HYPERLANE_BRIDGE, '2026-11-20', [1, 2]), ...callerDays(plainContract(1), '2026-11-20', [3])],
        {tab: 'calls'}
    ),
    play: all(cardsFit, tooltipsInView, async ({canvasElement}) => {
        const cards = [...canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')]
        const [, table] = cards.slice(-2)
        expectFits(...cards)
        expect(columnTexts(table, 'Percentage')).toEqual(['99.99%', '<0.01%'])
    }),
}
