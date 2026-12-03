import {expect} from 'storybook/test'
import {DAILY} from '../../../../../mock/fixtures/home.js'
import {pageMeta} from '../../../../.storybook/page'
import ChartPage from './page'
import {chart, NONE, FIRST, checked, kpiRows} from './page.stories.helpers'

export default {title: 'Pages/Charts/Transaction Fees', ...pageMeta(ChartPage)}

export const Empty = chart('fees', NONE)
export const OneDay = chart('fees', FIRST)
export const ManyDays = chart('fees', DAILY)

// the latest completed day's fees are exactly a tenth over the day before's,
// down to a digit past the millionth of a coin
const feesUpATenth = [...DAILY.slice(0, -3), {...DAILY.at(-3)!, fees: '3000001000000000000'}, {...DAILY.at(-2)!, fees: '3300001100000000000'}, DAILY.at(-1)!]

export const ChangeEdge = checked(chart('fees', feesUpATenth), async ({canvasElement}) => {
    expect(kpiRows(canvasElement)[0]).toEqual(['Yesterday', '≈3.3 NUMN', '+10.00%'])
})
