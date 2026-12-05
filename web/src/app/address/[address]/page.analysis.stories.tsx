import type {StoryObj} from '@storybook/nextjs-vite'
import * as echarts from 'echarts'
import {expect, screen, waitFor, within} from 'storybook/test'
import {at, HEAD} from '../../../../../mock/fixtures.js'
import {contractCallerDayRows, contractDayRows, contractMethodDayRows, evmAddress} from '../../../../../mock/fixtures/evm.js'
import {all, axesLegible, categoriesIn, expectPagersFit, lastTooltipLines, lonePointsPainted, plotLefts, tabPanel, tooltipsInView} from '../../../../.storybook/fit'
import {fourbyte} from '../../../../.storybook/fourbyte'
import {pageMeta} from '../../../../.storybook/page'
import {sourcifyUnverified} from '../../../../.storybook/sourcify'
import {urlUpdates} from '../../../../.storybook/url'
import EvmAddressPage from './page'
import {addressPage, contract, deploy} from './page.stories.helpers'

export default {title: 'Pages/EVM Address/Analysis', ...pageMeta(EvmAddressPage)}

const HEAD_ISO = at(HEAD)
const DAYS = contractDayRows(contract, 30)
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
    play: all(axesLegible, tooltipsInView, async ({canvasElement}) => {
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
        expect(within(summary).getByText(expectedCalls)).toBeVisible()
        expect(within(summary).getByText(`${expectedFailed} failed`)).toBeVisible()
        expect(within(summary).getByText(String(DAYS.length))).toBeVisible()

        await noteAligned(canvasElement, 'summed over each UTC day · calling accounts are distinct per day')
        const [tipLines] = lastTooltipLines(panel)
        expect(tipLines[0]).toBe(`${DAYS.at(-1)!.day} (UTC)`)
        expect(tipLines.some(l => l.includes('Calls'))).toBe(true)
        expect(tipLines.some(l => l.includes('Calling Accounts'))).toBe(true)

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
    play: all(axesLegible, tooltipsInView, async ({canvasElement}) => {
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
    play: all(axesLegible, tooltipsInView, async ({canvasElement}) => {
        const {series} = chartOption(canvasElement)
        expect(series.map(s => [s.name, s.type])).toEqual([['Fees', 'line']])
        await noteAligned(canvasElement, 'summed over each UTC day · fees paid by direct calls')
        expect(canvasElement.querySelector('[data-slot="contract-calling-details"]')).toBeNull()
    }),
}

// an unknown chart key falls back to Contract Calling
export const UnknownView: StoryObj = {
    ...analyzed({}, {chart: 'unknown'}),
    play: async ({canvasElement}) => {
        await waitFor(() => expect(chartViews(canvasElement).find(l => l.dataset.active === 'true')?.textContent).toBe('Contract Calling'))
    },
}

// a single indexed active day paints both the bar and the lone line point cleanly
export const OneDay: StoryObj = {
    ...analyzed({
        contractDays: DAYS.slice(-1),
        contractCallerDays: CALLERS.filter(c => c.day === DAYS.at(-1)!.day),
    }),
    play: async ({canvasElement}) => {
        await lonePointsPainted({canvasElement: analysisPanel(canvasElement)})
    },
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
    play: async ({canvasElement}) => {
        const panel = analysisPanel(canvasElement)
        await waitFor(() => expect(categoriesIn(panel)).toHaveLength(1))
        const [days] = categoriesIn(panel)
        expect(days).toHaveLength(31)
        const summary = canvasElement.querySelector<HTMLElement>('[data-slot="contract-analysis-summary"]')!
        expect(within(summary).getAllByText('0').length).toBeGreaterThanOrEqual(2)
        const details = canvasElement.querySelector<HTMLElement>('[data-slot="contract-calling-details"]')!
        expect(within(details).getByRole('button', {name: 'Select UTC day'})).toHaveTextContent('2026-01-15')
    },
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
    play: async ({canvasElement}) => {
        expect(canvasElement.querySelector('[data-slot="contract-analysis-summary"]')).toBeNull()
        const details = canvasElement.querySelector<HTMLElement>('[data-slot="contract-calling-details"]')!
        expect(within(details).getByText('No Data')).toBeVisible()
        expect(within(details).queryByRole('navigation', {name: 'pagination'})).toBeNull()
        // chart empty state plus Calling Overview (2) plus Details (1) all render No Data
        expect(within(canvasElement).getAllByText('No Data').length).toBeGreaterThanOrEqual(4)
    },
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
