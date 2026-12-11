import type {StoryObj} from '@storybook/nextjs-vite'
import * as echarts from 'echarts'
import {expect, waitFor} from 'storybook/test'
import {chartBySlug} from '@/lib/charts'
import type {ActiveAccountPeriodRow, LockDayRow, PalletDayRow} from '@/lib/gql'
import {GENESIS_HASH, GENESIS_ISSUANCE, HEAD, numn} from '../../../../../mock/fixtures.js'
import {DAILY, activeAccountPeriodsFor, lockDaysFor, palletDaysFor} from '../../../../../mock/fixtures/home.js'
import {cardsFit, expectFits, expectLegibleAxes, expectPagersFit, lonePointsPainted, tooltipsInView, unselectLegend} from '../../../../.storybook/fit'
import {pageStory} from '../../../../.storybook/page'

export type Day = (typeof DAILY)[number]
export type Play = NonNullable<StoryObj['play']>

const emptyChart: Play = async context => {
    const {canvas, canvasElement} = context
    expect(canvas.getByText('No data in this range.')).toBeVisible()
    expect(canvas.getByRole('cell', {name: 'No Data'})).toBeVisible()
    expect(canvas.queryByRole('link', {name: 'Download CSV File'})).toBeNull()
    expectFits(canvasElement)
    await cardsFit(context)
}

function clearHover(root: Element) {
    for (const host of root.querySelectorAll<HTMLElement>('[_echarts_instance_]')) {
        const instance = echarts.getInstanceByDom(host)
        instance?.dispatchAction({type: 'updateAxisPointer', currTrigger: 'leave'})
        instance?.dispatchAction({type: 'hideTip'})
        instance?.dispatchAction({type: 'downplay'})
    }
}

// a line through a single day has no segment to draw, so the day shows as a dot
const oneDayChart = (hasLine: boolean): Play => async context => {
    const {canvasElement} = context
    await waitFor(() => expectLegibleAxes(canvasElement))
    if (hasLine) await lonePointsPainted(context)
    expectFits(canvasElement)
    await cardsFit(context)
    await tooltipsInView(context)
    clearHover(canvasElement)
}

const manyDaysChart = (slug: string): Play => async context => {
    const {canvasElement} = context
    await waitFor(() => expectLegibleAxes(canvasElement))
    expectFits(canvasElement)
    await cardsFit(context)
    await tooltipsInView(context)
    clearHover(canvasElement)
    if (canvasElement.querySelector('[data-slot=chart-kpis]')) expectKpisFit(canvasElement)
    if (canvasElement.querySelector('[data-slot=pagination]')) expectPagersFit(canvasElement)
    expect(canvasElement.querySelector(`a[href^="/api/charts/${slug}/csv"]`)).not.toBeNull()
}

type DailyArgs = {where?: {date_gte?: string; date_lte?: string; date_lt?: string}; orderBy?: string | string[]; limit?: number; offset?: number}

function filterDays(days: Day[], where?: DailyArgs['where']) {
    if (!where) return days
    return days.filter(
        d => (!where.date_gte || d.date >= where.date_gte) && (!where.date_lte || d.date <= where.date_lte) && (!where.date_lt || d.date < where.date_lt)
    )
}

export function dailyMock(days: Day[], applyWhere = true) {
    return {
        dailyStats: ({where, orderBy, limit, offset = 0}: DailyArgs = {}) => {
            let list = applyWhere ? filterDays(days, where) : [...days]
            const order = Array.isArray(orderBy) ? orderBy[0] : orderBy
            if (order === 'date_DESC') list = [...list].reverse()
            return limit != null ? list.slice(offset, offset + limit) : list.slice(offset)
        },
        dailyStatsConnection: ({where}: DailyArgs = {}) => ({
            totalCount: (applyWhere ? filterDays(days, where) : days).length,
        }),
    }
}

type PalletArgs = {where?: {day_gte?: string; day_lte?: string; pallet_not_eq?: string}}

export function palletMock(rows: PalletDayRow[]) {
    return {
        palletDayStats: ({where}: PalletArgs = {}) => {
            if (!where) return rows
            return rows.filter(
                r =>
                    (!where.pallet_not_eq || r.pallet !== where.pallet_not_eq) &&
                    (!where.day_gte || r.day >= where.day_gte) &&
                    (!where.day_lte || r.day <= where.day_lte)
            )
        },
    }
}

type ActivePeriodArgs = {where?: {granularity_eq?: string; period_gte?: string; period_lte?: string}}

export function activeAccountPeriodsMock(rows: (ActiveAccountPeriodRow & {granularity?: string})[]) {
    return {
        activeAccountPeriods: ({where}: ActivePeriodArgs = {}) => {
            if (!where) return rows
            return rows.filter(
                r =>
                    (!where.granularity_eq || !r.granularity || r.granularity === where.granularity_eq) &&
                    (!where.period_gte || r.period >= where.period_gte) &&
                    (!where.period_lte || r.period <= where.period_lte)
            )
        },
    }
}

type LockArgs = {where?: {day_gte?: string; day_lte?: string}}

export function lockMock(rows: LockDayRow[]) {
    return {
        lockDayStats: ({where}: LockArgs = {}) => {
            if (!where) return rows
            return rows.filter(r => (!where.day_gte || r.day >= where.day_gte) && (!where.day_lte || r.day <= where.day_lte))
        },
    }
}

const PINNED_HEAD_AT = '2026-12-03T12:00:00.000Z'

function pinnedBlocks(headAt: string) {
    return ({where}: {where?: {height_eq?: number; timestamp_in?: string[]}} = {}) => {
        if (where?.timestamp_in != null) return []
        return where?.height_eq === 0
            ? [{height: 0, hash: GENESIS_HASH, issuanceTotal: GENESIS_ISSUANCE, cumExtrinsicsSigned: '0', cumTransfers: '0', cumEvmTxs: '0'}]
            : [{height: HEAD, timestamp: headAt, specVersion: 10000, cumExtrinsicsSigned: '0', cumTransfers: '0', cumEvmTxs: '0'}]
    }
}

export const chart = (slug: string, days: Day[], searchParams = {}): StoryObj => {
    const headAt = days.length ? `${days[days.length - 1].id}T12:00:00.000Z` : PINNED_HEAD_AT
    return {
        ...pageStory(
            {
                blocks: pinnedBlocks(headAt),
                ...dailyMock(days),
                ...(slug === 'calls-by-pallet' ? palletMock(palletDaysFor(days)) : {}),
                ...(slug === 'active-accounts' ? activeAccountPeriodsMock(activeAccountPeriodsFor(days)) : {}),
                ...(slug === 'supply-composition' ? lockMock(lockDaysFor(days)) : {}),
            },
            {params: {slug}, searchParams}
        ),
        play:
            days.length === 0
                ? emptyChart
                : days.length === 1
                  ? oneDayChart(chartBySlug(slug)!.kind === 'line' || Boolean(chartBySlug(slug)!.overlay))
                  : manyDaysChart(slug),
    }
}

export const NONE: Day[] = []

const FIRST_DAY = '2026-08-10'
const FIRST_BLOCKS = 4_200
const FIRST_REWARDS = numn(16 * FIRST_BLOCKS)
const FIRST_ISSUANCE = String(BigInt(GENESIS_ISSUANCE) + BigInt(FIRST_REWARDS))
const FIRST_SUBSTRATE_FEES = numn(2.625)
const FIRST_EVM_FEES = numn(0.168)
const FIRST_TOTAL_FEES = String(BigInt(FIRST_SUBSTRATE_FEES) + BigInt(FIRST_EVM_FEES))
const FIRST_TIP = numn(0.05)
const FIRST_BASE_FEE = BigInt(FIRST_TOTAL_FEES) - BigInt(FIRST_TIP)
const FIRST_FEE_MINER = FIRST_BASE_FEE / 5n
const FIRST_FEE_TREASURY = FIRST_BASE_FEE - FIRST_FEE_MINER
export const FIRST: Day[] = [
    {
        ...DAILY[0],
        id: FIRST_DAY,
        date: `${FIRST_DAY}T00:00:00.000Z`,
        blocks: FIRST_BLOCKS,
        tsFirst: `${FIRST_DAY}T00:00:00.000Z`,
        tsLast: new Date(Date.parse(`${FIRST_DAY}T00:00:00.000Z`) + (FIRST_BLOCKS - 1) * 10_000).toISOString(),
        extrinsicsSigned: 250,
        transfers: 90,
        transferVolume: numn(81_000),
        evmTxs: 8,
        fees: FIRST_TOTAL_FEES,
        minerFees: String(FIRST_FEE_MINER + BigInt(FIRST_TIP)),
        feeTreasury: String(FIRST_FEE_TREASURY),
        feeMiner: String(FIRST_FEE_MINER),
        tip: FIRST_TIP,
        evmFees: FIRST_EVM_FEES,
        substrateFees: FIRST_SUBSTRATE_FEES,
        rewards: FIRST_REWARDS,
        issuanceTotal: FIRST_ISSUANCE,
        issuanceTransferable: String(BigInt(FIRST_ISSUANCE) - BigInt(numn(9_000_000))),
        cumExtrinsicsSigned: '250',
        cumTransfers: '90',
        cumTransferVolume: numn(81_000),
        cumFees: FIRST_TOTAL_FEES,
        difficultySum: String(BigInt(DAILY[0].difficultyClose) * BigInt(FIRST_BLOCKS)),
        weightMaxRefTime: String(BigInt(FIRST_BLOCKS) * 2_000_000_000_000n),
        weightMandatoryRefTime: String(BigInt(FIRST_BLOCKS) * 4_728_115_504n),
        weightNormalRefTime: String(BigInt(FIRST_BLOCKS) * 28_000_000_000n),
        weightOperationalRefTime: String(BigInt(FIRST_BLOCKS) * 2_200_000_000n),
        blockSizeMax: String(BigInt(FIRST_BLOCKS) * 5_242_880n),
        blockSize: String(BigInt(FIRST_BLOCKS) * 4_200n),
        evmGasUsed: '416000',
        contractCalls: 8,
        cumContractCalls: '8',
        contractsDeployed: 1,
        contractsTotal: 1,
        contractCallGas: '384000',
        cumContractCallGas: '384000',
        contractCallFees: numn(0.144),
        cumContractCallFees: numn(0.144),
        cumContractCallers: 2,
        accountsTotal: 26,
        accountsActive: 26,
        minersActive: 22,
    },
]

export const checked = (story: StoryObj, check: Play): StoryObj => ({
    ...story,
    play: async context => {
        await story.play?.(context)
        await check(context)
    },
})

// reads the visible KPI tiles (or mobile StatList rows) as [label, value, change] triples
export function kpiRows(root: HTMLElement): [label: string, value: string, change: string][] {
    const box = root.querySelector<HTMLElement>('[data-slot=chart-kpis]')
    if (!box) return []
    const items = [...box.querySelectorAll<HTMLElement>('[data-slot=stat-row], [data-slot=card-header]')].filter(el => el.checkVisibility())
    return items.map(el => {
        if (el.matches('[data-slot=stat-row]')) {
            return [
                el.children[0].textContent!,
                el.querySelector('[data-slot=stat-value]')!.textContent!,
                el.querySelector('[data-slot=stat-foot]')!.textContent!,
            ]
        }
        const card = el.closest('[data-slot=card]')!
        return [
            card.querySelector('[data-slot=card-description]')!.textContent!,
            card.querySelector('[data-slot=card-title]')!.textContent!,
            card.querySelector('[data-slot=card-content]')!.textContent!,
        ]
    })
}

export function expectKpisFit(root: HTMLElement) {
    const box = root.querySelector<HTMLElement>('[data-slot=chart-kpis]')!
    const visible = [...box.querySelectorAll<HTMLElement>('[data-slot=card]')].filter(el => el.checkVisibility())
    expectFits(...visible)
    const folded = box.querySelector('[data-slot=stat-row]')!.checkVisibility()
    expect(folded).toBe(box.clientWidth < 480)
}

export function seriesDataOf(root: Element, seriesIndex = 0): (number | null)[] {
    const host = root.querySelector<HTMLElement>('[_echarts_instance_]')!
    const series = echarts.getInstanceByDom(host)!.getOption().series as {data: (number | null)[]}[]
    return series[seriesIndex].data
}

// triggers an axis tooltip at a category index by pixel coordinates, which also works on null gap points
export function hoverCategory(root: Element, dataIndex: number): string[] {
    const host = root.querySelector<HTMLElement>('[_echarts_instance_]')!
    const chart = echarts.getInstanceByDom(host)!
    chart.setOption({tooltip: {transitionDuration: 0}})
    host.scrollIntoView({block: 'center'})
    const x = chart.convertToPixel({xAxisIndex: 0}, dataIndex)
    const y = chart.getHeight() / 2
    chart.dispatchAction({type: 'showTip', x, y})
    const tip = host.querySelector<HTMLElement>('[data-chart-tip]')!
    const box = (tip.parentElement ?? tip).getBoundingClientRect()
    expect(box.width).toBeGreaterThan(0)
    expect(box.height).toBeGreaterThan(0)
    expect(box.left).toBeGreaterThanOrEqual(0)
    expect(box.top).toBeGreaterThanOrEqual(0)
    expect(box.right).toBeLessThanOrEqual(document.documentElement.clientWidth)
    expect(box.bottom).toBeLessThanOrEqual(document.documentElement.clientHeight)
    return [...tip.children].map(line => line.textContent ?? '')
}

export async function expectLegendToggle(root: Element, name: string) {
    const host = root.querySelector<HTMLElement>('[_echarts_instance_]')!
    const chart = echarts.getInstanceByDom(host)!
    unselectLegend(root, name)
    await waitFor(() => {
        const legend = (chart.getOption().legend as {selected?: Record<string, boolean>}[] | undefined)?.[0]
        expect(legend?.selected?.[name]).toBe(false)
    })
    expectLegibleAxes(root)
    chart.dispatchAction({type: 'legendSelect', name})
    await waitFor(() => {
        const legend = (chart.getOption().legend as {selected?: Record<string, boolean>}[] | undefined)?.[0]
        expect(legend?.selected?.[name]).toBe(true)
    })
    expectLegibleAxes(root)
}

export function expectScrollLegendOnNarrow(root: Element) {
    const host = root.querySelector<HTMLElement>('[_echarts_instance_]')!
    const chart = echarts.getInstanceByDom(host)!
    const legend = (chart.getOption().legend as {type?: string}[] | undefined)?.[0]
    expect(legend?.type).toBe(chart.getWidth() <= 630 ? 'scroll' : 'plain')
}
