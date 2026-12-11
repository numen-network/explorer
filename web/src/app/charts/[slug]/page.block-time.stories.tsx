import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, waitFor} from 'storybook/test'
import {chartBySlug, chartCsv, chartKpis, shiftDay} from '@/lib/charts'
import {GENESIS_HASH, HEAD} from '../../../../../mock/fixtures.js'
import {DAILY} from '../../../../../mock/fixtures/home.js'
import {axisTexts, cardsFit, columnTexts, expectFits, expectLegibleAxes, lastTooltipLines, tooltipsInView} from '../../../../.storybook/fit'
import {pageMeta, pageStory} from '../../../../.storybook/page'
import ChartPage from './page'
import {chart, dailyMock, expectKpisFit, FIRST, hoverCategory, kpiRows, NONE, seriesDataOf, type Day, type Play} from './page.stories.helpers'

export default {title: 'Pages/Charts/Average Block Time', ...pageMeta(ChartPage)}

const HEAD_DAY = '2026-12-03'
const HEAD_AT = `${HEAD_DAY}T00:12:00.000Z`
const TEMPLATE = DAILY[0]

function pacedDay(id: string, blocks: number, msPerBlock: number): Day {
    const start = Date.parse(`${id}T00:00:00.000Z`)
    return {
        ...TEMPLATE,
        id,
        date: `${id}T00:00:00.000Z`,
        blocks,
        tsFirst: new Date(start).toISOString(),
        tsLast: new Date(start + Math.round(Math.max(0, blocks - 1) * msPerBlock)).toISOString(),
    }
}

function blockTimeStory(days: Day[], play?: Play, searchParams: Record<string, string> = {}): StoryObj {
    return {
        ...pageStory(
            {
                blocks: ({where}: {where?: {height_eq?: number}}) =>
                    where?.height_eq === 0 ? [{height: 0, hash: GENESIS_HASH}] : [{height: HEAD, timestamp: HEAD_AT, specVersion: 10000}],
                ...dailyMock(days),
            },
            {params: {slug: 'block-time'}, searchParams}
        ),
        play: async context => {
            await play?.(context)
            expectFits(context.canvasElement)
            await cardsFit(context)
        },
    }
}

export const Empty = chart('block-time', NONE)
export const OneDay = chart('block-time', FIRST)
export const ManyDays = chart('block-time', DAILY)

// consecutive days exercise both +1.00% (10.00 -> 10.10) and truncation edge 9.9961s -> 9.99 / -0.03%
const precisionDays = [
    pacedDay(shiftDay(HEAD_DAY, -4), 1_001, 10_000),
    pacedDay(shiftDay(HEAD_DAY, -3), 1_001, 10_100),
    pacedDay(shiftDay(HEAD_DAY, -2), 1_001, 10_000),
    pacedDay(shiftDay(HEAD_DAY, -1), 1_001, 9_996.1),
    pacedDay(HEAD_DAY, 1_001, 10_100),
]

export const PrecisionAndChangeEdges = blockTimeStory(precisionDays, async context => {
    const {canvasElement} = context
    await waitFor(() => expectLegibleAxes(canvasElement))
    expectKpisFit(canvasElement)
    expect(kpiRows(canvasElement)).toEqual([
        ['Yesterday', '9.99s', '−0.03%'],
        ['30d avg', '10.02s', '—'],
        ['90d avg', '10.02s', '—'],
        ['365d avg', '10.02s', '—'],
    ])
    expect(lastTooltipLines(canvasElement)[0]).toEqual([`${HEAD_DAY} (UTC)`, 'Seconds 10.10'])
    await tooltipsInView(context)

    const table = canvasElement.querySelector('table')!
    expect(columnTexts(table, 'Average Block Time (s)')).toEqual(['10.10', '9.99', '10.00', '10.10', '10.00'])
    expect(columnTexts(table, 'Change')).toEqual(['+1.03%', '−0.03%', '−0.99%', '+1.00%', '—'])

    expect(chartCsv(chartBySlug('block-time')!, [...precisionDays].reverse(), [], 18, 'NUMN')).toBe(
        [
            'Date (UTC),Average Block Time (s),Change',
            `${HEAD_DAY},10.10,+1.03%`,
            `${shiftDay(HEAD_DAY, -1)},9.99,-0.03%`,
            `${shiftDay(HEAD_DAY, -2)},10.00,-0.99%`,
            `${shiftDay(HEAD_DAY, -3)},10.10,+1.00%`,
            `${shiftDay(HEAD_DAY, -4)},10.00,`,
            '',
        ].join('\r\n')
    )
})

// a 1-block yesterday produces no block-time interval (KPI '—') while multi-day averages still use earlier multi-block days
const singleBlockYesterdayDays = [
    pacedDay(shiftDay(HEAD_DAY, -3), 101, 9_500),
    pacedDay(shiftDay(HEAD_DAY, -2), 101, 10_500),
    pacedDay(shiftDay(HEAD_DAY, -1), 1, 0),
    pacedDay(HEAD_DAY, 101, 10_000),
]

export const SingleBlockYesterday = blockTimeStory(singleBlockYesterdayDays, async context => {
    const {canvasElement} = context
    await waitFor(() => expectLegibleAxes(canvasElement))
    expectKpisFit(canvasElement)
    await cardsFit(context)
    expect(kpiRows(canvasElement)).toEqual([
        ['Yesterday', '—', '—'],
        ['30d avg', '10.00s', '—'],
        ['90d avg', '10.00s', '—'],
        ['365d avg', '10.00s', '—'],
    ])
    expect(seriesDataOf(canvasElement)).toEqual([9.5, 10.5, null, 10])
    const yTicks = axisTexts(canvasElement)[0].find(labels => labels.length > 0 && labels.every(t => /^\d/.test(t) && !t.includes('-')))
    expect(yTicks).toBeDefined()
    expect(yTicks!.every(t => Number(t) >= 9)).toBe(true)
    expect(hoverCategory(canvasElement, 2)).toEqual([`${shiftDay(HEAD_DAY, -1)} (UTC)`, 'Seconds —'])
    await tooltipsInView(context)

    const table = canvasElement.querySelector('table')!
    expect(columnTexts(table, 'Average Block Time (s)')).toEqual(['10.00', '—', '10.50', '9.50'])
    expect(columnTexts(table, 'Change')).toEqual(['—', '—', '+10.52%', '—'])

    const onlySingleBlock = chartKpis(
        chartBySlug('block-time')!,
        [pacedDay(shiftDay(HEAD_DAY, -1), 1, 0), pacedDay(HEAD_DAY, 1, 0)],
        HEAD_DAY,
        shiftDay(HEAD_DAY, -1),
        18,
        'NUMN'
    )
    expect(onlySingleBlock.map(k => [k.label, k.value, k.change])).toEqual([
        ['Yesterday', {kind: 'none'}, '—'],
        ['30d avg', {kind: 'none'}, '—'],
        ['90d avg', {kind: 'none'}, '—'],
        ['365d avg', {kind: 'none'}, '—'],
    ])
})
