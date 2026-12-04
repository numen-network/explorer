import type {StoryObj} from '@storybook/nextjs-vite'
import * as echarts from 'echarts'
import {expect, waitFor, within} from 'storybook/test'
import {at, HEAD} from '../../../../../mock/fixtures.js'
import {tokenDayRows} from '../../../../../mock/fixtures/evm.js'
import {all, axesLegible, categoriesIn, lastTooltipLines, lonePointsPainted, plotLefts, tooltipsInView} from '../../../../.storybook/fit'
import {pageMeta} from '../../../../.storybook/page'
import TokenPage from './page'
import {bare, orbit, tokenPage} from './page.stories.helpers'

export default {title: 'Pages/Token/Analysis', ...pageMeta(TokenPage)}

const HEAD_ISO = at(HEAD)
const DAYS = tokenDayRows(orbit, 30)
const NULL_SUPPLY_DAYS = tokenDayRows(orbit, 14, {nullSupply: true})
const BARE_DAYS = tokenDayRows(bare, 14)

const analyzed = (
    spec: Parameters<typeof tokenPage>[1] = {},
    searchParams: Record<string, string> = {},
    tok = orbit
) => tokenPage(tok, {headTimestamp: HEAD_ISO, tokenDays: DAYS, ...spec}, {tab: 'analysis', ...searchParams})

const chartOption = (root: HTMLElement) => {
    const el = root.querySelector<HTMLElement>('[_echarts_instance_]')!
    return echarts.getInstanceByDom(el)!.getOption() as {series: {name: string; type: string; data: number[]}[]}
}

const noteAligned = async (root: HTMLElement, note: string) => {
    const text = within(root).getByText(note)
    expect(text.closest('[data-slot=card]')).not.toBeNull()
    const chart = root.querySelector<HTMLElement>('[_echarts_instance_]')!
    await waitFor(() =>
        expect(text.getBoundingClientRect().left + parseFloat(getComputedStyle(text).paddingLeft) - chart.getBoundingClientRect().left).toBeCloseTo(
            plotLefts(root)[0],
            0
        )
    )
}

const chartViews = (root: HTMLElement) => within(within(root).getByRole('navigation', {name: 'Chart'})).getAllByRole('link')

export const TransferVolume: StoryObj = {
    ...analyzed(),
    play: all(axesLegible, tooltipsInView, async ({canvasElement}) => {
        expect(chartViews(canvasElement).map(l => [l.textContent, l.dataset.active])).toEqual([
            ['Transfer Volume', 'true'],
            ['Transfers', 'false'],
            ['Transfer Accounts', 'false'],
            ['Minted / Burned', 'false'],
            ['Total Supply', 'false'],
            ['Holders', 'false'],
        ])
        const [days] = categoriesIn(canvasElement)
        expect(days).toHaveLength(30)
        expect(days[0]).toBe(DAYS[0].day)
        expect(days.at(-1)).toBe(DAYS.at(-1)!.day)

        const {series} = chartOption(canvasElement)
        expect(series.map(s => [s.name, s.type])).toEqual([['Transfer Volume', 'bar']])
        const quiet = days.findIndex(d => !DAYS.some(r => r.day === d))
        expect(quiet).toBeGreaterThan(-1)
        expect(series[0].data[quiet]).toBe(0)

        const summary = canvasElement.querySelector<HTMLElement>('[data-slot="token-analysis-summary"]')!
        expect(summary).not.toBeNull()
        const expectedTransfers = DAYS.reduce((n, r) => n + r.transfers, 0).toLocaleString('en-US')
        expect(within(summary).getByText(expectedTransfers)).toBeVisible()
        expect(within(summary).getByText('Minted')).toBeVisible()
        expect(within(summary).getByText('Burned')).toBeVisible()

        await noteAligned(canvasElement, 'summed over each UTC day')
        expect(lastTooltipLines(canvasElement)[0][0]).toBe(`${DAYS.at(-1)!.day} (UTC)`)
    }),
}

export const Transfers: StoryObj = {
    ...analyzed({}, {chart: 'transfers'}),
    play: all(axesLegible, tooltipsInView, async ({canvasElement}) => {
        const {series} = chartOption(canvasElement)
        expect(series.map(s => [s.name, s.type])).toEqual([['Transfers', 'bar']])
        const [days] = categoriesIn(canvasElement)
        const quiet = days.findIndex(d => !DAYS.some(r => r.day === d))
        expect(series[0].data[quiet]).toBe(0)
        await noteAligned(canvasElement, 'summed over each UTC day')
    }),
}

export const TransferAccounts: StoryObj = {
    ...analyzed({}, {chart: 'accounts'}),
    play: all(axesLegible, tooltipsInView, async ({canvasElement}) => {
        const {series} = chartOption(canvasElement)
        expect(series.map(s => [s.name, s.type])).toEqual([['Transfer Accounts', 'bar']])
        await noteAligned(canvasElement, 'distinct non-zero addresses per UTC day')
    }),
}

export const MintedBurned: StoryObj = {
    ...analyzed({}, {chart: 'mint-burn'}),
    play: all(axesLegible, tooltipsInView, async ({canvasElement}) => {
        const {series} = chartOption(canvasElement)
        expect(series.map(s => [s.name, s.type])).toEqual([
            ['Minted', 'bar'],
            ['Burned', 'bar'],
        ])
        expect(series[0].data.some(v => v > 0)).toBe(true)
        expect(series[1].data.some(v => v < 0)).toBe(true)
        // at least one day has both mint and burn simultaneously
        expect(series[0].data.some((v, i) => v > 0 && series[1].data[i] < 0)).toBe(true)
        await noteAligned(canvasElement, 'summed over each UTC day · transfers from or to the zero address')
        const [lines] = lastTooltipLines(canvasElement)
        expect(lines.some(l => l.includes('Minted'))).toBe(true)
        expect(lines.some(l => l.includes('Burned'))).toBe(true)
        expect(lines.some(l => l.includes('Net'))).toBe(true)
    }),
}

export const TotalSupply: StoryObj = {
    ...analyzed({}, {chart: 'supply'}),
    play: all(axesLegible, tooltipsInView, async ({canvasElement}) => {
        const {series} = chartOption(canvasElement)
        expect(series.map(s => [s.name, s.type])).toEqual([['Total Supply', 'line']])
        const [days] = categoriesIn(canvasElement)
        const quiet = days.findIndex(d => !DAYS.some(r => r.day === d))
        expect(series[0].data[quiet]).toBe(series[0].data[quiet - 1])
        await noteAligned(canvasElement, 'at the last block of each UTC day')
    }),
}

export const Holders: StoryObj = {
    ...analyzed({}, {chart: 'holders'}),
    play: all(axesLegible, tooltipsInView, async ({canvasElement}) => {
        const {series} = chartOption(canvasElement)
        expect(series.map(s => [s.name, s.type])).toEqual([['Holders', 'line']])
        const [days] = categoriesIn(canvasElement)
        const quiet = days.findIndex(d => !DAYS.some(r => r.day === d))
        expect(series[0].data[quiet]).toBe(series[0].data[quiet - 1])
        await noteAligned(canvasElement, 'at the last block of each UTC day')
        const [lines] = lastTooltipLines(canvasElement)
        expect(lines.some(l => l.includes('Holders'))).toBe(true)
    }),
}

// an unknown chart key falls back to the default view
export const UnknownView: StoryObj = {
    ...analyzed({}, {chart: 'unknown'}),
    play: async ({canvasElement}) => {
        await waitFor(() => expect(chartViews(canvasElement).find(l => l.dataset.active === 'true')?.textContent).toBe('Transfer Volume'))
    },
}

// a single indexed day draws as a visible point on stock line charts
export const OneDay: StoryObj = {
    ...analyzed({tokenDays: DAYS.slice(-1)}, {chart: 'supply'}),
    play: lonePointsPainted,
}

// no activity inside 30D carries prior Total Supply flat across the whole window
export const QuietWindow: StoryObj = {
    ...analyzed({tokenDays: [], priorDay: {...DAYS[0], day: '2020-01-01'}}, {chart: 'supply', r: '30'}),
    play: async ({canvasElement}) => {
        await waitFor(() => expect(categoriesIn(canvasElement)).toHaveLength(1))
        const [days] = categoriesIn(canvasElement)
        expect(days).toHaveLength(31)
        expect(new Set(chartOption(canvasElement).series[0].data).size).toBe(1)
        const summary = canvasElement.querySelector<HTMLElement>('[data-slot="token-analysis-summary"]')!
        expect(within(summary).getByText('0')).toBeVisible()
    },
}

// a token reverting on totalSupply shows No data available for Total Supply while keeping flow summary
export const NullSupply: StoryObj = {
    ...analyzed({tokenDays: NULL_SUPPLY_DAYS}, {chart: 'supply'}),
    play: async ({canvasElement}) => {
        expect(canvasElement.querySelector('[data-slot="token-analysis-summary"]')).not.toBeNull()
        await within(canvasElement).findByText('No data available')
    },
}

// a date range entirely before the token existed hides summary and shows No data available
export const EmptyRange: StoryObj = {
    ...analyzed({tokenDays: [], priorDay: null}, {after: '2020-01-01', before: '2020-01-31'}),
    play: async ({canvasElement}) => {
        expect(canvasElement.querySelector('[data-slot="token-analysis-summary"]')).toBeNull()
        await within(canvasElement).findByText('No data available')
    },
}

// a token without name, symbol or decimals renders amounts cleanly without undefined labels
export const BareToken: StoryObj = {
    ...analyzed({tokenDays: BARE_DAYS}, {chart: 'mint-burn'}, bare),
    play: all(axesLegible, tooltipsInView, async ({canvasElement}) => {
        const summary = canvasElement.querySelector<HTMLElement>('[data-slot="token-analysis-summary"]')!
        expect(summary.textContent).not.toContain('undefined')
        expect(chartOption(canvasElement).series.map(s => s.name)).toEqual(['Minted', 'Burned'])
    }),
}
