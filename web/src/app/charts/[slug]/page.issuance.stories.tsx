import type {StoryObj} from '@storybook/nextjs-vite'
import * as echarts from 'echarts'
import {expect, screen, waitFor} from 'storybook/test'
import {annualizedInflationRate, shiftDay} from '@/lib/charts'
import {fmtPctMove} from '@/lib/format'
import {chainInfo, GENESIS_HASH, HEAD, headUnder, numn} from '../../../../../mock/fixtures.js'
import {DAILY} from '../../../../../mock/fixtures/home.js'
import {axisTexts, cardsFit, expectFits, expectLegibleAxes, lastTooltipLines, legendsIn, tooltipsInView} from '../../../../.storybook/fit'
import {pageMeta, pageStory} from '../../../../.storybook/page'
import ChartPage from './page'
import {chart, checked, dailyMock, expectKpisFit, expectLegendToggle, FIRST, kpiRows, NONE, type Day, type Play} from './page.stories.helpers'

const HALVING = 12_500_000
const HEAD_DAY = '2026-12-03'
const HEAD_AT = `${HEAD_DAY}T10:54:46.000Z`
// exact pallet_reward cap for InitialReward = 16e18 and HalvingInterval = 12_500_000 plus 600M genesis
const FULL_SUPPLY = '999999983999999999700000000'
const TEMPLATE = DAILY[0]

export default {title: 'Pages/Charts/Total Issuance', ...pageMeta(ChartPage)}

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

function supplySummaryValues(root: HTMLElement): string[] {
    const box = root.querySelector<HTMLElement>('[data-slot=supply-next-period]')
    if (!box) return []
    return [...box.querySelectorAll<HTMLElement>('[data-slot=supply-summary-value]')].map(el => el.textContent!)
}

const supplyCard = (root: HTMLElement) => root.querySelector<HTMLElement>('[data-slot=supply-projection]')!

const supplyChartOf = (root: HTMLElement) =>
    echarts.getInstanceByDom(supplyCard(root).querySelector<HTMLElement>('[_echarts_instance_]')!)!

const supplyXTicks = (root: HTMLElement, pattern: RegExp) =>
    axisTexts(supplyCard(root))[0].find(labels => labels.length > 0 && labels.every(t => pattern.test(t)))

function expectSupplyFits(root: HTMLElement) {
    const card = supplyCard(root)
    const box = card.querySelector<HTMLElement>('[data-slot=supply-next-period]')
    if (!box) {
        expectFits(card)
        return
    }
    const cells = [...box.querySelectorAll<HTMLElement>('[data-slot=supply-summary-cell]')]
    expect(cells).toHaveLength(3)
    expectFits(card, ...cells)
    const tops = new Set(cells.map(c => Math.round(c.getBoundingClientRect().top)))
    expect(tops.size).toBe(box.parentElement!.clientWidth >= 680 ? 1 : 3)
}

function supplyStory(height: number, days: Day[], play: Play, searchParams: Record<string, string> = {}): StoryObj {
    return {
        ...pageStory(
            {
                blocks: ({where}: {where?: {height_eq?: number}}) =>
                    where?.height_eq === 0 ? [{height: 0, hash: GENESIS_HASH}] : [{height, timestamp: HEAD_AT, specVersion: 10000}],
                ...dailyMock(days),
            },
            {params: {slug: 'issuance'}, searchParams}
        ),
        play: async context => {
            await play(context)
            expectFits(context.canvasElement)
            await cardsFit(context)
        },
    }
}

export const Empty = checked(chart('issuance', NONE), ({canvas}) => {
    expect(canvas.getByText('No supply data available.')).toBeVisible()
    expect(canvas.getByText('No data in this range.')).toBeVisible()
    expect(canvas.queryByRole('button', {name: 'Chart menu'})).toBeNull()
})

export const OneDay = chart('issuance', FIRST)

export const HalvingDuringBurnPeriod: StoryObj = {
    ...pageStory(
        {...headUnder(10400), chainInfos: [{...chainInfo, totalBondedEscrow: '0', burnUntil: 4_942_748}], ...dailyMock(DAILY)},
        {params: {slug: 'issuance'}, searchParams: {}}
    ),
    play: async ({canvasElement, userEvent}) => {
        const summary = supplyCard(canvasElement).querySelector('[data-slot=supply-next-period]')!
        expect(summary).toHaveTextContent('Reduction50%')
        await userEvent.hover(summary.querySelectorAll('svg')[2])
        await expect(await screen.findByRole('tooltip')).toHaveTextContent('Percentage decrease in the gross block reward')
    },
}

export const ManyDays = checked(chart('issuance', DAILY), async context => {
    const {canvasElement} = context
    await waitFor(() => expectLegibleAxes(canvasElement))
    expect(kpiRows(canvasElement).map(r => r[0])).toEqual(['Yesterday', 'Annualized Inflation Rate', '30d', '90d', '365d'])
    expectKpisFit(canvasElement)
    expect(legendsIn(supplyCard(canvasElement))[0]).toEqual(['Actual issuance', 'Actual supply', 'Planned issuance', 'Projected supply'])
    expectSupplyFits(canvasElement)
    await tooltipsInView(context)
})

// issuance near ten billion coins, more millionths of a coin than a float
// holds exactly, the latest days one planck short of ten billion
const tenBillions = DAILY.map(d => ({...d, issuanceTotal: String(BigInt(d.issuanceTotal) + 9_397_000_000n * 10n ** 18n)}))
const justUnderTenBillion = [
    ...tenBillions.slice(0, -2),
    {...tenBillions.at(-2)!, issuanceTotal: '9999999999999999999999999999'},
    {...tenBillions.at(-1)!, issuanceTotal: '9999999999999999999999999999'},
]

export const PastFloat = checked(chart('issuance', justUnderTenBillion), async ({canvasElement}) => {
    expect(kpiRows(canvasElement)[0].slice(0, 2)).toEqual(['Yesterday', '≈9.99B NUMN'])
    const tips = lastTooltipLines(canvasElement)
    expect(tips[0]).toContain('Actual supply ≈9.99B NUMN')
    expect(tips[1]).toContain('Issuance ≈9.99B NUMN')
})

const pinnedFirstEra = [
    makeDay('2026-12-01', {blocks: 8_640, issuanceTotal: numn(610_860_000)}),
    makeDay('2026-12-02', {blocks: 8_640, issuanceTotal: numn(611_000_000)}),
    makeDay('2026-12-03', {blocks: 4_029, tsLast: HEAD_AT, issuanceTotal: numn(611_144_560)}),
]

export const FirstEraSchedule = supplyStory(696_535, pinnedFirstEra, async context => {
    const {canvasElement} = context
    await waitFor(() => expectLegibleAxes(canvasElement))
    await cardsFit(context)
    expect(supplySummaryValues(canvasElement)).toEqual(['≈25.24M NUMN / year', '2030-08-30 - 2034-08-16', '50%'])
    expect(legendsIn(supplyCard(canvasElement))[0]).toEqual(['Actual issuance', 'Actual supply', 'Planned issuance', 'Projected supply'])
    expectSupplyFits(canvasElement)
    expect(lastTooltipLines(supplyCard(canvasElement), 'Planned issuance')[0]).toEqual([
        '2050-01-01 (UTC)',
        'Planned issuance ≈1.57M NUMN / year',
        'Projected supply ≈993.01M NUMN',
    ])
    await tooltipsInView(context)
    await expectLegendToggle(supplyCard(canvasElement), 'Planned issuance')
    await expectLegendToggle(supplyCard(canvasElement), 'Projected supply')

    const supplyChart = supplyChartOf(canvasElement)
    expect(supplyXTicks(canvasElement, /^\d{4}$/)).toBeDefined()
    supplyChart.dispatchAction({type: 'dataZoom', startValue: Date.UTC(2027, 0, 1), endValue: Date.UTC(2027, 6, 1)})
    await waitFor(() => {
        expect(supplyXTicks(canvasElement, /^\d{4}-\d{2}$/)).toBeDefined()
        expectLegibleAxes(supplyCard(canvasElement))
    })
    supplyChart.dispatchAction({type: 'dataZoom', startValue: Date.UTC(2027, 0, 1), endValue: Date.UTC(2027, 0, 31)})
    await waitFor(() => {
        expect(supplyXTicks(canvasElement, /^\d{4}-\d{2}-\d{2}$/)).toBeDefined()
        expectLegibleAxes(supplyCard(canvasElement))
    })
    supplyChart.dispatchAction({type: 'dataZoom', start: 0, end: 100})
    await waitFor(() => expect(supplyXTicks(canvasElement, /^\d{4}$/)).toBeDefined())
})

// history crossing the first halving steps Actual issuance down from 50.49M to 25.24M
const crossingFirstHalving = [
    makeDay('2026-12-01', {blocks: 8_640, issuanceTotal: numn(799_861_760)}),
    makeDay('2026-12-02', {blocks: 8_640, issuanceTotal: numn(799_999_984)}),
    makeDay('2026-12-03', {blocks: 8_640, tsLast: HEAD_AT, issuanceTotal: numn(800_069_104)}),
]

export const SecondEra = supplyStory(HALVING + 8_640, crossingFirstHalving, async context => {
    const {canvasElement} = context
    await waitFor(() => expectLegibleAxes(canvasElement))
    expect(supplySummaryValues(canvasElement)).toEqual(['≈12.62M NUMN / year', '2030-11-18 - 2034-11-03', '50%'])
    expect(legendsIn(supplyCard(canvasElement))[0]).toEqual(['Actual issuance', 'Actual supply', 'Planned issuance', 'Projected supply'])
    expectSupplyFits(canvasElement)

    const supplyChart = supplyChartOf(canvasElement)
    const actualSeries = (supplyChart.getOption().series as {name?: string; data: [number, number][]}[]).find(s => s.name === 'Actual issuance')!
    expect(actualSeries.data.map(p => p[1])).toEqual([50_492_160, 25_246_080, 25_246_080])

    supplyChart.dispatchAction({type: 'dataZoom', startValue: Date.parse('2026-12-01T23:59:55.000Z'), endValue: Date.parse(HEAD_AT)})
    await waitFor(() => expect(supplyXTicks(canvasElement, /^\d{4}-\d{2}-\d{2}$/)).toBeDefined())
    supplyChart.setOption({tooltip: {transitionDuration: 0}})
    supplyChart.dispatchAction({type: 'showTip', seriesIndex: 0, dataIndex: 0})
    expect([...supplyCard(canvasElement).querySelector('[data-chart-tip]')!.children].map(el => el.textContent)).toEqual([
        '2026-12-01 (UTC)',
        'Actual issuance ≈50.49M NUMN / year',
        'Actual supply ≈799.86M NUMN',
    ])
    expect(lastTooltipLines(supplyCard(canvasElement), 'Actual issuance')[0]).toEqual([
        '2026-12-03 (UTC)',
        'Actual issuance ≈25.24M NUMN / year',
        'Actual supply ≈800.06M NUMN',
    ])
    supplyChart.dispatchAction({type: 'dataZoom', start: 0, end: 100})
    await waitFor(() => expect(supplyXTicks(canvasElement, /^\d{4}$/)).toBeDefined())
    await tooltipsInView(context)
})

// 63rd halving pays 1 planck per block, next halving drops issuance rate to zero permanently
const lastPayingDays = [
    makeDay('2026-12-02', {blocks: 8_640, issuanceTotal: String(BigInt(FULL_SUPPLY) - BigInt(HALVING))}),
    makeDay('2026-12-03', {blocks: 8_640, tsLast: HEAD_AT, issuanceTotal: String(BigInt(FULL_SUPPLY) - BigInt(HALVING - 8_640))}),
]

export const LastPayingEra = supplyStory(63 * HALVING, lastPayingDays, async context => {
    const {canvasElement} = context
    await waitFor(() => expectLegibleAxes(canvasElement))
    expect(supplySummaryValues(canvasElement)).toEqual(['0 NUMN / year', 'From 2030-11-19', '100%'])
    expectSupplyFits(canvasElement)
    await tooltipsInView(context)
})

// 64th halving ends emission completely, hiding NextPeriodSummary and future projected series
const runOutDays = [
    makeDay('2026-12-02', {blocks: 8_640, issuanceTotal: FULL_SUPPLY}),
    makeDay('2026-12-03', {blocks: 8_640, tsLast: HEAD_AT, issuanceTotal: FULL_SUPPLY}),
]

export const RewardRunOut = supplyStory(64 * HALVING, runOutDays, async context => {
    const {canvasElement} = context
    await waitFor(() => expectLegibleAxes(canvasElement))
    expect(supplySummaryValues(canvasElement)).toEqual([])
    expect(legendsIn(supplyCard(canvasElement))[0]).toEqual(['Actual issuance', 'Actual supply'])
    expectSupplyFits(canvasElement)
    await tooltipsInView(context)
})

// a custom range outside history empties only the historical chart, keeping the Supply schedule intact
export const RangeIndependent = supplyStory(
    HEAD,
    pinnedFirstEra,
    async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('No data in this range.')).toBeInTheDocument()
        await waitFor(() => expectLegibleAxes(canvasElement))
        expect(supplySummaryValues(canvasElement)).toEqual(['≈25.24M NUMN / year', '2030-07-26 - 2034-07-12', '50%'])
        expect(legendsIn(supplyCard(canvasElement))[0]).toEqual(['Actual issuance', 'Actual supply', 'Planned issuance', 'Projected supply'])
        expectSupplyFits(canvasElement)
    },
    {after: '2025-01-01', before: '2025-01-05'}
)

// 30 completed days fall one day short of the 30-day span from baseDay to endDay
const shortHistory = buildDays(31, back => ({
    issuanceTotal: numn(600_000_000 + (30 - back) * 160_000),
}))

export const AnnualizedShortHistory = supplyStory(HEAD, shortHistory, ({canvasElement}) => {
    const rows = kpiRows(canvasElement)
    expect(rows[1]).toEqual(['Annualized Inflation Rate', '—', '—'])
    expect(rows[2]).toEqual(['30d', '—', '—'])
    expectKpisFit(canvasElement)
})

// 31 completed days (+4.8M over 600M in 30d -> +10.18% annualized) with partial head excluded
const inflation31 = buildDays(32, back => ({
    issuanceTotal: back === 0 ? numn(999_000_000) : numn(600_000_000 + (31 - back) * 160_000),
}))

export const AnnualizedInflation = supplyStory(HEAD, inflation31, ({canvasElement}) => {
    const rows = kpiRows(canvasElement)
    expect(rows[0]).toEqual(['Yesterday', '604.8M NUMN', '+0.02%'])
    expect(rows[1]).toEqual(['Annualized Inflation Rate', '+10.18%', 'Inflation · 30d'])
    expect(rows[2]).toEqual(['30d', '+4.8M NUMN', '+0.80%'])
    expectKpisFit(canvasElement)
})

// gap on day -30 falls back to day -31 (31-day span, 600M -> 597M -> −5.73% deflation)
const deflationGap = buildDays(33, back => {
    if (back === 31) return null
    if (back === 0) return {issuanceTotal: numn(999_000_000)}
    return {issuanceTotal: numn(600_000_000 - Math.min(30, 32 - back) * 100_000)}
})

export const AnnualizedDeflationAndGap = supplyStory(HEAD, deflationGap, ({canvasElement}) => {
    expect(kpiRows(canvasElement)[1]).toEqual(['Annualized Inflation Rate', '−5.73%', 'Deflation · 30d'])
    expectKpisFit(canvasElement)
    // precision boundaries beyond float mantissa and zero/total-burn cases
    expect(fmtPctMove(annualizedInflationRate(10n ** 28n, 10n ** 28n, 30)!, 1)).toBe('0.00%')
    expect(fmtPctMove(annualizedInflationRate(10n ** 28n, 10n ** 28n + 10n ** 12n, 30)!, 1)).toBe('<+0.01%')
    expect(fmtPctMove(annualizedInflationRate(10n ** 28n, 0n, 30)!, 1)).toBe('−100.00%')
    expect(annualizedInflationRate(0n, 10n ** 18n, 30)).toBeNull()
})

// unchanged issuance across the 30-day span renders the idle Stable variant
const stable31 = buildDays(32, back => ({
    issuanceTotal: back === 0 ? numn(999_000_000) : numn(600_000_000),
}))

export const AnnualizedStable = supplyStory(HEAD, stable31, async context => {
    const {canvas, canvasElement} = context
    await waitFor(() => expectLegibleAxes(canvasElement))
    const rows = kpiRows(canvasElement)
    expect(rows[0]).toEqual(['Yesterday', '600M NUMN', '0.00%'])
    expect(rows[1]).toEqual(['Annualized Inflation Rate', '0.00%', 'Stable · 30d'])
    expect(rows[2]).toEqual(['30d', '0 NUMN', '0.00%'])
    const note = canvas.getAllByText('Stable · 30d').find(el => el.checkVisibility())!
    expect(note).toHaveClass('text-dim')
    expectKpisFit(canvasElement)
    await tooltipsInView(context)
})
