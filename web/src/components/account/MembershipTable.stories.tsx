import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect} from 'storybook/test'
import {Card} from '@/components/ui/card'
import type {MembershipRow} from '@/lib/gql'
import {CHAIN, membership, memberships} from '../../../../mock/fixtures/accounts.js'
import {columnTexts} from '../../../.storybook/fit'
import {MembershipTable} from './MembershipTable'

const meta = {title: 'Pages/Account/Multisig | As a multisig signatory'} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

const table = (rows: MembershipRow[]) => (
    <Card size="flush">
        <MembershipTable rows={rows} chain={CHAIN} />
    </Card>
)

export const MembershipsEmpty: Story = {
    render: () => table([]),
    play: ({canvas}) => expect(canvas.getByText('None')).toBeVisible(),
}

export const MembershipsOne: Story = {
    render: () => table([membership(0)]),
    play: ({canvasElement}) => {
        const cells = [...canvasElement.querySelectorAll('tbody td')].map(td => td.textContent)
        expect(cells.slice(1)).toEqual(['2 of 3', '1', '7', expect.stringMatching(/^#/)])
    },
}

// thresholds of two and three, nothing pending on every third
export const MembershipsMany: Story = {
    render: () => table(memberships(6)),
    play: ({canvasElement}) => {
        expect(columnTexts(canvasElement, 'Signatories')).toEqual(['2 of 3', '3 of 3', '2 of 3', '3 of 3', '2 of 3', '3 of 3'])
        expect(columnTexts(canvasElement, 'Pending')).toEqual(['0', '1', '2', '0', '1', '2'])
    },
}
