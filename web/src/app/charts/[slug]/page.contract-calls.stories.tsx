import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, waitFor} from 'storybook/test'
import {chartBySlug, chartCsv, shiftDay} from '@/lib/charts'
import {GENESIS_HASH, HEAD} from '../../../../../mock/fixtures.js'
import {DAILY} from '../../../../../mock/fixtures/home.js'
import {cardsFit, categoriesIn, columnTexts, expectFits, expectLegibleAxes, expectPagersFit, lastTooltipLines, tooltipsInView} from '../../../../.storybook/fit'
import {pageMeta, pageStory} from '../../../../.storybook/page'
import ChartPage from './page'
import {chart, checked, dailyMock, expectKpisFit, FIRST, kpiRows, NONE, type Day, type Play} from './page.stories.helpers'

export default {title: 'Pages/Charts/Contract Calls', ...pageMeta(ChartPage)}

const HEAD_DAY = '2026-12-03'
const HEAD_AT = `${HEAD_DAY}T00:12:00.000Z`
const TEMPLATE = DAILY[0]

function makeDay(id: string, contractCalls: number): Day {
    return {
        ...TEMPLATE,
        id,
        date: `${id}T00:00:00.000Z`,
        tsFirst: `${id}T00:00:05.000Z`,
        tsLast: `${id}T23:59:55.000Z`,
        contractCalls,
    }
}

function buildDays(count: number, callsOf: (back: number) => number): Day[] {
    const out: Day[] = []
    for (let back = count - 1; back >= 0; back--) {
        out.push(makeDay(shiftDay(HEAD_DAY, -back), callsOf(back)))
    }
    return out
}

function callsStory(days: Day[], play?: Play, searchParams: Record<string, string> = {}): StoryObj {
    return {
        ...pageStory(
            {
                blocks: ({where}: {where?: {height_eq?: number}}) =>
                    where?.height_eq === 0 ? [{height: 0, hash: GENESIS_HASH}] : [{height: HEAD, timestamp: HEAD_AT, specVersion: 10300}],
                ...dailyMock(days),
            },
            {params: {slug: 'contract-calls'}, searchParams}
        ),
        play: async context => {
            await play?.(context)
            expectFits(context.canvasElement)
            await cardsFit(context)
        },
    }
}

export const Empty = checked(chart('contract-calls', NONE), ({canvas, canvasElement}) => {
    expect(canvasElement.querySelector('[data-slot=chart-kpis]')).toBeNull()
    expect(canvas.getByText('No data in this range.')).toBeVisible()
    expect(canvas.getByRole('cell', {name: 'No Data'})).toBeVisible()
    expect(canvas.queryByRole('link', {name: 'Download CSV File'})).toBeNull()
})

export const OneDay = checked(chart('contract-calls', FIRST), async ({canvasElement}) => {
    await waitFor(() => expectLegibleAxes(canvasElement))
})

export const ManyDays = checked(chart('contract-calls', DAILY), async context => {
    const {canvas, canvasElement} = context
    expect(kpiRows(canvasElement).map(r => r[0])).toEqual(['Yesterday', '30d', '90d', '365d'])
    expectKpisFit(canvasElement)
    expect(canvas.getByRole('link', {name: 'Download CSV File'}).getAttribute('href')).toBe('/api/charts/contract-calls/csv')
    expectPagersFit(canvasElement)
    await tooltipsInView(context)
})

const kpiAndZeroDays = buildDays(367, back => {
    if (back === 0) return 99_999
    if (back === 1) return 240
    if (back === 2) return 200
    if (back === 3) return 0
    return 100
})

export const KpisAndZeroDays = callsStory(kpiAndZeroDays, async context => {
    const {canvasElement} = context
    await waitFor(() => expectLegibleAxes(canvasElement))
    expectKpisFit(canvasElement)
    expect(kpiRows(canvasElement)).toEqual([
        ['Yesterday', '240', '+20.00%'],
        ['30d', '3,140', '+4.66%'],
        ['90d', '9,140', '+1.55%'],
        ['365d', '36,640', '—'],
    ])
    expect(lastTooltipLines(canvasElement)[0]).toContain('Contract Calls 99,999')
    await tooltipsInView(context)

    const table = canvasElement.querySelector('table')!
    expect(columnTexts(table, 'Contract Calls').slice(0, 5)).toEqual(['99,999', '240', '200', '0', '100'])
    expect(columnTexts(table, 'Change').slice(0, 4)).toEqual(['+41566.25%', '+20.00%', '—', '−100.00%'])

    const top5 = kpiAndZeroDays.slice(-5).reverse()
    expect(chartCsv(chartBySlug('contract-calls')!, top5, [], 18, 'NUMN')).toBe(
        [
            'Date (UTC),Contract Calls,Change',
            `${HEAD_DAY},99999,+41566.25%`,
            `${shiftDay(HEAD_DAY, -1)},240,+20.00%`,
            `${shiftDay(HEAD_DAY, -2)},200,`,
            `${shiftDay(HEAD_DAY, -3)},0,-100.00%`,
            `${shiftDay(HEAD_DAY, -4)},100,`,
            '',
        ].join('\r\n')
    )
})

const weekDays = [
    makeDay('2026-11-23', 40),
    makeDay('2026-11-25', 60),
    makeDay('2026-11-30', 125),
    makeDay('2026-12-02', 25),
]

export const WeeklySum = callsStory(
    weekDays,
    async context => {
        const {canvasElement} = context
        await waitFor(() => expectLegibleAxes(canvasElement))
        await tooltipsInView(context)
        expect(categoriesIn(canvasElement)[0]).toEqual(['2026-Week48', '2026-Week49'])
        const table = canvasElement.querySelector('table')!
        expect(columnTexts(table, 'Date (UTC)')).toEqual(['2026-11-30~2026-12-06', '2026-11-23~2026-11-29'])
        expect(columnTexts(table, 'Contract Calls')).toEqual(['150', '100'])
        expect(columnTexts(table, 'Change')).toEqual(['+50.00%', '—'])
        expect(chartCsv(chartBySlug('contract-calls')!, weekDays, [], 18, 'NUMN', 'week')).toBe(
            [
                'Date (UTC),Contract Calls,Change',
                '2026-11-30~2026-12-06,150,+50.00%',
                '2026-11-23~2026-11-29,100,',
                '',
            ].join('\r\n')
        )
    },
    {g: 'week'}
)
