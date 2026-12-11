import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, waitFor, within} from 'storybook/test'
import {chartBySlug, chartCsv, chartView, shiftDay} from '@/lib/charts'
import {GENESIS_HASH, HEAD, numn} from '../../../../../mock/fixtures.js'
import {DAILY} from '../../../../../mock/fixtures/home.js'
import {axisTexts, cardsFit, categoriesIn, columnTexts, expectFits, expectLegibleAxes, expectPagersFit, lastTooltipLines, lonePointsPainted, tooltipsInView} from '../../../../.storybook/fit'
import {pageMeta, pageStory} from '../../../../.storybook/page'
import ChartPage from './page'
import {chart, checked, dailyMock, expectKpisFit, FIRST, hoverCategory, kpiRows, NONE, seriesDataOf, type Day, type Play} from './page.stories.helpers'

export default {title: 'Pages/Charts/Locked Share', ...pageMeta(ChartPage)}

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

function lockShareDay(locked: string, active: string, inactive = numn(400_000_000)): Partial<Day> {
    const lk = BigInt(locked)
    const act = BigInt(active)
    const inact = BigInt(inactive)
    const issuanceTotal = String(act + inact)
    const issuanceTransferable = String(act - lk + inact)
    return {
        issuanceTotal,
        issuanceInactive: inactive,
        issuanceTransferable,
        treasuryPot: inactive,
    }
}

function buildDays(count: number, make: (back: number, id: string) => Partial<Day> | null): Day[] {
    const out: Day[] = []
    for (let back = count - 1; back >= 0; back--) {
        const id = shiftDay(HEAD_DAY, -back)
        const patch = make(back, id)
        if (patch !== null) out.push(makeDay(id, patch))
    }
    return out
}

function lockedShareStory(days: Day[], play?: Play, searchParams: Record<string, string> = {}): StoryObj {
    return {
        ...pageStory(
            {
                blocks: ({where}: {where?: {height_eq?: number}}) =>
                    where?.height_eq === 0 ? [{height: 0, hash: GENESIS_HASH}] : [{height: HEAD, timestamp: HEAD_AT, specVersion: 10000}],
                ...dailyMock(days),
            },
            {params: {slug: 'locked-share'}, searchParams}
        ),
        play: async context => {
            await play?.(context)
            expectFits(context.canvasElement)
            await cardsFit(context)
        },
    }
}

function basisLinks(root: HTMLElement) {
    return within(within(root).getByRole('navigation', {name: 'Basis'}))
        .getAllByRole('link')
        .map(a => [a.textContent!, a.getAttribute('href'), a.getAttribute('aria-current')])
}

export const Empty = checked(chart('locked-share', NONE), ({canvas, canvasElement}) => {
    expect(basisLinks(canvasElement)).toEqual([
        ['Of Active Issuance', '/charts/locked-share', 'page'],
        ['Of Total Issuance', '/charts/locked-share?by=total', null],
    ])
    expect(canvasElement.querySelector('[data-slot=chart-kpis]')).toBeNull()
    expect(canvas.getByText('No data in this range.')).toBeVisible()
    expect(canvas.getByRole('cell', {name: 'No Data'})).toBeVisible()
    expect(canvas.queryByRole('link', {name: 'Download CSV File'})).toBeNull()
})

export const OneDay = checked(chart('locked-share', FIRST), async ({canvasElement}) => {
    await waitFor(() => expectLegibleAxes(canvasElement))
})

export const ManyDays = checked(chart('locked-share', DAILY), async context => {
    const {canvas, canvasElement} = context
    expect(basisLinks(canvasElement)).toEqual([
        ['Of Active Issuance', '/charts/locked-share', 'page'],
        ['Of Total Issuance', '/charts/locked-share?by=total', null],
    ])
    expect(kpiRows(canvasElement).map(r => r[0])).toEqual(['Yesterday', '30d', '90d', '365d'])
    expectKpisFit(canvasElement)
    expectFits(canvasElement)
    await cardsFit(context)
    expect(canvas.getByRole('link', {name: 'Download CSV File'}).getAttribute('href')).toBe('/api/charts/locked-share/csv')
    expectPagersFit(canvasElement)
    await tooltipsInView(context)
})

// 366 completed UTC days (back 1..366) plus an in-progress head day (back = 0) excluded from KPIs:
// back 1 = 72% (72M / 100M), back 2 = 75% (-3.00 pp), back 31 = 80% (-8.00 pp / -10.00%),
// back 91 = 72% (0.00 pp / 0.00%), back 366 = 0% (+72.00 pp, relative % undefined -> '—')
const full366 = buildDays(367, back => {
    if (back === 0) return lockShareDay(numn(1), numn(100_000_000))
    if (back === 1) return lockShareDay(numn(72_000_000), numn(100_000_000))
    if (back === 2) return lockShareDay(numn(75_000_000), numn(100_000_000))
    if (back === 31) return lockShareDay(numn(80_000_000), numn(100_000_000))
    if (back === 91) return lockShareDay(numn(72_000_000), numn(100_000_000))
    if (back === 366) return lockShareDay('0', numn(100_000_000))
    return lockShareDay(numn(74_000_000), numn(100_000_000))
})

export const KpisAndPpMoves = lockedShareStory(full366, async context => {
    const {canvasElement} = context
    await waitFor(() => expectLegibleAxes(canvasElement))
    expect(kpiRows(canvasElement)).toEqual([
        ['Yesterday', '72.00%', '−3.00 pp'],
        ['30d', '−8.00 pp', '−10.00%'],
        ['90d', '0.00 pp', '0.00%'],
        ['365d', '+72.00 pp', '—'],
    ])
    expectKpisFit(canvasElement)
    await tooltipsInView(context)
})

// verifies sub-0.01 pp sliver (<+0.01 pp), move off 0.00%, full planck numerator/denominator columns, and CSV precision
const precisionDays: Day[] = [
    makeDay('2026-11-30', lockShareDay('0', numn(100_000))),
    makeDay('2026-12-01', lockShareDay(numn(25_000), numn(100_000))),
    makeDay('2026-12-02', lockShareDay(String(BigInt(numn(25_000)) + 1n), numn(100_000))),
    makeDay('2026-12-03', lockShareDay(String(BigInt(numn(25_000)) + 1n), numn(100_000))),
]

export const TableAndCsvPrecision = lockedShareStory(precisionDays, async context => {
    const {canvasElement} = context
    expect(columnTexts(canvasElement, 'Locked Share (%)')).toEqual(['25.00%', '25.00%', '25.00%', '0.00%'])
    expect(columnTexts(canvasElement, 'Locked & Reserved (NUMN)')).toEqual([
        '25,000.000000000000000001',
        '25,000.000000000000000001',
        '25,000',
        '0',
    ])
    expect(columnTexts(canvasElement, 'Active Issuance (NUMN)')).toEqual(['100,000', '100,000', '100,000', '100,000'])
    expect(columnTexts(canvasElement, 'Change')).toEqual(['0.00 pp', '<+0.01 pp', '+25.00 pp', '—'])
    const def = chartView(chartBySlug('locked-share')!, 'active').def
    expect(chartCsv(def, [...precisionDays].reverse(), [], 18, 'NUMN')).toBe(
        [
            'Date (UTC),Locked Share (%),Locked & Reserved (NUMN),Active Issuance (NUMN),Change',
            '2026-12-03,25.00%,25000.000000000000000001,100000,0.00 pp',
            '2026-12-02,25.00%,25000.000000000000000001,100000,<+0.01 pp',
            '2026-12-01,25.00%,25000,100000,+25.00 pp',
            '2026-11-30,0.00%,0,100000,',
            '',
        ].join('\r\n')
    )
    await waitFor(() => expectLegibleAxes(canvasElement))
    expect(lastTooltipLines(canvasElement)[0]).toEqual([
        '2026-12-03 (UTC)',
        'Locked Share 25.00%',
        'Locked & Reserved≈25K NUMN',
        'Active Issuance100K NUMN',
    ])
    await tooltipsInView(context)
})

// Of Total Issuance basis + weekly granularity: total = active (100K) + inactive (400K) = 500K,
// week close uses each week's final day instead of summing across the week
const totalBasisWeeks: Day[] = [
    makeDay('2026-11-23', lockShareDay(numn(10_000), numn(100_000), numn(400_000))),
    makeDay('2026-11-29', lockShareDay(numn(50_000), numn(100_000), numn(400_000))),
    makeDay('2026-11-30', lockShareDay(numn(60_000), numn(100_000), numn(400_000))),
    makeDay('2026-12-03', lockShareDay(numn(75_000), numn(100_000), numn(400_000))),
]

export const OfTotalIssuanceWeekly = lockedShareStory(
    totalBasisWeeks,
    async context => {
        const {canvas, canvasElement} = context
        expect(basisLinks(canvasElement)).toEqual([
            ['Of Active Issuance', '/charts/locked-share?g=week', null],
            ['Of Total Issuance', '/charts/locked-share?g=week&by=total', 'page'],
        ])
        expect(categoriesIn(canvasElement)[0]).toEqual(['2026-Week48', '2026-Week49'])
        expect(columnTexts(canvasElement, 'Locked Share (%)')).toEqual(['15.00%', '10.00%'])
        expect(columnTexts(canvasElement, 'Locked & Reserved (NUMN)')).toEqual(['75,000', '50,000'])
        expect(columnTexts(canvasElement, 'Total Issuance (NUMN)')).toEqual(['500,000', '500,000'])
        expect(columnTexts(canvasElement, 'Change')).toEqual(['+5.00 pp', '—'])
        expect(canvas.getByRole('link', {name: 'Download CSV File'}).getAttribute('href')).toBe('/api/charts/locked-share/csv?g=week&by=total')
        const def = chartView(chartBySlug('locked-share')!, 'total').def
        expect(chartCsv(def, totalBasisWeeks, [], 18, 'NUMN', 'week')).toBe(
            [
                'Date (UTC),Locked Share (%),Locked & Reserved (NUMN),Total Issuance (NUMN),Change',
                '2026-11-30~2026-12-06,15.00%,75000,500000,+5.00 pp',
                '2026-11-23~2026-11-29,10.00%,50000,500000,',
                '',
            ].join('\r\n')
        )
        await waitFor(() => expectLegibleAxes(canvasElement))
        expect(lastTooltipLines(canvasElement)[0]).toEqual([
            '2026-Week49',
            '(2026-11-30~2026-12-06 UTC)',
            'Locked Share 15.00%',
            'Locked & Reserved75K NUMN',
            'Total Issuance500K NUMN',
        ])
        await tooltipsInView(context)
    },
    {by: 'total', g: 'week'}
)

// covers Active Issuance = 0n (table '—', empty CSV cell, Yesterday/30d KPI '—'), short-history 90d/365d '—', and 1-planck drop '<−0.01 pp'
const zeroActiveDays = buildDays(32, back => {
    if (back === 31 || back === 1) return lockShareDay('0', '0')
    if (back === 3) return lockShareDay(String(BigInt(numn(25_000)) + 1n), numn(100_000))
    return lockShareDay(numn(25_000), numn(100_000))
})

export const ZeroActiveAndShortHistory = lockedShareStory(zeroActiveDays, async ({canvasElement}) => {
    expect(kpiRows(canvasElement)).toEqual([
        ['Yesterday', '—', '—'],
        ['30d', '—', '—'],
        ['90d', '—', '—'],
        ['365d', '—', '—'],
    ])
    expectKpisFit(canvasElement)
    expect(columnTexts(canvasElement, 'Date (UTC)').slice(0, 4)).toEqual(['2026-12-03', '2026-12-02', '2026-12-01', '2026-11-30'])
    expect(columnTexts(canvasElement, 'Locked Share (%)').slice(0, 4)).toEqual(['25.00%', '—', '25.00%', '25.00%'])
    expect(columnTexts(canvasElement, 'Locked & Reserved (NUMN)').slice(0, 4)).toEqual([
        '25,000',
        '0',
        '25,000',
        '25,000.000000000000000001',
    ])
    expect(columnTexts(canvasElement, 'Active Issuance (NUMN)').slice(0, 4)).toEqual(['100,000', '0', '100,000', '100,000'])
    expect(columnTexts(canvasElement, 'Change').slice(0, 4)).toEqual(['—', '—', '<−0.01 pp', '<+0.01 pp'])
    const def = chartView(chartBySlug('locked-share')!, 'active').def
    expect(chartCsv(def, zeroActiveDays.slice(-4).reverse(), zeroActiveDays.slice(-5, -4), 18, 'NUMN')).toBe(
        [
            'Date (UTC),Locked Share (%),Locked & Reserved (NUMN),Active Issuance (NUMN),Change',
            '2026-12-03,25.00%,25000,100000,',
            '2026-12-02,,0,0,',
            '2026-12-01,25.00%,25000,100000,<-0.01 pp',
            '2026-11-30,25.00%,25000.000000000000000001,100000,<+0.01 pp',
            '',
        ].join('\r\n')
    )
    await waitFor(() => expectLegibleAxes(canvasElement))
    const plotted = seriesDataOf(canvasElement)
    expect(plotted[0]).toBeNull()
    expect(plotted[30]).toBeNull()
    expect(plotted[31]).toBe(25)
    const pctTicks = axisTexts(canvasElement)[0].find(labels => labels.length > 0 && labels.every(t => t.endsWith('%')))
    expect(pctTicks).toBeDefined()
    expect(pctTicks!.every(t => parseFloat(t) >= 20)).toBe(true)
    expect(hoverCategory(canvasElement, 30)).toEqual([
        '2026-12-02 (UTC)',
        'Locked Share —',
        'Locked & Reserved0 NUMN',
        'Active Issuance0 NUMN',
    ])
})

// flat 100% locked share verifies percentAxis upper clamping at 100% and short-history (<30d) KPI fallbacks
const flatFullDays = buildDays(4, () => lockShareDay(numn(100_000), numn(100_000)))

export const FlatFullLocked = lockedShareStory(flatFullDays, async context => {
    const {canvasElement} = context
    expect(kpiRows(canvasElement)).toEqual([
        ['Yesterday', '100.00%', '0.00 pp'],
        ['30d', '—', '—'],
        ['90d', '—', '—'],
        ['365d', '—', '—'],
    ])
    expectKpisFit(canvasElement)
    await waitFor(() => expectLegibleAxes(canvasElement))
    const pctTicks = axisTexts(canvasElement)[0].find(labels => labels.length > 0 && labels.every(t => t.endsWith('%')))
    expect(pctTicks).toBeDefined()
    expect(pctTicks).toContain('100%')
    expect(pctTicks!.every(t => parseFloat(t) >= 0 && parseFloat(t) <= 100)).toBe(true)
    await tooltipsInView(context)
})

// all-0% series clamps percentAxis to [0%, 0.5%]
const allZeroLockedDays = buildDays(6, () => lockShareDay('0', numn(100_000)))

export const AllZeroLocked = lockedShareStory(allZeroLockedDays, async context => {
    const {canvasElement} = context
    expect(kpiRows(canvasElement)[0]).toEqual(['Yesterday', '0.00%', '0.00 pp'])
    expectKpisFit(canvasElement)
    await waitFor(() => expectLegibleAxes(canvasElement))
    const pctTicks = axisTexts(canvasElement)[0].find(labels => labels.length > 0 && labels.every(t => t.endsWith('%')))
    expect(pctTicks).toBeDefined()
    expect(pctTicks).toContain('0%')
    expect(pctTicks).toContain('0.5%')
    expect(pctTicks!.every(t => parseFloat(t) >= 0 && parseFloat(t) <= 0.5)).toBe(true)
    await tooltipsInView(context)
})

const oneDayTotal = [makeDay(HEAD_DAY, lockShareDay(numn(50_000), numn(100_000), numn(400_000)))]

export const OneDayOfTotal = lockedShareStory(
    oneDayTotal,
    async context => {
        const {canvasElement} = context
        await waitFor(() => expectLegibleAxes(canvasElement))
        await lonePointsPainted(context)
        expect(basisLinks(canvasElement)).toEqual([
            ['Of Active Issuance', '/charts/locked-share', null],
            ['Of Total Issuance', '/charts/locked-share?by=total', 'page'],
        ])
        expect(lastTooltipLines(canvasElement)[0][1]).toBe('Locked Share 10.00%')
        await tooltipsInView(context)
    },
    {by: 'total'}
)

export const UnknownBasisFallsBack = lockedShareStory(
    precisionDays,
    async context => {
        const {canvasElement} = context
        await waitFor(() => expectLegibleAxes(canvasElement))
        expect(basisLinks(canvasElement)).toEqual([
            ['Of Active Issuance', '/charts/locked-share', 'page'],
            ['Of Total Issuance', '/charts/locked-share?by=total', null],
        ])
        await tooltipsInView(context)
    },
    {by: 'bogus'}
)
