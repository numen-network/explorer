import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, waitFor, within} from 'storybook/test'
import {chartBySlug, chartCsv, chartView, groupLockDays, shiftDay} from '@/lib/charts'
import type {LockDayRow} from '@/lib/gql'
import {GENESIS_HASH, HEAD, numn} from '../../../../../mock/fixtures.js'
import {DAILY} from '../../../../../mock/fixtures/home.js'
import {categoriesIn, columnTexts, expectLegibleAxes, expectPagersFit, legendsIn, tooltipsInView} from '../../../../.storybook/fit'
import {pageMeta, pageStory} from '../../../../.storybook/page'
import ChartPage from './page'
import {chart, checked, dailyMock, FIRST, lockMock, NONE, type Day, type Play} from './page.stories.helpers'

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
        play,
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

export const KeyIndicatorsTotalSupply = supplyStory(full366, [], ({canvasElement}) => {
    expect(stockIndicatorRows(canvasElement)).toEqual([
        ['Total Issuance', '600M NUMN', '+0.67%', '100.00%', '0 NUMN', '0.00%', '0 NUMN', '0.00%', '+100M NUMN', '+20.00%'],
        ['Transferable', '20M NUMN', '+25.00%', '3.33%', '+10M NUMN', '+100.00%', '−5M NUMN', '−20.00%', '+10M NUMN', '+100.00%'],
        ['Locked & Reserved', '50M NUMN', '0.00%', '8.33%', '+10M NUMN', '+25.00%', '+25M NUMN', '+100.00%', '+25M NUMN', '+100.00%'],
        ['Inactive', '530M NUMN', '0.00%', '88.33%', '−20M NUMN', '−3.63%', '−20M NUMN', '−3.63%', '+65M NUMN', '+13.97%'],
    ])
})

export const ActiveSupplyView = supplyStory(
    full366,
    [],
    async ({canvas, canvasElement}) => {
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
    async ({canvas, canvasElement}) => {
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
    async ({canvasElement}) => {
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
    },
    {g: 'week'}
)
