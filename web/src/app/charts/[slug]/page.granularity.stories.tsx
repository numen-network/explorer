import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, waitFor, within} from 'storybook/test'
import {chartBySlug, chartCsv, countBucketMiners, shiftDay} from '@/lib/charts'
import type {MinerBucketRow} from '@/lib/gql'
import {GENESIS_HASH, HEAD, account, numn} from '../../../../../mock/fixtures.js'
import {DAILY} from '../../../../../mock/fixtures/home.js'
import {axisTexts, cardsFit, categoriesIn, columnTexts, expectFits, expectLegibleAxes, expectPagersFit, lastTooltipLines, lonePointsPainted, tooltipsInView} from '../../../../.storybook/fit'
import {pageMeta, pageStory} from '../../../../.storybook/page'
import ChartPage from './page'
import {dailyMock, hoverCategory, kpiRows, seriesDataOf, type Day, type Play} from './page.stories.helpers'

export default {title: 'Pages/Charts/Granularity', ...pageMeta(ChartPage)}

const HEAD_DAY = '2026-12-03'
const HEAD_AT = `${HEAD_DAY}T12:00:00.000Z`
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

const pacedDay = (id: string, blocks: number, msPerBlock: number): Day =>
    makeDay(id, {
        blocks,
        tsFirst: `${id}T00:00:00.000Z`,
        tsLast: new Date(Date.parse(`${id}T00:00:00.000Z`) + Math.max(0, blocks - 1) * msPerBlock).toISOString(),
    })

type MinerArgs = {where?: {day_gte?: string; day_lte?: string}}

function filterMiners(rows: MinerBucketRow[], where?: MinerArgs['where']) {
    if (!where) return rows
    return rows.filter(r => (!where.day_gte || r.day >= where.day_gte) && (!where.day_lte || r.day <= where.day_lte))
}

function granularityStory(
    slug: string,
    days: Day[],
    searchParams: Record<string, string> = {},
    play?: Play,
    options: {headAt?: string; minerDayStats?: MinerBucketRow[]} = {}
): StoryObj {
    const headAt = options.headAt ?? HEAD_AT
    const minerRows = options.minerDayStats ?? []
    return {
        ...pageStory(
            {
                blocks: ({where}: {where?: {height_eq?: number}}) =>
                    where?.height_eq === 0 ? [{height: 0, hash: GENESIS_HASH}] : [{height: HEAD, timestamp: headAt, specVersion: 10000}],
                ...dailyMock(days),
                minerDayStats: ({where}: MinerArgs = {}) => filterMiners(minerRows, where),
            },
            {params: {slug}, searchParams}
        ),
        play: async context => {
            await play?.(context)
            expectFits(context.canvasElement)
            await cardsFit(context)
        },
    }
}

const granularityNav = (root: HTMLElement) => within(within(root).getByRole('navigation', {name: 'Granularity'}))
const rangeNav = (root: HTMLElement) => within(within(root).getByRole('navigation', {name: 'Range'}))

// default By Day preserves active range in granularity switcher links and keeps g out of DateRange form
const threeDays = [makeDay('2026-12-01', {blocks: 100}), makeDay('2026-12-02', {blocks: 120}), makeDay('2026-12-03', {blocks: 80})]

export const ByDayDefault = granularityStory('blocks', threeDays, {r: '30'}, async ({canvasElement}) => {
    await waitFor(() => expectLegibleAxes(canvasElement))
    const nav = granularityNav(canvasElement)
    expect(nav.getByRole('link', {current: 'page'})).toHaveTextContent('By Day')
    expect(nav.getByRole('link', {name: 'By Day'}).getAttribute('href')).toBe('/charts/blocks?r=30')
    expect(nav.getByRole('link', {name: 'By Week'}).getAttribute('href')).toBe('/charts/blocks?r=30&g=week')
    expect(nav.getByRole('link', {name: 'By Month'}).getAttribute('href')).toBe('/charts/blocks?r=30&g=month')
    expect(canvasElement.querySelector('input[type=hidden][name=g]')).toBeNull()
})

// unsupported g value falls back to By Day
export const UnknownGranularity = granularityStory('blocks', threeDays, {g: 'quarter'}, async ({canvasElement}) => {
    expect(granularityNav(canvasElement).getByRole('link', {current: 'page'})).toHaveTextContent('By Day')
    expect(columnTexts(canvasElement, 'Date (UTC)')).toEqual(['2026-12-03', '2026-12-02', '2026-12-01'])
})

// flow chart summed by ISO week, with a missing calendar week breaking adjacency for Change
const weekFlowDays = [
    makeDay('2026-11-02', {blocks: 400}),
    makeDay('2026-11-08', {blocks: 600}),
    // 2026-11-09..2026-11-15 omitted (gap week)
    makeDay('2026-11-16', {blocks: 500}),
    makeDay('2026-11-22', {blocks: 500}),
    makeDay('2026-11-23', {blocks: 1_200}),
    makeDay('2026-11-29', {blocks: 300}),
    makeDay('2026-11-30', {blocks: 300}),
    makeDay('2026-12-03', {blocks: 200}),
]

export const ByWeekFlow = granularityStory('blocks', weekFlowDays, {g: 'week'}, async context => {
    const {canvas, canvasElement} = context
    expect(granularityNav(canvasElement).getByRole('link', {current: 'page'})).toHaveTextContent('By Week')
    expect(rangeNav(canvasElement).getByRole('link', {name: '30D'}).getAttribute('href')).toBe('/charts/blocks?r=30&g=week')
    expect(rangeNav(canvasElement).getByRole('link', {name: '365D'}).getAttribute('href')).toBe('/charts/blocks?g=week')
    expect(canvasElement.querySelector<HTMLInputElement>('input[type=hidden][name=g]')?.value).toBe('week')
    await waitFor(() => expectLegibleAxes(canvasElement))
    expect(categoriesIn(canvasElement)[0]).toEqual(['2026-Week45', '2026-Week47', '2026-Week48', '2026-Week49'])
    expect(lastTooltipLines(canvasElement)[0]).toEqual(['2026-Week49', '(2026-11-30~2026-12-06 UTC)', 'Blocks 500'])
    await tooltipsInView(context)
    expect(canvas.getByText(/records in total/)).toHaveTextContent('4 records in total')
    const csvLink = canvas.getByRole('link', {name: 'Download CSV File'})
    expect(csvLink.getAttribute('href')).toBe('/api/charts/blocks/csv?g=week')
    expect(csvLink.getAttribute('download')).toBe('blocks-week.csv')
    expect(columnTexts(canvasElement, 'Date (UTC)')).toEqual([
        '2026-11-30~2026-12-06',
        '2026-11-23~2026-11-29',
        '2026-11-16~2026-11-22',
        '2026-11-02~2026-11-08',
    ])
    expect(columnTexts(canvasElement, 'Blocks Produced')).toEqual(['500', '1,500', '1,000', '1,000'])
    expect(columnTexts(canvasElement, 'Change')).toEqual(['−66.66%', '+50.00%', '—', '—'])
    const csv = chartCsv(chartBySlug('blocks')!, weekFlowDays, [], 18, 'NUMN', 'week')
    expect(csv).toBe(
        [
            'Date (UTC),Blocks Produced,Change',
            '2026-11-30~2026-12-06,500,-66.66%',
            '2026-11-23~2026-11-29,1500,+50.00%',
            '2026-11-16~2026-11-22,1000,',
            '2026-11-02~2026-11-08,1000,',
        ].join('\r\n') + '\r\n'
    )
    expectPagersFit(canvasElement)
})

// flow chart summed across UTC months including Dec -> Jan year rollover and a missing month breaking Change adjacency
const monthFlowDays = [
    makeDay('2025-10-15', {blocks: 400}),
    // 2025-11 omitted (gap month)
    makeDay('2025-12-15', {blocks: 500}),
    makeDay('2025-12-31', {blocks: 500}),
    makeDay('2026-01-01', {blocks: 700}),
    makeDay('2026-01-31', {blocks: 800}),
    makeDay('2026-02-28', {blocks: 750}),
]

export const ByMonthFlow = granularityStory(
    'blocks',
    monthFlowDays,
    {g: 'month', r: 'all'},
    async ({canvas, canvasElement}) => {
        expect(granularityNav(canvasElement).getByRole('link', {current: 'page'})).toHaveTextContent('By Month')
        await waitFor(() => expectLegibleAxes(canvasElement))
        expect(categoriesIn(canvasElement)[0]).toEqual(['2025-10', '2025-12', '2026-01', '2026-02'])
        expect(lastTooltipLines(canvasElement)[0]).toEqual(['2026-02 (UTC)', 'Blocks 750'])
        const csvLink = canvas.getByRole('link', {name: 'Download CSV File'})
        expect(csvLink.getAttribute('href')).toBe('/api/charts/blocks/csv?r=all&g=month')
        expect(csvLink.getAttribute('download')).toBe('blocks-month.csv')
        expect(columnTexts(canvasElement, 'Date (UTC)')).toEqual(['2026-02', '2026-01', '2025-12', '2025-10'])
        expect(columnTexts(canvasElement, 'Blocks Produced')).toEqual(['750', '1,500', '1,000', '400'])
        expect(columnTexts(canvasElement, 'Change')).toEqual(['−50.00%', '+50.00%', '—', '—'])
        const csv = chartCsv(chartBySlug('blocks')!, monthFlowDays, [], 18, 'NUMN', 'month')
        expect(csv).toBe(['Date (UTC),Blocks Produced,Change', '2026-02,750,-50.00%', '2026-01,1500,+50.00%', '2025-12,1000,', '2025-10,400,'].join('\r\n') + '\r\n')
    },
    {headAt: '2026-02-28T12:00:00.000Z'}
)

// stock chart takes the closing value of each week and compares across a gap week before the window via priorClose
const weekStockDays = [
    makeDay('2026-10-20', {treasuryPot: numn(200)}),
    // 2026-10-26..2026-11-01 empty gap week
    makeDay('2026-11-02', {treasuryPot: numn(220)}),
    makeDay('2026-11-06', {treasuryPot: numn(250)}),
    makeDay('2026-11-10', {treasuryPot: numn(300)}),
]

export const ByWeekStockGap = granularityStory('treasury', weekStockDays, {after: '2026-11-03', before: '2026-11-10', g: 'week'}, async ({canvasElement}) => {
    await waitFor(() => expectLegibleAxes(canvasElement))
    expect(columnTexts(canvasElement, 'Date (UTC)')).toEqual(['2026-11-09~2026-11-15', '2026-11-02~2026-11-08'])
    expect(columnTexts(canvasElement, 'Treasury Pot (NUMN)')).toEqual(['300', '250'])
    expect(columnTexts(canvasElement, 'Change')).toEqual(['+20.00%', '+25.00%'])
})

// stock chart takes closing value of each month and compares across a missing calendar month
const monthStockDays = [
    makeDay('2026-08-20', {accountsTotal: 100}),
    // 2026-09 omitted (gap month)
    makeDay('2026-10-05', {accountsTotal: 150}),
    makeDay('2026-10-31', {accountsTotal: 200}),
    makeDay('2026-11-02', {accountsTotal: 210}),
    makeDay('2026-11-30', {accountsTotal: 250}),
]

export const ByMonthStock = granularityStory('accounts', monthStockDays, {g: 'month'}, async ({canvasElement}) => {
    await waitFor(() => expectLegibleAxes(canvasElement))
    expect(columnTexts(canvasElement, 'Date (UTC)')).toEqual(['2026-11', '2026-10', '2026-08'])
    expect(columnTexts(canvasElement, 'Total Accounts')).toEqual(['250', '200', '100'])
    expect(columnTexts(canvasElement, 'Change')).toEqual(['+25.00%', '+100.00%', '—'])
})

// average block time uses (blocks - 1) weighted mean and blanks out weeks with only 1-block days
const weekBlockTimeDays = [
    pacedDay('2026-11-09', 1_001, 10_000),
    pacedDay('2026-11-16', 1_001, 10_000),
    pacedDay('2026-11-17', 101, 12_000),
    pacedDay('2026-11-23', 1, 0),
    pacedDay('2026-11-30', 1_001, 10_000),
]

export const ByWeekBlockTime = granularityStory('block-time', weekBlockTimeDays, {g: 'week'}, async ({canvasElement}) => {
    await waitFor(() => expectLegibleAxes(canvasElement))
    const plotted = seriesDataOf(canvasElement)
    expect(plotted[2]).toBeNull()
    expect(plotted[0]).toBe(10)
    expect(plotted[1]).toBeCloseTo(10.1818, 3)
    expect(plotted[3]).toBe(10)
    const yTicks = axisTexts(canvasElement)[0].find(labels => labels.length > 0 && labels.every(t => /^\d/.test(t) && !t.includes('-')))
    expect(yTicks).toBeDefined()
    expect(yTicks!.every(t => Number(t) >= 9)).toBe(true)
    expect(hoverCategory(canvasElement, 2)).toEqual(['2026-Week48', '(2026-11-23~2026-11-29 UTC)', 'Seconds —'])
    expect(columnTexts(canvasElement, 'Date (UTC)')).toEqual([
        '2026-11-30~2026-12-06',
        '2026-11-23~2026-11-29',
        '2026-11-16~2026-11-22',
        '2026-11-09~2026-11-15',
    ])
    expect(columnTexts(canvasElement, 'Average Block Time (s)')).toEqual(['10.00', '—', '10.18', '10.00'])
    expect(columnTexts(canvasElement, 'Change')).toEqual(['—', '—', '+1.81%', '—'])
    const csv = chartCsv(chartBySlug('block-time')!, weekBlockTimeDays, [], 18, 'NUMN', 'week')
    expect(csv).toBe(
        [
            'Date (UTC),Average Block Time (s),Change',
            '2026-11-30~2026-12-06,10.00,',
            '2026-11-23~2026-11-29,,',
            '2026-11-16~2026-11-22,10.18,+1.81%',
            '2026-11-09~2026-11-15,10.00,',
        ].join('\r\n') + '\r\n'
    )
})

// active miners deduplicates accounts per week via MinerDayStat, including prior week for Change
const ALICE = account(1)
const BOB = account(2)
const CAROL = account(3)
const DAVE = account(4)

const minerDaysFixtures = [
    makeDay('2026-11-16', {minersActive: 2}),
    makeDay('2026-11-17', {minersActive: 1}),
    makeDay('2026-11-23', {minersActive: 2}),
    makeDay('2026-11-24', {minersActive: 2}),
    makeDay('2026-11-30', {minersActive: 2}),
    makeDay('2026-12-01', {minersActive: 3}),
]

const minerRowsFixtures: MinerBucketRow[] = [
    // Week 47 (prior): {ALICE, BOB} = 2
    {day: '2026-11-16', account: {id: ALICE}},
    {day: '2026-11-16', account: {id: BOB}},
    {day: '2026-11-17', account: {id: ALICE}},
    // Week 48: {ALICE, BOB} U {BOB, CAROL} = 3 (not 4)
    {day: '2026-11-23', account: {id: ALICE}},
    {day: '2026-11-23', account: {id: BOB}},
    {day: '2026-11-24', account: {id: BOB}},
    {day: '2026-11-24', account: {id: CAROL}},
    // Week 49: {ALICE, BOB} U {BOB, CAROL, DAVE} = 4 (not 5)
    {day: '2026-11-30', account: {id: ALICE}},
    {day: '2026-11-30', account: {id: BOB}},
    {day: '2026-12-01', account: {id: BOB}},
    {day: '2026-12-01', account: {id: CAROL}},
    {day: '2026-12-01', account: {id: DAVE}},
]

export const ByWeekActiveMiners = granularityStory(
    'miners',
    minerDaysFixtures,
    {after: '2026-11-24', before: '2026-12-01', g: 'week'},
    async ({canvasElement}) => {
        await waitFor(() => expectLegibleAxes(canvasElement))
        expect(columnTexts(canvasElement, 'Date (UTC)')).toEqual(['2026-11-30~2026-12-06', '2026-11-23~2026-11-29'])
        expect(columnTexts(canvasElement, 'Active Miners')).toEqual(['4', '3'])
        expect(columnTexts(canvasElement, 'Change')).toEqual(['+33.33%', '+50.00%'])
        const csv = chartCsv(
            chartBySlug('miners')!,
            minerDaysFixtures.filter(d => d.id >= '2026-11-23'),
            minerDaysFixtures.filter(d => d.id < '2026-11-23'),
            18,
            'NUMN',
            'week',
            countBucketMiners(minerRowsFixtures, 'week')
        )
        expect(csv).toBe(['Date (UTC),Active Miners,Change', '2026-11-30~2026-12-06,4,+33.33%', '2026-11-23~2026-11-29,3,+50.00%'].join('\r\n') + '\r\n')
    },
    {minerDayStats: minerRowsFixtures}
)

export const ByMonthActiveMiners = granularityStory(
    'miners',
    minerDaysFixtures,
    {g: 'month'},
    async ({canvasElement}) => {
        await waitFor(() => expectLegibleAxes(canvasElement))
        // 2026-11 has {ALICE, BOB, CAROL} = 3 across weeks 47..49; 2026-12 has {BOB, CAROL, DAVE} = 3
        expect(columnTexts(canvasElement, 'Date (UTC)')).toEqual(['2026-12', '2026-11'])
        expect(columnTexts(canvasElement, 'Active Miners')).toEqual(['3', '3'])
        expect(columnTexts(canvasElement, 'Change')).toEqual(['0.00%', '—'])
    },
    {minerDayStats: minerRowsFixtures}
)

// stacked flow chart sums each part separately and recomputes weekly shares
const stackedWeekDays = [
    makeDay('2026-11-23', {rewards: numn(600), minerFees: numn(400)}),
    makeDay('2026-11-24', {rewards: numn(1_400), minerFees: numn(600)}),
    makeDay('2026-11-30', {rewards: numn(4_500), minerFees: numn(1_500)}),
]

export const ByWeekStackedParts = granularityStory('miner-income', stackedWeekDays, {g: 'week'}, async context => {
    const {canvasElement} = context
    await waitFor(() => expectLegibleAxes(canvasElement))
    const dataTable = [...canvasElement.querySelectorAll<HTMLElement>('table')].at(-1)!
    expect(columnTexts(dataTable, 'Date (UTC)')).toEqual(['2026-11-30~2026-12-06', '2026-11-23~2026-11-29'])
    expect(columnTexts(dataTable, 'Miner Income (NUMN)')).toEqual(['6,000', '3,000'])
    expect(columnTexts(dataTable, 'Block Production Rewards (%)')).toEqual(['4,500 (75.00%)', '2,000 (66.66%)'])
    expect(columnTexts(dataTable, 'Fees (%)')).toEqual(['1,500 (25.00%)', '1,000 (33.33%)'])
    expect(columnTexts(dataTable, 'Change')).toEqual(['+100.00%', '—'])
    expect(lastTooltipLines(canvasElement)[0][0]).toBe('2026-Week49(2026-11-30~2026-12-06 UTC)Miner Income6,000 NUMNBlock Production Rewards4,500 NUMN (75.00%)Fees1,500 NUMN (25.00%)')
    await tooltipsInView(context)
    const csv = chartCsv(chartBySlug('miner-income')!, stackedWeekDays, [], 18, 'NUMN', 'week')
    expect(csv).toBe(
        [
            'Date (UTC),Miner Income (NUMN),Block Production Rewards (NUMN),Block Production Rewards (%),Fees (NUMN),Fees (%),Change',
            '2026-11-30~2026-12-06,6000,4500,75.00%,1500,25.00%,+100.00%',
            '2026-11-23~2026-11-29,3000,2000,66.66%,1000,33.33%,',
        ].join('\r\n') + '\r\n'
    )
})

// ISO week-year rollover across Dec 29..Jan 4 (52-week year 2025 and 53-week year 2026)
const isoBoundaryDays = [
    makeDay('2025-12-29', {blocks: 100}),
    makeDay('2026-01-01', {blocks: 200}),
    makeDay('2026-12-28', {blocks: 300}),
    makeDay('2027-01-01', {blocks: 400}),
    makeDay('2027-01-04', {blocks: 500}),
]

export const IsoYearBoundary = granularityStory(
    'blocks',
    isoBoundaryDays,
    {g: 'week', r: 'all'},
    async ({canvasElement}) => {
        await waitFor(() => expectLegibleAxes(canvasElement))
        expect(categoriesIn(canvasElement)[0]).toEqual(['2026-Week1', '2026-Week53', '2027-Week1'])
        expect(columnTexts(canvasElement, 'Date (UTC)')).toEqual(['2027-01-04~2027-01-10', '2026-12-28~2027-01-03', '2025-12-29~2026-01-04'])
        expect(columnTexts(canvasElement, 'Blocks Produced')).toEqual(['500', '700', '300'])
        expect(columnTexts(canvasElement, 'Change')).toEqual(['−28.57%', '—', '—'])
    },
    {headAt: '2027-01-04T12:00:00.000Z'}
)

// mid-week custom range snaps to complete ISO weeks and preserves after, before, and g on CSV and pager links
const snapDays = [
    makeDay('2026-11-09', {blocks: 500}),
    makeDay('2026-11-15', {blocks: 500}),
    makeDay('2026-11-16', {blocks: 600}),
    makeDay('2026-11-22', {blocks: 600}),
    makeDay('2026-11-23', {blocks: 900}),
    makeDay('2026-11-29', {blocks: 900}),
]

export const CustomRangeBoundarySnap = granularityStory(
    'blocks',
    snapDays,
    {after: '2026-11-18', before: '2026-11-25', g: 'week'},
    async ({canvas, canvasElement}) => {
        await waitFor(() => expectLegibleAxes(canvasElement))
        expect(columnTexts(canvasElement, 'Date (UTC)')).toEqual(['2026-11-23~2026-11-29', '2026-11-16~2026-11-22'])
        expect(columnTexts(canvasElement, 'Blocks Produced')).toEqual(['1,800', '1,200'])
        expect(columnTexts(canvasElement, 'Change')).toEqual(['+50.00%', '+20.00%'])
        expect(canvas.getByRole('link', {name: 'Download CSV File'}).getAttribute('href')).toBe('/api/charts/blocks/csv?after=2026-11-18&before=2026-11-25&g=week')
        const pager = within(canvas.getByRole('navigation', {name: 'pagination'}))
        expect(pager.getByRole('link', {current: 'page'}).getAttribute('href')).toBe('/charts/blocks?after=2026-11-18&before=2026-11-25&g=week&page=1&size=20')
    }
)

// mid-month custom range snaps to full UTC months and rolls Jan priorAfter back to prior-year Dec
const monthSnapDays = [
    makeDay('2025-11-30', {blocks: 9_999}),
    makeDay('2025-12-01', {blocks: 400}),
    makeDay('2025-12-31', {blocks: 600}),
    makeDay('2026-01-01', {blocks: 500}),
    makeDay('2026-01-31', {blocks: 700}),
    makeDay('2026-02-01', {blocks: 900}),
    makeDay('2026-02-28', {blocks: 900}),
    makeDay('2026-03-01', {blocks: 9_999}),
]

export const CustomRangeMonthlySnap = granularityStory(
    'blocks',
    monthSnapDays,
    {after: '2026-01-15', before: '2026-02-10', g: 'month'},
    async ({canvas, canvasElement}) => {
        await waitFor(() => expectLegibleAxes(canvasElement))
        expect(categoriesIn(canvasElement)[0]).toEqual(['2026-01', '2026-02'])
        expect(columnTexts(canvasElement, 'Date (UTC)')).toEqual(['2026-02', '2026-01'])
        expect(columnTexts(canvasElement, 'Blocks Produced')).toEqual(['1,800', '1,200'])
        expect(columnTexts(canvasElement, 'Change')).toEqual(['+50.00%', '+20.00%'])
        const csvLink = canvas.getByRole('link', {name: 'Download CSV File'})
        expect(csvLink.getAttribute('href')).toBe('/api/charts/blocks/csv?after=2026-01-15&before=2026-02-10&g=month')
        expect(csvLink.getAttribute('download')).toBe('blocks-month.csv')
        const pager = within(canvas.getByRole('navigation', {name: 'pagination'}))
        expect(pager.getByRole('link', {current: 'page'}).getAttribute('href')).toBe('/charts/blocks?after=2026-01-15&before=2026-02-10&g=month&page=1&size=20')
    },
    {headAt: '2026-03-31T12:00:00.000Z'}
)

// single weekly bucket paints a lone dot on a stock line chart and uses singular record count
const oneWeekStockDays = [makeDay('2026-11-30', {accountsTotal: 200}), makeDay('2026-12-02', {accountsTotal: 250})]

export const OneWeekStock = granularityStory('accounts', oneWeekStockDays, {g: 'week'}, async context => {
    const {canvas, canvasElement} = context
    await waitFor(() => expectLegibleAxes(canvasElement))
    await lonePointsPainted(context)
    expect(categoriesIn(canvasElement)[0]).toEqual(['2026-Week49'])
    expect(canvas.getByText(/record in total/)).toHaveTextContent('1 record in total')
    expect(columnTexts(canvasElement, 'Date (UTC)')).toEqual(['2026-11-30~2026-12-06'])
    expect(columnTexts(canvasElement, 'Total Accounts')).toEqual(['250'])
    expect(columnTexts(canvasElement, 'Change')).toEqual(['—'])
    expectPagersFit(canvasElement)
})

// weekly pagination across 25 weeks preserves g in page links and computes Change across the page break
const twentyFiveWeeks = Array.from({length: 25}, (_, i) => {
    const monday = shiftDay('2026-11-30', -7 * (24 - i))
    return makeDay(monday, {blocks: i === 5 ? 150 : 100})
})

export const ByWeekPaginated = granularityStory('blocks', twentyFiveWeeks, {g: 'week', page: '2', size: '10'}, async ({canvas, canvasElement}) => {
    await waitFor(() => expectLegibleAxes(canvasElement))
    expect(canvas.getByText(/records in total/)).toHaveTextContent('25 records in total')
    const dates = columnTexts(canvasElement, 'Date (UTC)')
    expect(dates).toHaveLength(10)
    expect(dates[9]).toBe(`${shiftDay('2026-11-30', -7 * 19)}~${shiftDay('2026-11-30', -7 * 19 + 6)}`)
    expect(columnTexts(canvasElement, 'Change')[9]).toBe('+50.00%')
    const pager = within(canvas.getByRole('navigation', {name: 'pagination'}))
    expect(pager.getByRole('link', {name: /next/i}).getAttribute('href')).toBe('/charts/blocks?g=week&page=3&size=10')
    expectPagersFit(canvasElement)
})

// out-of-range page on bucketed table slices to empty rows while preserving chart, total count, and CSV link
export const OutOfRangeWeekPage = granularityStory('blocks', weekFlowDays, {g: 'week', page: '99'}, async ({canvas, canvasElement}) => {
    await waitFor(() => expectLegibleAxes(canvasElement))
    expect(categoriesIn(canvasElement)[0]).toEqual(['2026-Week45', '2026-Week47', '2026-Week48', '2026-Week49'])
    expect(canvas.getByRole('cell', {name: 'No Data'})).toBeVisible()
    expect(canvas.getByText(/records in total/)).toHaveTextContent('4 records in total')
    expect(canvas.getByRole('link', {name: 'Download CSV File'}).getAttribute('href')).toBe('/api/charts/blocks/csv?g=week')
    expectPagersFit(canvasElement)
})

// reversed bounds inside the same ISO week must skip weekly snapping and stay empty
export const ReversedSameWeekRange = granularityStory('blocks', weekFlowDays, {after: '2026-11-26', before: '2026-11-24', g: 'week'}, async ({canvas, canvasElement}) => {
    expect(granularityNav(canvasElement).getByRole('link', {current: 'page'})).toHaveTextContent('By Week')
    expect(canvas.getByRole('button', {name: '2026-11-26 to 2026-11-24'})).toHaveAttribute('data-active', 'true')
    expect(canvas.getByText('No data in this range.')).toBeVisible()
    expect(canvas.getByRole('cell', {name: 'No Data'})).toBeVisible()
    expect(canvas.queryByRole('link', {name: 'Download CSV File'})).toBeNull()
    expect(canvas.queryByRole('navigation', {name: 'pagination'})).toBeNull()
})

// custom range outside history empties weekly chart and table without hiding KPI tiles
export const EmptyWeekRange = granularityStory('blocks', threeDays, {after: '2025-01-01', before: '2025-01-10', g: 'week'}, async ({canvas, canvasElement}) => {
    expect(canvas.getByText('No data in this range.')).toBeVisible()
    expect(canvas.getByRole('cell', {name: 'No Data'})).toBeVisible()
    expect(canvas.queryByRole('link', {name: 'Download CSV File'})).toBeNull()
    expect(canvas.queryByRole('navigation', {name: 'pagination'})).toBeNull()
    expect(kpiRows(canvasElement)[0]).toEqual(['Yesterday', '120', '+20.00%'])
})
