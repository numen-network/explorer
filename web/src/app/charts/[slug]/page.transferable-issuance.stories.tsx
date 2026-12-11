import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, waitFor} from 'storybook/test'
import {chartBySlug, chartCsv, shiftDay} from '@/lib/charts'
import {GENESIS_HASH, HEAD, numn} from '../../../../../mock/fixtures.js'
import {DAILY} from '../../../../../mock/fixtures/home.js'
import {axisTexts, cardsFit, columnTexts, expectFits, expectLegibleAxes, lastTooltipLines, tooltipsInView} from '../../../../.storybook/fit'
import {pageMeta, pageStory} from '../../../../.storybook/page'
import ChartPage from './page'
import {chart, dailyMock, expectKpisFit, FIRST, kpiRows, NONE, type Day, type Play} from './page.stories.helpers'

export default {title: 'Pages/Charts/Transferable Issuance', ...pageMeta(ChartPage)}

const HEAD_DAY = '2026-12-03'
const HEAD_AT = `${HEAD_DAY}T00:12:00.000Z`
const TEMPLATE = DAILY[0]

function makeDay(id: string, totalNumn: number, transferableNumn: number, lockedNumn = 20_000_000): Day {
    const issuanceTotal = numn(totalNumn)
    const issuanceTransferable = String(BigInt(issuanceTotal) - BigInt(numn(lockedNumn)))
    const issuanceInactive = String(BigInt(issuanceTransferable) - BigInt(numn(transferableNumn)))
    return {
        ...TEMPLATE,
        id,
        date: `${id}T00:00:00.000Z`,
        tsFirst: `${id}T00:00:05.000Z`,
        tsLast: `${id}T23:59:55.000Z`,
        issuanceTotal,
        issuanceTransferable,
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

function transferableStory(days: Day[], play?: Play, searchParams: Record<string, string> = {}): StoryObj {
    return {
        ...pageStory(
            {
                blocks: ({where}: {where?: {height_eq?: number}}) =>
                    where?.height_eq === 0 ? [{height: 0, hash: GENESIS_HASH}] : [{height: HEAD, timestamp: HEAD_AT, specVersion: 10000}],
                ...dailyMock(days),
            },
            {params: {slug: 'transferable-issuance'}, searchParams}
        ),
        play: async context => {
            await play?.(context)
            expectFits(context.canvasElement)
            await cardsFit(context)
        },
    }
}

export const Empty = chart('transferable-issuance', NONE)
export const OneDay = chart('transferable-issuance', FIRST)
export const ManyDays = chart('transferable-issuance', DAILY)

// issuanceTotal and issuanceTransferable rise while inactive grows faster, driving net transferable issuance down
const kpiDays = buildDays(367, (back, id) => {
    const total = 600_000_000 + (366 - back) * 1_000
    const transferable =
        back === 0
            ? 90_000_000
            : back === 1
              ? 40_000_000
              : back === 2
                ? 50_000_000
                : back === 3
                  ? 45_000_000
                  : back === 31
                    ? 50_000_000
                    : back === 91
                      ? 40_000_000
                      : back === 366
                        ? 20_000_000
                        : 30_000_000
    return makeDay(id, total, transferable)
})

export const KpisAndSubtraction = transferableStory(kpiDays, async context => {
    const {canvasElement} = context
    await waitFor(() => expectLegibleAxes(canvasElement))
    expectKpisFit(canvasElement)
    expect(kpiRows(canvasElement)).toEqual([
        ['Yesterday', '40M NUMN', '−20.00%'],
        ['30d', '−10M NUMN', '−20.00%'],
        ['90d', '0 NUMN', '0.00%'],
        ['365d', '+20M NUMN', '+100.00%'],
    ])
    expect(lastTooltipLines(canvasElement)[0]).toEqual([`${HEAD_DAY} (UTC)`, 'Issuance 90M NUMN'])
    await tooltipsInView(context)

    const table = canvasElement.querySelector('table')!
    expect(columnTexts(table, 'Transferable Issuance (NUMN)').slice(0, 4)).toEqual(['90,000,000', '40,000,000', '50,000,000', '45,000,000'])
    expect(columnTexts(table, 'Change').slice(0, 4)).toEqual(['+125.00%', '−20.00%', '+11.11%', '+50.00%'])

    const top3 = kpiDays.slice(-3).reverse()
    expect(chartCsv(chartBySlug('transferable-issuance')!, top3, [], 18, 'NUMN')).toBe(
        [
            'Date (UTC),Transferable Issuance (NUMN),Change',
            `${HEAD_DAY},90000000,+125.00%`,
            `${shiftDay(HEAD_DAY, -1)},40000000,-20.00%`,
            `${shiftDay(HEAD_DAY, -2)},50000000,`,
            '',
        ].join('\r\n')
    )
})

// issuanceTransferable === issuanceInactive yields 0 transferable issuance and an undefined ('—') recovery change
const zeroDays = [
    makeDay(shiftDay(HEAD_DAY, -3), 600_000_000, 30_000_000),
    makeDay(shiftDay(HEAD_DAY, -2), 600_001_000, 0),
    makeDay(shiftDay(HEAD_DAY, -1), 600_002_000, 15_000_000),
    makeDay(HEAD_DAY, 600_003_000, 0),
]

export const ZeroAndRecovery = transferableStory(zeroDays, async context => {
    const {canvasElement} = context
    await waitFor(() => expectLegibleAxes(canvasElement))
    expectKpisFit(canvasElement)
    expect(kpiRows(canvasElement)[0]).toEqual(['Yesterday', '15M NUMN', '—'])
    expect(lastTooltipLines(canvasElement)[0]).toEqual([`${HEAD_DAY} (UTC)`, 'Issuance 0 NUMN'])
    await tooltipsInView(context)

    const table = canvasElement.querySelector('table')!
    expect(columnTexts(table, 'Transferable Issuance (NUMN)')).toEqual(['0', '15,000,000', '0', '30,000,000'])
    expect(columnTexts(table, 'Change')).toEqual(['−100.00%', '—', '−100.00%', '—'])
})

// equal daily transferable issuance triggers the flat line axis branch (scale: false)
const flatDays = buildDays(14, (back, id) => makeDay(id, 600_000_000 + (13 - back) * 1_000, 30_000_000))

export const FlatSupply = transferableStory(flatDays, async context => {
    const {canvasElement} = context
    await waitFor(() => expectLegibleAxes(canvasElement))
    expectKpisFit(canvasElement)
    expect(kpiRows(canvasElement)[0]).toEqual(['Yesterday', '30M NUMN', '0.00%'])
    expect(lastTooltipLines(canvasElement)[0]).toEqual([`${HEAD_DAY} (UTC)`, 'Issuance 30M NUMN'])
    const yTicks = axisTexts(canvasElement)[0].find(labels => labels.length > 0 && labels.every(t => !t.includes('-')))
    expect(yTicks).toContain('0')
    await tooltipsInView(context)
})
