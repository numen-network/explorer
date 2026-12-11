import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, waitFor} from 'storybook/test'
import {chartBySlug, chartCsv, shiftDay} from '@/lib/charts'
import {GENESIS_HASH, HEAD} from '../../../../../mock/fixtures.js'
import {DAILY} from '../../../../../mock/fixtures/home.js'
import {cardsFit, columnTexts, expectFits, expectLegibleAxes, lastTooltipLines, tooltipsInView} from '../../../../.storybook/fit'
import {pageMeta, pageStory} from '../../../../.storybook/page'
import ChartPage from './page'
import {chart, dailyMock, expectKpisFit, FIRST, kpiRows, NONE, type Day, type Play} from './page.stories.helpers'

export default {title: 'Pages/Charts/Transaction Fees', ...pageMeta(ChartPage)}

const HEAD_DAY = '2026-12-03'
const HEAD_AT = `${HEAD_DAY}T00:12:00.000Z`
const TEMPLATE = DAILY[0]

function makeDay(id: string, overrides: Partial<Day> = {}): Day {
    return {
        ...TEMPLATE,
        id,
        date: `${id}T00:00:00.000Z`,
        tsFirst: `${id}T00:00:05.000Z`,
        tsLast: `${id}T23:59:55.000Z`,
        ...overrides,
    }
}

function feesStory(days: Day[], play?: Play): StoryObj {
    return {
        ...pageStory(
            {
                blocks: ({where}: {where?: {height_eq?: number}}) =>
                    where?.height_eq === 0 ? [{height: 0, hash: GENESIS_HASH}] : [{height: HEAD, timestamp: HEAD_AT, specVersion: 10000}],
                ...dailyMock(days),
            },
            {params: {slug: 'fees'}}
        ),
        play: async context => {
            await play?.(context)
            expectFits(context.canvasElement)
            await cardsFit(context)
        },
    }
}

export const Empty = chart('fees', NONE)
export const OneDay = chart('fees', FIRST)
export const ManyDays = chart('fees', DAILY)

// the latest completed day's fees are exactly a tenth over the day before's,
// down to a digit past the millionth of a coin
const feesUpATenth: Day[] = [
    makeDay('2026-11-29', {fees: '2500000000000000000'}),
    makeDay('2026-11-30', {fees: '2800000000000000000'}),
    makeDay('2026-12-01', {fees: '3000001000000000000'}),
    makeDay('2026-12-02', {fees: '3300001100000000000'}),
    makeDay(HEAD_DAY, {fees: '9000000000000000000'}),
]

export const ChangeEdge = feesStory(feesUpATenth, async context => {
    const {canvasElement} = context
    await waitFor(() => expectLegibleAxes(canvasElement))
    expectKpisFit(canvasElement)
    expect(kpiRows(canvasElement)[0]).toEqual(['Yesterday', '≈3.3 NUMN', '+10.00%'])
    expect(lastTooltipLines(canvasElement)[0]).toEqual([`${HEAD_DAY} (UTC)`, 'Fees 9 NUMN'])
    await tooltipsInView(context)
    const table = canvasElement.querySelector('table')!
    expect(columnTexts(table, 'Transaction Fees (NUMN)').slice(0, 3)).toEqual(['9', '3.3000011', '3.000001'])
    expect(columnTexts(table, 'Change').slice(0, 3)).toEqual(['+172.72%', '+10.00%', '+7.14%'])
    expect(chartCsv(chartBySlug('fees')!, feesUpATenth.slice(-3).reverse(), [], 18, 'NUMN')).toBe(
        [
            'Date (UTC),Transaction Fees (NUMN),Change',
            `${HEAD_DAY},9,+172.72%`,
            '2026-12-02,3.3000011,+10.00%',
            '2026-12-01,3.000001,',
            '',
        ].join('\r\n')
    )
})

const allZeroFees = Array.from({length: 6}, (_, i) => makeDay(shiftDay(HEAD_DAY, -(5 - i)), {fees: '0'}))

export const AllZeroDays = feesStory(allZeroFees, async context => {
    const {canvasElement} = context
    await waitFor(() => expectLegibleAxes(canvasElement))
    expectKpisFit(canvasElement)
    expect(kpiRows(canvasElement)[0]).toEqual(['Yesterday', '0 NUMN', '—'])
    expect(lastTooltipLines(canvasElement)[0]).toEqual([`${HEAD_DAY} (UTC)`, 'Fees 0 NUMN'])
    await tooltipsInView(context)
})
