import data from '../../../../mock/data.js'
import {bounty, BOUNTY_STATUSES, counted, listed} from '../../../../mock/fixtures/governance.js'
import {lastPage, pageMeta, pageStory} from '../../../.storybook/page'
import TreasuryPage from './page'

export default {title: 'Pages/Treasury/Bounties', ...pageMeta(TreasuryPage)}

const list = (rows: object[], page = '1') =>
    pageStory({...data, bounties: listed(rows), bountiesConnection: counted(rows)}, {searchParams: {tab: 'bounties', page}})

const many = Array.from({length: 120}, (_, i) => bounty(119 - i, BOUNTY_STATUSES[i % BOUNTY_STATUSES.length]))

export const Empty = list([])

export const One = list([bounty(0, 'Active')])

export const EveryStatus = list(BOUNTY_STATUSES.map((status, i) => bounty(BOUNTY_STATUSES.length - 1 - i, status)))

export const MoreThanOnePage = list(many)

export const SecondPage = list(many, '2')

export const LastPage = list(many, lastPage(many.length))
