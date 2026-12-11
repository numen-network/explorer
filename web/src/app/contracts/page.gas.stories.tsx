import type {StoryObj} from '@storybook/nextjs-vite'
import {expect} from 'storybook/test'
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

export default {title: 'Pages/Contracts/Gas', ...pageMeta(ContractsPage), decorators: [wellKnown]}

export const Empty: StoryObj = {
    ...windowStory([], [], {tab: 'gas'}),
    play: async ({canvas}) => {
        await expect(canvas.getByText('No contract gas used in this window.')).toBeVisible()
        await expect(canvas.getByText('window boundaries are UTC days')).toBeVisible()
    },
}

export const AllTimeEmpty: StoryObj = {
    ...allTimeStory([], {searchParams: {tab: 'gas', w: 'all'}}),
    play: async ({canvas, canvasElement}) => {
        expectFits(...canvasElement.querySelectorAll('[data-slot=card]'))
        await expect(canvasElement.querySelector('nav[aria-label="Window"] [aria-current="page"]')?.textContent).toBe('All')
        await expect(canvas.getByText('No contract gas used yet.')).toBeVisible()
        expect(canvas.queryByText('Top Contracts by Gas Used')).toBeNull()
        expect(canvas.queryByText('window boundaries are UTC days')).toBeNull()
    },
}

export const One: StoryObj = {
    ...windowStory(
        [contractDay(WTMR.id, '2026-11-20', {calls: 12, callers: 3, gasUsed: '1250000', fees: numn(2.8)})],
        callerDays(WTMR.id, '2026-11-20', [1, 2, 3]),
        {tab: 'gas'}
    ),
    play: async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('Top Contracts by Gas Used')).toBeVisible()
        await expect(canvas.queryByText('All other contracts')).not.toBeInTheDocument()
        expect(columnTexts(canvasElement, 'Gas Used')).toEqual(['1,250,000'])
    },
}

// Orbit Token only received Revive.call (gasUsed = 0) and is excluded from the Gas tab
const GAS_DAYS = [
    contractDay(HYPERLANE_BRIDGE, '2026-11-20', {calls: 80, callers: 4, gasUsed: '6400000', fees: numn(12)}),
    contractDay(WTMR.id, '2026-11-20', {calls: 65, callers: 5, gasUsed: '4800000', fees: numn(9.5)}),
    contractDay(LP_TOKEN.id, '2026-11-20', {calls: 35, callers: 3, gasUsed: '3200000', fees: numn(5.1)}),
    contractDay(NATIVE_ERC20, '2026-11-20', {calls: 50, callers: 4, gasUsed: '1900000', fees: numn(4.2)}),
    contractDay(plainContract(0), '2026-11-20', {calls: 15, callers: 2, gasUsed: '1100000', fees: numn(2.1)}),
    contractDay(plainContract(1), '2026-11-20', {calls: 10, callers: 2, gasUsed: '800000', fees: numn(1.4)}),
    contractDay(ORBIT_TOKEN.id, '2026-11-20', {calls: 20, callers: 2, gasUsed: '0', fees: numn(0.4)}),
]

const GAS_CALLERS = [
    ...callerDays(HYPERLANE_BRIDGE, '2026-11-20', [1, 2, 3, 4]),
    ...callerDays(WTMR.id, '2026-11-20', [1, 3, 5, 6, 7]),
    ...callerDays(LP_TOKEN.id, '2026-11-20', [2, 5, 8]),
    ...callerDays(NATIVE_ERC20, '2026-11-20', [1, 4, 9, 10]),
    ...callerDays(plainContract(0), '2026-11-20', [11, 12]),
    ...callerDays(plainContract(1), '2026-11-20', [13, 14]),
    ...callerDays(ORBIT_TOKEN.id, '2026-11-20', [15, 16]),
]

export const Many: StoryObj = {
    ...windowStory(GAS_DAYS, GAS_CALLERS, {tab: 'gas'}),
    play: all(cardsFit, tooltipsInView, async ({canvas, canvasElement}) => {
        const cards = [...canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')]
        const [, table] = cards.slice(-2)
        expectFits(...cards)
        await expect(canvas.getByText('Top Contracts by Gas Used')).toBeVisible()
        await expect(canvas.getByText('All other contracts')).toBeVisible()
        expect(columnTexts(table, 'Gas Used')).toEqual(['6,400,000', '4,800,000', '3,200,000', '1,900,000', '1,100,000', '800,000'])
        expectPagersFit(canvasElement)
    }),
}

const ALL_GAS = [
    contractAllRow(HYPERLANE_BRIDGE, {calls: 2_400, callers: 120, gasUsed: '140000000', fees: numn(48)}),
    contractAllRow(WTMR.id, {calls: 1_500, callers: 95, gasUsed: '92000000', fees: numn(31)}),
    contractAllRow(NATIVE_ERC20, {calls: 920, callers: 68, gasUsed: '41000000', fees: numn(18)}),
    contractAllRow(LP_TOKEN.id, {calls: 610, callers: 44, gasUsed: '38000000', fees: numn(12)}),
    contractAllRow(plainContract(0), {calls: 220, callers: 19, gasUsed: '15000000', fees: numn(5.5)}),
    contractAllRow(plainContract(1), {calls: 120, callers: 10, gasUsed: '6000000', fees: numn(2.1)}),
]

export const AllTime: StoryObj = {
    ...allTimeStory(ALL_GAS, {total: 24, searchParams: {tab: 'gas', w: 'all'}}),
    play: async ({canvas, canvasElement}) => {
        await expect(canvasElement.querySelector('nav[aria-label="Window"] [aria-current="page"]')?.textContent).toBe('All')
        await expect(canvas.queryByText('window boundaries are UTC days')).not.toBeInTheDocument()
        await expect(canvas.getByText('All other contracts')).toBeVisible()
        expectPagersFit(canvasElement)
    },
}

const PAGED_GAS = [
    ...ALL_GAS,
    ...Array.from({length: 18}, (_, i) =>
        contractAllRow(plainContract(10 + i), {calls: 90 - i * 4, callers: 8, gasUsed: String((20 - i) * 200_000), fees: numn(1)})
    ),
]

export const LastPage: StoryObj = {
    ...allTimeStory(PAGED_GAS, {
        total: PAGED_GAS.length,
        cumContractCallGas: '412500000',
        searchParams: {tab: 'gas', w: 'all', page: lastPage(PAGED_GAS.length)},
    }),
    play: async ({canvas, canvasElement}) => {
        const cards = [...canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')]
        const table = cards.at(-1)!
        expectFits(...cards)
        expectPagersFit(canvasElement)
        expect(columnTexts(table, '#')).toEqual(['21', '22', '23', '24'])
        expect(columnTexts(table, 'Gas Used')).toEqual(['1,200,000', '1,000,000', '800,000', '600,000'])
        await expect(canvas.getByRole('link', {name: /page 2$/})).toHaveAttribute('aria-current', 'page')
    },
}

export const ExtremeNumbers: StoryObj = {
    ...windowStory(
        [
            contractDay(HYPERLANE_BRIDGE, '2026-11-20', {calls: 100, callers: 10, gasUsed: '999999999999', fees: numn(50)}),
            contractDay(plainContract(1), '2026-11-20', {calls: 1, callers: 1, gasUsed: '21000', fees: numn(0.01)}),
        ],
        [...callerDays(HYPERLANE_BRIDGE, '2026-11-20', [1, 2]), ...callerDays(plainContract(1), '2026-11-20', [3])],
        {tab: 'gas'}
    ),
    play: all(cardsFit, tooltipsInView, async ({canvasElement}) => {
        const cards = [...canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')]
        const [, table] = cards.slice(-2)
        expectFits(...cards)
        expect(columnTexts(table, 'Gas Used')).toEqual(['999,999,999,999', '21,000'])
        expect(columnTexts(table, 'Percentage')).toEqual(['99.99%', '<0.01%'])
    }),
}
