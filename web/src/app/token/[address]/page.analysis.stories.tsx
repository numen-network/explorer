import type {StoryObj} from '@storybook/nextjs-vite'
import * as echarts from 'echarts'
import {expect, screen, waitFor, within} from 'storybook/test'
import {fmtBalance} from '@/lib/format'
import {at, HEAD} from '../../../../../mock/fixtures.js'
import {tokenDayRows, UINT256_MAX} from '../../../../../mock/fixtures/evm.js'
import {all, axesLegible, cardsFit, categoriesIn, lastTooltipLines, lonePointsPainted, plotLefts, tooltipsInView} from '../../../../.storybook/fit'
import {pageMeta} from '../../../../.storybook/page'
import TokenPage from './page'
import {bare, huge, orbit, tokenPage} from './page.stories.helpers'

export default {title: 'Pages/Token/Analysis', ...pageMeta(TokenPage)}

const HEAD_ISO = at(HEAD)
const DAYS = tokenDayRows(orbit, 30)
const NULL_SUPPLY_DAYS = tokenDayRows(orbit, 14, {nullSupply: true})
const BARE_DAYS = tokenDayRows(bare, 14)
const FIXED_SUPPLY_DAYS = DAYS.slice(-10).map(r => ({...r, mintCount: 0, mintVolume: '0', burnCount: 0, burnVolume: '0'}))
const PARTIAL_NULL_DAYS = DAYS.map((r, i) => (i < 5 ? {...r, totalSupply: null} : r))

const analyzed = (
    spec: Parameters<typeof tokenPage>[1] = {},
    searchParams: Record<string, string> = {},
    tok = orbit
) => tokenPage(tok, {headTimestamp: HEAD_ISO, tokenDays: DAYS, ...spec}, {tab: 'analysis', ...searchParams})

const chartOption = (root: HTMLElement) => {
    const el = root.querySelector<HTMLElement>('[_echarts_instance_]')!
    return echarts.getInstanceByDom(el)!.getOption() as {series: {name: string; type: string; data: number[]}[]}
}

function tooltipAt(root: HTMLElement, dataIndex: number) {
    const el = root.querySelector<HTMLElement>('[_echarts_instance_]')!
    const chart = echarts.getInstanceByDom(el)!
    chart.setOption({tooltip: {transitionDuration: 0}})
    chart.dispatchAction({type: 'showTip', seriesIndex: 0, dataIndex})
    const viewport = chart.getZr().painter.getViewportRoot()
    const tip = [...chart.getDom().children].find(node => node !== viewport)!
    return tip.querySelector<HTMLElement>('[data-chart-tip]') ?? (tip as HTMLElement)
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
const rangeViews = (root: HTMLElement) => within(within(root).getByRole('navigation', {name: 'Range'})).getAllByRole('link')

export const TransferVolume: StoryObj = {
    ...analyzed(),
    play: all(axesLegible, tooltipsInView, async ({canvas, canvasElement, userEvent}) => {
        const views = chartViews(canvasElement)
        expect(views.map(l => [l.textContent, l.dataset.active])).toEqual([
            ['Transfer Volume', 'true'],
            ['Transfers', 'false'],
            ['Transfer Accounts', 'false'],
            ['Minted / Burned', 'false'],
            ['Total Supply', 'false'],
            ['Holders', 'false'],
        ])
        expect(views[0]).toHaveAttribute('href', `/token/${orbit.id}?tab=analysis`)
        expect(views[1]).toHaveAttribute('href', `/token/${orbit.id}?tab=analysis&chart=transfers`)
        const ranges = rangeViews(canvasElement)
        expect(ranges.find(l => l.textContent === '365D')).toHaveAttribute('data-active', 'true')
        expect(ranges.find(l => l.textContent === '365D')).toHaveAttribute('href', `/token/${orbit.id}?tab=analysis`)
        expect(canvas.getByRole('button', {name: 'Chart menu'})).toBeVisible()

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
        const mintedVal = summary.children[2].children[1] as HTMLElement
        const burnedVal = summary.children[3].children[1] as HTMLElement
        expect(mintedVal).toHaveClass('text-good')
        expect(mintedVal.textContent).toMatch(/^\+/)
        expect(burnedVal).toHaveClass('text-destructive')
        expect(burnedVal.textContent).toMatch(/^−/)

        const totalVol = DAYS.reduce((sum, r) => sum + BigInt(r.transferVolume), 0n)
        const volTrigger = summary.children[0].querySelector<HTMLElement>('[data-slot=tooltip-trigger]')!
        await userEvent.hover(volTrigger)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent(fmtBalance(totalVol, orbit.decimals!, orbit.symbol!))
        await userEvent.unhover(volTrigger)
        await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())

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
        const bothIdx = series[0].data.findIndex((v, i) => v > 0 && series[1].data[i] < 0)
        expect(bothIdx).toBeGreaterThan(-1)
        const posNetIdx = series[0].data.findIndex((v, i) => v + series[1].data[i] > 0)
        const quietIdx = series[0].data.findIndex((v, i) => v === 0 && series[1].data[i] === 0)
        expect(posNetIdx).toBeGreaterThan(-1)
        expect(quietIdx).toBeGreaterThan(-1)
        await noteAligned(canvasElement, 'summed over each UTC day · transfers from or to the zero address')

        const posTip = tooltipAt(canvasElement, posNetIdx)
        const posNet = within(posTip).getByText('Net').nextElementSibling as HTMLElement
        expect(posNet).toHaveClass('text-good')
        expect(posNet.textContent).toMatch(/^\+/)

        const zeroTip = tooltipAt(canvasElement, quietIdx)
        const zeroNet = within(zeroTip).getByText('Net').nextElementSibling as HTMLElement
        expect(zeroNet.textContent).toBe('0 oUSD')
        expect(zeroNet).not.toHaveClass('text-good')
        expect(zeroNet).not.toHaveClass('text-destructive')

        const negTip = tooltipAt(canvasElement, series[0].data.length - 1)
        const negNet = within(negTip).getByText('Net').nextElementSibling as HTMLElement
        expect(negNet).toHaveClass('text-destructive')
        expect(negNet.textContent).toMatch(/^−/)
    }),
}

export const FixedSupplyFlow: StoryObj = {
    ...analyzed({tokenDays: FIXED_SUPPLY_DAYS}, {chart: 'mint-burn'}),
    play: all(axesLegible, tooltipsInView, async ({canvasElement}) => {
        const {series} = chartOption(canvasElement)
        expect(series[0].data.every(v => v === 0)).toBe(true)
        expect(series[1].data.every(v => v === 0)).toBe(true)

        const summary = canvasElement.querySelector<HTMLElement>('[data-slot="token-analysis-summary"]')!
        const mintedVal = summary.children[2].children[1] as HTMLElement
        const burnedVal = summary.children[3].children[1] as HTMLElement
        expect(mintedVal.textContent).toBe('0 oUSD')
        expect(mintedVal).toHaveClass('text-foreground')
        expect(burnedVal.textContent).toBe('0 oUSD')
        expect(burnedVal).toHaveClass('text-foreground')

        const tip = tooltipAt(canvasElement, 0)
        const net = within(tip).getByText('Net').nextElementSibling as HTMLElement
        expect(net.textContent).toBe('0 oUSD')
        expect(net).not.toHaveClass('text-good')
        expect(net).not.toHaveClass('text-destructive')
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

        const bothIdx = days.findIndex(d => {
            const row = DAYS.find(r => r.day === d)
            return row != null && BigInt(row.mintVolume) > 0n && BigInt(row.burnVolume) > 0n
        })
        expect(bothIdx).toBeGreaterThan(-1)
        const bothTip = tooltipAt(canvasElement, bothIdx)
        const minted = within(bothTip).getByText('Minted').nextElementSibling as HTMLElement
        const burned = within(bothTip).getByText('Burned').nextElementSibling as HTMLElement
        expect(minted).toHaveClass('text-good')
        expect(minted.textContent).toMatch(/^\+/)
        expect(burned).toHaveClass('text-destructive')
        expect(burned.textContent).toMatch(/^−/)

        const quietTip = tooltipAt(canvasElement, quiet)
        expect(within(quietTip).queryByText('Minted')).toBeNull()
        expect(within(quietTip).queryByText('Burned')).toBeNull()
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

        const posIdx = series[0].data.findIndex((v, i) => i > 0 && v > series[0].data[i - 1])
        const negIdx = series[0].data.findIndex((v, i) => i > 0 && v < series[0].data[i - 1])
        expect(posIdx).toBeGreaterThan(0)
        expect(negIdx).toBeGreaterThan(0)

        const posChange = within(tooltipAt(canvasElement, posIdx)).getByText('Change').nextElementSibling as HTMLElement
        expect(posChange).toHaveClass('text-good')
        expect(posChange.textContent).toMatch(/^\+/)

        const negChange = within(tooltipAt(canvasElement, negIdx)).getByText('Change').nextElementSibling as HTMLElement
        expect(negChange).toHaveClass('text-destructive')
        expect(negChange.textContent).toMatch(/^−/)

        expect(within(tooltipAt(canvasElement, quiet)).queryByText('Change')).toBeNull()
    }),
}

// r=all drops the lower bound and preserves range across chart links and chart across range controls
export const AllRange: StoryObj = {
    ...analyzed({}, {chart: 'transfers', r: 'all'}),
    play: all(axesLegible, tooltipsInView, async ({canvas, canvasElement}) => {
        const views = chartViews(canvasElement)
        expect(views[0]).toHaveAttribute('href', `/token/${orbit.id}?tab=analysis&r=all`)
        expect(views[5]).toHaveAttribute('href', `/token/${orbit.id}?tab=analysis&r=all&chart=holders`)
        const ranges = rangeViews(canvasElement)
        expect(ranges.find(l => l.textContent === 'ALL')).toHaveAttribute('data-active', 'true')
        expect(ranges.find(l => l.textContent === '30D')).toHaveAttribute('href', `/token/${orbit.id}?tab=analysis&chart=transfers&r=30`)
        expect(ranges.find(l => l.textContent === '365D')).toHaveAttribute('href', `/token/${orbit.id}?tab=analysis&chart=transfers`)
        const form = canvasElement.querySelector('form')!
        expect(form.querySelector<HTMLInputElement>('input[type=hidden][name=tab]')?.value).toBe('analysis')
        expect(form.querySelector<HTMLInputElement>('input[type=hidden][name=chart]')?.value).toBe('transfers')
        expect(canvas.getByRole('button', {name: 'Chart menu'})).toBeVisible()
    }),
}

// a populated custom date window preserves after/before across chart links and computes day-0 Holders delta from prior
export const CustomRange: StoryObj = {
    ...analyzed({}, {chart: 'holders', after: DAYS[5].day, before: DAYS[20].day}),
    play: all(axesLegible, tooltipsInView, async ({canvasElement}) => {
        const [days] = categoriesIn(canvasElement)
        expect(days[0]).toBe(DAYS[5].day)
        expect(days.at(-1)).toBe(DAYS[20].day)
        const views = chartViews(canvasElement)
        expect(views[0]).toHaveAttribute('href', `/token/${orbit.id}?tab=analysis&after=${DAYS[5].day}&before=${DAYS[20].day}`)
        expect(views[1]).toHaveAttribute('href', `/token/${orbit.id}?tab=analysis&after=${DAYS[5].day}&before=${DAYS[20].day}&chart=transfers`)
        for (const r of rangeViews(canvasElement)) {
            expect(r).toHaveAttribute('data-active', 'false')
            expect(r.getAttribute('href')).toContain('chart=holders')
        }
        const day0Delta = DAYS[5].holderCount - DAYS[4].holderCount
        const day0Change = within(tooltipAt(canvasElement, 0)).getByText('Change').nextElementSibling as HTMLElement
        expect(day0Change.textContent).toBe(`${day0Delta > 0 ? '+' : '−'}${Math.abs(day0Delta)}`)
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
    play: all(cardsFit, lonePointsPainted, axesLegible, tooltipsInView),
}

// no activity inside 30D carries prior Total Supply flat across the whole window with neutral zero summary values
export const QuietWindow: StoryObj = {
    ...analyzed({tokenDays: [], priorDay: {...DAYS[0], day: '2020-01-01'}}, {chart: 'supply', r: '30'}),
    play: all(cardsFit, axesLegible, tooltipsInView, async ({canvasElement}) => {
        await waitFor(() => expect(categoriesIn(canvasElement)).toHaveLength(1))
        const [days] = categoriesIn(canvasElement)
        expect(days).toHaveLength(31)
        expect(new Set(chartOption(canvasElement).series[0].data).size).toBe(1)
        const summary = canvasElement.querySelector<HTMLElement>('[data-slot="token-analysis-summary"]')!
        expect((summary.children[0].children[1] as HTMLElement).textContent).toBe('0 oUSD')
        expect((summary.children[1].children[1] as HTMLElement).textContent).toBe('0')
        const mintedVal = summary.children[2].children[1] as HTMLElement
        const burnedVal = summary.children[3].children[1] as HTMLElement
        expect(mintedVal.textContent).toBe('0 oUSD')
        expect(mintedVal).toHaveClass('text-foreground')
        expect(mintedVal).not.toHaveClass('text-good')
        expect(burnedVal.textContent).toBe('0 oUSD')
        expect(burnedVal).toHaveClass('text-foreground')
        expect(burnedVal).not.toHaveClass('text-destructive')
    }),
}

// early days with null totalSupply are skipped from the supply series while summary spans the full window
export const PartialNullSupply: StoryObj = {
    ...analyzed({tokenDays: PARTIAL_NULL_DAYS}, {chart: 'supply'}),
    play: all(axesLegible, tooltipsInView, async ({canvasElement}) => {
        const [days] = categoriesIn(canvasElement)
        expect(days[0]).toBe(PARTIAL_NULL_DAYS[5].day)
        expect(days.at(-1)).toBe(PARTIAL_NULL_DAYS.at(-1)!.day)
        const summary = canvasElement.querySelector<HTMLElement>('[data-slot="token-analysis-summary"]')!
        const allTransfers = PARTIAL_NULL_DAYS.reduce((n, r) => n + r.transfers, 0).toLocaleString('en-US')
        expect(within(summary).getByText(allTransfers)).toBeVisible()
    }),
}

// a token reverting on totalSupply shows No data available for Total Supply while keeping flow summary and hiding ChartMenu
export const NullSupply: StoryObj = {
    ...analyzed({tokenDays: NULL_SUPPLY_DAYS}, {chart: 'supply'}),
    play: async ({canvas, canvasElement}) => {
        expect(canvasElement.querySelector('[data-slot="token-analysis-summary"]')).not.toBeNull()
        expect(canvas.queryByRole('button', {name: 'Chart menu'})).toBeNull()
        await within(canvasElement).findByText('No data available')
    },
}

// a date range entirely before the token existed hides summary, hides ChartMenu, and shows No data available
export const EmptyRange: StoryObj = {
    ...analyzed({tokenDays: [], priorDay: null}, {after: '2020-01-01', before: '2020-01-31'}),
    play: async ({canvas, canvasElement}) => {
        expect(canvasElement.querySelector('[data-slot="token-analysis-summary"]')).toBeNull()
        expect(canvas.queryByRole('button', {name: 'Chart menu'})).toBeNull()
        await within(canvasElement).findByText('No data available')
    },
}

// an inverted after > before range returns an empty view with hidden summary and ChartMenu
export const InvertedRange: StoryObj = {
    ...analyzed({}, {after: DAYS[20].day, before: DAYS[5].day}),
    play: async ({canvas, canvasElement}) => {
        expect(canvasElement.querySelector('[data-slot="token-analysis-summary"]')).toBeNull()
        expect(canvas.queryByRole('button', {name: 'Chart menu'})).toBeNull()
        await within(canvasElement).findByText('No data available')
    },
}

// a genesis-only head with no timestamp yields an empty view with hidden summary and ChartMenu
export const NullHead: StoryObj = {
    ...analyzed({headTimestamp: null}),
    play: async ({canvas, canvasElement}) => {
        expect(canvasElement.querySelector('[data-slot="token-analysis-summary"]')).toBeNull()
        expect(canvas.queryByRole('button', {name: 'Chart menu'})).toBeNull()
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

// a future before date clamps to the indexed head day instead of forging future days
export const FutureBeforeClamped: StoryObj = {
    ...analyzed({}, {chart: 'supply', after: DAYS[5].day, before: '9999-12-31'}),
    play: all(cardsFit, axesLegible, tooltipsInView, async ({canvasElement}) => {
        const [days] = categoriesIn(canvasElement)
        expect(days[0]).toBe(DAYS[5].day)
        expect(days.at(-1)).toBe(HEAD_ISO.slice(0, 10))
    }),
}

// a future before date on a genesis-only head with no timestamp yields an empty view without looping
export const NullHeadWithFutureBefore: StoryObj = {
    ...analyzed({headTimestamp: null}, {before: '9999-12-31'}),
    play: async ({canvas, canvasElement}) => {
        expect(canvasElement.querySelector('[data-slot="token-analysis-summary"]')).toBeNull()
        expect(canvas.queryByRole('button', {name: 'Chart menu'})).toBeNull()
        await within(canvasElement).findByText('No data available')
    },
}

const EXTREME_TOKEN = {...huge, decimals: 0}
const EXTREME_DAYS = DAYS.slice(-7).map((r, i) => ({
    ...r,
    transferVolume: i === 6 ? UINT256_MAX : '5000000000000000000000000000000000000000',
    mintCount: i % 2 === 0 ? 2 : 0,
    mintVolume: i % 2 === 0 ? UINT256_MAX : '0',
    burnCount: i % 2 === 1 ? 1 : 0,
    burnVolume: i % 2 === 1 ? UINT256_MAX : '0',
    totalSupply: UINT256_MAX,
}))

// uint256 max volumes with decimals=0 keep Y-axis ticks, summary, and tooltips inside a 320px phone
export const ExtremeNumbers: StoryObj = {
    ...analyzed({tokenDays: EXTREME_DAYS}, {chart: 'volume'}, EXTREME_TOKEN),
    play: all(cardsFit, axesLegible, tooltipsInView),
}

export const ExtremeMintBurn: StoryObj = {
    ...analyzed({tokenDays: EXTREME_DAYS}, {chart: 'mint-burn'}, EXTREME_TOKEN),
    play: all(cardsFit, axesLegible, tooltipsInView),
}
