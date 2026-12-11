import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, waitFor} from 'storybook/test'
import {chartBySlug, chartCsv, chartKpis, shiftDay} from '@/lib/charts'
import {GENESIS_HASH, HEAD} from '../../../../../mock/fixtures.js'
import {DAILY} from '../../../../../mock/fixtures/home.js'
import {cardsFit, categoriesIn, columnTexts, expectFits, expectLegibleAxes, expectPagersFit, lastTooltipLines, legendsIn, lonePointsPainted, tooltipsInView} from '../../../../.storybook/fit'
import {pageMeta, pageStory} from '../../../../.storybook/page'
import ChartPage from './page'
import {chart, checked, dailyMock, expectKpisFit, expectLegendToggle, FIRST, kpiRows, NONE, type Day, type Play} from './page.stories.helpers'

export default {title: 'Pages/Charts/Contracts Deployed', ...pageMeta(ChartPage)}

const HEAD_DAY = '2026-12-03'
const HEAD_AT = `${HEAD_DAY}T00:12:00.000Z`
const TEMPLATE = DAILY[0]

function makeDay(id: string, contractsDeployed: number, contractsTotal: number): Day {
    return {
        ...TEMPLATE,
        id,
        date: `${id}T00:00:00.000Z`,
        tsFirst: `${id}T00:00:05.000Z`,
        tsLast: `${id}T23:59:55.000Z`,
        contractsDeployed,
        contractsTotal,
    }
}

function deployedStory(days: Day[], play?: Play, searchParams: Record<string, string> = {}): StoryObj {
    return {
        ...pageStory(
            {
                blocks: ({where}: {where?: {height_eq?: number}}) =>
                    where?.height_eq === 0 ? [{height: 0, hash: GENESIS_HASH}] : [{height: HEAD, timestamp: HEAD_AT, specVersion: 10300}],
                ...dailyMock(days),
            },
            {params: {slug: 'contracts-deployed'}, searchParams}
        ),
        play: async context => {
            await play?.(context)
            expectFits(context.canvasElement)
            await cardsFit(context)
        },
    }
}

export const Empty = checked(chart('contracts-deployed', NONE), ({canvas, canvasElement}) => {
    expect(canvasElement.querySelector('[data-slot=chart-kpis]')).toBeNull()
    expect(canvas.getByText('No data in this range.')).toBeVisible()
    expect(canvas.getByRole('cell', {name: 'No Data'})).toBeVisible()
    expect(canvas.queryByRole('link', {name: 'Download CSV File'})).toBeNull()
})

export const OneDay = checked(chart('contracts-deployed', FIRST), async context => {
    const {canvasElement} = context
    await waitFor(() => expectLegibleAxes(canvasElement))
    await lonePointsPainted(context)
    expect(legendsIn(canvasElement)[0]).toEqual(['New Contracts', 'Total Contracts'])
})

export const ManyDays = checked(chart('contracts-deployed', DAILY), async context => {
    const {canvas, canvasElement} = context
    expect(kpiRows(canvasElement).map(r => r[0])).toEqual(['Yesterday', 'Total Contracts', '30d', '90d', '365d'])
    expectKpisFit(canvasElement)
    expect(legendsIn(canvasElement)[0]).toEqual(['New Contracts', 'Total Contracts'])
    expect(canvas.getByRole('link', {name: 'Download CSV File'}).getAttribute('href')).toBe('/api/charts/contracts-deployed/csv')
    expectPagersFit(canvasElement)
    await tooltipsInView(context)
})

const precisionDays = [
    makeDay('2026-11-29', 3, 20),
    makeDay('2026-11-30', 0, 20),
    makeDay('2026-12-01', 4, 24),
    makeDay('2026-12-02', 6, 30),
    makeDay('2026-12-03', 99, 129),
]

export const KpisAndDualAxis = deployedStory(precisionDays, async context => {
    const {canvasElement} = context
    await waitFor(() => expectLegibleAxes(canvasElement))
    expectKpisFit(canvasElement)
    expect(legendsIn(canvasElement)[0]).toEqual(['New Contracts', 'Total Contracts'])
    expect(lastTooltipLines(canvasElement)[0]).toEqual([
        '2026-12-03 (UTC)',
        'New Contracts 99',
        'Total Contracts 129',
    ])
    await tooltipsInView(context)
    expect(kpiRows(canvasElement)).toEqual([
        ['Yesterday', '6', '+50.00%'],
        ['Total Contracts', '30', '+25.00%'],
        ['30d', '13', '—'],
        ['90d', '13', '—'],
        ['365d', '13', '—'],
    ])

    const table = canvasElement.querySelector('table')!
    expect(columnTexts(table, 'New Contracts')).toEqual(['99', '6', '4', '0', '3'])
    expect(columnTexts(table, 'Total Contracts')).toEqual(['129', '30', '24', '20', '20'])
    expect(columnTexts(table, 'Change')).toEqual(['+1550.00%', '+50.00%', '—', '−100.00%', '—'])

    expect(chartCsv(chartBySlug('contracts-deployed')!, [...precisionDays].reverse(), [], 18, 'NUMN')).toBe(
        [
            'Date (UTC),New Contracts,Total Contracts,Change',
            '2026-12-03,99,129,+1550.00%',
            '2026-12-02,6,30,+50.00%',
            '2026-12-01,4,24,',
            '2026-11-30,0,20,-100.00%',
            '2026-11-29,3,20,',
            '',
        ].join('\r\n')
    )
})

const allZeroDays = Array.from({length: 10}, (_, i) => makeDay(shiftDay(HEAD_DAY, -(9 - i)), 0, 0))

export const AllZeroDays = deployedStory(allZeroDays, async context => {
    const {canvasElement} = context
    await waitFor(() => expectLegibleAxes(canvasElement))
    expectKpisFit(canvasElement)
    expect(legendsIn(canvasElement)[0]).toEqual(['New Contracts', 'Total Contracts'])
    expect(kpiRows(canvasElement)).toEqual([
        ['Yesterday', '0', '—'],
        ['Total Contracts', '0', '—'],
        ['30d', '0', '—'],
        ['90d', '0', '—'],
        ['365d', '0', '—'],
    ])
    expect(lastTooltipLines(canvasElement)[0]).toEqual([`${HEAD_DAY} (UTC)`, 'New Contracts 0', 'Total Contracts 0'])
    await tooltipsInView(context)

    const table = canvasElement.querySelector('table')!
    expect(columnTexts(table, 'New Contracts').slice(0, 3)).toEqual(['0', '0', '0'])
    expect(columnTexts(table, 'Total Contracts').slice(0, 3)).toEqual(['0', '0', '0'])
    expect(columnTexts(table, 'Change').slice(0, 3)).toEqual(['—', '—', '—'])
})

// covers transition off 0 total contracts (change '—') and a quiet day with unchanged total contracts (0.00%)
const firstAndQuietDays = [
    makeDay(shiftDay(HEAD_DAY, -3), 0, 0),
    makeDay(shiftDay(HEAD_DAY, -2), 5, 5),
    makeDay(shiftDay(HEAD_DAY, -1), 0, 5),
    makeDay(HEAD_DAY, 0, 5),
]

export const FirstAndQuietDeployments = deployedStory(firstAndQuietDays, async context => {
    const {canvasElement} = context
    await waitFor(() => expectLegibleAxes(canvasElement))
    expectKpisFit(canvasElement)
    expect(kpiRows(canvasElement)).toEqual([
        ['Yesterday', '0', '−100.00%'],
        ['Total Contracts', '5', '0.00%'],
        ['30d', '5', '—'],
        ['90d', '5', '—'],
        ['365d', '5', '—'],
    ])
    expect(lastTooltipLines(canvasElement)[0]).toEqual([`${HEAD_DAY} (UTC)`, 'New Contracts 0', 'Total Contracts 5'])
    await tooltipsInView(context)

    const table = canvasElement.querySelector('table')!
    expect(columnTexts(table, 'New Contracts')).toEqual(['0', '0', '5', '0'])
    expect(columnTexts(table, 'Total Contracts')).toEqual(['5', '5', '5', '0'])
    expect(columnTexts(table, 'Change')).toEqual(['—', '−100.00%', '—', '—'])

    // first deployment moving Total Contracts from 0 to 5 produces an undefined ('—') overlay KPI move
    const firstDeployKpis = chartKpis(
        chartBySlug('contracts-deployed')!,
        firstAndQuietDays.slice(0, 2),
        shiftDay(HEAD_DAY, -1),
        shiftDay(HEAD_DAY, -3),
        18,
        'NUMN'
    )
    expect(firstDeployKpis[1]).toMatchObject({label: 'Total Contracts', value: {kind: 'text', text: '5'}, change: '—', tone: 'idle'})
})

const bucketDaysData = [
    // Week 48: 2 + 3 = 5 new, closing total 15
    makeDay('2026-11-24', 2, 12),
    makeDay('2026-11-28', 3, 15),
    // Week 49: 4 + 6 = 10 new, closing total 25
    makeDay('2026-11-30', 4, 19),
    makeDay('2026-12-02', 6, 25),
]

export const WeeklyClosingOverlay = deployedStory(
    bucketDaysData,
    async context => {
        const {canvasElement} = context
        await waitFor(() => expectLegibleAxes(canvasElement))
        expect(categoriesIn(canvasElement)[0]).toEqual(['2026-Week48', '2026-Week49'])
        expect(lastTooltipLines(canvasElement)[0]).toEqual([
            '2026-Week49',
            '(2026-11-30~2026-12-06 UTC)',
            'New Contracts 10',
            'Total Contracts 25',
        ])
        await tooltipsInView(context)
        const table = canvasElement.querySelector('table')!
        expect(columnTexts(table, 'Date (UTC)')).toEqual(['2026-11-30~2026-12-06', '2026-11-23~2026-11-29'])
        expect(columnTexts(table, 'New Contracts')).toEqual(['10', '5'])
        // closing total per week, NOT sum of daily totals
        expect(columnTexts(table, 'Total Contracts')).toEqual(['25', '15'])
        expect(columnTexts(table, 'Change')).toEqual(['+100.00%', '—'])
        expect(chartCsv(chartBySlug('contracts-deployed')!, bucketDaysData, [], 18, 'NUMN', 'week')).toBe(
            [
                'Date (UTC),New Contracts,Total Contracts,Change',
                '2026-11-30~2026-12-06,10,25,+100.00%',
                '2026-11-23~2026-11-29,5,15,',
                '',
            ].join('\r\n')
        )
    },
    {g: 'week'}
)

export const RangeIndependent = deployedStory(
    precisionDays,
    ({canvas, canvasElement}) => {
        expect(canvas.getByText('No data in this range.')).toBeVisible()
        expect(canvas.getByRole('cell', {name: 'No Data'})).toBeVisible()
        expect(kpiRows(canvasElement)[1]).toEqual(['Total Contracts', '30', '+25.00%'])
    },
    {after: shiftDay(HEAD_DAY, -400), before: shiftDay(HEAD_DAY, -395)}
)

// tiny daily counts (0..2) against 100K cumulative total test dual-axis alignTicks + minInterval:1 + legend toggling
const disparateScaleDays = [
    makeDay('2026-11-29', 0, 100_000),
    makeDay('2026-11-30', 1, 100_001),
    makeDay('2026-12-01', 2, 100_003),
    makeDay('2026-12-02', 0, 100_003),
    makeDay('2026-12-03', 1, 100_004),
]

export const DualAxisScaleDisparity = deployedStory(disparateScaleDays, async context => {
    const {canvasElement} = context
    await waitFor(() => expectLegibleAxes(canvasElement))
    expectKpisFit(canvasElement)
    expect(kpiRows(canvasElement)[1]).toEqual(['Total Contracts', '100,003', '0.00%'])
    await expectLegendToggle(canvasElement, 'Total Contracts')
    await expectLegendToggle(canvasElement, 'New Contracts')
    await tooltipsInView(context)
})
