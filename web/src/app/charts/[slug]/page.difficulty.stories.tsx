import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, waitFor} from 'storybook/test'
import {chartBySlug, chartCsv, shiftDay} from '@/lib/charts'
import {GENESIS_HASH, HEAD} from '../../../../../mock/fixtures.js'
import {DAILY} from '../../../../../mock/fixtures/home.js'
import {cardsFit, categoriesIn, columnTexts, expectFits, expectLegibleAxes, expectPagersFit, filledSpans, lastTooltipLines, legendsIn, lonePointsPainted, tooltipsInView} from '../../../../.storybook/fit'
import {pageMeta, pageStory} from '../../../../.storybook/page'
import ChartPage from './page'
import {chart, checked, dailyMock, expectKpisFit, expectLegendToggle, FIRST, kpiRows, NONE, type Day, type Play} from './page.stories.helpers'

export default {title: 'Pages/Charts/Difficulty', ...pageMeta(ChartPage)}

const HEAD_DAY = '2026-12-03'
const HEAD_AT = `${HEAD_DAY}T00:12:00.000Z`
const TEMPLATE = DAILY[0]

function makeDay(id: string, {blocks, avg, low, high, close = avg}: {blocks: number; avg: bigint; low: bigint; high: bigint; close?: bigint}): Day {
    return {
        ...TEMPLATE,
        id,
        date: `${id}T00:00:00.000Z`,
        tsFirst: `${id}T00:00:05.000Z`,
        tsLast: `${id}T23:59:55.000Z`,
        blocks,
        difficultyClose: String(close),
        difficultySum: String(avg * BigInt(blocks)),
        difficultyMin: String(low),
        difficultyMax: String(high),
    }
}

function difficultyStory(days: Day[], play?: Play, searchParams: Record<string, string> = {}): StoryObj {
    return {
        ...pageStory(
            {
                blocks: ({where}: {where?: {height_eq?: number}}) =>
                    where?.height_eq === 0 ? [{height: 0, hash: GENESIS_HASH}] : [{height: HEAD, timestamp: HEAD_AT, specVersion: 10300}],
                ...dailyMock(days),
            },
            {params: {slug: 'difficulty'}, searchParams}
        ),
        play: async context => {
            await play?.(context)
            expectFits(context.canvasElement)
            await cardsFit(context)
        },
    }
}

export const Empty = chart('difficulty', NONE)
export const OneDay = chart('difficulty', FIRST)

export const ManyDays = checked(chart('difficulty', DAILY), async context => {
    const {canvas, canvasElement} = context
    expectKpisFit(canvasElement)
    expect(legendsIn(canvasElement)[0]).toEqual(['Average', 'Daily range'])
    expect(canvas.getByRole('link', {name: 'Download CSV File'}).getAttribute('href')).toBe('/api/charts/difficulty/csv')
    expectPagersFit(canvasElement)
    await tooltipsInView(context)
})

// spans P to E SI scale and crosses 10^18 where floats lose 1-unit integer precision
const pastQuintillion = [
    makeDay(shiftDay(HEAD_DAY, -4), {blocks: 100, avg: 700_000_000_000_000_000n, low: 600_000_000_000_000_000n, high: 800_000_000_000_000_000n}),
    makeDay(shiftDay(HEAD_DAY, -3), {blocks: 100, avg: 850_000_000_000_000_000n, low: 750_000_000_000_000_000n, high: 950_000_000_000_000_000n}),
    makeDay(shiftDay(HEAD_DAY, -2), {blocks: 100, avg: 999_999_999_999_999_999n, low: 999_999_999_999_999_995n, high: 999_999_999_999_999_999n}),
    makeDay(shiftDay(HEAD_DAY, -1), {blocks: 100, avg: 1_000_000_000_000_000_001n, low: 1_000_000_000_000_000_000n, high: 1_000_000_000_000_000_003n}),
    makeDay(HEAD_DAY, {blocks: 100, avg: 1_000_000_000_000_000_001n, low: 1_000_000_000_000_000_000n, high: 1_000_000_000_000_000_005n}),
]

export const PastFloat = difficultyStory(pastQuintillion, async context => {
    const {canvasElement} = context
    await waitFor(() => expectLegibleAxes(canvasElement))
    expectKpisFit(canvasElement)
    expect(kpiRows(canvasElement)).toEqual([
        ['Yesterday', '1E', '<+0.01%'],
        ['30d avg', '887P', '—'],
        ['90d avg', '887P', '—'],
        ['365d avg', '887P', '—'],
    ])
    expect(lastTooltipLines(canvasElement)[0]).toEqual([
        `${HEAD_DAY} (UTC)`,
        'Average 1,000,000,000,000,000,001',
        'High1,000,000,000,000,000,005',
        'Low1,000,000,000,000,000,000',
    ])
    await tooltipsInView(context)
    const table = canvasElement.querySelector('table')!
    expect(columnTexts(table, 'Average').slice(0, 3)).toEqual(['1,000,000,000,000,000,001', '1,000,000,000,000,000,001', '999,999,999,999,999,999'])
    expect(columnTexts(table, 'Low').slice(0, 3)).toEqual(['1,000,000,000,000,000,000', '1,000,000,000,000,000,000', '999,999,999,999,999,995'])
    expect(columnTexts(table, 'High').slice(0, 3)).toEqual(['1,000,000,000,000,000,005', '1,000,000,000,000,000,003', '999,999,999,999,999,999'])
    expect(columnTexts(table, 'Change').slice(0, 3)).toEqual(['0.00%', '<+0.01%', '+17.64%'])
})

// block-weighted mean across varying daily block counts with partial head day excluded from KPIs
const weightedDays: Day[] = []
for (let back = 60; back >= 0; back--) {
    const id = shiftDay(HEAD_DAY, -back)
    if (back === 0) weightedDays.push(makeDay(id, {blocks: 50, avg: 9_000_000_000n, low: 8_000_000_000n, high: 9_500_000_000n}))
    else if (back === 1) weightedDays.push(makeDay(id, {blocks: 300, avg: 600_000_000n, low: 400_000_000n, high: 900_000_000n}))
    else if (back === 2) weightedDays.push(makeDay(id, {blocks: 100, avg: 400_000_000n, low: 300_000_000n, high: 500_000_000n}))
    else if (back <= 30) weightedDays.push(makeDay(id, {blocks: 100, avg: 400_000_000n, low: 320_000_000n, high: 480_000_000n}))
    else weightedDays.push(makeDay(id, {blocks: 100, avg: 200_000_000n, low: 150_000_000n, high: 250_000_000n}))
}

export const BlockWeightedKpis = difficultyStory(weightedDays, async ({canvasElement}) => {
    await waitFor(() => expectLegibleAxes(canvasElement))
    expectKpisFit(canvasElement)
    // cur30 = (300*600M + 2900*400M) / 3200 = 418,750,000 -> 418M vs prev30 200M (+109.37%)
    // all60 = (300*600M + 2900*400M + 3000*200M) / 6200 = 312,903,225 -> 312M
    expect(kpiRows(canvasElement)).toEqual([
        ['Yesterday', '600M', '+50.00%'],
        ['30d avg', '418M', '+109.37%'],
        ['90d avg', '312M', '—'],
        ['365d avg', '312M', '—'],
    ])
    const top3 = weightedDays.slice(-3).reverse()
    const csv = chartCsv(chartBySlug('difficulty')!, top3, [], 18, 'NUMN')
    expect(csv).toBe(
        [
            'Date (UTC),Average,Low,High,Change',
            `${HEAD_DAY},9000000000,8000000000,9500000000,+1400.00%`,
            `${shiftDay(HEAD_DAY, -1)},600000000,400000000,900000000,+50.00%`,
            `${shiftDay(HEAD_DAY, -2)},400000000,300000000,500000000,`,
        ].join('\r\n') + '\r\n'
    )
})

const weekDays = [
    makeDay('2026-11-23', {blocks: 100, avg: 200_000_000n, low: 120_000_000n, high: 350_000_000n}),
    makeDay('2026-11-25', {blocks: 300, avg: 400_000_000n, low: 180_000_000n, high: 520_000_000n}),
    makeDay('2026-11-30', {blocks: 200, avg: 600_000_000n, low: 450_000_000n, high: 1_800_000_000n}),
    makeDay('2026-12-02', {blocks: 200, avg: 800_000_000n, low: 500_000_000n, high: 1_200_000_000n}),
]

export const WeeklyRange = difficultyStory(
    weekDays,
    async context => {
        const {canvasElement} = context
        await waitFor(() => expectLegibleAxes(canvasElement))
        expect(categoriesIn(canvasElement)[0]).toEqual(['2026-Week48', '2026-Week49'])
        expect(legendsIn(canvasElement)[0]).toEqual(['Average', 'Weekly range'])
        // Week 48 weighted avg = (100*200M + 300*400M)/400 = 350M, low 120M, high 520M
        // Week 49 weighted avg = (200*600M + 200*800M)/400 = 700M, low 450M, high 1,800M (+100.00%)
        const table = canvasElement.querySelector('table')!
        expect(columnTexts(table, 'Date (UTC)')).toEqual(['2026-11-30~2026-12-06', '2026-11-23~2026-11-29'])
        expect(columnTexts(table, 'Average')).toEqual(['700,000,000', '350,000,000'])
        expect(columnTexts(table, 'Low')).toEqual(['450,000,000', '120,000,000'])
        expect(columnTexts(table, 'High')).toEqual(['1,800,000,000', '520,000,000'])
        expect(columnTexts(table, 'Change')).toEqual(['+100.00%', '—'])
        expect(lastTooltipLines(canvasElement)[0]).toEqual([
            '2026-Week49',
            '(2026-11-30~2026-12-06 UTC)',
            'Average 700,000,000',
            'High1,800,000,000',
            'Low450,000,000',
        ])
        await tooltipsInView(context)
        const csv = chartCsv(chartBySlug('difficulty')!, weekDays, [], 18, 'NUMN', 'week')
        expect(csv).toBe(
            [
                'Date (UTC),Average,Low,High,Change',
                '2026-11-30~2026-12-06,700000000,450000000,1800000000,+100.00%',
                '2026-11-23~2026-11-29,350000000,120000000,520000000,',
            ].join('\r\n') + '\r\n'
        )
    },
    {g: 'week'}
)

const monthDays = [
    makeDay('2026-10-05', {blocks: 100, avg: 200_000_000n, low: 110_000_000n, high: 340_000_000n}),
    makeDay('2026-10-20', {blocks: 300, avg: 400_000_000n, low: 190_000_000n, high: 560_000_000n}),
    makeDay('2026-11-04', {blocks: 200, avg: 600_000_000n, low: 420_000_000n, high: 1_500_000_000n}),
    makeDay('2026-11-22', {blocks: 200, avg: 800_000_000n, low: 480_000_000n, high: 1_100_000_000n}),
]

export const MonthlyRange = difficultyStory(
    monthDays,
    async context => {
        const {canvas, canvasElement} = context
        await waitFor(() => expectLegibleAxes(canvasElement))
        expect(categoriesIn(canvasElement)[0]).toEqual(['2026-10', '2026-11'])
        expect(legendsIn(canvasElement)[0]).toEqual(['Average', 'Monthly range'])
        const table = canvasElement.querySelector('table')!
        expect(columnTexts(table, 'Date (UTC)')).toEqual(['2026-11', '2026-10'])
        expect(columnTexts(table, 'Average')).toEqual(['700,000,000', '350,000,000'])
        expect(columnTexts(table, 'Low')).toEqual(['420,000,000', '110,000,000'])
        expect(columnTexts(table, 'High')).toEqual(['1,500,000,000', '560,000,000'])
        expect(columnTexts(table, 'Change')).toEqual(['+100.00%', '—'])
        expect(lastTooltipLines(canvasElement)[0]).toEqual([
            '2026-11 (UTC)',
            'Average 700,000,000',
            'High1,500,000,000',
            'Low420,000,000',
        ])
        await tooltipsInView(context)
        const csvLink = canvas.getByRole('link', {name: 'Download CSV File'})
        expect(csvLink.getAttribute('href')).toBe('/api/charts/difficulty/csv?g=month')
        expect(csvLink.getAttribute('download')).toBe('difficulty-month.csv')
        expect(chartCsv(chartBySlug('difficulty')!, monthDays, [], 18, 'NUMN', 'month')).toBe(
            [
                'Date (UTC),Average,Low,High,Change',
                '2026-11,700000000,420000000,1500000000,+100.00%',
                '2026-10,350000000,110000000,560000000,',
            ].join('\r\n') + '\r\n'
        )
    },
    {g: 'month'}
)

// zero-spread days where low === avg === high still paint visible bars and legible axes
const flatDays = Array.from({length: 14}, (_, i) =>
    makeDay(shiftDay(HEAD_DAY, -(13 - i)), {blocks: 100, avg: 500_000_000n, low: 500_000_000n, high: 500_000_000n})
)

const RANGE_FILLS = ['rgba(8,145,178,0.20)', 'rgba(8,145,178,0.28)', 'rgba(8,145,178,0.34)']
const rangeBarSpans = (root: Element) => RANGE_FILLS.flatMap(fill => filledSpans(root, fill)[0])

export const FlatRange = difficultyStory(flatDays, async context => {
    const {canvasElement} = context
    await waitFor(() => expectLegibleAxes(canvasElement))
    expectKpisFit(canvasElement)
    expect(kpiRows(canvasElement)[0]).toEqual(['Yesterday', '500M', '0.00%'])
    const bars = rangeBarSpans(canvasElement)
    expect(bars).toHaveLength(14)
    expect(bars.every(([top, bottom]) => bottom - top >= 2)).toBe(true)
    await expectLegendToggle(canvasElement, 'Daily range')
    await tooltipsInView(context)
})

// lone flat day where low === avg === high paints both the dot and minimum-height range bar
const oneDayFlat = [makeDay(HEAD_DAY, {blocks: 100, avg: 500_000_000n, low: 500_000_000n, high: 500_000_000n})]

export const OneDayFlatRange = difficultyStory(oneDayFlat, async context => {
    const {canvasElement} = context
    await waitFor(() => expectLegibleAxes(canvasElement))
    await lonePointsPainted(context)
    const bars = rangeBarSpans(canvasElement)
    expect(bars).toHaveLength(1)
    expect(bars[0][1] - bars[0][0]).toBeGreaterThanOrEqual(2)
    await tooltipsInView(context)
})

// asymmetric ranges where avg pins to low on some days and to high on others
const asymmetricDays = [
    makeDay(shiftDay(HEAD_DAY, -3), {blocks: 100, avg: 400_000_000n, low: 400_000_000n, high: 900_000_000n}),
    makeDay(shiftDay(HEAD_DAY, -2), {blocks: 100, avg: 900_000_000n, low: 300_000_000n, high: 900_000_000n}),
    makeDay(shiftDay(HEAD_DAY, -1), {blocks: 100, avg: 500_000_000n, low: 500_000_000n, high: 800_000_000n}),
    makeDay(HEAD_DAY, {blocks: 100, avg: 750_000_000n, low: 450_000_000n, high: 750_000_000n}),
]

export const AsymmetricRange = difficultyStory(asymmetricDays, async context => {
    const {canvasElement} = context
    await waitFor(() => expectLegibleAxes(canvasElement))
    expectKpisFit(canvasElement)
    expect(rangeBarSpans(canvasElement)).toHaveLength(4)
    await tooltipsInView(context)
})
