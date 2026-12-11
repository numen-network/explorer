import type {StoryObj} from '@storybook/nextjs-vite'
import {expect} from 'storybook/test'
import {shiftDay} from '@/lib/charts'
import {HEAD, numn} from '../../../../../mock/fixtures.js'
import {DAILY} from '../../../../../mock/fixtures/home.js'
import {cardsFit, expectFits} from '../../../../.storybook/fit'
import {pageMeta, pageStory} from '../../../../.storybook/page'
import ChartPage from './page'
import {dailyMock, type Day, expectKpisFit, kpiRows} from './page.stories.helpers'

export default {title: 'Pages/Charts/KPI', ...pageMeta(ChartPage)}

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

// builds count calendar days ending on HEAD_DAY (back = 0 is in-progress HEAD_DAY,
// back = 1 is yesterday), returned oldest first
function buildDays(count: number, make: (back: number, id: string) => Partial<Day> | null): Day[] {
    const out: Day[] = []
    for (let back = count - 1; back >= 0; back--) {
        const id = shiftDay(HEAD_DAY, -back)
        const patch = make(back, id)
        if (patch !== null) out.push(makeDay(id, patch))
    }
    return out
}

function kpiStory(slug: string, days: Day[], searchParams: Record<string, string> = {}, play?: StoryObj['play']): StoryObj {
    return {
        ...pageStory(
            {
                blocks: ({where}: {where?: {height_eq?: number}}) => (where?.height_eq === 0 ? [{height: 0, hash: '0x' + '0'.repeat(64)}] : [{height: HEAD, timestamp: HEAD_AT, specVersion: 10000}]),
                ...dailyMock(days),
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

// exact 730 completed UTC days plus a partial in-progress head day that must be excluded
const flow730 = buildDays(731, back => ({
    blocks: back === 0 ? 93 : back === 1 ? 120 : back >= 91 && back <= 180 ? 200 : 100,
}))

export const FlowFullHistory = kpiStory('blocks', flow730, {}, async ({canvasElement}) => {
    expect(kpiRows(canvasElement)).toEqual([
        ['Yesterday', '120', '+20.00%'],
        ['30d', '3,020', '+0.66%'],
        ['90d', '9,020', '−49.88%'],
        ['365d', '45,520', '+24.71%'],
    ])
    expectKpisFit(canvasElement)
})

// 59 completed UTC days, one short of two full 30d windows
const flow59 = buildDays(60, back => ({
    blocks: back === 0 ? 12 : back === 1 ? 110 : 100,
}))

export const FlowShortHistoryBoundary = kpiStory('blocks', flow59, {}, async ({canvasElement}) => {
    expect(kpiRows(canvasElement)).toEqual([
        ['Yesterday', '110', '+10.00%'],
        ['30d', '3,010', '—'],
        ['90d', '5,910', '—'],
        ['365d', '5,910', '—'],
    ])
})

// one zero-block calendar gap day inside the current 30d window must not pull
// day 31 into the current sum
const flowGap = buildDays(62, back => (back === 10 ? null : {blocks: back === 31 ? 500 : 100}))

export const FlowWithGapDay = kpiStory('blocks', flowGap, {}, async ({canvasElement}) => {
    expect(kpiRows(canvasElement)).toEqual([
        ['Yesterday', '100', '0.00%'],
        ['30d', '2,900', '−14.70%'],
        ['90d', '6,400', '—'],
        ['365d', '6,400', '—'],
    ])
})

// exact 366 completed UTC days so yesterday, 30d, 90d and 365d baselines all exist
const stock366 = buildDays(367, back => ({
    treasuryPot: numn(back === 0 ? 999_000_000 : back === 1 ? 500_000_000 : back === 2 ? 400_000_000 : back === 31 ? 600_000_000 : back === 91 ? 500_000_000 : back === 366 ? 250_000_000 : 450_000_000),
}))

export const StockFullHistory = kpiStory('treasury', stock366, {}, async ({canvasElement}) => {
    expect(kpiRows(canvasElement)).toEqual([
        ['Yesterday', '500M NUMN', '+25.00%'],
        ['30d', '−100M NUMN', '−16.66%'],
        ['90d', '0 NUMN', '0.00%'],
        ['365d', '+250M NUMN', '+100.00%'],
    ])
    expectKpisFit(canvasElement)
})

// 90 completed UTC days, one short of the 91st day needed for a 90d baseline
const stock90 = buildDays(91, back => ({
    accountsTotal: back === 1 ? 120 : back === 2 ? 100 : back === 31 ? 80 : 50,
}))

export const StockShortHistoryBoundary = kpiStory('accounts', stock90, {}, async ({canvasElement}) => {
    expect(kpiRows(canvasElement)).toEqual([
        ['Yesterday', '120', '+20.00%'],
        ['30d', '+40', '+50.00%'],
        ['90d', '—', '—'],
        ['365d', '—', '—'],
    ])
})

// missing days on Yesterday (back=2) and 30d (back=31) baselines fall back to the preceding completed close
const stockGap = buildDays(41, back => {
    if (back === 2 || back === 31) return null
    return {
        treasuryPot: numn(back === 0 ? 999_000_000 : back === 1 ? 600_000_000 : back === 3 ? 500_000_000 : back === 32 ? 400_000_000 : 450_000_000),
    }
})

export const StockWithGapDay = kpiStory('treasury', stockGap, {}, async ({canvasElement}) => {
    expect(kpiRows(canvasElement)).toEqual([
        ['Yesterday', '600M NUMN', '+20.00%'],
        ['30d', '+200M NUMN', '+50.00%'],
        ['90d', '—', '—'],
        ['365d', '—', '—'],
    ])
})

// block-weighted mean across varying daily block counts, skipping a 1-block day
const pacedDay = (id: string, blocks: number, msPerBlock: number): Partial<Day> => ({
    blocks,
    tsFirst: `${id}T00:00:00.000Z`,
    tsLast: new Date(Date.parse(`${id}T00:00:00.000Z`) + Math.max(0, blocks - 1) * msPerBlock).toISOString(),
})

const blockTime60 = buildDays(61, (back, id) => {
    if (back === 0) return pacedDay(id, 50, 20_000)
    if (back === 1) return pacedDay(id, 1_001, 8_000)
    if (back === 2) return pacedDay(id, 1_001, 10_000)
    if (back === 3) return pacedDay(id, 1, 0)
    if (back <= 30) return pacedDay(id, 101, 12_000)
    return pacedDay(id, 101, 10_000)
})

export const BlockTimeWeightedAverage = kpiStory('block-time', blockTime60, {}, async ({canvasElement}) => {
    expect(kpiRows(canvasElement)).toEqual([
        ['Yesterday', '8.00s', '−20.00%'],
        ['30d avg', '10.72s', '+7.23%'],
        ['90d avg', '10.44s', '—'],
        ['365d avg', '10.44s', '—'],
    ])
})

// a 1-block yesterday yields no interval for Yesterday while 30d avg weights the remaining multi-block days
const blockTimeSingleYesterday = buildDays(61, (back, id) => {
    if (back === 0) return pacedDay(id, 50, 20_000)
    if (back === 1) return pacedDay(id, 1, 0)
    if (back <= 30) return pacedDay(id, 101, 12_000)
    return pacedDay(id, 101, 10_000)
})

export const BlockTimeSingleBlockYesterday = kpiStory('block-time', blockTimeSingleYesterday, {}, async ({canvasElement}) => {
    expect(kpiRows(canvasElement)).toEqual([
        ['Yesterday', '—', '—'],
        ['30d avg', '12.00s', '+20.00%'],
        ['90d avg', '10.98s', '—'],
        ['365d avg', '10.98s', '—'],
    ])
})

// daily average active miners with one zero-block calendar gap day inside 30d
const miners61 = buildDays(62, back => (back === 15 ? null : {minersActive: back === 1 ? 30 : 20}))

export const ActiveMinersDailyAverage = kpiStory('miners', miners61, {}, async ({canvasElement}) => {
    expect(kpiRows(canvasElement)).toEqual([
        ['Yesterday', '30', '+50.00%'],
        ['30d avg', '19.66', '−1.66%'],
        ['90d avg', '19.83', '—'],
        ['365d avg', '19.83', '—'],
    ])
})

// a custom range outside the chain's history empties only the chart, never the KPI tiles
export const RangeIndependent = kpiStory('blocks', flow59, {after: '2025-01-01', before: '2025-01-05'}, async ({canvas, canvasElement}) => {
    await expect(canvas.getByText('No data in this range.')).toBeInTheDocument()
    expect(kpiRows(canvasElement)).toEqual([
        ['Yesterday', '110', '+10.00%'],
        ['30d', '3,010', '—'],
        ['90d', '5,910', '—'],
        ['365d', '5,910', '—'],
    ])
})

// single completed UTC day has no prior day for Yesterday or longer stock windows
const oneCompletedStock = buildDays(2, back => ({accountsTotal: back === 0 ? 999 : 120}))

export const OneCompletedDay = kpiStory('accounts', oneCompletedStock, {}, async ({canvasElement}) => {
    expect(kpiRows(canvasElement)).toEqual([
        ['Yesterday', '120', '—'],
        ['30d', '—', '—'],
        ['90d', '—', '—'],
        ['365d', '—', '—'],
    ])
    expectKpisFit(canvasElement)
})

// only the in-progress head day exists, so no completed UTC day KPI tiles show
const onlyHeadDay = buildDays(1, () => ({blocks: 42}))

export const InProgressOnly = kpiStory('blocks', onlyHeadDay, {}, async ({canvasElement}) => {
    expect(kpiRows(canvasElement)).toEqual([])
})
