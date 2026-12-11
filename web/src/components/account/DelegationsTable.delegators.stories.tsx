import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect} from 'storybook/test'
import type {DelegationRow} from '@/lib/gql'
import type {Sorting} from './DelegationsTable'
import {table} from './DelegationsTable.stories.helpers'

const meta = {title: 'Pages/Account/Governance | Delegators'} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

// the delegator list always sorts by its headings, capital biggest first by default
const BY_CAPITAL: Sorting = {
    by: 'capital',
    dir: 'desc',
    hrefs: {
        conviction: '/account/x?tab=delegators&sort=conviction&order=desc',
        capital: '/account/x?tab=delegators&sort=capital&order=asc',
        votes: '/account/x?tab=delegators&sort=votes&order=desc',
        since: '/account/x?tab=delegators&sort=since&order=desc',
    },
}

const delegators = (rows: DelegationRow[], filtered = false) => table(rows, filtered, BY_CAPITAL)

export const DelegatorsEmpty: Story = {
    render: () => delegators([]),
    play: async ({canvasElement}) => expect(canvasElement.querySelector('tbody td')!.textContent).toBe('No delegations yet.'),
}
