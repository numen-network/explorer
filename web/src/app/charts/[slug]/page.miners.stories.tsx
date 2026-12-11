import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, waitFor} from 'storybook/test'
import {chartBySlug, chartCsv, shiftDay} from '@/lib/charts'
import {GENESIS_HASH, HEAD} from '../../../../../mock/fixtures.js'
import {DAILY} from '../../../../../mock/fixtures/home.js'
import {cardsFit, columnTexts, expectFits, expectLegibleAxes, lastTooltipLines, tooltipsInView} from '../../../../.storybook/fit'
import {pageMeta, pageStory} from '../../../../.storybook/page'
import ChartPage from './page'
import {chart, dailyMock, expectKpisFit, FIRST, kpiRows, NONE, type Day, type Play} from './page.stories.helpers'

export default {title: 'Pages/Charts/Active Miners', ...pageMeta(ChartPage)}

const HEAD_DAY = '2026-12-03'
const HEAD_AT = `${HEAD_DAY}T00:12:00.000Z`
const TEMPLATE = DAILY[0]

function makeDay(id: string, minersActive: number): Day {
    return {
        ...TEMPLATE,
        id,
        date: `${id}T00:00:00.000Z`,
        tsFirst: `${id}T00:00:05.000Z`,
        tsLast: `${id}T23:59:55.000Z`,
        minersActive,
    }
}

function minersStory(days: Day[], play?: Play, searchParams: Record<string, string> = {}): StoryObj {
    return {
        ...pageStory(
            {
                blocks: ({where}: {where?: {height_eq?: number}}) =>
                    where?.height_eq === 0 ? [{height: 0, hash: GENESIS_HASH}] : [{height: HEAD, timestamp: HEAD_AT, specVersion: 10000}],
                ...dailyMock(days),
            },
            {params: {slug: 'miners'}, searchParams}
        ),
        play: async context => {
            await play?.(context)
            expectFits(context.canvasElement)
            await cardsFit(context)
        },
    }
}

export const Empty = chart('miners', NONE)
export const OneDay = chart('miners', FIRST)
export const ManyDays = chart('miners', DAILY)

// 100 completed days plus an excluded head day exercise every fmtAvg path:
// 30d avg = 30/30 -> '1' (.00 stripped), 90d avg = 90,045/90 -> '1,000.5' (.50 trimmed + grouped),
// 365d avg = 100,000/100 -> '1,000' (.00 stripped + grouped)
const avgFormatDays: Day[] = []
for (let back = 100; back >= 0; back--) {
    const miners =
        back === 0
            ? 2_500
            : back <= 30
              ? 1
              : back <= 89
                ? 1_500
                : back === 90
                  ? 1_515
                  : back <= 99
                    ? 1_000
                    : 955
    avgFormatDays.push(makeDay(shiftDay(HEAD_DAY, -back), miners))
}

export const DailyAverageFormatting = minersStory(avgFormatDays, async context => {
    const {canvasElement} = context
    await waitFor(() => expectLegibleAxes(canvasElement))
    expectKpisFit(canvasElement)
    expect(kpiRows(canvasElement)).toEqual([
        ['Yesterday', '1', '0.00%'],
        ['30d avg', '1', '−99.93%'],
        ['90d avg', '1,000.5', '—'],
        ['365d avg', '1,000', '—'],
    ])
    expect(lastTooltipLines(canvasElement)[0]).toEqual([`${HEAD_DAY} (UTC)`, 'Miners 2,500'])
    await tooltipsInView(context)

    const table = canvasElement.querySelector('table')!
    expect(columnTexts(table, 'Active Miners').slice(0, 3)).toEqual(['2,500', '1', '1'])
    expect(columnTexts(table, 'Change').slice(0, 3)).toEqual(['+249900.00%', '0.00%', '0.00%'])

    const top3 = avgFormatDays.slice(-3).reverse()
    expect(chartCsv(chartBySlug('miners')!, top3, [], 18, 'NUMN')).toBe(
        [
            'Date (UTC),Active Miners,Change',
            `${HEAD_DAY},2500,+249900.00%`,
            `${shiftDay(HEAD_DAY, -1)},1,0.00%`,
            `${shiftDay(HEAD_DAY, -2)},1,`,
            '',
        ].join('\r\n')
    )
})
