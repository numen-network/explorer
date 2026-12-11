import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, waitFor} from 'storybook/test'
import {shiftDay} from '@/lib/charts'
import {GENESIS_HASH, HEAD} from '../../../../../mock/fixtures.js'
import {DAILY} from '../../../../../mock/fixtures/home.js'
import {cardsFit, columnTexts, expectFits, expectLegibleAxes, lastTooltipLines, tooltipsInView} from '../../../../.storybook/fit'
import {pageMeta, pageStory} from '../../../../.storybook/page'
import ChartPage from './page'
import {chart, dailyMock, expectKpisFit, FIRST, kpiRows, NONE, type Day, type Play} from './page.stories.helpers'

export default {title: 'Pages/Charts/EVM Transactions', ...pageMeta(ChartPage)}

const HEAD_DAY = '2026-12-03'
const HEAD_AT = `${HEAD_DAY}T00:12:00.000Z`
const TEMPLATE = DAILY[0]

function makeDay(id: string, evmTxs: number): Day {
    return {
        ...TEMPLATE,
        id,
        date: `${id}T00:00:00.000Z`,
        tsFirst: `${id}T00:00:05.000Z`,
        tsLast: `${id}T23:59:55.000Z`,
        evmTxs,
    }
}

function evmTxStory(days: Day[], play?: Play, searchParams: Record<string, string> = {}): StoryObj {
    return {
        ...pageStory(
            {
                blocks: ({where}: {where?: {height_eq?: number}}) =>
                    where?.height_eq === 0 ? [{height: 0, hash: GENESIS_HASH}] : [{height: HEAD, timestamp: HEAD_AT, specVersion: 10000}],
                ...dailyMock(days),
            },
            {params: {slug: 'evm-transactions'}, searchParams}
        ),
        play: async context => {
            await play?.(context)
            expectFits(context.canvasElement)
            await cardsFit(context)
        },
    }
}

export const Empty = chart('evm-transactions', NONE)
export const OneDay = chart('evm-transactions', FIRST)
export const ManyDays = chart('evm-transactions', DAILY)

// a day with no EVM transaction leaves the next day's KPI and table change undefined
const afterQuietDays = [
    makeDay(shiftDay(HEAD_DAY, -3), 20),
    makeDay(shiftDay(HEAD_DAY, -2), 0),
    makeDay(shiftDay(HEAD_DAY, -1), 42),
    makeDay(HEAD_DAY, 84),
]

export const AfterQuietDay = evmTxStory(afterQuietDays, async context => {
    const {canvasElement} = context
    await waitFor(() => expectLegibleAxes(canvasElement))
    expectKpisFit(canvasElement)
    expect(kpiRows(canvasElement)).toEqual([
        ['Yesterday', '42', '—'],
        ['30d', '62', '—'],
        ['90d', '62', '—'],
        ['365d', '62', '—'],
    ])
    expect(lastTooltipLines(canvasElement)[0]).toEqual([`${HEAD_DAY} (UTC)`, 'Transactions 84'])
    await tooltipsInView(context)

    const table = canvasElement.querySelector('table')!
    expect(columnTexts(table, 'EVM Transactions')).toEqual(['84', '42', '0', '20'])
    expect(columnTexts(table, 'Change')).toEqual(['+100.00%', '—', '−100.00%', '—'])
})

const allZeroDays = Array.from({length: 10}, (_, i) => makeDay(shiftDay(HEAD_DAY, -(9 - i)), 0))

export const AllZero = evmTxStory(allZeroDays, async context => {
    const {canvasElement} = context
    await waitFor(() => expectLegibleAxes(canvasElement))
    expectKpisFit(canvasElement)
    await tooltipsInView(context)
    expect(kpiRows(canvasElement)).toEqual([
        ['Yesterday', '0', '—'],
        ['30d', '0', '—'],
        ['90d', '0', '—'],
        ['365d', '0', '—'],
    ])
    const table = canvasElement.querySelector('table')!
    expect(columnTexts(table, 'EVM Transactions').slice(0, 3)).toEqual(['0', '0', '0'])
    expect(columnTexts(table, 'Change').slice(0, 3)).toEqual(['—', '—', '—'])
})
