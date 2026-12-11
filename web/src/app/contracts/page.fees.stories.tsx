import type {StoryObj} from '@storybook/nextjs-vite'
import {expect} from 'storybook/test'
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

export default {title: 'Pages/Contracts/Fees', ...pageMeta(ContractsPage), decorators: [wellKnown]}

export const Empty: StoryObj = {
    ...windowStory([], [], {tab: 'fees'}),
    play: async ({canvas}) => {
        await expect(canvas.getByText('No contract fees in this window.')).toBeVisible()
        await expect(canvas.getByText('window boundaries are UTC days')).toBeVisible()
    },
}

export const AllTimeEmpty: StoryObj = {
    ...allTimeStory([], {searchParams: {tab: 'fees', w: 'all'}}),
    play: async ({canvas, canvasElement}) => {
        expectFits(...canvasElement.querySelectorAll('[data-slot=card]'))
        await expect(canvasElement.querySelector('nav[aria-label="Window"] [aria-current="page"]')?.textContent).toBe('All')
        await expect(canvas.getByText('No contract fees yet.')).toBeVisible()
        expect(canvas.queryByText('Top Contracts by NUMN Fees')).toBeNull()
        expect(canvas.queryByText('window boundaries are UTC days')).toBeNull()
    },
}

export const One: StoryObj = {
    ...windowStory(
        [contractDay(HYPERLANE_BRIDGE, '2026-11-20', {calls: 10, callers: 3, gasUsed: '600000', fees: numn(4.5)})],
        callerDays(HYPERLANE_BRIDGE, '2026-11-20', [1, 2, 3]),
        {tab: 'fees'}
    ),
    play: async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('Top Contracts by NUMN Fees')).toBeVisible()
        await expect(canvas.queryByText('All other contracts')).not.toBeInTheDocument()
        expect(columnTexts(canvasElement, 'Fees')).toEqual(['4.5 NUMN'])
    },
}

const FEE_DAYS = [
    contractDay(HYPERLANE_BRIDGE, '2026-11-20', {calls: 80, callers: 4, gasUsed: '4200000', fees: numn(12)}),
    contractDay(WTMR.id, '2026-11-20', {calls: 65, callers: 5, gasUsed: '3500000', fees: numn(9.5)}),
    contractDay(LP_TOKEN.id, '2026-11-20', {calls: 35, callers: 3, gasUsed: '2600000', fees: numn(5.1)}),
    contractDay(NATIVE_ERC20, '2026-11-20', {calls: 50, callers: 4, gasUsed: '1800000', fees: numn(4.2)}),
    contractDay(ORBIT_TOKEN.id, '2026-11-20', {calls: 20, callers: 2, gasUsed: '0', fees: numn(2.4)}),
    ...Array.from({length: 3}, (_, i) =>
        contractDay(plainContract(i), '2026-11-20', {calls: 6 - i, callers: 1, gasUsed: '200000', fees: numn(1.2 - i * 0.3)})
    ),
]

const FEE_CALLERS = [
    ...callerDays(HYPERLANE_BRIDGE, '2026-11-20', [1, 2, 3, 4]),
    ...callerDays(WTMR.id, '2026-11-20', [1, 3, 5, 6, 7]),
    ...callerDays(LP_TOKEN.id, '2026-11-20', [2, 5, 8]),
    ...callerDays(NATIVE_ERC20, '2026-11-20', [1, 4, 9, 10]),
    ...callerDays(ORBIT_TOKEN.id, '2026-11-20', [11, 12]),
    ...Array.from({length: 3}, (_, i) => callerDays(plainContract(i), '2026-11-20', [20 + i])).flat(),
]

export const Many: StoryObj = {
    ...windowStory(FEE_DAYS, FEE_CALLERS, {tab: 'fees'}),
    play: all(cardsFit, tooltipsInView, async ({canvas, canvasElement}) => {
        const cards = [...canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')]
        const [, table] = cards.slice(-2)
        expectFits(...cards)
        await expect(canvas.getByText('Top Contracts by NUMN Fees')).toBeVisible()
        await expect(canvas.getByText('All other contracts')).toBeVisible()
        expect(columnTexts(table, 'Fees')[0]).toBe('12 NUMN')
        expectPagersFit(canvasElement)
    }),
}

const ALL_FEES = [
    contractAllRow(HYPERLANE_BRIDGE, {calls: 2_400, callers: 120, gasUsed: '140000000', fees: numn(48)}),
    contractAllRow(WTMR.id, {calls: 1_500, callers: 95, gasUsed: '92000000', fees: numn(31)}),
    contractAllRow(NATIVE_ERC20, {calls: 920, callers: 68, gasUsed: '41000000', fees: numn(18)}),
    contractAllRow(LP_TOKEN.id, {calls: 610, callers: 44, gasUsed: '38000000', fees: numn(12)}),
    contractAllRow(ORBIT_TOKEN.id, {calls: 340, callers: 28, gasUsed: '0', fees: numn(4.5)}),
    contractAllRow(plainContract(1), {calls: 100, callers: 9, gasUsed: '3500000', fees: numn(2.1)}),
]

export const AllTime: StoryObj = {
    ...allTimeStory(ALL_FEES, {total: 24, searchParams: {tab: 'fees', w: 'all'}}),
    play: async ({canvas, canvasElement}) => {
        await expect(canvasElement.querySelector('nav[aria-label="Window"] [aria-current="page"]')?.textContent).toBe('All')
        await expect(canvas.queryByText('window boundaries are UTC days')).not.toBeInTheDocument()
        await expect(canvas.getByText('All other contracts')).toBeVisible()
        expectPagersFit(canvasElement)
    },
}

const PAGED_FEES = [
    ...ALL_FEES,
    ...Array.from({length: 18}, (_, i) =>
        contractAllRow(plainContract(10 + i), {calls: 90 - i * 4, callers: 8, gasUsed: '1000000', fees: numn((20 - i) / 10)})
    ),
]

export const LastPage: StoryObj = {
    ...allTimeStory(PAGED_FEES, {
        total: PAGED_FEES.length,
        cumContractCallFees: numn(150),
        searchParams: {tab: 'fees', w: 'all', page: lastPage(PAGED_FEES.length)},
    }),
    play: async ({canvas, canvasElement}) => {
        const cards = [...canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')]
        const table = cards.at(-1)!
        expectFits(...cards)
        expectPagersFit(canvasElement)
        expect(columnTexts(table, '#')).toEqual(['21', '22', '23', '24'])
        expect(columnTexts(table, 'Fees')).toEqual(['0.6 NUMN', '0.5 NUMN', '0.4 NUMN', '0.3 NUMN'])
        await expect(canvas.getByRole('link', {name: /page 2$/})).toHaveAttribute('aria-current', 'page')
    },
}

export const ExtremeNumbers: StoryObj = {
    ...windowStory(
        [
            contractDay(HYPERLANE_BRIDGE, '2026-11-20', {calls: 100, callers: 10, gasUsed: '5000000', fees: MAX_U128}),
            contractDay(plainContract(1), '2026-11-20', {calls: 1, callers: 1, gasUsed: '21000', fees: PLANCK}),
        ],
        [...callerDays(HYPERLANE_BRIDGE, '2026-11-20', [1, 2]), ...callerDays(plainContract(1), '2026-11-20', [3])],
        {tab: 'fees'}
    ),
    play: all(cardsFit, tooltipsInView, async ({canvasElement}) => {
        const cards = [...canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')]
        const [, table] = cards.slice(-2)
        expectFits(...cards)
        expect(columnTexts(table, 'Percentage')).toEqual(['99.99%', '<0.01%'])
    }),
}
