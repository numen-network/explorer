import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {MULTISIG_ENDS, multisigOp, multisigOps} from '../../../../mock/fixtures/accounts.js'
import {batchAll} from '../../../../mock/fixtures/blocks.js'
import {columnTexts} from '../../../.storybook/fit'
import {headers, column, withCall, table, expand} from './MultisigTable.stories.helpers'

const meta = {title: 'Pages/Account/Multisig | As a multisig signatory'} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

// the expanded panel's approvals as signatory and action
const approvals = (root: HTMLElement) =>
    [...root.querySelectorAll('tbody table tbody tr')].map(tr => [tr.children[0].textContent, tr.children[1].textContent])

export const OperationsEmpty: Story = {render: () => table([], 'signatory')}

// an operation of another multisig, so the list adds a Multisig address and a Signed column
export const OperationsOne: Story = {
    render: () => table([multisigOp(0)], 'signatory'),
    play: ({canvasElement}) => expect(headers(canvasElement)).toEqual(['When', 'Multisig address', 'Call', 'Approving', 'Signed', 'Signatories', 'Opened by', 'Status', '']),
}

// signed, not yet signed while open, and never signed once closed, over every status an operation stands in
export const EveryStatus: Story = {
    render: () => table(multisigOps(), 'signatory'),
    play: ({canvasElement}) => {
        expect(columnTexts(canvasElement, 'Signed')).toEqual(['Signed', 'Signed', 'Not signed', 'Not signed', 'Not signed', 'Not yet'])
        expect(columnTexts(canvasElement, 'Status')).toEqual(['Pending', 'Pending', 'Executed', 'Exec failed', 'Cancelled', 'Pending'])
    },
}

const executed = withCall(multisigOp(2, MULTISIG_ENDS[2]), batchAll)

// the call's name over its hash, then who signed and the tree it ran, its origin the multisig so no row names one
export const ExpandedExecuted: Story = {
    render: () => table([executed.op], 'signatory', {[executed.op.call!.id]: executed.tree}),
    play: async ({canvasElement}) => {
        expect(column(canvasElement, 2)[0]).toMatch(/^Utility\.batch_all0x/)
        expect(within(canvasElement).getByRole('link', {name: /Utility\.batch_all/})).toHaveAttribute('href', `/multisig/${executed.op.id}`)
        await expand(canvasElement, 0)
        expect(within(canvasElement).getByRole('link', {name: /See more details/})).toHaveAttribute('href', `/multisig/${executed.op.id}`)
        expect(approvals(canvasElement)).toEqual([
            ['Polaris Guild', 'Opened'],
            ['Orbit Labs', 'Executed'],
            ['self', 'Not signed'],
        ])
        expect(within(canvasElement).getAllByText('Balances.transfer_keep_alive')).toHaveLength(executed.tree.calls.length - 1)
        expect(within(canvasElement).queryByText('Dispatched as')).toBeNull()
    },
}

// opened by hash alone, so only the signatories show and the call reads None
export const ExpandedPending: Story = {
    render: () => table([multisigOp(1, MULTISIG_ENDS[1])], 'signatory'),
    play: async ({canvasElement}) => {
        expect(column(canvasElement, 2)).toEqual([expect.stringMatching(/^0x/)])
        await expand(canvasElement, 0)
        expect(approvals(canvasElement)).toEqual([
            ['self', 'Opened'],
            ['Polaris Guild', 'Approved'],
            ['Orbit Labs', 'Not yet'],
        ])
        expect(within(canvasElement).getByText('None')).toBeVisible()
    },
}

const cancelled = withCall(multisigOp(4, MULTISIG_ENDS[4]), batchAll)

export const ExpandedCancelled: Story = {
    render: () => table([cancelled.op], 'signatory', {[cancelled.op.call!.id]: cancelled.tree}),
    play: async ({canvasElement}) => {
        await expand(canvasElement, 0)
        expect(approvals(canvasElement)).toEqual([
            ['Polaris Guild', 'Opened'],
            ['Polaris Guild', 'Cancelled'],
            ['Orbit Labs', 'Not signed'],
            ['self', 'Not signed'],
        ])
    },
}
