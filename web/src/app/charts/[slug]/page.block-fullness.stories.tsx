import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, waitFor, within} from 'storybook/test'
import {chartBySlug, chartCsv, chartView, shiftDay} from '@/lib/charts'
import {GENESIS_HASH, HEAD} from '../../../../../mock/fixtures.js'
import {DAILY} from '../../../../../mock/fixtures/home.js'
import {cardsFit, categoriesIn, columnTexts, expectFits, expectLegibleAxes, expectPagersFit, lastTooltipLines, tooltipsInView} from '../../../../.storybook/fit'
import {pageMeta, pageStory} from '../../../../.storybook/page'
import ChartPage from './page'
import {chart, checked, dailyMock, expectKpisFit, expectLegendToggle, FIRST, kpiRows, NONE, type Day, type Play} from './page.stories.helpers'

export default {title: 'Pages/Charts/Block Fullness', ...pageMeta(ChartPage)}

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

function weightDay(normal: number | bigint, operational: number | bigint, mandatory: number | bigint, max: number | bigint): Partial<Day> {
    return {
        weightNormalRefTime: String(normal),
        weightOperationalRefTime: String(operational),
        weightMandatoryRefTime: String(mandatory),
        weightMaxRefTime: String(max),
    }
}

function sizeDay(size: number | bigint, max: number | bigint): Partial<Day> {
    return {
        blockSize: String(size),
        blockSizeMax: String(max),
    }
}

function buildDays(count: number, make: (back: number, id: string) => Partial<Day>): Day[] {
    const out: Day[] = []
    for (let back = count - 1; back >= 0; back--) {
        const id = shiftDay(HEAD_DAY, -back)
        out.push(makeDay(id, make(back, id)))
    }
    return out
}

function fullnessStory(days: Day[], play?: Play, searchParams: Record<string, string> = {}): StoryObj {
    return {
        ...pageStory(
            {
                blocks: ({where}: {where?: {height_eq?: number}}) =>
                    where?.height_eq === 0 ? [{height: 0, hash: GENESIS_HASH}] : [{height: HEAD, timestamp: HEAD_AT, specVersion: 10300}],
                ...dailyMock(days),
            },
            {params: {slug: 'block-fullness'}, searchParams}
        ),
        play: async context => {
            await play?.(context)
            expectFits(context.canvasElement)
            await cardsFit(context)
        },
    }
}

function dimensionLinks(root: HTMLElement) {
    return within(within(root).getByRole('navigation', {name: 'Dimension'}))
        .getAllByRole('link')
        .map(a => [a.textContent!, a.getAttribute('href'), a.getAttribute('aria-current')])
}

export const Empty = checked(chart('block-fullness', NONE), ({canvas, canvasElement}) => {
    expect(dimensionLinks(canvasElement)).toEqual([
        ['Weight', '/charts/block-fullness', 'page'],
        ['Block Size', '/charts/block-fullness?by=size', null],
    ])
    expect(canvasElement.querySelector('[data-slot=chart-kpis]')).toBeNull()
    expect(canvas.getByText('No data in this range.')).toBeVisible()
    expect(canvas.getByRole('cell', {name: 'No Data'})).toBeVisible()
    expect(canvas.queryByRole('link', {name: 'Download CSV File'})).toBeNull()
})

export const OneDay = checked(chart('block-fullness', FIRST), async ({canvasElement}) => {
    await waitFor(() => expectLegibleAxes(canvasElement))
})

export const ManyDays = checked(chart('block-fullness', DAILY), async context => {
    const {canvas, canvasElement} = context
    expect(dimensionLinks(canvasElement)).toEqual([
        ['Weight', '/charts/block-fullness', 'page'],
        ['Block Size', '/charts/block-fullness?by=size', null],
    ])
    expect(kpiRows(canvasElement).map(r => r[0])).toEqual(['Yesterday', '30d avg', '90d avg', '365d avg'])
    expectKpisFit(canvasElement)
    expect(canvas.getByRole('link', {name: 'Download CSV File'}).getAttribute('href')).toBe('/api/charts/block-fullness/csv')
    expectPagersFit(canvasElement)
    await tooltipsInView(context)
})

// 366 completed days plus an excluded in-progress head day (back = 0).
// back 30 carries 3x weight capacity at 10% fullness so capacity weighting (4.45%) diverges from an unweighted daily average (4.08%).
const weighted366 = buildDays(367, back => {
    if (back === 0) return weightDay(9_900, 0, 0, 10_000)
    if (back === 1) return weightDay(210, 12, 24, 10_000)
    if (back === 2) return weightDay(172, 12, 24, 10_000)
    if (back <= 29) return weightDay(364, 12, 24, 10_000)
    if (back === 30) return weightDay(2_900, 28, 72, 30_000)
    if (back <= 90) return weightDay(164, 12, 24, 10_000)
    if (back <= 180) return weightDay(264, 12, 24, 10_000)
    return weightDay(76, 0, 24, 10_000)
})

export const KpisAndCapacityWeighting = fullnessStory(weighted366, async context => {
    const {canvasElement} = context
    await waitFor(() => expectLegibleAxes(canvasElement))
    expect(kpiRows(canvasElement)).toEqual([
        ['Yesterday', '2.46%', '+0.38 pp'],
        ['30d avg', '4.45%', '+2.45 pp'],
        ['90d avg', '2.85%', '−0.14 pp'],
        ['365d avg', '1.95%', '—'],
    ])
    expectKpisFit(canvasElement)
    await tooltipsInView(context)
})

// covers zero usage, sub-0.01% sliver (<0.01%), sub-0.01 pp rise (<+0.01 pp) and drop (<−0.01 pp), and unclamped >100% mandatory migration spike
const precisionDays: Day[] = [
    makeDay('2026-11-29', weightDay(0, 0, 0, 1_000_000)),
    makeDay('2026-11-30', weightDay(1, 0, 2_400, 1_000_000)),
    makeDay('2026-12-01', weightDay(2, 0, 2_400, 1_000_000)),
    makeDay('2026-12-02', weightDay(1, 0, 2_400, 1_000_000)),
    makeDay('2026-12-03', weightDay(50_000, 10_000, 1_100_000, 1_000_000)),
]

export const PrecisionAndOverflow = fullnessStory(precisionDays, async context => {
    const {canvasElement} = context
    await waitFor(() => expectLegibleAxes(canvasElement))
    await expectLegendToggle(canvasElement, 'Normal')
    await tooltipsInView(context)
    const table = canvasElement.querySelector('table')!
    expect(columnTexts(table, 'Block Fullness (%)')).toEqual(['116.00%', '0.24%', '0.24%', '0.24%', '0.00%'])
    expect(columnTexts(table, 'Normal (%)')).toEqual(['5.00%', '<0.01%', '<0.01%', '<0.01%', '0.00%'])
    expect(columnTexts(table, 'Operational (%)')).toEqual(['1.00%', '0.00%', '0.00%', '0.00%', '0.00%'])
    expect(columnTexts(table, 'Mandatory (%)')).toEqual(['110.00%', '0.24%', '0.24%', '0.24%', '0.00%'])
    expect(columnTexts(table, 'Change')).toEqual(['+115.75 pp', '<−0.01 pp', '<+0.01 pp', '+0.24 pp', '—'])

    expect(lastTooltipLines(canvasElement)[0][0]).toBe(
        '2026-12-03 (UTC)Block Fullness116.00%Normal5.00%Operational1.00%Mandatory110.00%'
    )

    const def = chartView(chartBySlug('block-fullness')!, 'weight').def
    expect(chartCsv(def, [...precisionDays].reverse(), [], 18, 'NUMN')).toBe(
        [
            'Date (UTC),Block Fullness (%),Normal (%),Operational (%),Mandatory (%),Change',
            '2026-12-03,116.00%,5.00%,1.00%,110.00%,+115.75 pp',
            '2026-12-02,0.24%,<0.01%,0.00%,0.24%,<-0.01 pp',
            '2026-12-01,0.24%,<0.01%,0.00%,0.24%,<+0.01 pp',
            '2026-11-30,0.24%,<0.01%,0.00%,0.24%,+0.24 pp',
            '2026-11-29,0.00%,0.00%,0.00%,0.00%,',
            '',
        ].join('\r\n')
    )
})

// Block Size view under weekly granularity: Week48 has 100/10k + 3000/30k = 3100/40k = 7.75% (not unweighted 5.50%),
// Week49 has 1/1M + 19999/1M = 20000/2M = 1.00% (-6.75 pp), with no dispatch-class breakdown columns
const sizeWeeks: Day[] = [
    makeDay('2026-11-23', sizeDay(100, 10_000)),
    makeDay('2026-11-25', sizeDay(3_000, 30_000)),
    makeDay('2026-11-30', sizeDay(1, 1_000_000)),
    makeDay('2026-12-02', sizeDay(19_999, 1_000_000)),
]

export const BlockSizeAndWeekly = fullnessStory(
    sizeWeeks,
    async context => {
        const {canvas, canvasElement} = context
        await waitFor(() => expectLegibleAxes(canvasElement))
        expect(dimensionLinks(canvasElement)).toEqual([
            ['Weight', '/charts/block-fullness?g=week', null],
            ['Block Size', '/charts/block-fullness?g=week&by=size', 'page'],
        ])
        expect(kpiRows(canvasElement)).toEqual([
            ['Yesterday', '1.99%', '—'],
            ['30d avg', '1.13%', '—'],
            ['90d avg', '1.13%', '—'],
            ['365d avg', '1.13%', '—'],
        ])
        expectKpisFit(canvasElement)
        expect(categoriesIn(canvasElement)[0]).toEqual(['2026-Week48', '2026-Week49'])
        expect(lastTooltipLines(canvasElement)[0]).toEqual(['2026-Week49', '(2026-11-30~2026-12-06 UTC)', 'Block Fullness 1.00%'])
        await tooltipsInView(context)

        // granularity, range, custom date form, CSV, and pager all preserve by=size
        const granLinks = within(canvas.getByRole('navigation', {name: 'Granularity'})).getAllByRole('link')
        expect(granLinks.map(a => a.getAttribute('href'))).toEqual([
            '/charts/block-fullness?by=size',
            '/charts/block-fullness?g=week&by=size',
            '/charts/block-fullness?g=month&by=size',
        ])
        const rangeLinks = within(canvas.getByRole('navigation', {name: 'Range'})).getAllByRole('link')
        expect(rangeLinks.map(a => a.getAttribute('href'))).toEqual([
            '/charts/block-fullness?r=30&g=week&by=size',
            '/charts/block-fullness?r=90&g=week&by=size',
            '/charts/block-fullness?g=week&by=size',
            '/charts/block-fullness?r=all&g=week&by=size',
        ])
        const hiddenInputs = [...canvasElement.querySelectorAll<HTMLInputElement>('form input[type=hidden]')].map(i => [i.name, i.value])
        expect(hiddenInputs).toEqual([
            ['g', 'week'],
            ['by', 'size'],
            ['after', ''],
            ['before', ''],
        ])
        const pager = within(canvas.getByRole('navigation', {name: 'pagination'}))
        expect(pager.getByRole('link', {current: 'page'}).getAttribute('href')).toBe('/charts/block-fullness?g=week&by=size&page=1&size=20')

        const table = canvasElement.querySelector('table')!
        const headers = [...table.querySelectorAll('thead th')].map(th => th.textContent!.trim())
        expect(headers).toEqual(['Date (UTC)', 'Block Fullness (%)', 'Change'])
        expect(columnTexts(table, 'Date (UTC)')).toEqual(['2026-11-30~2026-12-06', '2026-11-23~2026-11-29'])
        expect(columnTexts(table, 'Block Fullness (%)')).toEqual(['1.00%', '7.75%'])
        expect(columnTexts(table, 'Change')).toEqual(['−6.75 pp', '—'])
        const csvLink = canvas.getByRole('link', {name: 'Download CSV File'})
        expect(csvLink.getAttribute('href')).toBe('/api/charts/block-fullness/csv?g=week&by=size')
        expect(csvLink.getAttribute('download')).toBe('block-fullness-size-week.csv')

        const def = chartView(chartBySlug('block-fullness')!, 'size').def
        expect(chartCsv(def, sizeWeeks, [], 18, 'NUMN', 'week')).toBe(
            [
                'Date (UTC),Block Fullness (%),Change',
                '2026-11-30~2026-12-06,1.00%,-6.75 pp',
                '2026-11-23~2026-11-29,7.75%,',
                '',
            ].join('\r\n')
        )
    },
    {by: 'size', g: 'week'}
)

export const UnknownDimensionFallsBack = fullnessStory(
    precisionDays,
    async ({canvasElement}) => {
        await waitFor(() => expectLegibleAxes(canvasElement))
        expect(dimensionLinks(canvasElement)).toEqual([
            ['Weight', '/charts/block-fullness', 'page'],
            ['Block Size', '/charts/block-fullness?by=size', null],
        ])
        const headers = [...canvasElement.querySelectorAll('table thead th')].map(th => th.textContent!.trim())
        expect(headers).toEqual(['Date (UTC)', 'Block Fullness (%)', 'Normal (%)', 'Operational (%)', 'Mandatory (%)', 'Change'])
    },
    {by: 'invalid'}
)

const allZeroWeight = buildDays(6, () => weightDay(0, 0, 0, 1_000_000))

export const AllZeroDays = fullnessStory(allZeroWeight, async context => {
    const {canvasElement} = context
    await waitFor(() => expectLegibleAxes(canvasElement))
    expectKpisFit(canvasElement)
    expect(kpiRows(canvasElement)[0]).toEqual(['Yesterday', '0.00%', '0.00 pp'])
    await tooltipsInView(context)
})

const oneDaySize = [makeDay(HEAD_DAY, sizeDay(12_000, 100_000))]

export const OneDayBlockSize = fullnessStory(
    oneDaySize,
    async context => {
        const {canvasElement} = context
        await waitFor(() => expectLegibleAxes(canvasElement))
        expect(dimensionLinks(canvasElement)).toEqual([
            ['Weight', '/charts/block-fullness', null],
            ['Block Size', '/charts/block-fullness?by=size', 'page'],
        ])
        expect(lastTooltipLines(canvasElement)[0]).toEqual([`${HEAD_DAY} (UTC)`, 'Block Fullness 12.00%'])
        await tooltipsInView(context)
    },
    {by: 'size'}
)
