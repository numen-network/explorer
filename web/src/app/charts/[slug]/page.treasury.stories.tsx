import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, waitFor} from 'storybook/test'
import {GENESIS_HASH, HEAD, numn} from '../../../../../mock/fixtures.js'
import {DAILY} from '../../../../../mock/fixtures/home.js'
import {axisTexts, cardsFit, expectFits, expectLegibleAxes, lastTooltipLines, tooltipsInView} from '../../../../.storybook/fit'
import {pageMeta, pageStory} from '../../../../.storybook/page'
import ChartPage from './page'
import {chart, dailyMock, expectKpisFit, FIRST, kpiRows, NONE, type Day} from './page.stories.helpers'

export default {title: 'Pages/Charts/Treasury Pot', ...pageMeta(ChartPage)}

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

export const Empty = chart('treasury', NONE)
export const OneDay = chart('treasury', FIRST)
export const ManyDays = chart('treasury', DAILY)

// yesterday's pot cut short and the day before's whole
const potUp: Day[] = [
    makeDay('2026-11-29', {treasuryPot: numn(20_000_000)}),
    makeDay('2026-11-30', {treasuryPot: numn(20_500_000)}),
    makeDay('2026-12-01', {treasuryPot: numn(21_000_000)}),
    makeDay('2026-12-02', {treasuryPot: numn(52_513_000)}),
    makeDay(HEAD_DAY, {treasuryPot: numn(52_513_000)}),
]

export const ShortForm: StoryObj = {
    ...pageStory(
        {
            blocks: ({where}: {where?: {height_eq?: number}}) =>
                where?.height_eq === 0 ? [{height: 0, hash: GENESIS_HASH}] : [{height: HEAD, timestamp: HEAD_AT, specVersion: 10000}],
            ...dailyMock(potUp),
        },
        {params: {slug: 'treasury'}}
    ),
    play: async context => {
        const {canvasElement} = context
        await waitFor(() => expectLegibleAxes(canvasElement))
        expectKpisFit(canvasElement)
        expectFits(canvasElement)
        await cardsFit(context)
        expect(kpiRows(canvasElement)[0]).toEqual(['Yesterday', '≈52.51M NUMN', '+150.06%'])
        expect(lastTooltipLines(canvasElement)[0]).toContain('Treasury ≈52.51M NUMN')
        await tooltipsInView(context)
    },
}

// tiny daily drift over a large base falls back to scale:false instead of emitting long decimal ticks
const nearFlatLargeBase: Day[] = [
    makeDay('2026-11-29', {treasuryPot: numn(550_000_000)}),
    makeDay('2026-11-30', {treasuryPot: numn(550_000_001)}),
    makeDay('2026-12-01', {treasuryPot: numn(550_000_002)}),
    makeDay('2026-12-02', {treasuryPot: numn(550_000_003)}),
    makeDay(HEAD_DAY, {treasuryPot: numn(550_000_004)}),
]

export const NearFlatLargeBase: StoryObj = {
    ...pageStory(
        {
            blocks: ({where}: {where?: {height_eq?: number}}) =>
                where?.height_eq === 0 ? [{height: 0, hash: GENESIS_HASH}] : [{height: HEAD, timestamp: HEAD_AT, specVersion: 10000}],
            ...dailyMock(nearFlatLargeBase),
        },
        {params: {slug: 'treasury'}}
    ),
    play: async context => {
        const {canvasElement} = context
        await waitFor(() => expectLegibleAxes(canvasElement))
        expectKpisFit(canvasElement)
        expectFits(canvasElement)
        await cardsFit(context)
        await tooltipsInView(context)
        const yTicks = axisTexts(canvasElement)[0].find(labels => labels.length > 0 && labels.every(t => !t.includes('-')))
        expect(yTicks).toBeDefined()
        expect(yTicks).toContain('0')
        expect(yTicks!.every(t => t.length <= 6)).toBe(true)
    },
}
