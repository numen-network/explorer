import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect} from 'storybook/test'
import {Card} from '@/components/ui/card'
import type {ProposedRow} from '@/lib/gql'
import {CHAIN, EVERY_REFUND, proposal, proposalDeposit} from '../../../../mock/fixtures/accounts.js'
import {columnTexts} from '../../../.storybook/fit'
import {ProposedTable} from './ProposedTable'

const meta = {title: 'Pages/Account/Governance | Proposed'} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

const table = (rows: ProposedRow[]) => (
    <Card size="flush">
        <ProposedTable rows={rows} chain={CHAIN} />
    </Card>
)

export const Empty: Story = {
    render: () => table([]),
    play: async ({canvasElement}) => expect(canvasElement.querySelector('tbody td')!.textContent).toBe('No referenda yet.'),
}

// every deposit/refund outcome across Ongoing, Approved, Rejected, Cancelled, TimedOut and Killed,
// untitled referendum, and snake_case track labels
const ROWS: ProposedRow[] = [
    {...EVERY_REFUND[0], track: {name: 'root'}},
    EVERY_REFUND[1],
    EVERY_REFUND[2],
    proposal(6, 'Cancelled', [proposalDeposit('Submission')]),
    proposal(5, 'TimedOut', [proposalDeposit('Submission'), proposalDeposit('Decision')]),
    EVERY_REFUND[3],
    EVERY_REFUND[4],
]

export const EveryRefund: Story = {
    render: () => table(ROWS),
    play: async ({canvasElement}) => {
        expect(columnTexts(canvasElement, 'Referendum')).toEqual([
            '#9 · Referendum 9 title',
            '#8 · Referendum 8 title',
            '#7',
            '#6 · Referendum 6 title',
            '#5 · Referendum 5 title',
            '#4 · Referendum 4 title',
            '#1 · Referendum 1 title',
        ])
        expect(columnTexts(canvasElement, 'Track')).toEqual(['Root', 'Small Spender', 'Small Spender', 'Small Spender', 'Small Spender', 'Treasurer', 'Big Spender'])
        expect(columnTexts(canvasElement, 'Status')).toEqual(['Confirming', 'Approved', 'Rejected', 'Cancelled', 'Timed out', 'Killed', 'Approved'])
        expect(columnTexts(canvasElement, 'Deposit')).toEqual(['SubmissionDecision', 'SubmissionDecision', 'Submission', 'Submission', 'SubmissionDecision', 'SubmissionDecision', 'Decision'])
        expect(columnTexts(canvasElement, 'Amount')).toEqual(['5 NUMN1,000 NUMN', '5 NUMN1,000 NUMN', '5 NUMN', '5 NUMN', '5 NUMN1,000 NUMN', '5 NUMN1,000 NUMN', '1,000 NUMN'])
        expect(columnTexts(canvasElement, 'Refund')).toEqual([
            '——',
            'RefundableRefundable',
            'Never refunded',
            'Refundable',
            'Never refundedRefundable',
            '#991,000 · Slashed#991,000 · Slashed',
            '#980,000 · Refunded',
        ])
    },
}
