import {DAILY} from '../../../../../mock/fixtures/home.js'
import {pageMeta} from '../../../../.storybook/page'
import ChartPage from './page'
import {chart, FIRST, NONE} from './page.stories.helpers'

export default {title: 'Pages/Charts/Validator Bonds', ...pageMeta(ChartPage)}

export const Empty = chart('validator-bonds', NONE)
export const OneDay = chart('validator-bonds', FIRST)
export const ManyDays = chart('validator-bonds', DAILY)
export const Monthly = chart('validator-bonds', DAILY, {g: 'month'})
