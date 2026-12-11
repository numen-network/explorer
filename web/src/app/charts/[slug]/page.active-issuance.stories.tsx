import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, waitFor} from 'storybook/test'
import {chartBySlug, chartCsv, shiftDay} from '@/lib/charts'
import {GENESIS_HASH, HEAD, numn} from '../../../../../mock/fixtures.js'
import {DAILY} from '../../../../../mock/fixtures/home.js'
import {cardsFit, columnTexts, expectFits, expectLegibleAxes, lastTooltipLines, tooltipsInView} from '../../../../.storybook/fit'
import {pageMeta, pageStory} from '../../../../.storybook/page'
import ChartPage from './page'
import {chart, dailyMock, expectKpisFit, FIRST, kpiRows, NONE, type Day, type Play} from './page.stories.helpers'

export default {title: 'Pages/Charts/Active Issuance', ...pageMeta(ChartPage)}

const HEAD_DAY = '2026-12-03'
const HEAD_AT = `${HEAD_DAY}T00:12:00.000Z`
const TEMPLATE = DAILY[0]

function makeDay(id: string, totalNumn: number, activeNumn: number): Day {
    const issuanceTotal = numn(totalNumn)
    const issuanceInactive = String(BigInt(issuanceTotal) - BigInt(numn(activeNumn)))
    return {
        ...TEMPLATE,
        id,
        date: `${id}T00:00:00.000Z`,
        tsFirst: `${id}T00:00:05.000Z`,
        tsLast: `${id}T23:59:55.000Z`,
        issuanceTotal,
        issuanceInactive,
    }
}

function buildDays(count: number, make: (back: number, id: string) => Day): Day[] {
    const out: Day[] = []
    for (let back = count - 1; back >= 0; back--) {
        out.push(make(back, shiftDay(HEAD_DAY, -back)))
    }
    return out
}

function activeIssuanceStory(days: Day[], play?: Play, searchParams: Record<string, string> = {}): StoryObj {
    return {
        ...pageStory(
            {
                blocks: ({where}: {where?: {height_eq?: number}}) =>
                    where?.height_eq === 0 ? [{height: 0, hash: GENESIS_HASH}] : [{height: HEAD, timestamp: HEAD_AT, specVersion: 10000}],
                ...dailyMock(days),
            },
            {params: {slug: 'active-issuance'}, searchParams}
        ),
        play: async context => {
            await play?.(context)
            expectFits(context.canvasElement)
            await cardsFit(context)
        },
    }
}

export const Empty = chart('active-issuance', NONE)
export const OneDay = chart('active-issuance', FIRST)
export const ManyDays = chart('active-issuance', DAILY)

// issuanceTotal rises every day while issuanceInactive grows faster on yesterday and over 30d,
// driving active issuance (issuanceTotal - issuanceInactive) down even as total issuance climbs
const kpiDays = buildDays(367, (back, id) => {
    const total = 600_000_000 + (366 - back) * 1_000
    const active =
        back === 0
            ? 120_000_000
            : back === 1
              ? 60_000_000
              : back === 2
                ? 75_000_000
                : back === 3
                  ? 65_000_000
                  : back === 31
                    ? 80_000_000
                    : back === 91
                      ? 60_000_000
                      : back === 366
                        ? 40_000_000
                        : 50_000_000
    return makeDay(id, total, active)
})

export const KpisAndSubtraction = activeIssuanceStory(kpiDays, async context => {
    const {canvasElement} = context
    await waitFor(() => expectLegibleAxes(canvasElement))
    expectKpisFit(canvasElement)
    expect(kpiRows(canvasElement)).toEqual([
        ['Yesterday', '60M NUMN', '−20.00%'],
        ['30d', '−20M NUMN', '−25.00%'],
        ['90d', '0 NUMN', '0.00%'],
        ['365d', '+20M NUMN', '+50.00%'],
    ])
    expect(lastTooltipLines(canvasElement)[0]).toEqual([`${HEAD_DAY} (UTC)`, 'Issuance 120M NUMN'])
    await tooltipsInView(context)

    const table = canvasElement.querySelector('table')!
    expect(columnTexts(table, 'Active Issuance (NUMN)').slice(0, 4)).toEqual(['120,000,000', '60,000,000', '75,000,000', '65,000,000'])
    expect(columnTexts(table, 'Change').slice(0, 4)).toEqual(['+100.00%', '−20.00%', '+15.38%', '+30.00%'])

    const top3 = kpiDays.slice(-3).reverse()
    expect(chartCsv(chartBySlug('active-issuance')!, top3, [], 18, 'NUMN')).toBe(
        [
            'Date (UTC),Active Issuance (NUMN),Change',
            `${HEAD_DAY},120000000,+100.00%`,
            `${shiftDay(HEAD_DAY, -1)},60000000,-20.00%`,
            `${shiftDay(HEAD_DAY, -2)},75000000,`,
            '',
        ].join('\r\n')
    )
})

// issuanceTotal === issuanceInactive yields 0 active issuance and an undefined ('—') recovery change
const zeroDays = [
    makeDay(shiftDay(HEAD_DAY, -3), 600_000_000, 50_000_000),
    makeDay(shiftDay(HEAD_DAY, -2), 600_001_000, 0),
    makeDay(shiftDay(HEAD_DAY, -1), 600_002_000, 25_000_000),
    makeDay(HEAD_DAY, 600_003_000, 0),
]

export const ZeroAndRecovery = activeIssuanceStory(zeroDays, async context => {
    const {canvasElement} = context
    await waitFor(() => expectLegibleAxes(canvasElement))
    expectKpisFit(canvasElement)
    expect(kpiRows(canvasElement)[0]).toEqual(['Yesterday', '25M NUMN', '—'])
    expect(lastTooltipLines(canvasElement)[0]).toEqual([`${HEAD_DAY} (UTC)`, 'Issuance 0 NUMN'])
    await tooltipsInView(context)

    const table = canvasElement.querySelector('table')!
    expect(columnTexts(table, 'Active Issuance (NUMN)')).toEqual(['0', '25,000,000', '0', '50,000,000'])
    expect(columnTexts(table, 'Change')).toEqual(['−100.00%', '—', '−100.00%', '—'])
})

// equal daily active issuance across every day triggers the flat line axis branch (scale: false)
const flatDays = buildDays(14, (back, id) => makeDay(id, 600_000_000 + (13 - back) * 1_000, 50_000_000))

export const FlatSupply = activeIssuanceStory(flatDays, async context => {
    const {canvasElement} = context
    await waitFor(() => expectLegibleAxes(canvasElement))
    expectKpisFit(canvasElement)
    expect(kpiRows(canvasElement)[0]).toEqual(['Yesterday', '50M NUMN', '0.00%'])
    expect(lastTooltipLines(canvasElement)[0]).toEqual([`${HEAD_DAY} (UTC)`, 'Issuance 50M NUMN'])
    await tooltipsInView(context)

    const table = canvasElement.querySelector('table')!
    expect(columnTexts(table, 'Active Issuance (NUMN)').slice(0, 3)).toEqual(['50,000,000', '50,000,000', '50,000,000'])
    expect(columnTexts(table, 'Change').slice(0, 3)).toEqual(['0.00%', '0.00%', '0.00%'])
})
