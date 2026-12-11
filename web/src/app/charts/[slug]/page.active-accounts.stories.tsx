import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, waitFor, within} from 'storybook/test'
import {chartBySlug, chartCsv, shiftDay} from '@/lib/charts'
import type {ActiveAccountPeriodRow} from '@/lib/gql'
import {GENESIS_HASH, HEAD} from '../../../../../mock/fixtures.js'
import {DAILY} from '../../../../../mock/fixtures/home.js'
import {cardsFit, categoriesIn, columnTexts, expectFits, expectLegibleAxes, expectPagersFit, lastTooltipLines, tooltipsInView} from '../../../../.storybook/fit'
import {pageMeta, pageStory} from '../../../../.storybook/page'
import ChartPage from './page'
import {activeAccountPeriodsMock, chart, checked, dailyMock, expectKpisFit, FIRST, kpiRows, NONE, type Day, type Play} from './page.stories.helpers'

export default {title: 'Pages/Charts/Active Accounts', ...pageMeta(ChartPage)}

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

function buildDays(count: number, make: (back: number, id: string) => Partial<Day> | null): Day[] {
    const out: Day[] = []
    for (let back = count - 1; back >= 0; back--) {
        const id = shiftDay(HEAD_DAY, -back)
        const patch = make(back, id)
        if (patch !== null) out.push(makeDay(id, patch))
    }
    return out
}

type PeriodFixture = ActiveAccountPeriodRow & {granularity: 'week' | 'month'}

function activeStory(days: Day[], periods: PeriodFixture[], play?: Play, searchParams: Record<string, string> = {}): StoryObj {
    return {
        ...pageStory(
            {
                blocks: ({where}: {where?: {height_eq?: number}}) =>
                    where?.height_eq === 0 ? [{height: 0, hash: GENESIS_HASH}] : [{height: HEAD, timestamp: HEAD_AT, specVersion: 10000}],
                ...dailyMock(days),
                ...activeAccountPeriodsMock(periods),
            },
            {params: {slug: 'active-accounts'}, searchParams}
        ),
        play: async context => {
            await play?.(context)
            expectFits(context.canvasElement)
            await cardsFit(context)
        },
    }
}

const granularityNav = (root: HTMLElement) => within(within(root).getByRole('navigation', {name: 'Granularity'}))

export const Empty = checked(chart('active-accounts', NONE), ({canvas, canvasElement}) => {
    expect(canvasElement.querySelector('[data-slot=chart-kpis]')).toBeNull()
    expect(canvas.getByText('No data in this range.')).toBeVisible()
    expect(canvas.getByRole('cell', {name: 'No Data'})).toBeVisible()
    expect(canvas.queryByRole('link', {name: 'Download CSV File'})).toBeNull()
})

export const OneDay = checked(chart('active-accounts', FIRST), async ({canvasElement}) => {
    await waitFor(() => expectLegibleAxes(canvasElement))
    const nav = granularityNav(canvasElement)
    expect(nav.getAllByRole('link').map(a => a.textContent)).toEqual(['DAU', 'WAU', 'MAU'])
    expect(nav.getByRole('link', {current: 'page'})).toHaveTextContent('DAU')
    expect(columnTexts(canvasElement, 'Date (UTC)')).toEqual([FIRST[0].id])
})

export const ManyDays = checked(chart('active-accounts', DAILY), async context => {
    const {canvas, canvasElement} = context
    expect(kpiRows(canvasElement).map(r => r[0])).toEqual(['Yesterday', '30d avg', '90d avg', '365d avg'])
    expectKpisFit(canvasElement)
    const nav = granularityNav(canvasElement)
    expect(nav.getAllByRole('link').map(a => a.textContent)).toEqual(['DAU', 'WAU', 'MAU'])
    expect(nav.getByRole('link', {current: 'page'})).toHaveTextContent('DAU')
    expect(canvas.getByRole('link', {name: 'Download CSV File'}).getAttribute('href')).toBe('/api/charts/active-accounts/csv')
    expectPagersFit(canvasElement)
    await tooltipsInView(context)
})

// 60 completed UTC days (with a missing gap day at back = 15) plus an excluded in-progress head day
const kpiDays = buildDays(61, back => {
    if (back === 0) return {accountsActive: 99_999}
    if (back === 15) return null
    if (back === 1) return {accountsActive: 50}
    if (back <= 30) return {accountsActive: 30}
    return {accountsActive: 20}
})

export const KpisDailyAverageWithGap = activeStory(kpiDays, [], ({canvasElement}) => {
    expect(kpiRows(canvasElement)).toEqual([
        ['Yesterday', '50', '+66.66%'],
        ['30d avg', '29.66', '+48.33%'],
        ['90d avg', '24.83', '—'],
        ['365d avg', '24.83', '—'],
    ])
    expectKpisFit(canvasElement)
})

// a quiet day with blocks produced but zero active accounts
const zeroActiveDays = [
    makeDay(shiftDay(HEAD_DAY, -3), {accountsActive: 40}),
    makeDay(shiftDay(HEAD_DAY, -2), {accountsActive: 0}),
    makeDay(shiftDay(HEAD_DAY, -1), {accountsActive: 25}),
    makeDay(HEAD_DAY, {accountsActive: 0}),
]

export const ZeroActiveDay = activeStory(zeroActiveDays, [], async context => {
    const {canvasElement} = context
    await waitFor(() => expectLegibleAxes(canvasElement))
    expect(columnTexts(canvasElement, 'Active Accounts')).toEqual(['0', '25', '0', '40'])
    expect(columnTexts(canvasElement, 'Change')).toEqual(['−100.00%', '—', '−100.00%', '—'])
    expect(lastTooltipLines(canvasElement)[0]).toEqual([`${HEAD_DAY} (UTC)`, 'Active Accounts 0'])
    await tooltipsInView(context)
})

// WAU reads pre-aggregated deduplicated ActiveAccountPeriod rows instead of summing daily DAU,
// and falls back to 0 when a week has blocks in DailyStat but no ActiveAccountPeriod row
const weekDays = [
    makeDay('2026-11-09', {accountsActive: 15}),
    makeDay('2026-11-11', {accountsActive: 12}),
    makeDay('2026-11-16', {accountsActive: 20}),
    makeDay('2026-11-18', {accountsActive: 20}),
    makeDay('2026-11-23', {accountsActive: 0}),
    makeDay('2026-11-25', {accountsActive: 0}),
    makeDay('2026-11-30', {accountsActive: 35}),
    makeDay('2026-12-02', {accountsActive: 30}),
]

const weekPeriods: PeriodFixture[] = [
    {granularity: 'week', period: '2026-11-09', accountsActive: 20},
    {granularity: 'week', period: '2026-11-16', accountsActive: 30},
    {granularity: 'week', period: '2026-11-30', accountsActive: 45},
    {granularity: 'month', period: '2026-11', accountsActive: 999},
]

export const WeeklyWauWithPriorSnap = activeStory(
    weekDays,
    weekPeriods,
    async context => {
        const {canvas, canvasElement} = context
        await waitFor(() => expectLegibleAxes(canvasElement))
        const nav = granularityNav(canvasElement)
        expect(nav.getByRole('link', {current: 'page'})).toHaveTextContent('WAU')
        expect(nav.getAllByRole('link').map(a => [a.textContent, a.getAttribute('href')])).toEqual([
            ['DAU', '/charts/active-accounts?after=2026-11-18&before=2026-12-02'],
            ['WAU', '/charts/active-accounts?after=2026-11-18&before=2026-12-02&g=week'],
            ['MAU', '/charts/active-accounts?after=2026-11-18&before=2026-12-02&g=month'],
        ])

        expect(categoriesIn(canvasElement)[0]).toEqual(['2026-Week47', '2026-Week48', '2026-Week49'])
        expect(lastTooltipLines(canvasElement)[0]).toEqual(['2026-Week49', '(2026-11-30~2026-12-06 UTC)', 'Active Accounts 45'])
        await tooltipsInView(context)

        expect(columnTexts(canvasElement, 'Date (UTC)')).toEqual(['2026-11-30~2026-12-06', '2026-11-23~2026-11-29', '2026-11-16~2026-11-22'])
        expect(columnTexts(canvasElement, 'Active Accounts')).toEqual(['45', '0', '30'])
        expect(columnTexts(canvasElement, 'Change')).toEqual(['—', '−100.00%', '+50.00%'])

        const csvLink = canvas.getByRole('link', {name: 'Download CSV File'})
        expect(csvLink.getAttribute('href')).toBe('/api/charts/active-accounts/csv?after=2026-11-18&before=2026-12-02&g=week')
        expect(csvLink.getAttribute('download')).toBe('active-accounts-week.csv')

        const distinct = new Map(weekPeriods.filter(p => p.granularity === 'week').map(p => [p.period, p.accountsActive]))
        const csv = chartCsv(
            chartBySlug('active-accounts')!,
            weekDays.filter(d => d.id >= '2026-11-16'),
            weekDays.filter(d => d.id < '2026-11-16'),
            18,
            'NUMN',
            'week',
            distinct
        )
        expect(csv).toBe(
            [
                'Date (UTC),Active Accounts,Change',
                '2026-11-30~2026-12-06,45,',
                '2026-11-23~2026-11-29,0,-100.00%',
                '2026-11-16~2026-11-22,30,+50.00%',
            ].join('\r\n') + '\r\n'
        )
    },
    {after: '2026-11-18', before: '2026-12-02', g: 'week'}
)

// MAU slices YYYY-MM-DD fetch bounds to YYYY-MM so the first and prior months are included
const monthDays = [
    makeDay('2026-09-20', {accountsActive: 60}),
    makeDay('2026-10-05', {accountsActive: 80}),
    makeDay('2026-10-22', {accountsActive: 70}),
    makeDay('2026-11-10', {accountsActive: 90}),
    makeDay('2026-11-25', {accountsActive: 85}),
    makeDay('2026-12-01', {accountsActive: 500}),
]

const monthPeriods: PeriodFixture[] = [
    {granularity: 'month', period: '2026-09', accountsActive: 100},
    {granularity: 'month', period: '2026-10', accountsActive: 125},
    {granularity: 'month', period: '2026-11', accountsActive: 150},
    {granularity: 'month', period: '2026-12', accountsActive: 999},
]

export const MonthlyMauBoundary = activeStory(
    monthDays,
    monthPeriods,
    async context => {
        const {canvas, canvasElement} = context
        await waitFor(() => expectLegibleAxes(canvasElement))
        expect(granularityNav(canvasElement).getByRole('link', {current: 'page'})).toHaveTextContent('MAU')
        expect(categoriesIn(canvasElement)[0]).toEqual(['2026-10', '2026-11'])
        expect(lastTooltipLines(canvasElement)[0]).toEqual(['2026-11 (UTC)', 'Active Accounts 150'])
        await tooltipsInView(context)

        expect(columnTexts(canvasElement, 'Date (UTC)')).toEqual(['2026-11', '2026-10'])
        expect(columnTexts(canvasElement, 'Active Accounts')).toEqual(['150', '125'])
        expect(columnTexts(canvasElement, 'Change')).toEqual(['+20.00%', '+25.00%'])

        const csvLink = canvas.getByRole('link', {name: 'Download CSV File'})
        expect(csvLink.getAttribute('href')).toBe('/api/charts/active-accounts/csv?after=2026-10-15&before=2026-11-15&g=month')
        expect(csvLink.getAttribute('download')).toBe('active-accounts-month.csv')

        const distinct = new Map(monthPeriods.map(p => [p.period, p.accountsActive]))
        const csv = chartCsv(
            chartBySlug('active-accounts')!,
            monthDays.filter(d => d.id >= '2026-10-01' && d.id <= '2026-11-30'),
            monthDays.filter(d => d.id >= '2026-09-01' && d.id < '2026-10-01'),
            18,
            'NUMN',
            'month',
            distinct
        )
        expect(csv).toBe(['Date (UTC),Active Accounts,Change', '2026-11,150,+20.00%', '2026-10,125,+25.00%'].join('\r\n') + '\r\n')
    },
    {after: '2026-10-15', before: '2026-11-15', g: 'month'}
)

// custom range outside history empties chart and table without losing completed-day KPIs
export const RangeIndependent = activeStory(
    zeroActiveDays,
    [],
    ({canvas, canvasElement}) => {
        expect(canvas.getByText('No data in this range.')).toBeVisible()
        expect(canvas.getByRole('cell', {name: 'No Data'})).toBeVisible()
        expect(kpiRows(canvasElement)[0]).toEqual(['Yesterday', '25', '—'])
    },
    {after: '2025-01-01', before: '2025-01-05'}
)
