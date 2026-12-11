import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, waitFor} from 'storybook/test'
import {GREEN, RED, tint} from '@/lib/chartColors'
import {chartBySlug, chartCsv, shiftDay} from '@/lib/charts'
import {approxParts, fmtBalance} from '@/lib/format'
import {GENESIS_HASH, GENESIS_ISSUANCE, HEAD, numn} from '../../../../../mock/fixtures.js'
import {DAILY} from '../../../../../mock/fixtures/home.js'
import {cardsFit, categoriesIn, columnTexts, expectFits, expectLegibleAxes, expectPagersFit, filledSpans, lastTooltipLines, legendsIn, lonePointsPainted, tooltipsInView, yPixel} from '../../../../.storybook/fit'
import {pageMeta, pageStory} from '../../../../.storybook/page'
import ChartPage from './page'
import {chart, checked, dailyMock, expectKpisFit, expectLegendToggle, FIRST, kpiRows, NONE, type Day, type Play} from './page.stories.helpers'

export default {title: 'Pages/Charts/Net Issuance', ...pageMeta(ChartPage)}

const HEAD_DAY = '2026-12-03'
const HEAD_AT = `${HEAD_DAY}T00:12:00.000Z`
const GENESIS = numn(600_000_000)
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

function netIssuanceStory(days: Day[], play?: Play, searchParams: Record<string, string> = {}, genesis = GENESIS): StoryObj {
    return {
        ...pageStory(
            {
                blocks: ({where}: {where?: {height_eq?: number}}) =>
                    where?.height_eq === 0 ? [{height: 0, hash: GENESIS_HASH, issuanceTotal: genesis}] : [{height: HEAD, timestamp: HEAD_AT, specVersion: 10000}],
                ...dailyMock(days),
            },
            {params: {slug: 'issuance-change'}, searchParams}
        ),
        play: async context => {
            await play?.(context)
            expectFits(context.canvasElement)
            await cardsFit(context)
        },
    }
}

export const Empty = checked(chart('issuance-change', NONE), ({canvas, canvasElement}) => {
    expect(canvasElement.querySelector('[data-slot=chart-kpis]')).toBeNull()
    expect(canvas.getByText('No data in this range.')).toBeVisible()
    expect(canvas.getByRole('cell', {name: 'No Data'})).toBeVisible()
    expect(canvas.queryByRole('link', {name: 'Download CSV File'})).toBeNull()
})

// single day uses genesis issuance as baseline and paints the overlay dot on top of the bar
export const OneDay = checked(chart('issuance-change', FIRST), async context => {
    const {canvasElement} = context
    await waitFor(() => expectLegibleAxes(canvasElement))
    await lonePointsPainted(context)
    expect(legendsIn(canvasElement)[0]).toEqual(['Net Increase', 'Block Production Rewards'])
    const expected = BigInt(FIRST[0].issuanceTotal) - BigInt(GENESIS_ISSUANCE)
    expect(expected).toBe(BigInt(FIRST[0].rewards))
    expect(columnTexts(canvasElement, 'Date (UTC)')).toEqual([FIRST[0].id])
    expect(columnTexts(canvasElement, 'Net Increase (NUMN)')).toEqual([`+${fmtBalance(expected, 18)}`])
    expect(columnTexts(canvasElement, 'Block Production Rewards (NUMN)')).toEqual([fmtBalance(FIRST[0].rewards, 18)])
    expect(columnTexts(canvasElement, 'Change')).toEqual(['—'])
    const netTip = approxParts(expected, 18, 'NUMN', true)
    const rewTip = approxParts(FIRST[0].rewards, 18, 'NUMN', false)
    expect(lastTooltipLines(canvasElement)[0]).toEqual([
        `${FIRST[0].id} (UTC)`,
        `Net Increase ${netTip.exact ? '' : '≈'}${netTip.figure}`,
        `Block Production Rewards ${rewTip.exact ? '' : '≈'}${rewTip.figure}`,
    ])
})

export const ManyDays = checked(chart('issuance-change', DAILY), async context => {
    const {canvas, canvasElement} = context
    expect(kpiRows(canvasElement).map(r => r[0])).toEqual(['Yesterday', '30d', '90d', '365d'])
    expectKpisFit(canvasElement)
    expect(legendsIn(canvasElement)[0]).toEqual(['Net Increase', 'Block Production Rewards'])
    expect(canvas.getByRole('link', {name: 'Download CSV File'}).getAttribute('href')).toBe('/api/charts/issuance-change/csv')
    expectPagersFit(canvasElement)
    await tooltipsInView(context)
})

// covers inflation, partial burn, deflation, negative-prior Change guard, zero net, and 1-planck deflation
const precisionDays = [
    makeDay('2026-11-28', {issuanceTotal: numn(600_100_000), rewards: numn(100_000)}),
    makeDay('2026-11-29', {issuanceTotal: numn(600_160_000), rewards: numn(100_000)}),
    makeDay('2026-11-30', {issuanceTotal: numn(600_120_000), rewards: numn(100_000)}),
    makeDay('2026-12-01', {issuanceTotal: numn(600_220_000), rewards: numn(100_000)}),
    makeDay('2026-12-02', {issuanceTotal: numn(600_220_000), rewards: numn(100_000)}),
    makeDay('2026-12-03', {issuanceTotal: String(BigInt(numn(600_220_000)) - 1n), rewards: numn(50_000)}),
]

const POS_BAR = tint(GREEN, 0.55)
const NEG_BAR = tint(RED, 0.65)
const barCount = (root: Element, fill: string, positive: boolean) => {
    const zeroY = yPixel(root, 0, 0)
    return filledSpans(root, fill)[0].filter(([top, bottom]) =>
        positive ? top < zeroY - 0.5 && Math.abs(bottom - zeroY) <= 1 : bottom > zeroY + 0.5 && Math.abs(top - zeroY) <= 1
    ).length
}

export const DeflationAndBurnPrecision = netIssuanceStory(precisionDays, async context => {
    const {canvasElement} = context
    await waitFor(() => expectLegibleAxes(canvasElement))
    expect(legendsIn(canvasElement)[0]).toEqual(['Net Increase', 'Block Production Rewards'])
    expect(barCount(canvasElement, POS_BAR, true)).toBe(3)
    expect(barCount(canvasElement, NEG_BAR, false)).toBe(1)
    await expectLegendToggle(canvasElement, 'Block Production Rewards')
    expect(lastTooltipLines(canvasElement)[0]).toEqual([
        '2026-12-03 (UTC)',
        'Net Increase ≈−0 NUMN',
        'Block Production Rewards 50K NUMN',
    ])
    await tooltipsInView(context)
    expect(kpiRows(canvasElement)[0]).toEqual(['Yesterday', '0 NUMN', '−100.00%'])
    expect(kpiRows(canvasElement)[1]).toEqual(['30d', '+220K NUMN', '—'])
    expect(columnTexts(canvasElement, 'Date (UTC)')).toEqual([
        '2026-12-03',
        '2026-12-02',
        '2026-12-01',
        '2026-11-30',
        '2026-11-29',
        '2026-11-28',
    ])
    expect(columnTexts(canvasElement, 'Net Increase (NUMN)')).toEqual([
        '−0.000000000000000001',
        '0',
        '+100,000',
        '−40,000',
        '+60,000',
        '+100,000',
    ])
    expect(columnTexts(canvasElement, 'Block Production Rewards (NUMN)')).toEqual([
        '50,000',
        '100,000',
        '100,000',
        '100,000',
        '100,000',
        '100,000',
    ])
    expect(columnTexts(canvasElement, 'Change')).toEqual(['—', '−100.00%', '—', '−166.66%', '−40.00%', '—'])

    const csv = chartCsv(chartBySlug('issuance-change')!, [...precisionDays].reverse(), [], 18, 'NUMN', 'day', undefined, {genesisIssuance: BigInt(GENESIS)})
    expect(csv).toBe(
        [
            'Date (UTC),Net Increase (NUMN),Block Production Rewards (NUMN),Change',
            '2026-12-03,-0.000000000000000001,50000,',
            '2026-12-02,0,100000,-100.00%',
            '2026-12-01,+100000,100000,',
            '2026-11-30,-40000,100000,-166.66%',
            '2026-11-29,+60000,100000,-40.00%',
            '2026-11-28,+100000,100000,',
        ].join('\r\n') + '\r\n'
    )
})

// weekly and monthly telescoping diffs across partial burn and deflation periods
const bucketDaysData = [
    // Week 44 (2026-10-26..2026-11-01): +200K net, 300K rewards
    makeDay('2026-10-28', {issuanceTotal: numn(600_100_000), rewards: numn(150_000)}),
    makeDay('2026-11-01', {issuanceTotal: numn(600_200_000), rewards: numn(150_000)}),
    // Week 45 (2026-11-02..2026-11-08): -50K net, 200K rewards
    makeDay('2026-11-02', {issuanceTotal: numn(600_250_000), rewards: numn(100_000)}),
    makeDay('2026-11-08', {issuanceTotal: numn(600_150_000), rewards: numn(100_000)}),
    // Week 46 (2026-11-09..2026-11-15): +150K net, 200K rewards
    makeDay('2026-11-09', {issuanceTotal: numn(600_200_000), rewards: numn(100_000)}),
    makeDay('2026-11-15', {issuanceTotal: numn(600_300_000), rewards: numn(100_000)}),
]

export const ByWeekAndMonth = netIssuanceStory(
    bucketDaysData,
    async ({canvas, canvasElement}) => {
        await waitFor(() => expectLegibleAxes(canvasElement))
        expect(categoriesIn(canvasElement)[0]).toEqual(['2026-Week44', '2026-Week45', '2026-Week46'])
        const csvLink = canvas.getByRole('link', {name: 'Download CSV File'})
        expect(csvLink.getAttribute('href')).toBe('/api/charts/issuance-change/csv?r=all&g=week')
        expect(csvLink.getAttribute('download')).toBe('issuance-change-week.csv')
        expect(columnTexts(canvasElement, 'Date (UTC)')).toEqual(['2026-11-09~2026-11-15', '2026-11-02~2026-11-08', '2026-10-26~2026-11-01'])
        expect(columnTexts(canvasElement, 'Net Increase (NUMN)')).toEqual(['+150,000', '−50,000', '+200,000'])
        expect(columnTexts(canvasElement, 'Block Production Rewards (NUMN)')).toEqual(['200,000', '200,000', '300,000'])
        expect(columnTexts(canvasElement, 'Change')).toEqual(['—', '−125.00%', '—'])

        const def = chartBySlug('issuance-change')!
        const ctx = {genesisIssuance: BigInt(GENESIS)}
        expect(chartCsv(def, bucketDaysData, [], 18, 'NUMN', 'week', undefined, ctx)).toBe(
            [
                'Date (UTC),Net Increase (NUMN),Block Production Rewards (NUMN),Change',
                '2026-11-09~2026-11-15,+150000,200000,',
                '2026-11-02~2026-11-08,-50000,200000,-125.00%',
                '2026-10-26~2026-11-01,+200000,300000,',
            ].join('\r\n') + '\r\n'
        )
        expect(chartCsv(def, bucketDaysData, [], 18, 'NUMN', 'month', undefined, ctx)).toBe(
            [
                'Date (UTC),Net Increase (NUMN),Block Production Rewards (NUMN),Change',
                '2026-11,+200000,550000,+100.00%',
                '2026-10,+100000,150000,',
            ].join('\r\n') + '\r\n'
        )
    },
    {g: 'week', r: 'all'}
)

// custom daily window past day 0 uses the two prior rows for both oldest Net Increase and its Change
const customWindowDays = [
    makeDay('2026-11-29', {issuanceTotal: numn(601_000_000), rewards: numn(100_000)}),
    makeDay('2026-11-30', {issuanceTotal: numn(601_100_000), rewards: numn(100_000)}),
    makeDay('2026-12-01', {issuanceTotal: numn(601_250_000), rewards: numn(150_000)}),
    makeDay('2026-12-02', {issuanceTotal: numn(601_400_000), rewards: numn(150_000)}),
]

export const CustomDailyWindowPrior = netIssuanceStory(
    customWindowDays,
    ({canvasElement}) => {
        expect(columnTexts(canvasElement, 'Date (UTC)')).toEqual(['2026-12-02', '2026-12-01'])
        expect(columnTexts(canvasElement, 'Net Increase (NUMN)')).toEqual(['+150,000', '+150,000'])
        expect(columnTexts(canvasElement, 'Change')).toEqual(['0.00%', '+50.00%'])
    },
    {after: '2026-12-01', before: '2026-12-02'}
)

// custom weekly window past day 0 relies on priorClose (2026-11-08) to telescope the prior week's diff
const customWeeklyDays = [
    makeDay('2026-11-08', {issuanceTotal: numn(600_500_000), rewards: numn(50_000)}),
    makeDay('2026-11-10', {issuanceTotal: numn(600_550_000), rewards: numn(60_000)}),
    makeDay('2026-11-15', {issuanceTotal: numn(600_600_000), rewards: numn(60_000)}),
    makeDay('2026-11-17', {issuanceTotal: numn(600_680_000), rewards: numn(80_000)}),
    makeDay('2026-11-22', {issuanceTotal: numn(600_750_000), rewards: numn(80_000)}),
    makeDay('2026-11-24', {issuanceTotal: numn(600_720_000), rewards: numn(50_000)}),
    makeDay('2026-11-29', {issuanceTotal: numn(600_690_000), rewards: numn(50_000)}),
]

export const CustomWeeklyWindowPrior = netIssuanceStory(
    customWeeklyDays,
    async ({canvasElement}) => {
        await waitFor(() => expectLegibleAxes(canvasElement))
        expect(categoriesIn(canvasElement)[0]).toEqual(['2026-Week47', '2026-Week48'])
        expect(columnTexts(canvasElement, 'Date (UTC)')).toEqual(['2026-11-23~2026-11-29', '2026-11-16~2026-11-22'])
        expect(columnTexts(canvasElement, 'Net Increase (NUMN)')).toEqual(['−60,000', '+150,000'])
        expect(columnTexts(canvasElement, 'Block Production Rewards (NUMN)')).toEqual(['100,000', '160,000'])
        expect(columnTexts(canvasElement, 'Change')).toEqual(['−140.00%', '+50.00%'])
    },
    {after: '2026-11-16', before: '2026-11-29', g: 'week'}
)

// 732 days with back=731 omitted so kpiPrior (back=732) must supply the previous 365d baseline;
// yesterday and 30d are net deflation while 90d and 365d are net inflation
const kpi730Days = buildDays(733, back => {
    if (back === 731) return null
    if (back === 732) return {issuanceTotal: numn(600_000_000), rewards: numn(100_000)}
    if (back > 366) return {issuanceTotal: numn(610_000_000), rewards: numn(100_000)}
    if (back === 366) return {issuanceTotal: numn(620_000_000), rewards: numn(100_000)}
    if (back > 180) return {issuanceTotal: numn(630_000_000), rewards: numn(100_000)}
    if (back > 90) return {issuanceTotal: numn(640_000_000), rewards: numn(100_000)}
    if (back > 60) return {issuanceTotal: numn(645_000_000), rewards: numn(100_000)}
    if (back > 30) return {issuanceTotal: numn(650_000_000), rewards: numn(100_000)}
    if (back > 3) return {issuanceTotal: numn(649_000_000), rewards: numn(100_000)}
    if (back === 3) return {issuanceTotal: numn(647_000_000), rewards: numn(100_000)}
    if (back === 2) return {issuanceTotal: numn(648_000_000), rewards: numn(100_000)}
    if (back === 1) return {issuanceTotal: numn(646_000_000), rewards: numn(100_000)}
    return {issuanceTotal: numn(656_000_000), rewards: numn(100_000)}
})

export const KpiFullHistoryAndDeflation = netIssuanceStory(kpi730Days, async ({canvasElement}) => {
    await waitFor(() => expectLegibleAxes(canvasElement))
    expect(kpiRows(canvasElement)).toEqual([
        ['Yesterday', '−2M NUMN', '−300.00%'],
        ['30d', '−4M NUMN', '−180.00%'],
        ['90d', '+6M NUMN', '−40.00%'],
        ['365d', '+26M NUMN', '+30.00%'],
    ])
    expectKpisFit(canvasElement)
})

const onlyHeadDay = [makeDay(HEAD_DAY, {issuanceTotal: numn(600_080_000), rewards: numn(80_000)})]

export const InProgressOnly = netIssuanceStory(onlyHeadDay, ({canvasElement}) => {
    expect(canvasElement.querySelector('[data-slot=chart-kpis]')).toBeNull()
    expect(columnTexts(canvasElement, 'Date (UTC)')).toEqual([HEAD_DAY])
    expect(columnTexts(canvasElement, 'Net Increase (NUMN)')).toEqual(['+80,000'])
})

export const RangeIndependent = netIssuanceStory(
    precisionDays,
    ({canvas, canvasElement}) => {
        expect(canvas.getByText('No data in this range.')).toBeVisible()
        expect(canvas.getByRole('cell', {name: 'No Data'})).toBeVisible()
        expect(kpiRows(canvasElement)[0]).toEqual(['Yesterday', '0 NUMN', '−100.00%'])
    },
    {after: shiftDay(HEAD_DAY, -400), before: shiftDay(HEAD_DAY, -395)}
)

// all-negative deflation series paints every bar red with zero green bars
const allNegativeDays = [
    makeDay('2026-11-30', {issuanceTotal: numn(599_900_000), rewards: numn(20_000)}),
    makeDay('2026-12-01', {issuanceTotal: numn(599_850_000), rewards: numn(20_000)}),
    makeDay('2026-12-02', {issuanceTotal: numn(599_770_000), rewards: numn(20_000)}),
    makeDay('2026-12-03', {issuanceTotal: numn(599_750_000), rewards: numn(20_000)}),
]

export const AllNegativeDeflation = netIssuanceStory(allNegativeDays, async context => {
    const {canvasElement} = context
    await waitFor(() => expectLegibleAxes(canvasElement))
    expect(barCount(canvasElement, NEG_BAR, false)).toBe(4)
    expect(barCount(canvasElement, POS_BAR, true)).toBe(0)
    expect(kpiRows(canvasElement)[0]).toEqual(['Yesterday', '−80K NUMN', '—'])
    await tooltipsInView(context)
})

// extreme positive and negative asymmetry keeps both red and green bars legible and tooltips in view
const asymmetricDays = [
    makeDay('2026-11-30', {issuanceTotal: numn(700_000_000), rewards: numn(100_000)}),
    makeDay('2026-12-01', {issuanceTotal: numn(699_999_990), rewards: numn(100_000)}),
    makeDay('2026-12-02', {issuanceTotal: numn(599_999_990), rewards: numn(100_000)}),
    makeDay('2026-12-03', {issuanceTotal: numn(600_000_090), rewards: numn(100_000)}),
]

export const ExtremeAsymmetry = netIssuanceStory(asymmetricDays, async context => {
    const {canvasElement} = context
    await waitFor(() => expectLegibleAxes(canvasElement))
    expect(barCount(canvasElement, POS_BAR, true)).toBeGreaterThanOrEqual(1)
    expect(barCount(canvasElement, NEG_BAR, false)).toBeGreaterThanOrEqual(1)
    expectKpisFit(canvasElement)
    await tooltipsInView(context)
})

// zero net change and zero rewards post-emission keeps flat zero axes legible
const allZeroPostEmission = buildDays(5, () => ({issuanceTotal: GENESIS, rewards: '0'}))

export const AllZeroPostEmission = netIssuanceStory(allZeroPostEmission, async context => {
    const {canvasElement} = context
    await waitFor(() => expectLegibleAxes(canvasElement))
    expect(kpiRows(canvasElement)[0]).toEqual(['Yesterday', '0 NUMN', '—'])
    expect(lastTooltipLines(canvasElement)[0]).toEqual([`${HEAD_DAY} (UTC)`, 'Net Increase 0 NUMN', 'Block Production Rewards 0 NUMN'])
    await tooltipsInView(context)
})
