import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, waitFor} from 'storybook/test'
import {chartBySlug, chartCsv, shiftDay} from '@/lib/charts'
import {GENESIS_HASH, HEAD} from '../../../../../mock/fixtures.js'
import {DAILY} from '../../../../../mock/fixtures/home.js'
import {axisTexts, cardsFit, categoriesIn, columnTexts, expectFits, expectLegibleAxes, expectPagersFit, lastTooltipLines, tooltipsInView} from '../../../../.storybook/fit'
import {pageMeta, pageStory} from '../../../../.storybook/page'
import ChartPage from './page'
import {chart, checked, dailyMock, expectKpisFit, FIRST, kpiRows, NONE, type Day, type Play} from './page.stories.helpers'

export default {title: 'Pages/Charts/EVM Gas Used', ...pageMeta(ChartPage)}

const HEAD_DAY = '2026-12-03'
const HEAD_AT = `${HEAD_DAY}T00:12:00.000Z`
const TEMPLATE = DAILY[0]

function makeDay(id: string, evmGasUsed: string): Day {
    return {
        ...TEMPLATE,
        id,
        date: `${id}T00:00:00.000Z`,
        tsFirst: `${id}T00:00:05.000Z`,
        tsLast: `${id}T23:59:55.000Z`,
        evmGasUsed,
    }
}

function buildDays(count: number, gasOf: (back: number) => string): Day[] {
    const out: Day[] = []
    for (let back = count - 1; back >= 0; back--) {
        out.push(makeDay(shiftDay(HEAD_DAY, -back), gasOf(back)))
    }
    return out
}

function gasStory(days: Day[], play?: Play, searchParams: Record<string, string> = {}): StoryObj {
    return {
        ...pageStory(
            {
                blocks: ({where}: {where?: {height_eq?: number}}) =>
                    where?.height_eq === 0 ? [{height: 0, hash: GENESIS_HASH}] : [{height: HEAD, timestamp: HEAD_AT, specVersion: 10300}],
                ...dailyMock(days),
            },
            {params: {slug: 'gas-used'}, searchParams}
        ),
        play: async context => {
            await play?.(context)
            expectFits(context.canvasElement)
            await cardsFit(context)
        },
    }
}

export const Empty = checked(chart('gas-used', NONE), ({canvas, canvasElement}) => {
    expect(canvasElement.querySelector('[data-slot=chart-kpis]')).toBeNull()
    expect(canvas.getByText('No data in this range.')).toBeVisible()
    expect(canvas.getByRole('cell', {name: 'No Data'})).toBeVisible()
    expect(canvas.queryByRole('link', {name: 'Download CSV File'})).toBeNull()
})

export const OneDay = checked(chart('gas-used', FIRST), async ({canvasElement}) => {
    await waitFor(() => expectLegibleAxes(canvasElement))
})

export const ManyDays = checked(chart('gas-used', DAILY), async context => {
    const {canvas, canvasElement} = context
    expect(kpiRows(canvasElement).map(r => r[0])).toEqual(['Yesterday', '30d', '90d', '365d'])
    expectKpisFit(canvasElement)
    expect(canvas.getByRole('link', {name: 'Download CSV File'}).getAttribute('href')).toBe('/api/charts/gas-used/csv')
    expectPagersFit(canvasElement)
    await tooltipsInView(context)
})

// 366 completed days plus an excluded in-progress head day (back = 0), with a zero-gas day (back = 3)
// testing -100.00% drop, undefined recovery move, compact KPI formatting, full integer table/tooltip, and raw CSV
const kpiAndZeroDays = buildDays(367, back => {
    if (back === 0) return '999999999'
    if (back === 1) return '1842650'
    if (back === 2) return '1504780'
    if (back === 3) return '0'
    return '1000000'
})

export const KpisAndZeroDays = gasStory(kpiAndZeroDays, async context => {
    const {canvasElement} = context
    await waitFor(() => expectLegibleAxes(canvasElement))
    expectKpisFit(canvasElement)
    expect(kpiRows(canvasElement)).toEqual([
        ['Yesterday', '1.84M', '+22.45%'],
        ['30d', '30.3M', '+1.15%'],
        ['90d', '90.3M', '+0.38%'],
        ['365d', '365M', '—'],
    ])
    expect(lastTooltipLines(canvasElement)[0]).toContain('Gas Used 999,999,999')
    await tooltipsInView(context)

    const table = canvasElement.querySelector('table')!
    expect(columnTexts(table, 'Gas Used').slice(0, 5)).toEqual(['999,999,999', '1,842,650', '1,504,780', '0', '1,000,000'])
    expect(columnTexts(table, 'Change').slice(0, 4)).toEqual(['+54169.66%', '+22.45%', '—', '−100.00%'])

    const top5 = kpiAndZeroDays.slice(-5).reverse()
    expect(chartCsv(chartBySlug('gas-used')!, top5, [], 18, 'NUMN')).toBe(
        [
            'Date (UTC),Gas Used,Change',
            `${HEAD_DAY},999999999,+54169.66%`,
            `${shiftDay(HEAD_DAY, -1)},1842650,+22.45%`,
            `${shiftDay(HEAD_DAY, -2)},1504780,`,
            `${shiftDay(HEAD_DAY, -3)},0,-100.00%`,
            `${shiftDay(HEAD_DAY, -4)},1000000,`,
            '',
        ].join('\r\n')
    )
})

// early chain or quiet periods can have zero EVM gas every day; compact axis must keep integer ticks
const allZeroDays = buildDays(10, () => '0')

export const AllZeroDays = gasStory(allZeroDays, async context => {
    const {canvasElement} = context
    await waitFor(() => expectLegibleAxes(canvasElement))
    await tooltipsInView(context)
    expect(kpiRows(canvasElement)).toEqual([
        ['Yesterday', '0', '—'],
        ['30d', '0', '—'],
        ['90d', '0', '—'],
        ['365d', '0', '—'],
    ])
    const table = canvasElement.querySelector('table')!
    expect(columnTexts(table, 'Gas Used').slice(0, 3)).toEqual(['0', '0', '0'])
    expect(columnTexts(table, 'Change').slice(0, 3)).toEqual(['—', '—', '—'])
})

const weekDays = [
    makeDay('2026-11-23', '400000'),
    makeDay('2026-11-25', '600000'),
    makeDay('2026-11-30', '1250000'),
    makeDay('2026-12-02', '250000'),
]

export const WeeklySum = gasStory(
    weekDays,
    async context => {
        const {canvasElement} = context
        await waitFor(() => expectLegibleAxes(canvasElement))
        await tooltipsInView(context)
        expect(categoriesIn(canvasElement)[0]).toEqual(['2026-Week48', '2026-Week49'])
        const table = canvasElement.querySelector('table')!
        expect(columnTexts(table, 'Date (UTC)')).toEqual(['2026-11-30~2026-12-06', '2026-11-23~2026-11-29'])
        expect(columnTexts(table, 'Gas Used')).toEqual(['1,500,000', '1,000,000'])
        expect(columnTexts(table, 'Change')).toEqual(['+50.00%', '—'])
        expect(chartCsv(chartBySlug('gas-used')!, weekDays, [], 18, 'NUMN', 'week')).toBe(
            [
                'Date (UTC),Gas Used,Change',
                '2026-11-30~2026-12-06,1500000,+50.00%',
                '2026-11-23~2026-11-29,1000000,',
                '',
            ].join('\r\n')
        )
    },
    {g: 'week'}
)

// values past 1e28 switch fmtTick to compact scientific notation and wrap long tooltips inside 320px
const extremeBigIntDays = [
    makeDay(shiftDay(HEAD_DAY, -3), '200000000000000000000000000000'),
    makeDay(shiftDay(HEAD_DAY, -2), '500000000000000000000000000000'),
    makeDay(shiftDay(HEAD_DAY, -1), '800000000000000000000000000000'),
    makeDay(HEAD_DAY, '115792089237316195423570985008687907853269984665640564039457'),
]

export const ExtremeBigIntValues = gasStory(extremeBigIntDays, async context => {
    const {canvasElement} = context
    await waitFor(() => expectLegibleAxes(canvasElement))
    expectKpisFit(canvasElement)
    await cardsFit(context)
    const yTicks = axisTexts(canvasElement)[0].find(labels => labels.length > 0 && labels.some(t => t.includes('e')))
    expect(yTicks).toBeDefined()
    expect(yTicks!.every(t => t.length <= 10)).toBe(true)
    await tooltipsInView(context)
})
