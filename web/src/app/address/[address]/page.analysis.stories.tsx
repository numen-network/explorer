import type {StoryObj} from '@storybook/nextjs-vite'
import * as echarts from 'echarts'
import {expect, screen, waitFor, within} from 'storybook/test'
import {chainInfo} from '../../../../../mock/fixtures.js'
import {contractCallerDayRows, contractDayRows, contractMethodDayRows, evmAddress} from '../../../../../mock/fixtures/evm.js'
import {fmtBalance} from '@/lib/format'
import {all, axesLegible, cardsFit, categoriesIn, expectPagersFit, lastTooltipLines, lonePointsPainted, plotLefts, tabPanel, tooltipsInView} from '../../../../.storybook/fit'
import {fourbyte} from '../../../../.storybook/fourbyte'
import {pageMeta} from '../../../../.storybook/page'
import {sourcifyUnverified} from '../../../../.storybook/sourcify'
import {urlUpdates} from '../../../../.storybook/url'
import EvmAddressPage from './page'
import {addressPage, contract, deploy} from './page.stories.helpers'

export default {title: 'Pages/EVM Address/Analysis', ...pageMeta(EvmAddressPage)}

// pin head and day rows to a fixed UTC calendar window so stories never drift across UTC midnight
const HEAD_ISO = '2026-10-20T12:00:00.000Z'
const HEAD_MS = Date.parse(HEAD_ISO)
const fixedDay = (back: number) => new Date(HEAD_MS - back * 86_400_000).toISOString().slice(0, 10)
const RAW_DAYS = contractDayRows(contract, 30)
const LAST_RAW_MS = Date.parse(`${RAW_DAYS.at(-1)!.day}T00:00:00Z`)
const DAYS = RAW_DAYS.map(r => {
    const back = Math.round((LAST_RAW_MS - Date.parse(`${r.day}T00:00:00Z`)) / 86_400_000)
    const day = fixedDay(back)
    return {...r, id: `${day}-${contract}`, day}
})
const METHODS = contractMethodDayRows(contract, DAYS)
const CALLERS = contractCallerDayRows(contract, DAYS, 8)
const QUIET_DAY = (() => {
    const start = Date.parse(`${DAYS[0].day}T00:00:00Z`)
    const end = Date.parse(`${DAYS.at(-1)!.day}T00:00:00Z`)
    for (let t = start; t <= end; t += 86_400_000) {
        const d = new Date(t).toISOString().slice(0, 10)
        if (!DAYS.some(r => r.day === d)) return d
    }
    return DAYS[0].day
})()

const analyzed = (
    spec: Parameters<typeof addressPage>[1] = {},
    searchParams: Record<string, string> = {}
) =>
    addressPage(
        contract,
        {
            created: [deploy],
            headTimestamp: HEAD_ISO,
            contractDays: DAYS,
            contractMethodDays: METHODS,
            contractCallerDays: CALLERS,
            ...spec,
        },
        {tab: 'analysis', ...searchParams},
        [sourcifyUnverified, fourbyte()]
    )

const analysisPanel = (root: HTMLElement) => tabPanel(root, 'Address')

const analysisChartEl = (root: HTMLElement) => analysisPanel(root).querySelector<HTMLElement>('[_echarts_instance_]')!

const chartOption = (root: HTMLElement) =>
    echarts.getInstanceByDom(analysisChartEl(root))!.getOption() as {series: {name: string; type: string; data: number[]}[]}

const noteAligned = async (root: HTMLElement, note: string) => {
    const panel = analysisPanel(root)
    const text = within(panel).getByText(note)
    expect(text.closest('[data-slot=card]')).not.toBeNull()
    const chart = analysisChartEl(root)
    await waitFor(() =>
        expect(text.getBoundingClientRect().left + parseFloat(getComputedStyle(text).paddingLeft) - chart.getBoundingClientRect().left).toBeCloseTo(
            plotLefts(panel)[0],
            0
        )
    )
}

const chartViews = (root: HTMLElement) => within(within(root).getByRole('navigation', {name: 'Chart'})).getAllByRole('link')

export const ContractCalling: StoryObj = {
    ...analyzed(),
    play: all(cardsFit, axesLegible, tooltipsInView, async ({canvasElement, userEvent}) => {
        expectPagersFit(canvasElement)
        expect(chartViews(canvasElement).map(l => [l.textContent, l.dataset.active])).toEqual([
            ['Contract Calling', 'true'],
            ['Gas Used', 'false'],
            ['Fees', 'false'],
        ])

        const panel = analysisPanel(canvasElement)
        const [days] = categoriesIn(panel)
        expect(days).toHaveLength(30)
        expect(days[0]).toBe(DAYS[0].day)
        expect(days.at(-1)).toBe(DAYS.at(-1)!.day)

        const {series} = chartOption(canvasElement)
        expect(series.map(s => [s.name, s.type])).toEqual([
            ['Calls', 'bar'],
            ['Calling Accounts', 'line'],
        ])
        const quietIdx = days.indexOf(QUIET_DAY)
        expect(quietIdx).toBeGreaterThan(-1)
        expect(series[0].data[quietIdx]).toBe(0)
        expect(series[1].data[quietIdx]).toBe(0)

        const summary = canvasElement.querySelector<HTMLElement>('[data-slot="contract-analysis-summary"]')!
        expect(summary).not.toBeNull()
        const expectedCalls = DAYS.reduce((n, r) => n + r.calls, 0).toLocaleString('en-US')
        const expectedFailed = DAYS.reduce((n, r) => n + r.failedCalls, 0).toLocaleString('en-US')
        const totalFees = DAYS.reduce((n, r) => n + BigInt(r.fees), 0n)
        expect(within(summary).getByText(expectedCalls)).toBeVisible()
        expect(within(summary).getByText(`${expectedFailed} failed`)).toBeVisible()
        expect(within(summary).getByText(String(DAYS.length))).toBeVisible()

        // truncated SummaryAmount shows ≈ and reveals exact fees on hover
        const feesCell = within(summary).getByText('Fees').nextElementSibling as HTMLElement
        expect(feesCell.textContent).toContain('≈')
        const feesTrigger = feesCell.firstElementChild as HTMLElement
        await userEvent.hover(feesTrigger)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent(fmtBalance(totalFees, chainInfo.decimals, chainInfo.symbol))
        await userEvent.unhover(feesTrigger)

        await noteAligned(canvasElement, 'summed over each UTC day · calling accounts are distinct per day')
        const [tipLines] = lastTooltipLines(panel)
        expect(tipLines[0]).toBe(`${DAYS.at(-1)!.day} (UTC)`)
        expect(tipLines.some(l => l.includes('Calls'))).toBe(true)
        expect(tipLines.some(l => l.includes('Calling Accounts'))).toBe(true)
        expect(tipLines.some(l => l.includes('Failed'))).toBe(true)

        const details = canvasElement.querySelector<HTMLElement>('[data-slot="contract-calling-details"]')!
        expect(details).not.toBeNull()
        expect(within(details).getByText('Details')).toBeVisible()
        expect(within(details).getByRole('button', {name: 'Select UTC day'})).toHaveTextContent(DAYS.at(-1)!.day)
        expect(within(details).getByRole('columnheader', {name: 'Calling Accounts'})).toBeVisible()
        expect(within(details).getByRole('columnheader', {name: 'Calls'})).toBeVisible()
        expect(within(details).getByRole('columnheader', {name: 'Percentage'})).toBeVisible()
        expect(within(details).getByRole('navigation', {name: 'pagination'})).toBeVisible()
    }),
}

export const GasUsed: StoryObj = {
    ...analyzed({}, {chart: 'gas'}),
    play: all(cardsFit, axesLegible, tooltipsInView, async ({canvasElement}) => {
        const {series} = chartOption(canvasElement)
        expect(series.map(s => [s.name, s.type])).toEqual([['Gas Used', 'bar']])
        const panel = analysisPanel(canvasElement)
        const [days] = categoriesIn(panel)
        expect(series[0].data[days.indexOf(QUIET_DAY)]).toBe(0)
        await noteAligned(canvasElement, 'summed over each UTC day')
        expect(canvasElement.querySelector('[data-slot="contract-calling-details"]')).toBeNull()
    }),
}

export const Fees: StoryObj = {
    ...analyzed({}, {chart: 'fees'}),
    play: all(cardsFit, axesLegible, tooltipsInView, async ({canvasElement}) => {
        const {series} = chartOption(canvasElement)
        expect(series.map(s => [s.name, s.type])).toEqual([['Fees', 'bar']])
        await noteAligned(canvasElement, 'summed over each UTC day · fees paid by direct calls')
        expect(canvasElement.querySelector('[data-slot="contract-calling-details"]')).toBeNull()
    }),
}

// an unknown chart key falls back to Contract Calling
export const UnknownView: StoryObj = {
    ...analyzed({}, {chart: 'unknown'}),
    play: all(cardsFit, async ({canvasElement}) => {
        await waitFor(() => expect(chartViews(canvasElement).find(l => l.dataset.active === 'true')?.textContent).toBe('Contract Calling'))
    }),
}

// a single active day with zero failures, exact fees, and a self-caller paints the lone line point and omits failed suffixes
const ONE_DAY_ROW = {...DAYS.at(-1)!, calls: 120, failedCalls: 0, callers: 2, gasUsed: '2500000', fees: '2500000000000000000'}

export const OneDay: StoryObj = {
    ...analyzed({
        contractDays: [ONE_DAY_ROW],
        contractCallerDays: [
            {day: DAYS.at(-1)!.day, caller: contract, calls: 80},
            {day: DAYS.at(-1)!.day, caller: evmAddress(201), calls: 40},
        ],
    }),
    play: all(
        cardsFit,
        axesLegible,
        async ({canvasElement}) => {
            const panel = analysisPanel(canvasElement)
            await lonePointsPainted({canvasElement: panel})

            const summary = canvasElement.querySelector<HTMLElement>('[data-slot="contract-analysis-summary"]')!
            expect(within(summary).getByText('120')).toBeVisible()
            expect(within(summary).queryByText(/failed/)).toBeNull()
            const feesCell = within(summary).getByText('Fees').nextElementSibling as HTMLElement
            expect(feesCell.textContent).toBe('2.5 NUMN')
            expect(feesCell.textContent).not.toContain('≈')

            const [tipLines] = lastTooltipLines(panel)
            expect(tipLines.some(l => l.includes('Failed'))).toBe(false)

            const details = canvasElement.querySelector<HTMLElement>('[data-slot="contract-calling-details"]')!
            const bodyRows = [...details.querySelectorAll('tbody tr')] as HTMLElement[]
            expect(bodyRows).toHaveLength(2)
            expect(within(bodyRows[0]).getByText('self')).toHaveClass('text-dim')
            expect(within(bodyRows[0]).queryByRole('link')).toBeNull()
            expect(within(bodyRows[1]).getByRole('link')).toHaveAttribute('href', `/address/${evmAddress(201)}`)
        },
        tooltipsInView
    ),
}

export const OneDayGasUsed: StoryObj = {
    ...analyzed({contractDays: [ONE_DAY_ROW]}, {chart: 'gas'}),
    play: all(cardsFit, axesLegible, tooltipsInView, async ({canvasElement}) => {
        const [days] = categoriesIn(analysisPanel(canvasElement))
        expect(days).toEqual([ONE_DAY_ROW.day])
    }),
}

export const OneDayFees: StoryObj = {
    ...analyzed({contractDays: [ONE_DAY_ROW]}, {chart: 'fees'}),
    play: all(cardsFit, axesLegible, tooltipsInView, async ({canvasElement}) => {
        const [days] = categoriesIn(analysisPanel(canvasElement))
        expect(days).toEqual([ONE_DAY_ROW.day])
    }),
}

// custom non-empty date range filters chart/summary and propagates range and day params across switchers
export const CustomDateRange: StoryObj = {
    ...analyzed({}, {after: DAYS[5].day, before: DAYS[15].day, day: DAYS[10].day}),
    play: all(cardsFit, axesLegible, tooltipsInView, async ({canvasElement}) => {
        const panel = analysisPanel(canvasElement)
        const [days] = categoriesIn(panel)
        expect(days[0]).toBe(DAYS[5].day)
        expect(days.at(-1)).toBe(DAYS[15].day)

        const inRange = DAYS.filter(d => d.day >= DAYS[5].day && d.day <= DAYS[15].day)
        const expectedCalls = inRange.reduce((n, r) => n + r.calls, 0).toLocaleString('en-US')
        const summary = canvasElement.querySelector<HTMLElement>('[data-slot="contract-analysis-summary"]')!
        expect(within(summary).getByText(expectedCalls)).toBeVisible()

        const rangeBtn = within(panel).getByRole('button', {name: `${DAYS[5].day} to ${DAYS[15].day}`})
        expect(rangeBtn).toHaveAttribute('data-active', 'true')

        const gasLink = chartViews(canvasElement).find(l => l.textContent === 'Gas Used')!
        const gasParams = new URL(gasLink.getAttribute('href')!, 'http://x').searchParams
        expect(gasParams.get('after')).toBe(DAYS[5].day)
        expect(gasParams.get('before')).toBe(DAYS[15].day)
        expect(gasParams.get('chart')).toBe('gas')

        const rangeLinks = within(within(panel).getByRole('navigation', {name: 'Range'})).getAllByRole('link')
        expect(rangeLinks.length).toBeGreaterThan(0)
        for (const link of rangeLinks) {
            expect(new URL(link.getAttribute('href')!, 'http://x').searchParams.get('day')).toBe(DAYS[10].day)
        }

        const details = canvasElement.querySelector<HTMLElement>('[data-slot="contract-calling-details"]')!
        expect(within(details).getByRole('button', {name: 'Select UTC day'})).toHaveTextContent(DAYS[10].day)
    }),
}

// no activity inside 30D with prior history renders a zero series and falls back Details to the latest active day
export const QuietWindow: StoryObj = {
    ...analyzed(
        {
            contractDays: [],
            priorContractDay: {...DAYS[0], day: '2026-01-15'},
            contractCallerDays: [{day: '2026-01-15', caller: evmAddress(201), calls: 12}],
        },
        {r: '30'}
    ),
    play: all(cardsFit, axesLegible, tooltipsInView, async ({canvasElement}) => {
        const panel = analysisPanel(canvasElement)
        await waitFor(() => expect(categoriesIn(panel)).toHaveLength(1))
        const [days] = categoriesIn(panel)
        expect(days).toHaveLength(31)
        const summary = canvasElement.querySelector<HTMLElement>('[data-slot="contract-analysis-summary"]')!
        expect(within(summary).getAllByText('0').length).toBeGreaterThanOrEqual(2)
        const details = canvasElement.querySelector<HTMLElement>('[data-slot="contract-calling-details"]')!
        expect(within(details).getByRole('button', {name: 'Select UTC day'})).toHaveTextContent('2026-01-15')
    }),
}

// a date range entirely before the contract was ever called hides summary and shows No Data
export const EmptyRange: StoryObj = {
    ...analyzed(
        {
            contractDays: [],
            priorContractDay: null,
            contractMethodDays: [],
            contractCallerDays: [],
        },
        {after: '2020-01-01', before: '2020-01-31'}
    ),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(canvasElement.querySelector('[data-slot="contract-analysis-summary"]')).toBeNull()
        const details = canvasElement.querySelector<HTMLElement>('[data-slot="contract-calling-details"]')!
        expect(within(details).getByText('No Data')).toBeVisible()
        expect(within(details).queryByRole('navigation', {name: 'pagination'})).toBeNull()
        // chart empty state plus Calling Overview (2) plus Details (1) all render No Data
        expect(within(canvasElement).getAllByText('No Data').length).toBeGreaterThanOrEqual(4)
    }),
}

const SAME_MONTH_PAIR = (() => {
    for (let i = 0; i + 1 < DAYS.length; i++) {
        if (DAYS[i].day.slice(0, 7) === DAYS[i + 1].day.slice(0, 7)) return [DAYS[i].day, DAYS[i + 1].day] as const
    }
    return [DAYS[0].day, DAYS[0].day] as const
})()

// selecting a day via DayPicker updates the day query param and resets pagination
export const DaySelectedDetails: StoryObj = {
    ...analyzed(
        {
            contractCallerDays: contractCallerDayRows(contract, DAYS, 12),
        },
        {day: SAME_MONTH_PAIR[0], page: '2', size: '10'}
    ),
    play: async ({canvasElement, userEvent}) => {
        const details = canvasElement.querySelector<HTMLElement>('[data-slot="contract-calling-details"]')!
        const trigger = within(details).getByRole('button', {name: 'Select UTC day'})
        expect(trigger).toHaveTextContent(SAME_MONTH_PAIR[0])
        // header + 2 rows on page 2 of 12 callers at size 10
        expect(within(details).getAllByRole('row')).toHaveLength(3)

        await userEvent.click(trigger)
        const grid = await screen.findByRole('grid')
        const targetDay = SAME_MONTH_PAIR[1]
        const targetNum = Number(targetDay.slice(8, 10))
        const dayBtn = within(grid)
            .getAllByRole('button')
            .find(b => b.textContent?.trim() === String(targetNum) && !b.hasAttribute('disabled') && !b.closest('[data-outside="true"]'))
        expect(dayBtn).toBeDefined()
        await userEvent.click(dayBtn!)
        await waitFor(() => expect(urlUpdates).toHaveBeenCalled())
        const update = urlUpdates.mock.lastCall![0]
        expect(update.searchParams.get('day')).toBe(targetDay)
        expect(update.searchParams.get('page')).toBeNull()
    },
}

// selecting a quiet UTC day shows No Data in Details and hides the pager while keeping the chart
export const QuietDayDetails: StoryObj = {
    ...analyzed({}, {day: QUIET_DAY}),
    play: async ({canvasElement}) => {
        const details = canvasElement.querySelector<HTMLElement>('[data-slot="contract-calling-details"]')!
        expect(within(details).getByRole('button', {name: 'Select UTC day'})).toHaveTextContent(QUIET_DAY)
        expect(within(details).getByText('No Data')).toBeVisible()
        expect(within(details).queryByRole('navigation', {name: 'pagination'})).toBeNull()
        expect(analysisChartEl(canvasElement)).not.toBeNull()
    },
}

// a ?day= past the latest indexed UTC day clamps back to headDay
export const FutureDayClamped: StoryObj = {
    ...analyzed({}, {day: '2099-12-31'}),
    play: async ({canvasElement}) => {
        const details = canvasElement.querySelector<HTMLElement>('[data-slot="contract-calling-details"]')!
        expect(within(details).getByRole('button', {name: 'Select UTC day'})).toHaveTextContent(DAYS.at(-1)!.day)
        expect(details.querySelectorAll('tbody tr').length).toBeGreaterThan(0)
    },
}

// a malformed ?day= value falls back to the latest active day
export const MalformedDayFallback: StoryObj = {
    ...analyzed(
        {
            contractDays: [],
            priorContractDay: {...DAYS[0], day: '2026-01-15'},
            contractCallerDays: [{day: '2026-01-15', caller: evmAddress(201), calls: 12}],
        },
        {r: '30', day: 'not-a-day'}
    ),
    play: async ({canvasElement}) => {
        const details = canvasElement.querySelector<HTMLElement>('[data-slot="contract-calling-details"]')!
        expect(within(details).getByRole('button', {name: 'Select UTC day'})).toHaveTextContent('2026-01-15')
        expect(details.querySelectorAll('tbody tr')).toHaveLength(1)
    },
}

// a future ?before= clamps to the newest indexed UTC day instead of forging future days or overflowing past year 9999
export const FutureBeforeClamped: StoryObj = {
    ...analyzed({}, {after: DAYS[0].day, before: '9999-12-31'}),
    play: all(cardsFit, axesLegible, tooltipsInView, async ({canvasElement}) => {
        const panel = analysisPanel(canvasElement)
        const [days] = categoriesIn(panel)
        expect(days).toHaveLength(30)
        expect(days[0]).toBe(DAYS[0].day)
        expect(days.at(-1)).toBe('2026-10-20')
    }),
}

// a genesis-only head with no timestamp hides the summary and shows No Data even when ?before= is set
export const GenesisHead: StoryObj = {
    ...analyzed({headTimestamp: null}, {after: '2026-01-01', before: '9999-12-31'}),
    play: all(cardsFit, async ({canvasElement}) => {
        const panel = analysisPanel(canvasElement)
        expect(canvasElement.querySelector('[data-slot="contract-analysis-summary"]')).toBeNull()
        expect(within(panel).getAllByText('No Data').length).toBeGreaterThanOrEqual(2)
        expect(within(panel).queryByRole('button', {name: 'Chart menu'})).toBeNull()
    }),
}

// inverted custom bounds leave an empty chart without crashing
export const InvertedRange: StoryObj = {
    ...analyzed({}, {after: DAYS.at(-1)!.day, before: DAYS[0].day}),
    play: all(cardsFit, async ({canvasElement}) => {
        const panel = analysisPanel(canvasElement)
        expect(canvasElement.querySelector('[data-slot="contract-analysis-summary"]')).toBeNull()
        expect(within(panel).queryByRole('button', {name: 'Chart menu'})).toBeNull()
        expect(within(panel).getAllByText('No Data').length).toBeGreaterThanOrEqual(1)
    }),
}

// malformed custom dates fall back to the default 365D preset
export const MalformedRange: StoryObj = {
    ...analyzed({}, {after: 'not-a-date', before: '2026-99-99'}),
    play: all(cardsFit, axesLegible, tooltipsInView, async ({canvasElement}) => {
        const panel = analysisPanel(canvasElement)
        const activeRange = within(within(panel).getByRole('navigation', {name: 'Range'})).getAllByRole('link').find(l => l.dataset.active === 'true')
        expect(activeRange?.textContent).toBe('365D')
        const [days] = categoriesIn(panel)
        expect(days).toHaveLength(30)
    }),
}

// extreme u128 fees, huge gas totals, and INT_MAX calls stay legible on axes, summary, and tooltips across all widths
const EXTREME_CONTRACT_DAYS = DAYS.slice(-3).map((d, i) => ({
    ...d,
    calls: 2_147_483_647 - i * 100_000_000,
    failedCalls: 1_000_000_000,
    callers: 500_000_000,
    gasUsed: '999999999999999999999',
    fees: (2n ** 128n - 1n).toString(),
}))

export const ExtremeBigIntValues: StoryObj = {
    ...analyzed({contractDays: EXTREME_CONTRACT_DAYS}),
    play: all(cardsFit, axesLegible, tooltipsInView, async ({canvasElement}) => {
        const summary = canvasElement.querySelector<HTMLElement>('[data-slot="contract-analysis-summary"]')!
        expect(within(summary).getByText('3,000,000,000 failed')).toBeVisible()
        const [days] = categoriesIn(analysisPanel(canvasElement))
        expect(days).toHaveLength(3)
    }),
}
