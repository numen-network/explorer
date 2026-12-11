import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, waitFor} from 'storybook/test'
import {GENESIS_HASH, HEAD} from '../../../../../mock/fixtures.js'
import {DAILY} from '../../../../../mock/fixtures/home.js'
import {expectLegibleAxes} from '../../../../.storybook/fit'
import {pageMeta, pageStory} from '../../../../.storybook/page'
import ChartPage from './page'
import {chart, dailyMock, FIRST, kpiRows, NONE, type Day} from './page.stories.helpers'

export default {title: 'Pages/Charts/Transaction Fees', ...pageMeta(ChartPage)}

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

export const Empty = chart('fees', NONE)
export const OneDay = chart('fees', FIRST)
export const ManyDays = chart('fees', DAILY)

// the latest completed day's fees are exactly a tenth over the day before's,
// down to a digit past the millionth of a coin
const feesUpATenth: Day[] = [
    makeDay('2026-11-29', {fees: '2500000000000000000'}),
    makeDay('2026-11-30', {fees: '2800000000000000000'}),
    makeDay('2026-12-01', {fees: '3000001000000000000'}),
    makeDay('2026-12-02', {fees: '3300001100000000000'}),
    makeDay(HEAD_DAY, {fees: '9000000000000000000'}),
]

export const ChangeEdge: StoryObj = {
    ...pageStory(
        {
            blocks: ({where}: {where?: {height_eq?: number}}) =>
                where?.height_eq === 0 ? [{height: 0, hash: GENESIS_HASH}] : [{height: HEAD, timestamp: HEAD_AT, specVersion: 10000}],
            ...dailyMock(feesUpATenth),
        },
        {params: {slug: 'fees'}}
    ),
    play: async ({canvasElement}) => {
        await waitFor(() => expectLegibleAxes(canvasElement))
        expect(kpiRows(canvasElement)[0]).toEqual(['Yesterday', '≈3.3 NUMN', '+10.00%'])
    },
}
