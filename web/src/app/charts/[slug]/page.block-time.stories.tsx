import type {StoryObj} from '@storybook/nextjs-vite'
import {expect} from 'storybook/test'
import {DAILY} from '../../../../../mock/fixtures/home.js'
import {pageMeta} from '../../../../.storybook/page'
import ChartPage from './page'
import {Day, chart, NONE, FIRST, checked, kpiRows} from './page.stories.helpers'

export default {title: 'Pages/Charts/Average Block Time', ...pageMeta(ChartPage)}

export const Empty = chart('block-time', NONE)
export const OneDay = chart('block-time', FIRST)
export const ManyDays = chart('block-time', DAILY)

// a day of a thousand and one blocks, each the given milliseconds after the last
const paced = (d: Day, ms: number) => ({...d, blocks: 1_001, tsLast: new Date(Date.parse(d.tsFirst) + ms * 1_000).toISOString()})

// yesterday's blocks came 9.9961s apart and the day before's exactly 10s
export const TruncationEdge: StoryObj = {
    ...chart('block-time', [...DAILY.slice(0, -3), paced(DAILY.at(-3)!, 10_000), paced(DAILY.at(-2)!, 9_996.1), DAILY.at(-1)!]),
    play: async ({canvasElement}) => {
        expect(kpiRows(canvasElement)[0]).toEqual(['Yesterday', '9.99s', '−0.03%'])
    },
}

// yesterday's blocks came 10.1s apart and the day before's exactly 10s
export const ChangeEdge = checked(chart('block-time', [...DAILY.slice(0, -3), paced(DAILY.at(-3)!, 10_000), paced(DAILY.at(-2)!, 10_100), DAILY.at(-1)!]), async ({canvasElement}) => {
    expect(kpiRows(canvasElement)[0]).toEqual(['Yesterday', '10.10s', '+1.00%'])
})
