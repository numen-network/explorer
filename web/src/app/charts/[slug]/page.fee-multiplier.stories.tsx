import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, waitFor} from 'storybook/test'
import {chartBySlug, chartCsv, shiftDay} from '@/lib/charts'
import {GENESIS_HASH, HEAD} from '../../../../../mock/fixtures.js'
import {DAILY} from '../../../../../mock/fixtures/home.js'
import {cardsFit, categoriesIn, columnTexts, expectFits, expectLegibleAxes, expectPagersFit, lastTooltipLines, tooltipsInView} from '../../../../.storybook/fit'
import {pageMeta, pageStory} from '../../../../.storybook/page'
import ChartPage from './page'
import {chart, checked, dailyMock, expectKpisFit, FIRST, kpiRows, NONE, type Day, type Play} from './page.stories.helpers'

export default {title: 'Pages/Charts/Fee Multiplier', ...pageMeta(ChartPage)}

const HEAD_DAY = '2026-12-03'
const HEAD_AT = `${HEAD_DAY}T00:12:00.000Z`
const TEMPLATE = DAILY[0]

function makeDay(id: string, feeMultiplierClose: string): Day {
    return {
        ...TEMPLATE,
        id,
        date: `${id}T00:00:00.000Z`,
        tsFirst: `${id}T00:00:05.000Z`,
        tsLast: `${id}T23:59:55.000Z`,
        feeMultiplierClose,
    }
}

function buildDays(count: number, multOf: (back: number) => string): Day[] {
    const out: Day[] = []
    for (let back = count - 1; back >= 0; back--) {
        out.push(makeDay(shiftDay(HEAD_DAY, -back), multOf(back)))
    }
    return out
}

function feeMultStory(days: Day[], play?: Play, searchParams: Record<string, string> = {}): StoryObj {
    return {
        ...pageStory(
            {
                blocks: ({where}: {where?: {height_eq?: number}}) =>
                    where?.height_eq === 0 ? [{height: 0, hash: GENESIS_HASH}] : [{height: HEAD, timestamp: HEAD_AT, specVersion: 10300}],
                ...dailyMock(days),
            },
            {params: {slug: 'fee-multiplier'}, searchParams}
        ),
        play: async context => {
            await play?.(context)
            expectFits(context.canvasElement)
            await cardsFit(context)
        },
    }
}

export const Empty = checked(chart('fee-multiplier', NONE), ({canvas, canvasElement}) => {
    expect(canvasElement.querySelector('[data-slot=chart-kpis]')).toBeNull()
    expect(canvas.getByText('No data in this range.')).toBeVisible()
    expect(canvas.getByRole('cell', {name: 'No Data'})).toBeVisible()
    expect(canvas.queryByRole('link', {name: 'Download CSV File'})).toBeNull()
})

export const OneDay = chart('fee-multiplier', FIRST)

export const ManyDays = checked(chart('fee-multiplier', DAILY), async context => {
    const {canvas, canvasElement} = context
    expectKpisFit(canvasElement)
    expect(canvas.getByRole('link', {name: 'Download CSV File'}).getAttribute('href')).toBe('/api/charts/fee-multiplier/csv')
    expectPagersFit(canvasElement)
    await tooltipsInView(context)
})

// mainnet sits flat at 1,000 while idle, so the y-axis must drop scale mode to keep legible ticks
const flatFloorDays = buildDays(32, () => '1000000000000000000000')

export const FlatFloor = feeMultStory(flatFloorDays, async context => {
    const {canvasElement} = context
    await waitFor(() => expectLegibleAxes(canvasElement))
    expect(kpiRows(canvasElement)).toEqual([
        ['Yesterday', '1,000', '0.00%'],
        ['30d', '0', '0.00%'],
        ['90d', '—', '—'],
        ['365d', '—', '—'],
    ])
    expect(lastTooltipLines(canvasElement)[0]).toContain('Fee Multiplier 1,000')
    await tooltipsInView(context)
})

// covers the v10200 anchor scale shift (0.1 to 1,000), dimensionless column header, and full 18-decimal precision
const scaleShiftDays = buildDays(367, back => {
    if (back === 0) return '1250567800000000000000'
    if (back === 1) return '1000000000000000000000'
    if (back === 2) return '800000000000000000000'
    if (back === 3) return '999968755192927531'
    if (back <= 90) return '100000000000000000'
    if (back <= 365) return '1000000000000000000'
    return '500000000000000000000'
})

export const KpisAndScaleShift = feeMultStory(scaleShiftDays, async context => {
    const {canvasElement} = context
    await waitFor(() => expectLegibleAxes(canvasElement))
    expectKpisFit(canvasElement)
    expect(kpiRows(canvasElement)).toEqual([
        ['Yesterday', '1,000', '+25.00%'],
        ['30d', '+999.9', '+999900.00%'],
        ['90d', '+999', '+99900.00%'],
        ['365d', '+500', '+100.00%'],
    ])
    expect(lastTooltipLines(canvasElement)[0]).toContain('Fee Multiplier ≈1,250.56')
    await tooltipsInView(context)

    const table = canvasElement.querySelector('table')!
    expect(columnTexts(table, 'Fee Multiplier').slice(0, 4)).toEqual(['1,250.5678', '1,000', '800', '0.999968755192927531'])
    expect(columnTexts(table, 'Change').slice(0, 2)).toEqual(['+25.05%', '+25.00%'])

    const top4 = scaleShiftDays.slice(-4).reverse()
    const csv = chartCsv(chartBySlug('fee-multiplier')!, top4, [], 18, 'NUMN')
    expect(csv).toBe(
        [
            'Date (UTC),Fee Multiplier,Change',
            `${HEAD_DAY},1250.5678,+25.05%`,
            `${shiftDay(HEAD_DAY, -1)},1000,+25.00%`,
            `${shiftDay(HEAD_DAY, -2)},800,+79902.49%`,
            `${shiftDay(HEAD_DAY, -3)},0.999968755192927531,`,
        ].join('\r\n') + '\r\n'
    )
})

const weekDays = [
    makeDay('2026-11-23', '100000000000000000'),
    makeDay('2026-11-25', '250000000000000000'),
    makeDay('2026-11-30', '800000000000000000000'),
    makeDay('2026-12-02', '1000000000000000000000'),
]

export const WeeklyClose = feeMultStory(
    weekDays,
    async context => {
        const {canvasElement} = context
        await waitFor(() => expectLegibleAxes(canvasElement))
        await tooltipsInView(context)
        expect(categoriesIn(canvasElement)[0]).toEqual(['2026-Week48', '2026-Week49'])
        const table = canvasElement.querySelector('table')!
        expect(columnTexts(table, 'Date (UTC)')).toEqual(['2026-11-30~2026-12-06', '2026-11-23~2026-11-29'])
        expect(columnTexts(table, 'Fee Multiplier')).toEqual(['1,000', '0.25'])
        expect(columnTexts(table, 'Change')).toEqual(['+399900.00%', '—'])

        const csv = chartCsv(chartBySlug('fee-multiplier')!, weekDays, [], 18, 'NUMN', 'week')
        expect(csv).toBe(
            [
                'Date (UTC),Fee Multiplier,Change',
                '2026-11-30~2026-12-06,1000,+399900.00%',
                '2026-11-23~2026-11-29,0.25,',
            ].join('\r\n') + '\r\n'
        )
    },
    {g: 'week'}
)
