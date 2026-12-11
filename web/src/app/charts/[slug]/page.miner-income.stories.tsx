import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, screen, waitFor} from 'storybook/test'
import {chartBySlug, chartCsv, shiftDay} from '@/lib/charts'
import {GENESIS_HASH, HEAD, numn} from '../../../../../mock/fixtures.js'
import {DAILY} from '../../../../../mock/fixtures/home.js'
import {cardsFit, columnTexts, expectFits, expectLegibleAxes, expectPagersFit, tooltipsInView} from '../../../../.storybook/fit'
import {pageMeta, pageStory} from '../../../../.storybook/page'
import ChartPage from './page'
import {chart, checked, dailyMock, expectLegendToggle, FIRST, NONE, type Day, type Play} from './page.stories.helpers'

export default {title: 'Pages/Charts/Miner Income', ...pageMeta(ChartPage)}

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

function incomeStory(days: Day[], play?: Play, searchParams: Record<string, string> = {}): StoryObj {
    return {
        ...pageStory(
            {
                blocks: ({where}: {where?: {height_eq?: number}}) =>
                    where?.height_eq === 0 ? [{height: 0, hash: GENESIS_HASH}] : [{height: HEAD, timestamp: HEAD_AT, specVersion: 10000}],
                ...dailyMock(days),
            },
            {params: {slug: 'miner-income'}, searchParams}
        ),
        play: async context => {
            await play?.(context)
            expectFits(context.canvasElement)
            await cardsFit(context)
        },
    }
}

// reads each Key Indicators row as [time, income, incomeChg, rewards, rewardsChg, rewardsPct, fees, feesChg, feesPct]
function indicatorRows(root: HTMLElement): string[][] {
    const box = root.querySelector<HTMLElement>('[data-slot=key-indicators]')
    if (!box) return []
    return [...box.querySelectorAll<HTMLTableRowElement>('tbody tr')].map(tr => {
        const cells = [...tr.cells]
        const split = (td: HTMLTableCellElement) => [td.querySelector('div > div:first-child')!.textContent!, td.querySelector('div > div:last-child')!.textContent!]
        return [cells[0].textContent!, ...split(cells[1]), ...split(cells[2]), cells[3].textContent!, ...split(cells[4]), cells[5].textContent!]
    })
}

export const Empty = checked(chart('miner-income', NONE), ({canvas, canvasElement}) => {
    expect(canvasElement.querySelector('[data-slot=key-indicators]')).toBeNull()
    expect(canvas.getByText('No data in this range.')).toBeVisible()
    expect(canvas.getByRole('cell', {name: 'No Data'})).toBeVisible()
    expect(canvas.queryByRole('link', {name: 'Download CSV File'})).toBeNull()
})

export const OneDay = chart('miner-income', FIRST)

export const ManyDays = checked(chart('miner-income', DAILY), async context => {
    const {canvas, canvasElement} = context
    expect(canvasElement.querySelector('[data-slot=chart-kpis]')).toBeNull()
    expect(indicatorRows(canvasElement).map(r => r[0])).toEqual(['Yesterday', '30d', '90d', '365d'])
    expect(canvas.getByRole('link', {name: 'Download CSV File'}).getAttribute('href')).toBe('/api/charts/miner-income/csv')
    expectPagersFit(canvasElement)
    await tooltipsInView(context)
})

// 730 completed UTC days plus a partial in-progress head day that must be excluded
// from Key Indicators; yesterday tests balanced shares and distinct moves per component
const full730 = buildDays(731, back => {
    if (back === 0) return {rewards: numn(999_999), minerFees: numn(999_999)}
    if (back === 1) return {rewards: numn(1_500), minerFees: numn(500)}
    if (back === 2) return {rewards: numn(1_000), minerFees: numn(1_000)}
    if (back >= 91 && back <= 180) return {rewards: numn(2_000), minerFees: numn(200)}
    return {rewards: numn(1_000), minerFees: numn(100)}
})

export const KeyIndicatorsFullHistory = incomeStory(full730, async context => {
    const {canvasElement} = context
    await waitFor(() => expectLegibleAxes(canvasElement))
    expect(indicatorRows(canvasElement)).toEqual([
        ['Yesterday', '2,000 NUMN', '0.00%', '1,500 NUMN', '+50.00%', '75.00%', '500 NUMN', '−50.00%', '25.00%'],
        ['30d', '34.8K NUMN', '+5.45%', '30.5K NUMN', '+1.66%', '87.64%', '4,300 NUMN', '+43.33%', '12.35%'],
        ['90d', '100.8K NUMN', '−49.09%', '90.5K NUMN', '−49.72%', '89.78%', '10.3K NUMN', '−42.77%', '10.21%'],
        ['365d', '502.3K NUMN', '+25.10%', '455.5K NUMN', '+24.79%', '90.68%', '46.8K NUMN', '+28.21%', '9.31%'],
    ])
    await tooltipsInView(context)
})

// short history (<60 completed days) with a zero-income yesterday and truncated multi-day sums
const shortZeroDays = buildDays(4, back => {
    if (back === 0) return {rewards: numn(999), minerFees: numn(999)}
    if (back === 1) return {rewards: '0', minerFees: '0'}
    if (back === 2) return {rewards: numn(12_345), minerFees: '1234567890000000000'}
    return {rewards: numn(1_000), minerFees: numn(100)}
})

export const KeyIndicatorsShortAndZeroIncome = incomeStory(shortZeroDays, async context => {
    const {canvasElement, userEvent} = context
    await waitFor(() => expectLegibleAxes(canvasElement))
    expect(indicatorRows(canvasElement)).toEqual([
        ['Yesterday', '0 NUMN', '−100.00%', '0 NUMN', '−100.00%', '—', '0 NUMN', '−100.00%', '—'],
        ['30d', '≈13.44K NUMN', '—', '≈13.34K NUMN', '—', '99.24%', '≈101.23 NUMN', '—', '0.75%'],
        ['90d', '≈13.44K NUMN', '—', '≈13.34K NUMN', '—', '99.24%', '≈101.23 NUMN', '—', '0.75%'],
        ['365d', '≈13.44K NUMN', '—', '≈13.34K NUMN', '—', '99.24%', '≈101.23 NUMN', '—', '0.75%'],
    ])
    const box = canvasElement.querySelector<HTMLElement>('[data-slot=key-indicators]')!
    expect(box.querySelector('tbody tr:nth-child(1) td:nth-child(2) [data-slot=tooltip-trigger]')).toBeNull()
    const approxTrigger = box.querySelector<HTMLElement>('tbody tr:nth-child(2) td:nth-child(2) [data-slot=tooltip-trigger]')!
    approxTrigger.scrollIntoView({inline: 'center', block: 'center'})
    await userEvent.hover(approxTrigger)
    expect((await screen.findByRole('tooltip')).textContent).toBe('13,446.23456789 NUMN')
    await userEvent.unhover(approxTrigger)
    await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())
    await tooltipsInView(context)
})

// covers full decimal precision, sub-0.01% fee sliver truncated without rounding up,
// a zero-fee day, and a zero-income day across both table rendering and CSV export
const precisionDays = buildDays(5, back => {
    if (back === 0) return {rewards: numn(139_840), minerFees: '1235087049106000000'}
    if (back === 1) return {rewards: numn(100_000), minerFees: '0'}
    if (back === 2) return {rewards: numn(600), minerFees: numn(400)}
    if (back === 3) return {rewards: '0', minerFees: '0'}
    return {rewards: numn(500), minerFees: numn(500)}
})

export const BreakdownAndCsvPrecision = incomeStory(precisionDays, async context => {
    const {canvasElement} = context
    await waitFor(() => expectLegibleAxes(canvasElement))
    await expectLegendToggle(canvasElement, 'Fees')
    await tooltipsInView(context)
    const dataTable = [...canvasElement.querySelectorAll<HTMLElement>('table')].at(-1)!
    expect(columnTexts(dataTable, 'Date (UTC)')).toEqual([
        HEAD_DAY,
        shiftDay(HEAD_DAY, -1),
        shiftDay(HEAD_DAY, -2),
        shiftDay(HEAD_DAY, -3),
        shiftDay(HEAD_DAY, -4),
    ])
    expect(columnTexts(dataTable, 'Miner Income (NUMN)')).toEqual(['139,841.235087049106', '100,000', '1,000', '0', '1,000'])
    expect(columnTexts(dataTable, 'Block Production Rewards (%)')).toEqual([
        '139,840 (99.99%)',
        '100,000 (100.00%)',
        '600 (60.00%)',
        '0 (—)',
        '500 (50.00%)',
    ])
    expect(columnTexts(dataTable, 'Fees (%)')).toEqual([
        '1.235087049106 (<0.01%)',
        '0 (0.00%)',
        '400 (40.00%)',
        '0 (—)',
        '500 (50.00%)',
    ])
    expect(columnTexts(dataTable, 'Change')).toEqual(['+39.84%', '+9900.00%', '—', '−100.00%', '—'])

    const csv = chartCsv(chartBySlug('miner-income')!, [...precisionDays].reverse(), [], 18, 'NUMN')
    expect(csv).toBe(
        [
            'Date (UTC),Miner Income (NUMN),Block Production Rewards (NUMN),Block Production Rewards (%),Fees (NUMN),Fees (%),Change',
            `${HEAD_DAY},139841.235087049106,139840,99.99%,1.235087049106,<0.01%,+39.84%`,
            `${shiftDay(HEAD_DAY, -1)},100000,100000,100.00%,0,0.00%,+9900.00%`,
            `${shiftDay(HEAD_DAY, -2)},1000,600,60.00%,400,40.00%,`,
            `${shiftDay(HEAD_DAY, -3)},0,0,,0,,-100.00%`,
            `${shiftDay(HEAD_DAY, -4)},1000,500,50.00%,500,50.00%,`,
        ].join('\r\n') + '\r\n'
    )
})

const onlyHeadDay = buildDays(1, () => ({rewards: numn(672), minerFees: numn(0.5)}))

export const InProgressOnly = incomeStory(onlyHeadDay, ({canvasElement}) => {
    expect(canvasElement.querySelector('[data-slot=key-indicators]')).toBeNull()
    expect(columnTexts(canvasElement, 'Date (UTC)')).toEqual([HEAD_DAY])
})

// a custom range outside history empties chart and table without hiding Key Indicators
export const RangeIndependent = incomeStory(
    precisionDays,
    ({canvas, canvasElement}) => {
        expect(canvas.getByText('No data in this range.')).toBeVisible()
        expect(canvas.getByRole('cell', {name: 'No Data'})).toBeVisible()
        expect(indicatorRows(canvasElement)[0]).toEqual(['Yesterday', '100K NUMN', '+9900.00%', '100K NUMN', '+16566.66%', '100.00%', '0 NUMN', '−100.00%', '0.00%'])
    },
    {after: '2025-01-01', before: '2025-01-05'}
)

const allZeroIncome = buildDays(6, () => ({rewards: '0', minerFees: '0'}))

export const AllZeroDays = incomeStory(allZeroIncome, async context => {
    const {canvasElement} = context
    await waitFor(() => expectLegibleAxes(canvasElement))
    expect(indicatorRows(canvasElement)[0]).toEqual(['Yesterday', '0 NUMN', '—', '0 NUMN', '—', '—', '0 NUMN', '—', '—'])
    await tooltipsInView(context)
})
