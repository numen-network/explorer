import type {StoryObj} from '@storybook/nextjs-vite'
import {expect} from 'storybook/test'
import {DAILY} from '../../../../../mock/fixtures/home.js'
import {pageMeta} from '../../../../.storybook/page'
import ChartPage from './page'
import {chart, NONE, FIRST, kpiRows} from './page.stories.helpers'

export default {title: 'Pages/Charts/EVM Transactions', ...pageMeta(ChartPage)}

export const Empty = chart('evm-transactions', NONE)
export const OneDay = chart('evm-transactions', FIRST)
export const ManyDays = chart('evm-transactions', DAILY)

// a day with no EVM transaction leaves the next day's KPI nothing to compare against
export const AfterQuietDay: StoryObj = {
    ...chart('evm-transactions', DAILY.map((d, i) => (i === DAILY.length - 3 ? {...d, evmTxs: 0} : i === DAILY.length - 2 ? {...d, evmTxs: 42} : d))),
    play: async ({canvasElement}) => {
        expect(kpiRows(canvasElement)[0]).toEqual(['Yesterday', '42', '—'])
    },
}

export const AllZero = chart('evm-transactions', DAILY.map(d => ({...d, evmTxs: 0})))
