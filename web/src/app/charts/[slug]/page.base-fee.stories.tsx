import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, waitFor} from 'storybook/test'
import {chartBySlug, chartCsv, shiftDay} from '@/lib/charts'
import {GENESIS_HASH, HEAD} from '../../../../../mock/fixtures.js'
import {DAILY} from '../../../../../mock/fixtures/home.js'
import {cardsFit, categoriesIn, columnTexts, expectFits, expectLegibleAxes, expectPagersFit, lastTooltipLines, tooltipsInView} from '../../../../.storybook/fit'
import {pageMeta, pageStory} from '../../../../.storybook/page'
import ChartPage from './page'
import {chart, checked, dailyMock, expectKpisFit, FIRST, kpiRows, NONE, type Day, type Play} from './page.stories.helpers'

export default {title: 'Pages/Charts/EVM Base Fee', ...pageMeta(ChartPage)}

const HEAD_DAY = '2026-12-03'
const HEAD_AT = `${HEAD_DAY}T00:12:00.000Z`
const TEMPLATE = DAILY[0]

function makeDay(id: string, baseFeeClose: string): Day {
    return {
        ...TEMPLATE,
        id,
        date: `${id}T00:00:00.000Z`,
        tsFirst: `${id}T00:00:05.000Z`,
        tsLast: `${id}T23:59:55.000Z`,
        baseFeeClose,
    }
}

function buildDays(count: number, feeOf: (back: number) => string): Day[] {
    const out: Day[] = []
    for (let back = count - 1; back >= 0; back--) {
        out.push(makeDay(shiftDay(HEAD_DAY, -back), feeOf(back)))
    }
    return out
}

function baseFeeStory(days: Day[], play?: Play, searchParams: Record<string, string> = {}): StoryObj {
    return {
        ...pageStory(
            {
                blocks: ({where}: {where?: {height_eq?: number}}) =>
                    where?.height_eq === 0 ? [{height: 0, hash: GENESIS_HASH}] : [{height: HEAD, timestamp: HEAD_AT, specVersion: 10300}],
                ...dailyMock(days),
            },
            {params: {slug: 'base-fee'}, searchParams}
        ),
        play: async context => {
            await play?.(context)
            expectFits(context.canvasElement)
            await cardsFit(context)
        },
    }
}

export const Empty = checked(chart('base-fee', NONE), ({canvas, canvasElement}) => {
    expect(canvasElement.querySelector('[data-slot=chart-kpis]')).toBeNull()
    expect(canvas.getByText('No data in this range.')).toBeVisible()
    expect(canvas.getByRole('cell', {name: 'No Data'})).toBeVisible()
    expect(canvas.queryByRole('link', {name: 'Download CSV File'})).toBeNull()
})

export const OneDay = chart('base-fee', FIRST)

export const ManyDays = checked(chart('base-fee', DAILY), async context => {
    const {canvas, canvasElement} = context
    expectKpisFit(canvasElement)
    expect(canvas.getByRole('link', {name: 'Download CSV File'}).getAttribute('href')).toBe('/api/charts/base-fee/csv')
    expectPagersFit(canvasElement)
    await tooltipsInView(context)
})

// mainnet sits flat at 360 gwei while idle, so the y-axis must drop scale mode to keep legible ticks
const flatFloorDays = buildDays(32, () => '360000000000')

export const FlatFloor = baseFeeStory(flatFloorDays, async context => {
    const {canvasElement} = context
    await waitFor(() => expectLegibleAxes(canvasElement))
    expect(kpiRows(canvasElement)).toEqual([
        ['Yesterday', '360 gwei', '0.00%'],
        ['30d', '0 gwei', '0.00%'],
        ['90d', '—', '—'],
        ['365d', '—', '—'],
    ])
    expect(lastTooltipLines(canvasElement)[0]).toContain('Base Fee 360 gwei')
    await tooltipsInView(context)
})

// covers Frontier-to-Revive levels, partial head day exclusion from KPIs, and full 9-decimal precision in table and CSV
const kpiAndPrecisionDays = buildDays(367, back => {
    if (back === 0) return '875506000000'
    if (back === 1) return '360000000000'
    if (back === 2) return '400000000000'
    if (back === 3) return '500000000001'
    if (back <= 30) return '400000000000'
    if (back <= 90) return '500000000000'
    if (back <= 365) return '1000000000000'
    return '720000000000'
})

export const KpisAndPrecision = baseFeeStory(kpiAndPrecisionDays, async context => {
    const {canvasElement} = context
    await waitFor(() => expectLegibleAxes(canvasElement))
    expectKpisFit(canvasElement)
    expect(kpiRows(canvasElement)).toEqual([
        ['Yesterday', '360 gwei', '−10.00%'],
        ['30d', '−140 gwei', '−28.00%'],
        ['90d', '−640 gwei', '−64.00%'],
        ['365d', '−360 gwei', '−50.00%'],
    ])
    expect(lastTooltipLines(canvasElement)[0]).toContain('Base Fee ≈875.5 gwei')
    await tooltipsInView(context)

    const table = canvasElement.querySelector('table')!
    expect(columnTexts(table, 'Base Fee (gwei)').slice(0, 4)).toEqual(['875.506', '360', '400', '500.000000001'])
    expect(columnTexts(table, 'Change').slice(0, 3)).toEqual(['+143.19%', '−10.00%', '−20.00%'])

    const top4 = kpiAndPrecisionDays.slice(-4).reverse()
    const csv = chartCsv(chartBySlug('base-fee')!, top4, [], 18, 'NUMN')
    expect(csv).toBe(
        [
            'Date (UTC),Base Fee (gwei),Change',
            `${HEAD_DAY},875.506,+143.19%`,
            `${shiftDay(HEAD_DAY, -1)},360,-10.00%`,
            `${shiftDay(HEAD_DAY, -2)},400,-20.00%`,
            `${shiftDay(HEAD_DAY, -3)},500.000000001,`,
        ].join('\r\n') + '\r\n'
    )
})

const weekDays = [
    makeDay('2026-11-23', '600000000000'),
    makeDay('2026-11-25', '500000000000'),
    makeDay('2026-11-30', '420000000000'),
    makeDay('2026-12-02', '360000000000'),
]

export const WeeklyClose = baseFeeStory(
    weekDays,
    async context => {
        const {canvasElement} = context
        await waitFor(() => expectLegibleAxes(canvasElement))
        await tooltipsInView(context)
        expect(categoriesIn(canvasElement)[0]).toEqual(['2026-Week48', '2026-Week49'])
        const table = canvasElement.querySelector('table')!
        expect(columnTexts(table, 'Date (UTC)')).toEqual(['2026-11-30~2026-12-06', '2026-11-23~2026-11-29'])
        expect(columnTexts(table, 'Base Fee (gwei)')).toEqual(['360', '500'])
        expect(columnTexts(table, 'Change')).toEqual(['−28.00%', '—'])

        const csv = chartCsv(chartBySlug('base-fee')!, weekDays, [], 18, 'NUMN', 'week')
        expect(csv).toBe(
            [
                'Date (UTC),Base Fee (gwei),Change',
                '2026-11-30~2026-12-06,360,-28.00%',
                '2026-11-23~2026-11-29,500,',
            ].join('\r\n') + '\r\n'
        )
    },
    {g: 'week'}
)
