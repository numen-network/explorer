import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {chartBySlug, chartCsv, shiftDay} from '@/lib/charts'
import {HEAD, numn} from '../../../../../mock/fixtures.js'
import {DAILY} from '../../../../../mock/fixtures/home.js'
import {cardsFit, columnTexts, expectFits, expectPagersFit} from '../../../../.storybook/fit'
import {pageMeta, pageStory} from '../../../../.storybook/page'
import ChartPage from './page'
import {dailyMock, type Day} from './page.stories.helpers'

export default {title: 'Pages/Charts/Data table', ...pageMeta(ChartPage)}

const HEAD_DAY = '2026-12-03'
const HEAD_AT = `${HEAD_DAY}T12:00:00.000Z`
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

function buildDays(count: number, make: (back: number, id: string) => Partial<Day> | null): Day[] {
    const out: Day[] = []
    for (let back = count - 1; back >= 0; back--) {
        const id = shiftDay(HEAD_DAY, -back)
        const patch = make(back, id)
        if (patch !== null) out.push(makeDay(id, patch))
    }
    return out
}

function tableStory(slug: string, days: Day[], searchParams: Record<string, string> = {}, play?: StoryObj['play']): StoryObj {
    return {
        ...pageStory(
            {
                blocks: ({where}: {where?: {height_eq?: number}}) => (where?.height_eq === 0 ? [{height: 0, hash: '0x' + '0'.repeat(64)}] : [{height: HEAD, timestamp: HEAD_AT, specVersion: 10000}]),
                ...dailyMock(days),
            },
            {params: {slug}, searchParams}
        ),
        play: async context => {
            await play?.(context)
            expectFits(context.canvasElement)
            await cardsFit(context)
        },
    }
}

export const Empty = tableStory('blocks', [], {}, async ({canvas}) => {
    expect(canvas.getByRole('cell', {name: 'No Data'})).toBeVisible()
    expect(canvas.queryByRole('link', {name: 'Download CSV File'})).toBeNull()
    expect(canvas.queryByRole('navigation', {name: 'pagination'})).toBeNull()
})

const oneDay = buildDays(1, () => ({blocks: 100}))

export const OneDay = tableStory('blocks', oneDay, {}, async ({canvas, canvasElement}) => {
    expect(canvas.getByText(/record in total/)).toHaveTextContent('1 record in total')
    expect(canvas.getByRole('link', {name: 'Download CSV File'}).getAttribute('href')).toBe('/api/charts/blocks/csv')
    expect(columnTexts(canvasElement, 'Date (UTC)')).toEqual([HEAD_DAY])
    expect(columnTexts(canvasElement, 'Blocks Produced')).toEqual(['100'])
    expect(columnTexts(canvasElement, 'Change')).toEqual(['—'])
    expectPagersFit(canvasElement)
})

const manyBlocks = buildDays(25, back => ({
    blocks: back === 0 ? 120 : back === 1 ? 100 : back === 2 ? 125 : back === 3 ? 125 : back === 4 ? 0 : 100,
}))

export const ManyDays = tableStory('blocks', manyBlocks, {}, async ({canvas, canvasElement}) => {
    expect(canvas.getByText(/records in total/)).toHaveTextContent('25 records in total')
    expect(canvas.getByRole('link', {name: 'Download CSV File'}).getAttribute('href')).toBe('/api/charts/blocks/csv')
    const dates = columnTexts(canvasElement, 'Date (UTC)')
    expect(dates).toHaveLength(20)
    expect(dates[0]).toBe(HEAD_DAY)
    expect(dates[19]).toBe(shiftDay(HEAD_DAY, -19))
    expect(columnTexts(canvasElement, 'Blocks Produced').slice(0, 5)).toEqual(['120', '100', '125', '125', '0'])
    expect(columnTexts(canvasElement, 'Change').slice(0, 5)).toEqual(['+20.00%', '−20.00%', '0.00%', '—', '−100.00%'])
    const pager = within(canvas.getByRole('navigation', {name: 'pagination'}))
    expect(pager.getByRole('link', {name: /next/i}).getAttribute('href')).toBe('/charts/blocks?page=2&size=20')
    expectPagersFit(canvasElement)
})

const crossPageBlocks = buildDays(25, back => ({
    blocks: back === 19 ? 150 : 100,
}))

export const MiddlePage = tableStory('blocks', crossPageBlocks, {page: '2', size: '10'}, async ({canvas, canvasElement}) => {
    const dates = columnTexts(canvasElement, 'Date (UTC)')
    expect(dates).toHaveLength(10)
    expect(dates[0]).toBe(shiftDay(HEAD_DAY, -10))
    expect(dates[9]).toBe(shiftDay(HEAD_DAY, -19))
    expect(columnTexts(canvasElement, 'Change')[9]).toBe('+50.00%')
    const pager = within(canvas.getByRole('navigation', {name: 'pagination'}))
    expect(pager.getAllByRole('link', {name: /page \d+$/}).find(link => link.getAttribute('aria-current') === 'page')).toHaveTextContent('2')
    expectPagersFit(canvasElement)
})

const rangeDays = buildDays(20, back => ({
    blocks: back === 9 ? 150 : back === 10 ? 100 : 200,
}))
const RANGE_FROM = shiftDay(HEAD_DAY, -9)
const RANGE_TO = shiftDay(HEAD_DAY, -5)

export const CustomRange = tableStory('blocks', rangeDays, {after: RANGE_FROM, before: RANGE_TO}, async ({canvas, canvasElement}) => {
    expect(canvas.getByText(/records in total/)).toHaveTextContent('5 records in total')
    expect(canvas.getByRole('link', {name: 'Download CSV File'}).getAttribute('href')).toBe(`/api/charts/blocks/csv?after=${RANGE_FROM}&before=${RANGE_TO}`)
    const dates = columnTexts(canvasElement, 'Date (UTC)')
    expect(dates).toEqual([RANGE_TO, shiftDay(HEAD_DAY, -6), shiftDay(HEAD_DAY, -7), shiftDay(HEAD_DAY, -8), RANGE_FROM])
    expect(columnTexts(canvasElement, 'Change')[4]).toBe('+50.00%')
    const pager = within(canvas.getByRole('navigation', {name: 'pagination'}))
    expect(pager.getByRole('link', {current: 'page'}).getAttribute('href')).toBe(`/charts/blocks?after=${RANGE_FROM}&before=${RANGE_TO}&page=1&size=20`)
})

export const PresetRange = tableStory('blocks', manyBlocks, {r: '30'}, async ({canvas}) => {
    expect(canvas.getByRole('link', {name: 'Download CSV File'}).getAttribute('href')).toBe('/api/charts/blocks/csv?r=30')
    const pager = within(canvas.getByRole('navigation', {name: 'pagination'}))
    expect(pager.getByRole('link', {name: /next/i}).getAttribute('href')).toBe('/charts/blocks?r=30&page=2&size=20')
})

const feeDays = buildDays(4, back => ({
    fees:
        back === 0
            ? '1234567890000000000000000'
            : back === 1
              ? '3000001000000000000'
              : back === 2
                ? '3300001100000000000'
                : '3000001000000000000',
}))

export const AmountPrecision = tableStory('fees', feeDays, {}, async ({canvasElement}) => {
    expect(columnTexts(canvasElement, 'Transaction Fees (NUMN)')).toEqual(['1,234,567.89', '3.000001', '3.3000011', '3.000001'])
    expect(columnTexts(canvasElement, 'Change')).toEqual(['+41152149.28%', '−9.09%', '+10.00%', '—'])
    const csv = chartCsv(chartBySlug('fees')!, [...feeDays].reverse(), [], 18, 'NUMN')
    expect(csv).toBe(
        [
            'Date (UTC),Transaction Fees (NUMN),Change',
            `${HEAD_DAY},1234567.89,+41152149.28%`,
            `${shiftDay(HEAD_DAY, -1)},3.000001,-9.09%`,
            `${shiftDay(HEAD_DAY, -2)},3.3000011,+10.00%`,
            `${shiftDay(HEAD_DAY, -3)},3.000001,`,
        ].join('\r\n') + '\r\n'
    )
})

const pacedDay = (id: string, blocks: number, msPerBlock: number): Partial<Day> => ({
    blocks,
    tsFirst: `${id}T00:00:00.000Z`,
    tsLast: new Date(Date.parse(`${id}T00:00:00.000Z`) + Math.max(0, blocks - 1) * msPerBlock).toISOString(),
})

const blockTimeDays = buildDays(4, (back, id) => {
    if (back === 0) return pacedDay(id, 1_001, 10_100)
    if (back === 1) return pacedDay(id, 1_001, 9_996.1)
    if (back === 2) return pacedDay(id, 1, 0)
    return pacedDay(id, 1_001, 10_000)
})

export const BlockTimeSingleBlock = tableStory('block-time', blockTimeDays, {}, async ({canvasElement}) => {
    expect(columnTexts(canvasElement, 'Average Block Time (s)')).toEqual(['10.10', '9.99', '—', '10.00'])
    expect(columnTexts(canvasElement, 'Change')).toEqual(['+1.03%', '—', '—', '—'])
    const csv = chartCsv(chartBySlug('block-time')!, [...blockTimeDays].reverse(), [], 18, 'NUMN')
    expect(csv).toBe(
        [
            'Date (UTC),Average Block Time (s),Change',
            `${HEAD_DAY},10.10,+1.03%`,
            `${shiftDay(HEAD_DAY, -1)},9.99,`,
            `${shiftDay(HEAD_DAY, -2)},,`,
            `${shiftDay(HEAD_DAY, -3)},10.00,`,
        ].join('\r\n') + '\r\n'
    )
})

const gapFlowDays = buildDays(4, back => (back === 2 ? null : {blocks: back === 0 ? 150 : 100}))

export const GapDayFlow = tableStory('blocks', gapFlowDays, {}, async ({canvasElement}) => {
    expect(columnTexts(canvasElement, 'Date (UTC)')).toEqual([HEAD_DAY, shiftDay(HEAD_DAY, -1), shiftDay(HEAD_DAY, -3)])
    expect(columnTexts(canvasElement, 'Change')).toEqual(['+50.00%', '—', '—'])
})

const gapStockDays = buildDays(4, back => (back === 2 ? null : {treasuryPot: numn(back === 0 ? 300 : back === 1 ? 250 : 200)}))

export const GapDayStock = tableStory('treasury', gapStockDays, {}, async ({canvasElement}) => {
    expect(columnTexts(canvasElement, 'Treasury Pot (NUMN)')).toEqual(['300', '250', '200'])
    expect(columnTexts(canvasElement, 'Change')).toEqual(['+20.00%', '+25.00%', '—'])
})

const fiveDays = buildDays(5, () => ({blocks: 100}))

export const OutOfRangePage = tableStory('blocks', fiveDays, {page: '99'}, async ({canvas, canvasElement}) => {
    expect(canvas.getByRole('cell', {name: 'No Data'})).toBeVisible()
    expect(canvas.getByText(/records in total/)).toHaveTextContent('5 records in total')
    expect(canvas.getByRole('link', {name: 'Download CSV File'})).toBeVisible()
    expectPagersFit(canvasElement)
})
