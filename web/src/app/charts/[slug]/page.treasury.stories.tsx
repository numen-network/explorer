import {expect} from 'storybook/test'
import {numn} from '../../../../../mock/fixtures.js'
import {DAILY} from '../../../../../mock/fixtures/home.js'
import {lastTooltipLines} from '../../../../.storybook/fit'
import {pageMeta} from '../../../../.storybook/page'
import ChartPage from './page'
import {chart, NONE, FIRST, checked, kpiRows} from './page.stories.helpers'

export default {title: 'Pages/Charts/Treasury Pot', ...pageMeta(ChartPage)}

export const Empty = chart('treasury', NONE)
export const OneDay = chart('treasury', FIRST)
export const ManyDays = chart('treasury', DAILY)

// yesterday's pot cut short and the day before's whole
const potUp = [
    ...DAILY.slice(0, -3),
    {...DAILY.at(-3)!, treasuryPot: numn(21_000_000)},
    {...DAILY.at(-2)!, treasuryPot: numn(52_513_000)},
    {...DAILY.at(-1)!, treasuryPot: numn(52_513_000)},
]

export const ShortForm = checked(chart('treasury', potUp), async ({canvasElement}) => {
    expect(kpiRows(canvasElement)[0]).toEqual(['Yesterday', '≈52.51M NUMN', '+150.06%'])
    expect(lastTooltipLines(canvasElement)[0]).toContain('Treasury ≈52.51M NUMN')
})
