import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, waitFor, within} from 'storybook/test'
import {chartBySlug, chartCsv, shiftDay} from '@/lib/charts'
import {fmtInt} from '@/lib/format'
import {GENESIS_HASH, HEAD} from '../../../../../mock/fixtures.js'
import {DAILY} from '../../../../../mock/fixtures/home.js'
import {cardsFit, categoriesIn, columnTexts, expectFits, expectLegibleAxes, expectPagersFit, lastTooltipLines, tooltipsInView} from '../../../../.storybook/fit'
import {pageMeta, pageStory} from '../../../../.storybook/page'
import ChartPage from './page'
import {chart, checked, dailyMock, expectKpisFit, FIRST, kpiRows, NONE, type Day, type Play} from './page.stories.helpers'

export default {title: 'Pages/Charts/New Accounts', ...pageMeta(ChartPage)}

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

function newAccountsStory(days: Day[], play?: Play, searchParams: Record<string, string> = {}): StoryObj {
    return {
        ...pageStory(
            {
                blocks: ({where}: {where?: {height_eq?: number}}) =>
                    where?.height_eq === 0 ? [{height: 0, hash: GENESIS_HASH}] : [{height: HEAD, timestamp: HEAD_AT, specVersion: 10000}],
                ...dailyMock(days),
            },
            {params: {slug: 'new-accounts'}, searchParams}
        ),
        play: async context => {
            await play?.(context)
            expectFits(context.canvasElement)
            await cardsFit(context)
        },
    }
}

const granularityNav = (root: HTMLElement) => within(within(root).getByRole('navigation', {name: 'Granularity'}))

export const Empty = checked(chart('new-accounts', NONE), ({canvas, canvasElement}) => {
    expect(canvasElement.querySelector('[data-slot=chart-kpis]')).toBeNull()
    expect(canvas.getByText('No data in this range.')).toBeVisible()
    expect(canvas.getByRole('cell', {name: 'No Data'})).toBeVisible()
    expect(canvas.queryByRole('link', {name: 'Download CSV File'})).toBeNull()
})

// single day diffs from 0n baseline so day 0 equals accountsTotal
export const OneDay = checked(chart('new-accounts', FIRST), async ({canvasElement}) => {
    await waitFor(() => expectLegibleAxes(canvasElement))
    const nav = granularityNav(canvasElement)
    expect(nav.getAllByRole('link').map(a => a.textContent)).toEqual(['By Day', 'By Week', 'By Month'])
    expect(nav.getByRole('link', {current: 'page'})).toHaveTextContent('By Day')
    expect(columnTexts(canvasElement, 'Date (UTC)')).toEqual([FIRST[0].id])
    expect(columnTexts(canvasElement, 'New Accounts')).toEqual([fmtInt(FIRST[0].accountsTotal)])
    expect(columnTexts(canvasElement, 'Change')).toEqual(['—'])
})

export const ManyDays = checked(chart('new-accounts', DAILY), async context => {
    const {canvas, canvasElement} = context
    expect(kpiRows(canvasElement).map(r => r[0])).toEqual(['Yesterday', '30d', '90d', '365d'])
    expectKpisFit(canvasElement)
    expect(canvas.getByRole('link', {name: 'Download CSV File'}).getAttribute('href')).toBe('/api/charts/new-accounts/csv')
    expectPagersFit(canvasElement)
    await tooltipsInView(context)
})

// covers day 0 baseline, zero growth, zero-prior Change guard, missing gap day, and partial head exclusion
const zeroAndGapDays = [
    makeDay('2026-11-27', {accountsTotal: 607}),
    makeDay('2026-11-28', {accountsTotal: 607}),
    makeDay('2026-11-29', {accountsTotal: 619}),
    makeDay('2026-12-01', {accountsTotal: 628}),
    makeDay('2026-12-02', {accountsTotal: 640}),
    makeDay(HEAD_DAY, {accountsTotal: 644}),
]

export const ZeroGrowthAndGaps = newAccountsStory(zeroAndGapDays, async context => {
    const {canvasElement} = context
    await waitFor(() => expectLegibleAxes(canvasElement))
    expect(lastTooltipLines(canvasElement)[0]).toEqual([`${HEAD_DAY} (UTC)`, 'New Accounts 4'])
    await tooltipsInView(context)
    expect(kpiRows(canvasElement)).toEqual([
        ['Yesterday', '12', '+33.33%'],
        ['30d', '640', '—'],
        ['90d', '640', '—'],
        ['365d', '640', '—'],
    ])
    expectKpisFit(canvasElement)
    expect(columnTexts(canvasElement, 'Date (UTC)')).toEqual([
        HEAD_DAY,
        '2026-12-02',
        '2026-12-01',
        '2026-11-29',
        '2026-11-28',
        '2026-11-27',
    ])
    expect(columnTexts(canvasElement, 'New Accounts')).toEqual(['4', '12', '9', '12', '0', '607'])
    expect(columnTexts(canvasElement, 'Change')).toEqual(['−66.66%', '+33.33%', '—', '—', '−100.00%', '—'])

    const csv = chartCsv(chartBySlug('new-accounts')!, [...zeroAndGapDays].reverse(), [], 18, 'NUMN', 'day')
    expect(csv).toBe(
        [
            'Date (UTC),New Accounts,Change',
            `${HEAD_DAY},4,-66.66%`,
            '2026-12-02,12,+33.33%',
            '2026-12-01,9,',
            '2026-11-29,12,',
            '2026-11-28,0,-100.00%',
            '2026-11-27,607,',
        ].join('\r\n') + '\r\n'
    )
})

// weekly and monthly telescoping diffs from cumulative accountsTotal
const bucketDaysData = [
    makeDay('2026-10-28', {accountsTotal: 100}),
    makeDay('2026-11-01', {accountsTotal: 150}),
    makeDay('2026-11-02', {accountsTotal: 170}),
    makeDay('2026-11-08', {accountsTotal: 210}),
    makeDay('2026-11-09', {accountsTotal: 250}),
    makeDay('2026-11-15', {accountsTotal: 300}),
]

export const ByWeekAndMonth = newAccountsStory(
    bucketDaysData,
    async context => {
        const {canvas, canvasElement} = context
        await waitFor(() => expectLegibleAxes(canvasElement))
        expect(granularityNav(canvasElement).getByRole('link', {current: 'page'})).toHaveTextContent('By Week')
        expect(categoriesIn(canvasElement)[0]).toEqual(['2026-Week44', '2026-Week45', '2026-Week46'])
        expect(lastTooltipLines(canvasElement)[0]).toEqual(['2026-Week46', '(2026-11-09~2026-11-15 UTC)', 'New Accounts 90'])
        await tooltipsInView(context)

        const csvLink = canvas.getByRole('link', {name: 'Download CSV File'})
        expect(csvLink.getAttribute('href')).toBe('/api/charts/new-accounts/csv?r=all&g=week')
        expect(csvLink.getAttribute('download')).toBe('new-accounts-week.csv')
        expect(columnTexts(canvasElement, 'Date (UTC)')).toEqual(['2026-11-09~2026-11-15', '2026-11-02~2026-11-08', '2026-10-26~2026-11-01'])
        expect(columnTexts(canvasElement, 'New Accounts')).toEqual(['90', '60', '150'])
        expect(columnTexts(canvasElement, 'Change')).toEqual(['+50.00%', '−60.00%', '—'])

        const def = chartBySlug('new-accounts')!
        expect(chartCsv(def, bucketDaysData, [], 18, 'NUMN', 'week')).toBe(
            [
                'Date (UTC),New Accounts,Change',
                '2026-11-09~2026-11-15,90,+50.00%',
                '2026-11-02~2026-11-08,60,-60.00%',
                '2026-10-26~2026-11-01,150,',
            ].join('\r\n') + '\r\n'
        )
        expect(chartCsv(def, bucketDaysData, [], 18, 'NUMN', 'month')).toBe(
            ['Date (UTC),New Accounts,Change', '2026-11,200,+100.00%', '2026-10,100,'].join('\r\n') + '\r\n'
        )
    },
    {g: 'week', r: 'all'}
)

// custom daily window past day 0 uses the two prior rows for both oldest New Accounts and its Change
const customWindowDays = [
    makeDay('2026-11-29', {accountsTotal: 1_000}),
    makeDay('2026-11-30', {accountsTotal: 1_010}),
    makeDay('2026-12-01', {accountsTotal: 1_025}),
    makeDay('2026-12-02', {accountsTotal: 1_040}),
]

export const CustomDailyWindowPrior = newAccountsStory(
    customWindowDays,
    ({canvasElement}) => {
        expect(columnTexts(canvasElement, 'Date (UTC)')).toEqual(['2026-12-02', '2026-12-01'])
        expect(columnTexts(canvasElement, 'New Accounts')).toEqual(['15', '15'])
        expect(columnTexts(canvasElement, 'Change')).toEqual(['0.00%', '+50.00%'])
    },
    {after: '2026-12-01', before: '2026-12-02'}
)

// custom weekly window past day 0 relies on priorClose (2026-11-08) to telescope the prior week's diff
const customWeeklyDays = [
    makeDay('2026-11-08', {accountsTotal: 1_000}),
    makeDay('2026-11-10', {accountsTotal: 1_040}),
    makeDay('2026-11-15', {accountsTotal: 1_100}),
    makeDay('2026-11-17', {accountsTotal: 1_160}),
    makeDay('2026-11-22', {accountsTotal: 1_250}),
    makeDay('2026-11-24', {accountsTotal: 1_280}),
    makeDay('2026-11-29', {accountsTotal: 1_310}),
]

export const CustomWeeklyWindowPrior = newAccountsStory(
    customWeeklyDays,
    async ({canvasElement}) => {
        await waitFor(() => expectLegibleAxes(canvasElement))
        expect(categoriesIn(canvasElement)[0]).toEqual(['2026-Week47', '2026-Week48'])
        expect(columnTexts(canvasElement, 'Date (UTC)')).toEqual(['2026-11-23~2026-11-29', '2026-11-16~2026-11-22'])
        expect(columnTexts(canvasElement, 'New Accounts')).toEqual(['60', '150'])
        expect(columnTexts(canvasElement, 'Change')).toEqual(['−60.00%', '+50.00%'])
    },
    {after: '2026-11-16', before: '2026-11-29', g: 'week'}
)

// 732 days with back=731 omitted so kpiPrior (back=732) must supply the previous 365d baseline
const kpi730Days = buildDays(733, back => {
    if (back === 731) return null
    if (back === 732) return {accountsTotal: 1_000}
    if (back > 366) return {accountsTotal: 1_500}
    if (back === 366) return {accountsTotal: 2_000}
    if (back > 180) return {accountsTotal: 2_200}
    if (back > 90) return {accountsTotal: 2_600}
    if (back > 60) return {accountsTotal: 2_700}
    if (back > 30) return {accountsTotal: 2_800}
    if (back > 2) return {accountsTotal: 2_900}
    if (back === 2) return {accountsTotal: 2_920}
    if (back === 1) return {accountsTotal: 2_950}
    return {accountsTotal: 3_500}
})

export const KpiFullHistory = newAccountsStory(kpi730Days, async ({canvasElement}) => {
    await waitFor(() => expectLegibleAxes(canvasElement))
    expect(kpiRows(canvasElement)).toEqual([
        ['Yesterday', '30', '+50.00%'],
        ['30d', '150', '+50.00%'],
        ['90d', '350', '−12.50%'],
        ['365d', '950', '−5.00%'],
    ])
    expectKpisFit(canvasElement)
})

const onlyHeadDay = [makeDay(HEAD_DAY, {accountsTotal: 42})]

export const InProgressOnly = newAccountsStory(onlyHeadDay, ({canvasElement}) => {
    expect(canvasElement.querySelector('[data-slot=chart-kpis]')).toBeNull()
    expect(columnTexts(canvasElement, 'Date (UTC)')).toEqual([HEAD_DAY])
    expect(columnTexts(canvasElement, 'New Accounts')).toEqual(['42'])
})

export const RangeIndependent = newAccountsStory(
    zeroAndGapDays,
    ({canvas, canvasElement}) => {
        expect(canvas.getByText('No data in this range.')).toBeVisible()
        expect(canvas.getByRole('cell', {name: 'No Data'})).toBeVisible()
        expect(kpiRows(canvasElement)[0]).toEqual(['Yesterday', '12', '+33.33%'])
    },
    {after: shiftDay(HEAD_DAY, -400), before: shiftDay(HEAD_DAY, -395)}
)
