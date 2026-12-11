import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, waitFor, within} from 'storybook/test'
import {PALLET_GROUPS, chartBySlug, chartCsv, groupPalletDays, shiftDay} from '@/lib/charts'
import type {PalletDayRow} from '@/lib/gql'
import {GENESIS_HASH, HEAD} from '../../../../../mock/fixtures.js'
import {DAILY} from '../../../../../mock/fixtures/home.js'
import {cardsFit, categoriesIn, columnTexts, expectFits, expectLegibleAxes, expectPagersFit, lastTooltipLines, legendsIn, tooltipsInView} from '../../../../.storybook/fit'
import {pageMeta, pageStory} from '../../../../.storybook/page'
import ChartPage from './page'
import {chart, checked, dailyMock, expectKpisFit, expectLegendToggle, expectScrollLegendOnNarrow, FIRST, kpiRows, NONE, palletMock, type Day, type Play} from './page.stories.helpers'

export default {title: 'Pages/Charts/Calls by Pallet', ...pageMeta(ChartPage)}

const HEAD_DAY = '2026-12-03'
const HEAD_AT = `${HEAD_DAY}T00:12:00.000Z`
const TEMPLATE = DAILY[0]
const GROUP_LABELS = PALLET_GROUPS.map(g => g.label)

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

function buildDays(count: number): Day[] {
    const out: Day[] = []
    for (let back = count - 1; back >= 0; back--) out.push(makeDay(shiftDay(HEAD_DAY, -back)))
    return out
}

function palletRowsFor(day: string, counts: Record<string, number>): PalletDayRow[] {
    return Object.entries(counts).map(([pallet, calls]) => ({day, pallet, calls}))
}

function palletStory(days: Day[], palletRows: PalletDayRow[], play?: Play, searchParams: Record<string, string> = {}): StoryObj {
    return {
        ...pageStory(
            {
                blocks: ({where}: {where?: {height_eq?: number}}) =>
                    where?.height_eq === 0 ? [{height: 0, hash: GENESIS_HASH}] : [{height: HEAD, timestamp: HEAD_AT, specVersion: 10000}],
                ...dailyMock(days),
                ...palletMock(palletRows),
            },
            {params: {slug: 'calls-by-pallet'}, searchParams}
        ),
        play: async context => {
            await play?.(context)
            expectFits(context.canvasElement)
            await cardsFit(context)
        },
    }
}

export const Empty = checked(chart('calls-by-pallet', NONE), ({canvas, canvasElement}) => {
    expect(canvasElement.querySelector('[data-slot=chart-kpis]')).toBeNull()
    expect(canvasElement.querySelector('[data-slot=key-indicators]')).toBeNull()
    expect(canvas.getByText('No data in this range.')).toBeVisible()
    expect(canvas.getByRole('cell', {name: 'No Data'})).toBeVisible()
    expect(canvas.queryByRole('link', {name: 'Download CSV File'})).toBeNull()
})

export const OneDay = checked(chart('calls-by-pallet', FIRST), async ({canvasElement}) => {
    await waitFor(() => expectLegibleAxes(canvasElement))
    expect(legendsIn(canvasElement)[0]).toEqual(GROUP_LABELS)
})

export const ManyDays = checked(chart('calls-by-pallet', DAILY), async context => {
    const {canvas, canvasElement} = context
    expect(canvasElement.querySelector('[data-slot=key-indicators]')).toBeNull()
    expect(kpiRows(canvasElement).map(r => r[0])).toEqual(['Yesterday', '30d', '90d', '365d'])
    expectKpisFit(canvasElement)
    expect(legendsIn(canvasElement)[0]).toEqual(GROUP_LABELS)
    expect(canvas.getByRole('link', {name: 'Download CSV File'}).getAttribute('href')).toBe('/api/charts/calls-by-pallet/csv')
    expectPagersFit(canvasElement)
    await tooltipsInView(context)
})

// 730 completed UTC days plus an in-progress head day (excluded from KPIs) and Timestamp inherents (excluded everywhere)
const full730Days = buildDays(731)
const full730Pallets: PalletDayRow[] = full730Days.flatMap((d, i) => {
    const back = full730Days.length - 1 - i
    if (back === 0) return palletRowsFor(d.id, {Timestamp: 50, Balances: 999_999})
    if (back === 1) return palletRowsFor(d.id, {Timestamp: 8_640, Balances: 1_500, Revive: 500})
    if (back === 2) return palletRowsFor(d.id, {Timestamp: 8_640, Balances: 1_000, Ethereum: 600})
    if (back >= 91 && back <= 180) return palletRowsFor(d.id, {Timestamp: 8_640, Balances: 1_500, Utility: 500})
    return palletRowsFor(d.id, {Timestamp: 8_640, Balances: 800, ImOnline: 200})
})

export const KpisFullHistory = palletStory(full730Days, full730Pallets, ({canvasElement}) => {
    expect(canvasElement.querySelector('[data-slot=key-indicators]')).toBeNull()
    expect(kpiRows(canvasElement)).toEqual([
        ['Yesterday', '2,000', '+25.00%'],
        ['30d', '31,600', '+5.33%'],
        ['90d', '91,600', '−49.11%'],
        ['365d', '456,600', '+25.09%'],
    ])
    expectKpisFit(canvasElement)
})

// covers every pallet in every group (Frontier + Revive, Governance, Utility/Proxy/Multisig, Treasury & Bounties),
// unknown future pallets -> Others, Timestamp exclusion, sub-0.01% sliver, and a Timestamp-only zero-call day
const groupingDays = buildDays(5)
const groupingPallets: PalletDayRow[] = [
    ...palletRowsFor(shiftDay(HEAD_DAY, -4), {Timestamp: 8_600, Balances: 400}),
    ...palletRowsFor(shiftDay(HEAD_DAY, -3), {Timestamp: 8_600, Balances: 500}),
    ...palletRowsFor(shiftDay(HEAD_DAY, -2), {Timestamp: 8_600}),
    ...palletRowsFor(shiftDay(HEAD_DAY, -1), {Timestamp: 8_600, Balances: 700, Revive: 200, ImOnline: 100}),
    ...palletRowsFor(HEAD_DAY, {
        Timestamp: 8_640,
        Balances: 14_000,
        Ethereum: 400,
        EVM: 100,
        BaseFee: 50,
        Revive: 1_400,
        EvmClaims: 50,
        Referenda: 200,
        ConvictionVoting: 400,
        Preimage: 150,
        Scheduler: 150,
        Prime: 100,
        Identity: 1,
        Utility: 1_200,
        Proxy: 500,
        Multisig: 300,
        Treasury: 250,
        Bounties: 150,
        ChildBounties: 100,
        ImOnline: 399,
        CustomModule: 100,
    }),
]

export const GroupingTableAndCsv = palletStory(groupingDays, groupingPallets, async context => {
    const {canvasElement} = context
    await waitFor(() => expectLegibleAxes(canvasElement))
    expectScrollLegendOnNarrow(canvasElement)
    await expectLegendToggle(canvasElement, 'Balances')
    const dataTable = [...canvasElement.querySelectorAll<HTMLElement>('table')].at(-1)!
    expect(columnTexts(dataTable, 'Date (UTC)')).toEqual([
        HEAD_DAY,
        shiftDay(HEAD_DAY, -1),
        shiftDay(HEAD_DAY, -2),
        shiftDay(HEAD_DAY, -3),
        shiftDay(HEAD_DAY, -4),
    ])
    expect(columnTexts(dataTable, 'Total Calls')).toEqual(['20,000', '1,000', '0', '500', '400'])
    expect(columnTexts(dataTable, 'Balances (%)')).toEqual(['14,000 (70.00%)', '700 (70.00%)', '0 (—)', '500 (100.00%)', '400 (100.00%)'])
    expect(columnTexts(dataTable, 'EVM (%)')).toEqual(['2,000 (10.00%)', '200 (20.00%)', '0 (—)', '0 (0.00%)', '0 (0.00%)'])
    expect(columnTexts(dataTable, 'Governance (%)')).toEqual(['1,000 (5.00%)', '0 (0.00%)', '0 (—)', '0 (0.00%)', '0 (0.00%)'])
    expect(columnTexts(dataTable, 'Identity (%)')).toEqual(['1 (<0.01%)', '0 (0.00%)', '0 (—)', '0 (0.00%)', '0 (0.00%)'])
    expect(columnTexts(dataTable, 'Utility/Proxy/Multisig (%)')).toEqual(['2,000 (10.00%)', '0 (0.00%)', '0 (—)', '0 (0.00%)', '0 (0.00%)'])
    expect(columnTexts(dataTable, 'Treasury & Bounties (%)')).toEqual(['500 (2.50%)', '0 (0.00%)', '0 (—)', '0 (0.00%)', '0 (0.00%)'])
    expect(columnTexts(dataTable, 'Others (%)')).toEqual(['499 (2.49%)', '100 (10.00%)', '0 (—)', '0 (0.00%)', '0 (0.00%)'])
    expect(columnTexts(dataTable, 'Change')).toEqual(['+1900.00%', '—', '−100.00%', '+25.00%', '—'])

    // Total Calls and the five multi-pallet group headers carry help tips; single-pallet groups do not
    const headers = [...dataTable.querySelectorAll('thead th')]
    const tipped = headers.filter(th => th.querySelector('svg[aria-label]') !== null).map(th => th.textContent)
    expect(tipped).toEqual(['Total Calls', 'EVM (%)', 'Governance (%)', 'Utility/Proxy/Multisig (%)', 'Treasury & Bounties (%)', 'Others (%)'])

    expect(lastTooltipLines(canvasElement)[0][0]).toBe(
        `${HEAD_DAY} (UTC)Total Calls20,000Balances14,000 (70.00%)EVM2,000 (10.00%)Governance1,000 (5.00%)Identity1 (<0.01%)Utility/Proxy/Multisig2,000 (10.00%)Treasury & Bounties500 (2.50%)Others499 (2.49%)`
    )
    await tooltipsInView(context)

    const csv = chartCsv(chartBySlug('calls-by-pallet')!, [...groupingDays].reverse(), [], 18, 'NUMN', 'day', undefined, {
        palletCalls: groupPalletDays(groupingPallets),
    })
    expect(csv).toBe(
        [
            'Date (UTC),Total Calls,Balances,Balances (%),EVM,EVM (%),Governance,Governance (%),Identity,Identity (%),Utility/Proxy/Multisig,Utility/Proxy/Multisig (%),Treasury & Bounties,Treasury & Bounties (%),Others,Others (%),Change',
            `${HEAD_DAY},20000,14000,70.00%,2000,10.00%,1000,5.00%,1,<0.01%,2000,10.00%,500,2.50%,499,2.49%,+1900.00%`,
            `${shiftDay(HEAD_DAY, -1)},1000,700,70.00%,200,20.00%,0,0.00%,0,0.00%,0,0.00%,0,0.00%,100,10.00%,`,
            `${shiftDay(HEAD_DAY, -2)},0,0,,0,,0,,0,,0,,0,,0,,-100.00%`,
            `${shiftDay(HEAD_DAY, -3)},500,500,100.00%,0,0.00%,0,0.00%,0,0.00%,0,0.00%,0,0.00%,0,0.00%,+25.00%`,
            `${shiftDay(HEAD_DAY, -4)},400,400,100.00%,0,0.00%,0,0.00%,0,0.00%,0,0.00%,0,0.00%,0,0.00%,`,
        ].join('\r\n') + '\r\n'
    )
})

// weekly aggregation with a mid-week custom range snapping to full ISO weeks and fetching prior week pallet stats for Change
const weekDays = [
    makeDay('2026-11-18'),
    makeDay('2026-11-23'),
    makeDay('2026-11-25'),
    makeDay('2026-11-30'),
    makeDay('2026-12-02'),
]
const weekPallets: PalletDayRow[] = [
    ...palletRowsFor('2026-11-18', {Timestamp: 8_600, Balances: 300, ImOnline: 100}),
    ...palletRowsFor('2026-11-23', {Timestamp: 8_600, Balances: 250, Ethereum: 50, Utility: 100}),
    ...palletRowsFor('2026-11-25', {Timestamp: 8_600, Balances: 50, Revive: 50, ImOnline: 100}),
    ...palletRowsFor('2026-11-30', {Timestamp: 8_600, Balances: 500, Revive: 200, ConvictionVoting: 100}),
    ...palletRowsFor('2026-12-02', {Timestamp: 8_600, Balances: 200, Identity: 100, Treasury: 100}),
]

export const ByWeekWithPriorSnap = palletStory(
    weekDays,
    weekPallets,
    async context => {
        const {canvas, canvasElement} = context
        await waitFor(() => expectLegibleAxes(canvasElement))
        expect(categoriesIn(canvasElement)[0]).toEqual(['2026-Week48', '2026-Week49'])

        const csvLink = canvas.getByRole('link', {name: 'Download CSV File'})
        expect(csvLink.getAttribute('href')).toBe('/api/charts/calls-by-pallet/csv?after=2026-11-25&before=2026-12-02&g=week')
        expect(csvLink.getAttribute('download')).toBe('calls-by-pallet-week.csv')

        const granLinks = within(canvas.getByRole('navigation', {name: 'Granularity'})).getAllByRole('link')
        expect(granLinks.map(a => a.getAttribute('href'))).toEqual([
            '/charts/calls-by-pallet?after=2026-11-25&before=2026-12-02',
            '/charts/calls-by-pallet?after=2026-11-25&before=2026-12-02&g=week',
            '/charts/calls-by-pallet?after=2026-11-25&before=2026-12-02&g=month',
        ])

        const dataTable = [...canvasElement.querySelectorAll<HTMLElement>('table')].at(-1)!
        expect(columnTexts(dataTable, 'Date (UTC)')).toEqual(['2026-11-30~2026-12-06', '2026-11-23~2026-11-29'])
        expect(columnTexts(dataTable, 'Total Calls')).toEqual(['1,200', '600'])
        expect(columnTexts(dataTable, 'Balances (%)')).toEqual(['700 (58.33%)', '300 (50.00%)'])
        expect(columnTexts(dataTable, 'EVM (%)')).toEqual(['200 (16.66%)', '100 (16.66%)'])
        expect(columnTexts(dataTable, 'Governance (%)')).toEqual(['100 (8.33%)', '0 (0.00%)'])
        expect(columnTexts(dataTable, 'Identity (%)')).toEqual(['100 (8.33%)', '0 (0.00%)'])
        expect(columnTexts(dataTable, 'Utility/Proxy/Multisig (%)')).toEqual(['0 (0.00%)', '100 (16.66%)'])
        expect(columnTexts(dataTable, 'Treasury & Bounties (%)')).toEqual(['100 (8.33%)', '0 (0.00%)'])
        expect(columnTexts(dataTable, 'Others (%)')).toEqual(['0 (0.00%)', '100 (16.66%)'])
        expect(columnTexts(dataTable, 'Change')).toEqual(['+100.00%', '+50.00%'])

        expect(lastTooltipLines(canvasElement)[0][0]).toBe(
            '2026-Week49(2026-11-30~2026-12-06 UTC)Total Calls1,200Balances700 (58.33%)EVM200 (16.66%)Governance100 (8.33%)Identity100 (8.33%)Utility/Proxy/Multisig0 (0.00%)Treasury & Bounties100 (8.33%)Others0 (0.00%)'
        )
        await tooltipsInView(context)

        const csv = chartCsv(
            chartBySlug('calls-by-pallet')!,
            weekDays.filter(d => d.id >= '2026-11-23'),
            weekDays.filter(d => d.id < '2026-11-23'),
            18,
            'NUMN',
            'week',
            undefined,
            {palletCalls: groupPalletDays(weekPallets)}
        )
        expect(csv).toBe(
            [
                'Date (UTC),Total Calls,Balances,Balances (%),EVM,EVM (%),Governance,Governance (%),Identity,Identity (%),Utility/Proxy/Multisig,Utility/Proxy/Multisig (%),Treasury & Bounties,Treasury & Bounties (%),Others,Others (%),Change',
                '2026-11-30~2026-12-06,1200,700,58.33%,200,16.66%,100,8.33%,100,8.33%,0,0.00%,100,8.33%,0,0.00%,+100.00%',
                '2026-11-23~2026-11-29,600,300,50.00%,100,16.66%,0,0.00%,0,0.00%,100,16.66%,0,0.00%,100,16.66%,+50.00%',
            ].join('\r\n') + '\r\n'
        )
    },
    {after: '2026-11-25', before: '2026-12-02', g: 'week'}
)

export const ByMonth = palletStory(
    weekDays,
    weekPallets,
    async ({canvas, canvasElement}) => {
        await waitFor(() => expectLegibleAxes(canvasElement))
        expect(categoriesIn(canvasElement)[0]).toEqual(['2026-11', '2026-12'])
        const csvLink = canvas.getByRole('link', {name: 'Download CSV File'})
        expect(csvLink.getAttribute('href')).toBe('/api/charts/calls-by-pallet/csv?g=month')
        expect(csvLink.getAttribute('download')).toBe('calls-by-pallet-month.csv')
        const dataTable = [...canvasElement.querySelectorAll<HTMLElement>('table')].at(-1)!
        expect(columnTexts(dataTable, 'Date (UTC)')).toEqual(['2026-12', '2026-11'])
        expect(columnTexts(dataTable, 'Total Calls')).toEqual(['400', '1,800'])
        expect(columnTexts(dataTable, 'Balances (%)')).toEqual(['200 (50.00%)', '1,100 (61.11%)'])
        expect(columnTexts(dataTable, 'EVM (%)')).toEqual(['0 (0.00%)', '300 (16.66%)'])
        expect(columnTexts(dataTable, 'Change')).toEqual(['−77.77%', '—'])
    },
    {g: 'month'}
)

const onlyHeadDay = buildDays(1)
const onlyHeadPallets = palletRowsFor(HEAD_DAY, {Timestamp: 42, Balances: 120})

export const InProgressOnly = palletStory(onlyHeadDay, onlyHeadPallets, ({canvasElement}) => {
    expect(canvasElement.querySelector('[data-slot=chart-kpis]')).toBeNull()
    expect(columnTexts(canvasElement, 'Date (UTC)')).toEqual([HEAD_DAY])
    expect(columnTexts(canvasElement, 'Total Calls')).toEqual(['120'])
})

// custom range outside history empties chart and table without losing completed-day KPIs
export const RangeIndependent = palletStory(
    groupingDays,
    groupingPallets,
    ({canvas, canvasElement}) => {
        expect(canvas.getByText('No data in this range.')).toBeVisible()
        expect(canvas.getByRole('cell', {name: 'No Data'})).toBeVisible()
        expect(kpiRows(canvasElement)[0]).toEqual(['Yesterday', '1,000', '—'])
    },
    {after: '2025-01-01', before: '2025-01-05'}
)

const allZeroPalletDays = buildDays(6)
const allZeroPallets = allZeroPalletDays.flatMap(d => palletRowsFor(d.id, {Timestamp: 8_640}))

export const AllZeroDays = palletStory(allZeroPalletDays, allZeroPallets, async context => {
    const {canvasElement} = context
    await waitFor(() => expectLegibleAxes(canvasElement))
    expectKpisFit(canvasElement)
    expect(kpiRows(canvasElement)[0]).toEqual(['Yesterday', '0', '—'])
    await tooltipsInView(context)
})
