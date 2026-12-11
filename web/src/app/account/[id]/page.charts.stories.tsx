import type {StoryObj} from '@storybook/nextjs-vite'
import * as echarts from 'echarts'
import {expect, waitFor, within} from 'storybook/test'
import {ss58Encode} from '@/lib/ss58'
import {accountDayRows, MAX_U128, SUBJECT} from '../../../../../mock/fixtures/accounts.js'
import {block, chainInfo, HEAD, numn} from '../../../../../mock/fixtures.js'
import {all, axesLegible, cardsFit, categoriesIn, lastTooltipLines, lonePointsPainted, pixelAt, tooltipsInView, plotLefts} from '../../../../.storybook/fit'
import {pageMeta, pageStory} from '../../../../.storybook/page'
import AccountPage from './page'
import {wellKnown, build, Spec} from './page.stories.helpers'

export default {title: 'Pages/Account/Charts', ...pageMeta(AccountPage), decorators: [wellKnown]}

const SUBJECT_ADDR = ss58Encode(SUBJECT, chainInfo.ss58)
const FIXED_HEAD_ISO = '2026-10-20T12:00:00.000Z'
const FIXED_HEAD_MS = Date.parse(FIXED_HEAD_ISO)
const fixedDay = (back: number) => new Date(FIXED_HEAD_MS - back * 86_400_000).toISOString().slice(0, 10)

// pin head and day rows to a fixed UTC calendar window so stories never drift across UTC midnight
const RAW_DAYS = accountDayRows(30)
const LAST_RAW_MS = Date.parse(`${RAW_DAYS.at(-1)!.day}T00:00:00Z`)
const DAYS = RAW_DAYS.map(r => {
    const back = Math.round((LAST_RAW_MS - Date.parse(`${r.day}T00:00:00Z`)) / 86_400_000)
    return {...r, day: fixedDay(back)}
})

const charted = (spec: Spec = {}, searchParams: Record<string, string> = {}, headTimestamp: string | null = FIXED_HEAD_ISO) => {
    const data = build({accountDays: DAYS, ...spec})
    const origBlocks = data.blocks as (args?: {where?: Record<string, unknown>}) => unknown[]
    return pageStory(
        {
            ...data,
            blocks: (args: {where?: Record<string, unknown>} = {}) =>
                args.where
                    ? origBlocks(args)
                    : [{height: headTimestamp === null ? 0 : HEAD, timestamp: headTimestamp, specVersion: block(HEAD).specVersion, cumExtrinsicsSigned: '0', cumTransfers: '0', cumEvmTxs: '0'}],
        },
        {params: {id: spec.account?.id ?? SUBJECT}, searchParams: {tab: 'charts', ...searchParams}}
    )
}

const chartSeries = (root: HTMLElement) => {
    const chart = [...root.querySelectorAll<HTMLElement>('[_echarts_instance_]')].map(el => echarts.getInstanceByDom(el)!)[0]
    return chart.getOption() as {series: {name: string; data: number[]}[]; yAxis: unknown[]}
}
// the note under a chart starts where its plot does
const noteAligned = async (root: HTMLElement, note: string) => {
    const text = within(root).getByText(note)
    expect(text.closest('[data-slot=card]')).not.toBeNull()
    const chart = root.querySelector<HTMLElement>('[_echarts_instance_]')!
    await waitFor(() => expect(text.getBoundingClientRect().left + parseFloat(getComputedStyle(text).paddingLeft) - chart.getBoundingClientRect().left).toBeCloseTo(plotLefts(root)[0], 0))
}
const chartViews = (root: HTMLElement) => within(within(root).getByRole('navigation', {name: 'Chart'})).getAllByRole('link')
const rangeLinks = (root: HTMLElement) => within(within(root).getByRole('navigation', {name: 'Range'})).getAllByRole('link')

export const Balance: StoryObj = {
    ...charted(),
    play: all(cardsFit, axesLegible, tooltipsInView, async ({canvasElement}) => {
        expect(within(canvasElement).getByRole('button', {name: 'Chart menu'})).toBeVisible()
        expect(chartViews(canvasElement).map(l => [l.textContent, l.dataset.active])).toEqual([
            ['Balance', 'true'],
            ['Activity', 'false'],
            ['Fees', 'false'],
        ])
        // the quiet days between the rows are filled in, up to the head day
        const [days] = categoriesIn(canvasElement)
        expect(days).toHaveLength(30)
        expect(days[0]).toBe(DAYS[0].day)
        expect(days.at(-1)).toBe(DAYS.at(-1)!.day)
        const {series, yAxis} = chartSeries(canvasElement)
        expect(series.map(s => s.name)).toEqual(['Transferable', 'Locked'])
        await noteAligned(canvasElement, 'at the last block of each UTC day')
        expect(yAxis).toHaveLength(1)
        // the two layers pile up to free plus reserved
        const last = DAYS.at(-1)!
        expect(series[0].data.at(-1)! + series[1].data.at(-1)!).toBeCloseTo(Number(BigInt(last.free) + BigInt(last.reserved)) / 1e18)
        // a day with nothing locked keeps the transferable edge on top
        const chart = echarts.getInstanceByDom(canvasElement.querySelector<HTMLElement>('[_echarts_instance_]')!)!
        expect(series[1].data[1]).toBe(0)
        await waitFor(() => expect(pixelAt(chart, 0, [1, series[0].data[1]])).toBe('4caf50'))
        // a quiet day holds the close before it
        const quiet = days.findIndex(d => !DAYS.some(r => r.day === d))
        expect(series.map(s => s.data[quiet])).toEqual(series.map(s => s.data[quiet - 1]))
        expect(lastTooltipLines(canvasElement)[0].slice(0, 2)).toEqual([`${last.day} (UTC)`, 'Balance: 2,105 NUMN'])
    }),
}

// a view the strip does not offer opens the default one
export const UnknownView: StoryObj = {
    ...charted({}, {chart: 'flow'}),
    play: async ({canvasElement}) => {
        await waitFor(() => expect(chartViews(canvasElement).find(l => l.dataset.active === 'true')?.textContent).toBe('Balance'))
    },
}

export const Activity: StoryObj = {
    ...charted({}, {chart: 'activity'}),
    play: all(cardsFit, axesLegible, tooltipsInView, async ({canvasElement}) => {
        const {series} = chartSeries(canvasElement)
        expect(series.map(s => s.name)).toEqual(['Extrinsics', 'Transfer-in', 'Transfer-out'])
        const [days] = categoriesIn(canvasElement)
        const quiet = days.findIndex(d => !DAYS.some(r => r.day === d))
        expect(series.map(s => s.data[quiet])).toEqual([0, 0, 0])
        await noteAligned(canvasElement, 'summed over each UTC day')
        expect(within(canvasElement).queryByText(/at the last block/)).toBeNull()
    }),
}

export const Fees: StoryObj = {
    ...charted({}, {chart: 'fees'}),
    play: all(cardsFit, axesLegible, tooltipsInView, async ({canvasElement}) => {
        expect(chartSeries(canvasElement).series.map(s => s.name)).toEqual(['To treasury', 'To miner', 'Tip'])
        const [lines] = lastTooltipLines(canvasElement)
        expect(lines.slice(0, 2)).toEqual([`${DAYS.at(-1)!.day} (UTC)`, 'Fees: 0.55 NUMN'])
        await noteAligned(canvasElement, 'summed over each UTC day')
        expect(within(canvasElement).queryByText(/at the last block/)).toBeNull()
    }),
}

// non-default chart and range preserve each other across switcher links, range pills, and the custom date form
export const RangeAndViewUrlPreservation: StoryObj = {
    ...charted({}, {chart: 'fees', r: '30'}),
    play: async ({canvasElement}) => {
        expect(chartViews(canvasElement).map(l => [l.textContent, l.getAttribute('href'), l.dataset.active])).toEqual([
            ['Balance', `/account/${SUBJECT_ADDR}?tab=charts&r=30`, 'false'],
            ['Activity', `/account/${SUBJECT_ADDR}?tab=charts&r=30&chart=activity`, 'false'],
            ['Fees', `/account/${SUBJECT_ADDR}?tab=charts&r=30&chart=fees`, 'true'],
        ])
        expect(rangeLinks(canvasElement).map(l => [l.textContent, l.getAttribute('href'), l.dataset.active])).toEqual([
            ['30D', `/account/${SUBJECT_ADDR}?tab=charts&chart=fees&r=30`, 'true'],
            ['90D', `/account/${SUBJECT_ADDR}?tab=charts&chart=fees&r=90`, 'false'],
            ['365D', `/account/${SUBJECT_ADDR}?tab=charts&chart=fees`, 'false'],
            ['ALL', `/account/${SUBJECT_ADDR}?tab=charts&chart=fees&r=all`, 'false'],
        ])
        const hidden = Object.fromEntries([...canvasElement.querySelectorAll<HTMLInputElement>('form input[type=hidden]')].map(i => [i.name, i.value]))
        expect(hidden).toEqual({tab: 'charts', chart: 'fees', after: '', before: ''})
    },
}

// r=all drops the lower date bound and carries r=all across Chart view links
export const AllRange: StoryObj = {
    ...charted({}, {r: 'all'}),
    play: async ({canvasElement}) => {
        await waitFor(() => expect(categoriesIn(canvasElement)).toHaveLength(1))
        expect(rangeLinks(canvasElement).find(l => l.dataset.active === 'true')?.textContent).toBe('ALL')
        expect(chartViews(canvasElement).map(l => l.getAttribute('href'))).toEqual([
            `/account/${SUBJECT_ADDR}?tab=charts&r=all`,
            `/account/${SUBJECT_ADDR}?tab=charts&r=all&chart=activity`,
            `/account/${SUBJECT_ADDR}?tab=charts&r=all&chart=fees`,
        ])
        const [days] = categoriesIn(canvasElement)
        expect(days).toHaveLength(30)
        expect(days[0]).toBe(DAYS[0].day)
        expect(days.at(-1)).toBe(DAYS.at(-1)!.day)
    },
}

// a single day the account was ever touched draws as a dot
export const OneDay: StoryObj = {...charted({accountDays: DAYS.slice(-1)}), play: all(cardsFit, axesLegible, lonePointsPainted, tooltipsInView)}

export const OneDayActivity: StoryObj = {
    ...charted({accountDays: DAYS.slice(-1)}, {chart: 'activity'}),
    play: all(cardsFit, axesLegible, tooltipsInView, async ({canvasElement}) => {
        const [days] = categoriesIn(canvasElement)
        expect(days).toEqual([DAYS.at(-1)!.day])
    }),
}

export const OneDayFees: StoryObj = {
    ...charted({accountDays: DAYS.slice(-1)}, {chart: 'fees'}),
    play: all(cardsFit, axesLegible, tooltipsInView, async ({canvasElement}) => {
        const [days] = categoriesIn(canvasElement)
        expect(days).toEqual([DAYS.at(-1)!.day])
    }),
}

// leading quiet days carry priorDay's close until the account's first active row in the window
const MID_ROWS = DAYS.slice(-10)
const PRIOR_CLOSE = {...DAYS[0], day: '2026-08-01', free: numn(500), reserved: '0', frozen: '0', transferable: numn(500)}

export const PriorCarryIntoWindow: StoryObj = {
    ...charted({accountDays: MID_ROWS, priorDay: PRIOR_CLOSE}, {r: '30'}),
    play: async ({canvasElement}) => {
        await waitFor(() => expect(categoriesIn(canvasElement)).toHaveLength(1))
        const [days] = categoriesIn(canvasElement)
        expect(days).toHaveLength(31)
        expect(days[0]).toBe('2026-09-20')
        expect(days.at(-1)).toBe('2026-10-20')
        const idx = days.indexOf(MID_ROWS[0].day)
        expect(idx).toBeGreaterThan(0)
        const {series} = chartSeries(canvasElement)
        expect(series[0].data.slice(0, idx).every(v => v === 500)).toBe(true)
        expect(series[1].data.slice(0, idx).every(v => v === 0)).toBe(true)
        expect(series[0].data[idx]).toBeCloseTo(Number(BigInt(MID_ROWS[0].transferable)) / 1e18)
        expect(series[1].data[idx]).toBeCloseTo(Number(BigInt(MID_ROWS[0].free) + BigInt(MID_ROWS[0].reserved) - BigInt(MID_ROWS[0].transferable)) / 1e18)
    },
}

// nothing happened in the window, so the close before it runs flat across all of it
export const QuietWindow: StoryObj = {
    ...charted({accountDays: [], priorDay: {...DAYS[0], day: '2020-01-01'}}, {r: '30'}),
    play: all(cardsFit, axesLegible, tooltipsInView, async ({canvasElement}) => {
        await waitFor(() => expect(categoriesIn(canvasElement)).toHaveLength(1))
        const [days] = categoriesIn(canvasElement)
        expect(days).toHaveLength(31)
        expect(new Set(chartSeries(canvasElement).series[0].data).size).toBe(1)
    }),
}

// a quiet window on Activity draws 31 zero bars rather than the empty-range placeholder
export const QuietWindowActivity: StoryObj = {
    ...charted({accountDays: [], priorDay: {...DAYS[0], day: '2020-01-01'}}, {chart: 'activity', r: '30'}),
    play: all(cardsFit, axesLegible, tooltipsInView, async ({canvasElement}) => {
        await waitFor(() => expect(categoriesIn(canvasElement)).toHaveLength(1))
        expect(within(canvasElement).queryByText('No data in this range.')).toBeNull()
        const [days] = categoriesIn(canvasElement)
        expect(days).toHaveLength(31)
        for (const s of chartSeries(canvasElement).series) {
            expect(s.data).toHaveLength(31)
            expect(s.data.every(v => v === 0)).toBe(true)
        }
    }),
}

// a quiet window on Fees also draws 31 zero bars rather than the empty-range placeholder
export const QuietWindowFees: StoryObj = {
    ...charted({accountDays: [], priorDay: {...DAYS[0], day: '2020-01-01'}}, {chart: 'fees', r: '30'}),
    play: all(cardsFit, axesLegible, tooltipsInView, async ({canvasElement}) => {
        await waitFor(() => expect(categoriesIn(canvasElement)).toHaveLength(1))
        expect(within(canvasElement).queryByText('No data in this range.')).toBeNull()
        const [days] = categoriesIn(canvasElement)
        expect(days).toHaveLength(31)
        for (const s of chartSeries(canvasElement).series) {
            expect(s.data).toHaveLength(31)
            expect(s.data.every(v => v === 0)).toBe(true)
        }
    }),
}

export const EmptyRange: StoryObj = {
    ...charted({accountDays: [], counts: {accountDays: 30}}, {after: '2020-01-01', before: '2020-01-31'}),
    play: all(cardsFit, async ({canvasElement}) => {
        await within(canvasElement).findByText('No data in this range.')
        expect(within(canvasElement).queryByRole('button', {name: 'Chart menu'})).toBeNull()
    }),
}

// custom date bounds render only the requested window and keep both ends in the form
export const CustomRange: StoryObj = {
    ...charted({accountDays: DAYS.filter(d => d.day >= fixedDay(6))}, {after: fixedDay(6), before: fixedDay(0)}),
    play: all(cardsFit, axesLegible, tooltipsInView, async ({canvasElement}) => {
        const [days] = categoriesIn(canvasElement)
        expect(days).toHaveLength(7)
        expect(days[0]).toBe(fixedDay(6))
        expect(days.at(-1)).toBe(fixedDay(0))
        expect(rangeLinks(canvasElement).every(l => l.dataset.active === 'false')).toBe(true)
    }),
}

// inverted custom bounds leave an empty window without crashing
export const InvertedRange: StoryObj = {
    ...charted({accountDays: [], counts: {accountDays: 30}}, {after: fixedDay(0), before: fixedDay(10)}),
    play: all(cardsFit, async ({canvasElement}) => {
        await within(canvasElement).findByText('No data in this range.')
        expect(within(canvasElement).queryByRole('button', {name: 'Chart menu'})).toBeNull()
    }),
}

// malformed custom dates fall back to the default 365D preset
export const MalformedRange: StoryObj = {
    ...charted({}, {after: 'not-a-date', before: '2026-99-99'}),
    play: all(cardsFit, axesLegible, tooltipsInView, async ({canvasElement}) => {
        expect(rangeLinks(canvasElement).find(l => l.dataset.active === 'true')?.textContent).toBe('365D')
        const [days] = categoriesIn(canvasElement)
        expect(days).toHaveLength(30)
    }),
}

// u128 max balances stay legible on axis ticks and tooltips across every viewport width
const EXTREME_DAYS = [4, 3, 2, 1, 0].map((back, i) => ({
    ...DAYS.at(-1)!,
    day: fixedDay(back),
    free: MAX_U128,
    reserved: '0',
    frozen: i % 2 === 0 ? '0' : numn(1_000_000_000),
    transferable: i % 2 === 0 ? MAX_U128 : String(BigInt(MAX_U128) - BigInt(numn(1_000_000_000))),
}))

export const ExtremeBalances: StoryObj = {
    ...charted({accountDays: EXTREME_DAYS}),
    play: all(cardsFit, axesLegible, tooltipsInView, async ({canvasElement}) => {
        const [days] = categoriesIn(canvasElement)
        expect(days).toHaveLength(5)
    }),
}

// a future ?before= clamps to the newest indexed UTC day instead of forging future days or overflowing past year 9999
export const FutureBeforeClamped: StoryObj = {
    ...charted({}, {after: DAYS[0].day, before: '9999-12-31'}),
    play: all(cardsFit, axesLegible, tooltipsInView, async ({canvasElement}) => {
        const [days] = categoriesIn(canvasElement)
        expect(days).toHaveLength(30)
        expect(days[0]).toBe(DAYS[0].day)
        expect(days.at(-1)).toBe('2026-10-20')
    }),
}

// a genesis-only head with no timestamp renders the empty range even when a raw ?before= is supplied
export const GenesisHead: StoryObj = {
    ...charted({counts: {accountDays: 30}}, {after: '2026-01-01', before: '9999-12-31'}, null),
    play: async ({canvasElement}) => {
        await within(canvasElement).findByText('No data in this range.')
        expect(within(canvasElement).queryByRole('button', {name: 'Chart menu'})).toBeNull()
        expect(within(canvasElement).queryByRole('button', {name: 'Apply'})).toBeNull()
        expect(within(canvasElement).queryByRole('button', {name: /Any date|\bto\b/})).toBeNull()
    },
}
