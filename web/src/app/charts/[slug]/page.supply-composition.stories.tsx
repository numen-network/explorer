import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, waitFor, within} from 'storybook/test'
import {chartBySlug, chartCsv, chartView, groupLockDays, shiftDay} from '@/lib/charts'
import type {LockDayRow} from '@/lib/gql'
import {GENESIS_HASH, HEAD, numn} from '../../../../../mock/fixtures.js'
import {DAILY} from '../../../../../mock/fixtures/home.js'
import {cardsFit, categoriesIn, columnTexts, expectFits, expectLegibleAxes, expectPagersFit, lastTooltipLines, legendsIn, lonePointsPainted, tooltipsInView} from '../../../../.storybook/fit'
import {pageMeta, pageStory} from '../../../../.storybook/page'
import ChartPage from './page'
import {chart, checked, dailyMock, expectLegendToggle, expectScrollLegendOnNarrow, FIRST, lockMock, NONE, type Day, type Play} from './page.stories.helpers'

export default {title: 'Pages/Charts/Supply Composition', ...pageMeta(ChartPage)}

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

function supplyDay({
    transferable,
    locked,
    inactive,
    reserved = '0',
    frozen = locked,
    lockedAccounts = 500,
    reservedAccounts = 40,
}: {
    transferable: string
    locked: string
    inactive: string
    reserved?: string
    frozen?: string
    lockedAccounts?: number
    reservedAccounts?: number
}): Partial<Day> {
    const tr = BigInt(transferable)
    const lk = BigInt(locked)
    const inact = BigInt(inactive)
    const issuanceTransferable = String(tr + inact)
    const issuanceTotal = String(tr + lk + inact)
    return {
        issuanceTotal,
        issuanceInactive: inactive,
        issuanceTransferable,
        issuanceReserved: reserved,
        issuanceFrozen: frozen,
        lockedAccounts,
        reservedAccounts,
        treasuryPot: inactive,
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

function supplyStory(days: Day[], locks: LockDayRow[] = [], play?: Play, searchParams: Record<string, string> = {}): StoryObj {
    return {
        ...pageStory(
            {
                blocks: ({where}: {where?: {height_eq?: number}}) =>
                    where?.height_eq === 0 ? [{height: 0, hash: GENESIS_HASH}] : [{height: HEAD, timestamp: HEAD_AT, specVersion: 10000}],
                ...dailyMock(days),
                ...lockMock(locks),
            },
            {params: {slug: 'supply-composition'}, searchParams}
        ),
        play: async context => {
            await play?.(context)
            expectFits(context.canvasElement)
            await cardsFit(context)
        },
    }
}

function breakdownLinks(root: HTMLElement) {
    return within(within(root).getByRole('navigation', {name: 'Breakdown'}))
        .getAllByRole('link')
        .map(a => [a.textContent!, a.getAttribute('href'), a.getAttribute('aria-current')])
}

function stockIndicatorRows(root: HTMLElement): string[][] {
    const box = root.querySelector<HTMLElement>('[data-slot=key-indicators]')
    if (!box) return []
    return [...box.querySelectorAll<HTMLTableRowElement>('tbody tr')].map(tr =>
        [...tr.cells].flatMap(td => {
            const first = td.querySelector('div > div:first-child')
            const last = td.querySelector('div > div:last-child')
            return first && last ? [first.textContent!, last.textContent!] : [td.textContent!]
        })
    )
}

export const Empty = checked(chart('supply-composition', NONE), ({canvas, canvasElement}) => {
    expect(breakdownLinks(canvasElement)).toEqual([
        ['Total Supply', '/charts/supply-composition', 'page'],
        ['Active Supply', '/charts/supply-composition?by=active', null],
        ['By Lock Type', '/charts/supply-composition?by=locks', null],
    ])
    expect(canvasElement.querySelector('[data-slot=key-indicators]')).toBeNull()
    expect(canvas.getByText('No data in this range.')).toBeVisible()
    expect(canvas.getByRole('cell', {name: 'No Data'})).toBeVisible()
    expect(canvas.queryByRole('link', {name: 'Download CSV File'})).toBeNull()
})

export const OneDay = checked(chart('supply-composition', FIRST), async ({canvasElement}) => {
    await waitFor(() => expectLegibleAxes(canvasElement))
    expect(legendsIn(canvasElement)[0]).toEqual(['Transferable', 'Locked & Reserved', 'Inactive'])
})

export const ManyDays = checked(chart('supply-composition', DAILY), async context => {
    const {canvas, canvasElement} = context
    expect(breakdownLinks(canvasElement)).toEqual([
        ['Total Supply', '/charts/supply-composition', 'page'],
        ['Active Supply', '/charts/supply-composition?by=active', null],
        ['By Lock Type', '/charts/supply-composition?by=locks', null],
    ])
    expect(canvasElement.querySelector('[data-slot=chart-kpis]')).toBeNull()
    expect(stockIndicatorRows(canvasElement).map(r => r[0])).toEqual(['Total Issuance', 'Transferable', 'Locked & Reserved', 'Inactive'])
    expect(legendsIn(canvasElement)[0]).toEqual(['Transferable', 'Locked & Reserved', 'Inactive'])
    expect(canvas.getByRole('link', {name: 'Download CSV File'}).getAttribute('href')).toBe('/api/charts/supply-composition/csv')
    expectFits(canvasElement)
    await cardsFit(context)
    expectPagersFit(canvasElement)
    await tooltipsInView(context)
})

// 366 completed UTC days (back 1..366) plus an in-progress head day (back = 0) whose extreme
// values must be excluded from Stock Key Indicators
const full366 = buildDays(367, back => {
    if (back === 0) return supplyDay({transferable: numn(999_000_000), locked: numn(1), inactive: numn(1)})
    if (back === 1) return supplyDay({transferable: numn(20_000_000), locked: numn(50_000_000), inactive: numn(530_000_000)})
    if (back === 2) return supplyDay({transferable: numn(16_000_000), locked: numn(50_000_000), inactive: numn(530_000_000)})
    if (back === 31) return supplyDay({transferable: numn(10_000_000), locked: numn(40_000_000), inactive: numn(550_000_000)})
    if (back === 91) return supplyDay({transferable: numn(25_000_000), locked: numn(25_000_000), inactive: numn(550_000_000)})
    if (back === 366) return supplyDay({transferable: numn(10_000_000), locked: numn(25_000_000), inactive: numn(465_000_000)})
    return supplyDay({transferable: numn(15_000_000), locked: numn(45_000_000), inactive: numn(540_000_000)})
})

export const KeyIndicatorsTotalSupply = supplyStory(full366, [], async context => {
    const {canvasElement} = context
    await waitFor(() => expectLegibleAxes(canvasElement))
    expect(stockIndicatorRows(canvasElement)).toEqual([
        ['Total Issuance', '600M NUMN', '+0.67%', '100.00%', '0 NUMN', '0.00%', '0 NUMN', '0.00%', '+100M NUMN', '+20.00%'],
        ['Transferable', '20M NUMN', '+25.00%', '3.33%', '+10M NUMN', '+100.00%', '−5M NUMN', '−20.00%', '+10M NUMN', '+100.00%'],
        ['Locked & Reserved', '50M NUMN', '0.00%', '8.33%', '+10M NUMN', '+25.00%', '+25M NUMN', '+100.00%', '+25M NUMN', '+100.00%'],
        ['Inactive', '530M NUMN', '0.00%', '88.33%', '−20M NUMN', '−3.63%', '−20M NUMN', '−3.63%', '+65M NUMN', '+13.97%'],
    ])
    await tooltipsInView(context)
})

export const ActiveSupplyView = supplyStory(
    full366,
    [],
    async context => {
        const {canvas, canvasElement} = context
        expect(breakdownLinks(canvasElement)).toEqual([
            ['Total Supply', '/charts/supply-composition', null],
            ['Active Supply', '/charts/supply-composition?by=active', 'page'],
            ['By Lock Type', '/charts/supply-composition?by=locks', null],
        ])
        expect(legendsIn(canvasElement)[0]).toEqual(['Transferable', 'Locked & Reserved'])
        expect(stockIndicatorRows(canvasElement)).toEqual([
            ['Active Issuance', '70M NUMN', '+6.06%', '100.00%', '+20M NUMN', '+40.00%', '+20M NUMN', '+40.00%', '+35M NUMN', '+100.00%'],
            ['Transferable', '20M NUMN', '+25.00%', '28.57%', '+10M NUMN', '+100.00%', '−5M NUMN', '−20.00%', '+10M NUMN', '+100.00%'],
            ['Locked & Reserved', '50M NUMN', '0.00%', '71.42%', '+10M NUMN', '+25.00%', '+25M NUMN', '+100.00%', '+25M NUMN', '+100.00%'],
        ])
        expect(canvas.getByRole('link', {name: 'Download CSV File'}).getAttribute('href')).toBe('/api/charts/supply-composition/csv?by=active')
        await waitFor(() => expectLegibleAxes(canvasElement))
        expect(lastTooltipLines(canvasElement)[0][0]).toBe(
            '2026-12-03 (UTC)Active Issuance≈999M NUMNTransferable999M NUMN (99.99%)Locked & Reserved1 NUMN (<0.01%)'
        )
        await tooltipsInView(context)
    },
    {by: 'active'}
)

// overlapping locks: vesting (48M) + pyconvot (8M) + validatr (100M) + unknown lock (500.000000000000000001) + reserved (12,500)
// exceed net Total Locked (150M) by 6,013,000+ NUMN; verifies unstacked multi-line, Accounts column, full planck precision, and no fake share column
const ONE_PLANCK = '500000000000000000001'
const lockDaysData = buildDays(4, back => {
    if (back === 0) return supplyDay({transferable: numn(20_000_000), locked: numn(999_000_000), inactive: numn(500_000_000), reserved: numn(999), lockedAccounts: 999, reservedAccounts: 99})
    if (back === 1) return supplyDay({transferable: numn(20_000_000), locked: numn(150_000_000), inactive: numn(500_000_000), reserved: numn(12_500), lockedAccounts: 550, reservedAccounts: 66})
    if (back === 2) return supplyDay({transferable: numn(20_000_000), locked: numn(120_000_000), inactive: numn(500_000_000), reserved: numn(10_000), lockedAccounts: 540, reservedAccounts: 60})
    return supplyDay({transferable: numn(20_000_000), locked: numn(100_000_000), inactive: numn(500_000_000), reserved: numn(10_000), lockedAccounts: 530, reservedAccounts: 55})
})
const lockRowsData: LockDayRow[] = [
    {day: shiftDay(HEAD_DAY, -3), lockId: 'vesting', amount: numn(48_000_000), accounts: 520},
    {day: shiftDay(HEAD_DAY, -3), lockId: 'pyconvot', amount: numn(4_000_000), accounts: 15},
    {day: shiftDay(HEAD_DAY, -2), lockId: 'vesting', amount: numn(48_000_000), accounts: 525},
    {day: shiftDay(HEAD_DAY, -2), lockId: 'pyconvot', amount: numn(5_000_000), accounts: 20},
    {day: shiftDay(HEAD_DAY, -2), lockId: 'validatr', amount: numn(80_000_000), accounts: 1},
    {day: shiftDay(HEAD_DAY, -1), lockId: 'vesting', amount: numn(48_000_000), accounts: 526},
    {day: shiftDay(HEAD_DAY, -1), lockId: 'pyconvot', amount: numn(8_000_000), accounts: 30},
    {day: shiftDay(HEAD_DAY, -1), lockId: 'validatr', amount: numn(100_000_000), accounts: 1},
    {day: shiftDay(HEAD_DAY, -1), lockId: 'customlk', amount: ONE_PLANCK, accounts: 2},
]

export const ByLockTypeOverlapAndAccounts = supplyStory(
    lockDaysData,
    lockRowsData,
    async context => {
        const {canvas, canvasElement} = context
        expect(legendsIn(canvasElement)[0]).toEqual(['Total Locked', 'Vesting', 'Conviction voting', 'Validator stake', 'customlk', 'Reserved'])
        const indBox = canvasElement.querySelector<HTMLElement>('[data-slot=key-indicators]')!
        expect([...indBox.querySelectorAll('thead th')].map(th => th.textContent)).toEqual([
            'Lock Type',
            'Yesterday/Change',
            'Accounts',
            '30d',
            '90d',
            '365d',
        ])
        expect(stockIndicatorRows(canvasElement)).toEqual([
            ['Total Locked', '150M NUMN', '+25.00%', '550', '—', '—', '—'],
            ['Vesting', '48M NUMN', '0.00%', '526', '—', '—', '—'],
            ['Conviction voting', '8M NUMN', '+60.00%', '30', '—', '—', '—'],
            ['Validator stake', '100M NUMN', '+25.00%', '1', '—', '—', '—'],
            ['customlk', '≈500 NUMN', '—', '2', '—', '—', '—'],
            ['Reserved', '12.5K NUMN', '+25.00%', '66', '—', '—', '—'],
        ])
        const dataTable = canvasElement.querySelectorAll('table')[1]!
        expect(columnTexts(dataTable, 'customlk (NUMN)')).toEqual(['0', '500.000000000000000001', '0', '0'])
        expect(columnTexts(dataTable, 'Reserved (NUMN)')).toEqual(['999', '12,500', '10,000', '10,000'])
        expect(canvas.getByRole('link', {name: 'Download CSV File'}).getAttribute('href')).toBe('/api/charts/supply-composition/csv?by=locks')

        const ctx = {lockDays: groupLockDays(lockRowsData)}
        const def = chartView(chartBySlug('supply-composition')!, 'locks', ctx).def
        expect(chartCsv(def, [...lockDaysData].reverse(), [], 18, 'NUMN', 'day', undefined, ctx)).toBe(
            [
                'Date (UTC),Total Locked (NUMN),Vesting (NUMN),Conviction voting (NUMN),Validator stake (NUMN),customlk (NUMN),Reserved (NUMN),Change',
                '2026-12-03,999000000,0,0,0,0,999,+566.00%',
                '2026-12-02,150000000,48000000,8000000,100000000,500.000000000000000001,12500,+25.00%',
                '2026-12-01,120000000,48000000,5000000,80000000,0,10000,+20.00%',
                '2026-11-30,100000000,48000000,4000000,0,0,10000,',
                '',
            ].join('\r\n')
        )
        await waitFor(() => expectLegibleAxes(canvasElement))
        expectScrollLegendOnNarrow(canvasElement)
        await expectLegendToggle(canvasElement, 'Vesting')
        expect(lastTooltipLines(canvasElement)[0][0]).toBe(
            '2026-12-03 (UTC)Total Locked999M NUMNVesting0 NUMNConviction voting0 NUMNValidator stake0 NUMNcustomlk0 NUMNReserved999 NUMN'
        )
        expect(canvasElement.querySelector('[data-chart-tip] .border-dashed')).not.toBeNull()
        await tooltipsInView(context)
    },
    {by: 'locks'}
)

// empty lockDays (after zero-amount/zero-account row filtering) falls back to Reserved only
const reservedOnlyDays = buildDays(3, back => {
    if (back === 0) return supplyDay({transferable: numn(20_000_000), locked: numn(15_000), inactive: numn(500_000_000), reserved: numn(15_000), lockedAccounts: 65, reservedAccounts: 65})
    if (back === 1) return supplyDay({transferable: numn(20_000_000), locked: numn(12_500), inactive: numn(500_000_000), reserved: numn(12_500), lockedAccounts: 60, reservedAccounts: 60})
    return supplyDay({transferable: numn(20_000_000), locked: numn(10_000), inactive: numn(500_000_000), reserved: numn(10_000), lockedAccounts: 50, reservedAccounts: 50})
})
const zeroLockRows: LockDayRow[] = [{day: shiftDay(HEAD_DAY, -1), lockId: 'vesting', amount: '0', accounts: 0}]

export const ByLockTypeReservedOnly = supplyStory(
    reservedOnlyDays,
    zeroLockRows,
    async context => {
        const {canvasElement} = context
        expect(legendsIn(canvasElement)[0]).toEqual(['Total Locked', 'Reserved'])
        expect(stockIndicatorRows(canvasElement)).toEqual([
            ['Total Locked', '12.5K NUMN', '+25.00%', '60', '—', '—', '—'],
            ['Reserved', '12.5K NUMN', '+25.00%', '60', '—', '—', '—'],
        ])
        const dataTable = canvasElement.querySelectorAll('table')[1]!
        expect([...dataTable.querySelectorAll('thead th')].map(th => th.textContent)).toEqual([
            'Date (UTC)',
            'Total Locked (NUMN)',
            'Reserved (NUMN)',
            'Change',
        ])
        expect(columnTexts(dataTable, 'Total Locked (NUMN)')).toEqual(['15,000', '12,500', '10,000'])
        expect(columnTexts(dataTable, 'Reserved (NUMN)')).toEqual(['15,000', '12,500', '10,000'])
        expect(columnTexts(dataTable, 'Change')).toEqual(['+20.00%', '+25.00%', '—'])
        const ctx = {lockDays: groupLockDays(zeroLockRows)}
        const def = chartView(chartBySlug('supply-composition')!, 'locks', ctx).def
        expect(chartCsv(def, [...reservedOnlyDays].reverse(), [], 18, 'NUMN', 'day', undefined, ctx)).toBe(
            [
                'Date (UTC),Total Locked (NUMN),Reserved (NUMN),Change',
                '2026-12-03,15000,15000,+20.00%',
                '2026-12-02,12500,12500,+25.00%',
                '2026-12-01,10000,10000,',
                '',
            ].join('\r\n')
        )
        await waitFor(() => expectLegibleAxes(canvasElement))
        expect(lastTooltipLines(canvasElement)[0][0]).toBe('2026-12-03 (UTC)Total Locked15K NUMNReserved15K NUMN')
        await tooltipsInView(context)
    },
    {by: 'locks'}
)

// 366 completed days of lock history: populates 30d/90d/365d moves and covers a newly introduced lock type (validatr)
const fullLocksDays = buildDays(367, back => {
    if (back === 0) return supplyDay({transferable: numn(20_000_000), locked: numn(999_000_000), inactive: numn(500_000_000), reserved: numn(999), lockedAccounts: 999, reservedAccounts: 99})
    if (back === 1) return supplyDay({transferable: numn(20_000_000), locked: numn(150_000_000), inactive: numn(500_000_000), reserved: numn(10_000), lockedAccounts: 550, reservedAccounts: 60})
    if (back === 2) return supplyDay({transferable: numn(20_000_000), locked: numn(100_000_000), inactive: numn(500_000_000), reserved: numn(10_000), lockedAccounts: 540, reservedAccounts: 60})
    if (back === 31) return supplyDay({transferable: numn(20_000_000), locked: numn(120_000_000), inactive: numn(500_000_000), reserved: numn(10_000), lockedAccounts: 530, reservedAccounts: 60})
    if (back === 91) return supplyDay({transferable: numn(20_000_000), locked: numn(80_000_000), inactive: numn(500_000_000), reserved: numn(10_000), lockedAccounts: 520, reservedAccounts: 60})
    if (back === 366) return supplyDay({transferable: numn(20_000_000), locked: numn(50_000_000), inactive: numn(500_000_000), reserved: numn(10_000), lockedAccounts: 500, reservedAccounts: 60})
    return supplyDay({transferable: numn(20_000_000), locked: numn(90_000_000), inactive: numn(500_000_000), reserved: numn(10_000), lockedAccounts: 525, reservedAccounts: 60})
})
const fullLocksRows: LockDayRow[] = []
for (let back = 366; back >= 1; back--) {
    const day = shiftDay(HEAD_DAY, -back)
    const vesting =
        back === 1 ? numn(48_000_000) : back === 2 ? numn(40_000_000) : back === 31 ? numn(50_000_000) : back === 91 ? numn(40_000_000) : back === 366 ? numn(20_000_000) : numn(45_000_000)
    fullLocksRows.push({day, lockId: 'vesting', amount: vesting, accounts: 526})
    if (back <= 60) {
        const validatr = back === 1 ? numn(100_000_000) : back === 2 ? numn(80_000_000) : back === 31 ? numn(50_000_000) : numn(60_000_000)
        fullLocksRows.push({day, lockId: 'validatr', amount: validatr, accounts: 2})
    }
}

export const ByLockTypeFullHistory = supplyStory(
    fullLocksDays,
    fullLocksRows,
    async context => {
        const {canvasElement} = context
        expect(stockIndicatorRows(canvasElement)).toEqual([
            ['Total Locked', '150M NUMN', '+50.00%', '550', '+30M NUMN', '+25.00%', '+70M NUMN', '+87.50%', '+100M NUMN', '+200.00%'],
            ['Vesting', '48M NUMN', '+20.00%', '526', '−2M NUMN', '−4.00%', '+8M NUMN', '+20.00%', '+28M NUMN', '+140.00%'],
            ['Validator stake', '100M NUMN', '+25.00%', '2', '+50M NUMN', '+100.00%', '+100M NUMN', '—', '+100M NUMN', '—'],
            ['Reserved', '10K NUMN', '0.00%', '60', '0 NUMN', '0.00%', '0 NUMN', '0.00%', '0 NUMN', '0.00%'],
        ])
        await waitFor(() => expectLegibleAxes(canvasElement))
        await tooltipsInView(context)
    },
    {by: 'locks'}
)

// two ISO weeks (Nov 23-29 and Nov 30-Dec 3): verifies weekly stock breakdown takes the
// period closing day instead of summing every day in the week
const weekDays: Day[] = [
    makeDay('2026-11-23', supplyDay({transferable: numn(10_000), locked: numn(20_000), inactive: numn(70_000)})),
    makeDay('2026-11-29', supplyDay({transferable: numn(15_000), locked: numn(25_000), inactive: numn(60_000)})),
    makeDay('2026-11-30', supplyDay({transferable: numn(18_000), locked: numn(22_000), inactive: numn(60_000)})),
    makeDay('2026-12-03', supplyDay({transferable: numn(30_000), locked: numn(30_000), inactive: numn(60_000)})),
]

export const ByWeekStockClose = supplyStory(
    weekDays,
    [],
    async context => {
        const {canvasElement} = context
        const dataTable = canvasElement.querySelectorAll('table')[1]!
        expect(categoriesIn(canvasElement)[0]).toEqual(['2026-Week48', '2026-Week49'])
        expect(columnTexts(dataTable, 'Total Issuance (NUMN)')).toEqual(['120,000', '100,000'])
        expect(columnTexts(dataTable, 'Transferable (%)')).toEqual(['30,000 (25.00%)', '15,000 (15.00%)'])
        expect(columnTexts(dataTable, 'Locked & Reserved (%)')).toEqual(['30,000 (25.00%)', '25,000 (25.00%)'])
        expect(columnTexts(dataTable, 'Inactive (%)')).toEqual(['60,000 (50.00%)', '60,000 (60.00%)'])
        expect(columnTexts(dataTable, 'Change')).toEqual(['+20.00%', '—'])
        const def = chartView(chartBySlug('supply-composition')!, 'total').def
        expect(chartCsv(def, weekDays, [], 18, 'NUMN', 'week')).toBe(
            [
                'Date (UTC),Total Issuance (NUMN),Transferable (NUMN),Transferable (%),Locked & Reserved (NUMN),Locked & Reserved (%),Inactive (NUMN),Inactive (%),Change',
                '2026-11-30~2026-12-06,120000,30000,25.00%,30000,25.00%,60000,50.00%,+20.00%',
                '2026-11-23~2026-11-29,100000,15000,15.00%,25000,25.00%,60000,60.00%,',
                '',
            ].join('\r\n')
        )
        await waitFor(() => expectLegibleAxes(canvasElement))
        expect(lastTooltipLines(canvasElement)[0][0]).toBe(
            '2026-Week49(2026-11-30~2026-12-06 UTC)Total Issuance120K NUMNTransferable30K NUMN (25.00%)Locked & Reserved30K NUMN (25.00%)Inactive60K NUMN (50.00%)'
        )
        await tooltipsInView(context)
    },
    {g: 'week'}
)

// weekly granularity combined with By Lock Type uses each week's closing day lock amounts and compound CSV filename
const weekLockDays: Day[] = [
    makeDay('2026-11-23', supplyDay({transferable: numn(10_000), locked: numn(20_000), inactive: numn(70_000), reserved: numn(1_000)})),
    makeDay('2026-11-29', supplyDay({transferable: numn(15_000), locked: numn(25_000), inactive: numn(60_000), reserved: numn(2_000)})),
    makeDay('2026-11-30', supplyDay({transferable: numn(18_000), locked: numn(22_000), inactive: numn(60_000), reserved: numn(2_500)})),
    makeDay('2026-12-03', supplyDay({transferable: numn(30_000), locked: numn(30_000), inactive: numn(60_000), reserved: numn(3_000)})),
]
const weekLockRows: LockDayRow[] = [
    {day: '2026-11-23', lockId: 'vesting', amount: numn(15_000), accounts: 100},
    {day: '2026-11-23', lockId: 'pyconvot', amount: numn(6_000), accounts: 10},
    {day: '2026-11-29', lockId: 'vesting', amount: numn(18_000), accounts: 105},
    {day: '2026-11-29', lockId: 'pyconvot', amount: numn(8_000), accounts: 12},
    {day: '2026-11-30', lockId: 'vesting', amount: numn(16_000), accounts: 104},
    {day: '2026-11-30', lockId: 'pyconvot', amount: numn(7_000), accounts: 11},
    {day: '2026-12-03', lockId: 'vesting', amount: numn(24_000), accounts: 110},
    {day: '2026-12-03', lockId: 'pyconvot', amount: numn(10_000), accounts: 15},
]

export const ByLockTypeWeekly = supplyStory(
    weekLockDays,
    weekLockRows,
    async context => {
        const {canvas, canvasElement} = context
        const dataTable = canvasElement.querySelectorAll('table')[1]!
        expect(categoriesIn(canvasElement)[0]).toEqual(['2026-Week48', '2026-Week49'])
        expect(columnTexts(dataTable, 'Total Locked (NUMN)')).toEqual(['30,000', '25,000'])
        expect(columnTexts(dataTable, 'Vesting (NUMN)')).toEqual(['24,000', '18,000'])
        expect(columnTexts(dataTable, 'Conviction voting (NUMN)')).toEqual(['10,000', '8,000'])
        expect(columnTexts(dataTable, 'Reserved (NUMN)')).toEqual(['3,000', '2,000'])
        expect(columnTexts(dataTable, 'Change')).toEqual(['+20.00%', '—'])
        const csvLink = canvas.getByRole('link', {name: 'Download CSV File'})
        expect(csvLink.getAttribute('href')).toBe('/api/charts/supply-composition/csv?g=week&by=locks')
        expect(csvLink.getAttribute('download')).toBe('supply-composition-locks-week.csv')
        const ctx = {lockDays: groupLockDays(weekLockRows)}
        const def = chartView(chartBySlug('supply-composition')!, 'locks', ctx).def
        expect(chartCsv(def, weekLockDays, [], 18, 'NUMN', 'week', undefined, ctx)).toBe(
            [
                'Date (UTC),Total Locked (NUMN),Vesting (NUMN),Conviction voting (NUMN),Reserved (NUMN),Change',
                '2026-11-30~2026-12-06,30000,24000,10000,3000,+20.00%',
                '2026-11-23~2026-11-29,25000,18000,8000,2000,',
                '',
            ].join('\r\n')
        )
        await waitFor(() => expectLegibleAxes(canvasElement))
        expect(lastTooltipLines(canvasElement)[0][0]).toBe(
            '2026-Week49(2026-11-30~2026-12-06 UTC)Total Locked30K NUMNVesting24K NUMNConviction voting10K NUMNReserved3,000 NUMN'
        )
        await tooltipsInView(context)
    },
    {by: 'locks', g: 'week'}
)

// zero active issuance renders '—' instead of '100.00%' in StockKeyIndicators Percentage
const zeroActiveDays = buildDays(3, back => {
    if (back === 0) return supplyDay({transferable: numn(5_000_000), locked: numn(5_000_000), inactive: numn(500_000_000)})
    if (back === 1) return supplyDay({transferable: '0', locked: '0', inactive: numn(500_000_000)})
    return supplyDay({transferable: numn(10_000_000), locked: numn(10_000_000), inactive: numn(500_000_000)})
})

export const ZeroActiveSupply = supplyStory(
    zeroActiveDays,
    [],
    async context => {
        const {canvasElement} = context
        expect(stockIndicatorRows(canvasElement)).toEqual([
            ['Active Issuance', '0 NUMN', '−100.00%', '—', '—', '—', '—'],
            ['Transferable', '0 NUMN', '−100.00%', '—', '—', '—', '—'],
            ['Locked & Reserved', '0 NUMN', '−100.00%', '—', '—', '—', '—'],
        ])
        await waitFor(() => expectLegibleAxes(canvasElement))
        await tooltipsInView(context)
    },
    {by: 'active'}
)

const onlyHeadDay = [makeDay(HEAD_DAY, supplyDay({transferable: numn(20_000_000), locked: numn(50_000_000), inactive: numn(530_000_000)}))]

export const InProgressOnly = supplyStory(onlyHeadDay, [], ({canvasElement}) => {
    expect(canvasElement.querySelector('[data-slot=key-indicators]')).toBeNull()
    expect(columnTexts(canvasElement, 'Date (UTC)')).toEqual([HEAD_DAY])
    expect(columnTexts(canvasElement, 'Total Issuance (NUMN)')).toEqual(['600,000,000'])
})

export const RangeIndependent = supplyStory(
    full366,
    [],
    ({canvas, canvasElement}) => {
        expect(canvas.getByText('No data in this range.')).toBeVisible()
        expect(canvas.getByRole('cell', {name: 'No Data'})).toBeVisible()
        expect(stockIndicatorRows(canvasElement)[0]).toEqual([
            'Total Issuance',
            '600M NUMN',
            '+0.67%',
            '100.00%',
            '0 NUMN',
            '0.00%',
            '0 NUMN',
            '0.00%',
            '+100M NUMN',
            '+20.00%',
        ])
    },
    {after: '2025-01-01', before: '2025-01-05'}
)

// custom range before validatr existed keeps chart and table columns scoped to the window while StockKeyIndicators still shows yesterday's locks
const SCOPED_AFTER = shiftDay(HEAD_DAY, -120)
const SCOPED_BEFORE = shiftDay(HEAD_DAY, -90)

export const ByLockTypeCustomRangeScoped = supplyStory(
    fullLocksDays,
    fullLocksRows,
    async context => {
        const {canvasElement} = context
        expect(legendsIn(canvasElement)[0]).toEqual(['Total Locked', 'Vesting', 'Reserved'])
        const dataTable = canvasElement.querySelectorAll('table')[1]!
        expect([...dataTable.querySelectorAll('thead th')].map(th => th.textContent)).toEqual([
            'Date (UTC)',
            'Total Locked (NUMN)',
            'Vesting (NUMN)',
            'Reserved (NUMN)',
            'Change',
        ])
        expect(stockIndicatorRows(canvasElement).map(r => r[0])).toEqual(['Total Locked', 'Vesting', 'Validator stake', 'Reserved'])
        expect(stockIndicatorRows(canvasElement)[2].slice(0, 2)).toEqual(['Validator stake', '100M NUMN'])
        await waitFor(() => expectLegibleAxes(canvasElement))
        await tooltipsInView(context)
    },
    {by: 'locks', after: SCOPED_AFTER, before: SCOPED_BEFORE}
)

const allZeroSupplyDays = buildDays(5, () => supplyDay({transferable: '0', locked: '0', inactive: '0'}))

export const AllZeroSupply = supplyStory(allZeroSupplyDays, [], async context => {
    const {canvasElement} = context
    await waitFor(() => expectLegibleAxes(canvasElement))
    expect(stockIndicatorRows(canvasElement)[0]).toEqual(['Total Issuance', '0 NUMN', '—', '—', '—', '—', '—'])
    await tooltipsInView(context)
})

const oneDaySupply = [makeDay(HEAD_DAY, supplyDay({transferable: numn(20_000_000), locked: numn(50_000_000), inactive: numn(530_000_000), reserved: numn(12_000)}))]
const oneDayLocks: LockDayRow[] = [{day: HEAD_DAY, lockId: 'vesting', amount: numn(35_000_000), accounts: 500}]

export const OneDayActiveSupply = supplyStory(
    oneDaySupply,
    [],
    async context => {
        const {canvasElement} = context
        await waitFor(() => expectLegibleAxes(canvasElement))
        await lonePointsPainted(context)
        expect(legendsIn(canvasElement)[0]).toEqual(['Transferable', 'Locked & Reserved'])
        await tooltipsInView(context)
    },
    {by: 'active'}
)

export const OneDayByLockType = supplyStory(
    oneDaySupply,
    oneDayLocks,
    async context => {
        const {canvasElement} = context
        await waitFor(() => expectLegibleAxes(canvasElement))
        await lonePointsPainted(context)
        expect(legendsIn(canvasElement)[0]).toEqual(['Total Locked', 'Vesting', 'Reserved'])
        await tooltipsInView(context)
    },
    {by: 'locks'}
)

export const UnknownBreakdownFallsBack = supplyStory(
    weekDays,
    [],
    async context => {
        const {canvasElement} = context
        await waitFor(() => expectLegibleAxes(canvasElement))
        expect(breakdownLinks(canvasElement)).toEqual([
            ['Total Supply', '/charts/supply-composition', 'page'],
            ['Active Supply', '/charts/supply-composition?by=active', null],
            ['By Lock Type', '/charts/supply-composition?by=locks', null],
        ])
        expect(legendsIn(canvasElement)[0]).toEqual(['Transferable', 'Locked & Reserved', 'Inactive'])
        await tooltipsInView(context)
    },
    {by: 'bogus'}
)
