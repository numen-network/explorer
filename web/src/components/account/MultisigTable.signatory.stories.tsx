import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {shortAddr} from '@/components/AddressText'
import {withCallViews} from '@/lib/args'
import type {CallRow, MultisigOpRow} from '@/lib/gql'
import {ss58Encode} from '@/lib/ss58'
import {CHAIN, MULTISIG_ENDS, multisigCall, multisigOp, multisigOps, SUBJECT} from '../../../../mock/fixtures/accounts.js'
import {batchAll} from '../../../../mock/fixtures/blocks.js'
import {account, HEAD} from '../../../../mock/fixtures.js'
import {columnTexts} from '../../../.storybook/fit'
import {headers, column, table, expand} from './MultisigTable.stories.helpers'

const meta = {title: 'Pages/Account/Multisig | As a multisig signatory'} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

const withCallAt = (op: MultisigOpRow, spec: unknown, height: number) => {
    const tree = multisigCall(op.multisig, spec, height)
    return {op: {...op, call: tree.call}, tree: {calls: withCallViews(tree.calls as CallRow[]), total: tree.calls.length}}
}

// the approvals sub-table inside one expanded detail row
const detailApprovals = (detail: Element) =>
    [...detail.querySelector('table')!.querySelectorAll<HTMLTableRowElement>(':scope > tbody > tr')].map(tr => ({
        signatory: tr.cells[0].textContent,
        action: tr.cells[1].textContent,
        variant: tr.cells[1].querySelector('[data-slot=badge]')!.getAttribute('data-variant'),
        extrinsic: tr.cells[2].textContent,
        time: tr.cells[3].textContent,
    }))

export const OperationsEmpty: Story = {
    render: () => table([], 'signatory'),
    play: ({canvas}) => expect(canvas.getByText('None')).toBeVisible(),
}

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

const UNKNOWN_SIGNATORY = account(99)
const executed = withCallAt(multisigOp(2, MULTISIG_ENDS[2]), batchAll, HEAD - 120)
const pending = multisigOp(1, {...MULTISIG_ENDS[1], signatories: [account(1), account(2), UNKNOWN_SIGNATORY, SUBJECT]})
const failed = withCallAt(multisigOp(3, MULTISIG_ENDS[3]), batchAll, HEAD - 121)
const cancelled = withCallAt(multisigOp(4, MULTISIG_ENDS[4]), batchAll, HEAD - 122)

// every expanded status: executed, pending with no call and an unlisted signatory, exec failed, and cancelled
export const ExpandedEveryStatus: Story = {
    render: () =>
        table([executed.op, pending, failed.op, cancelled.op], 'signatory', {
            [executed.op.call!.id]: executed.tree,
            [failed.op.call!.id]: failed.tree,
            [cancelled.op.call!.id]: cancelled.tree,
        }),
    play: async ({canvasElement, userEvent}) => {
        const calls = column(canvasElement, 2)
        expect(calls[0]).toMatch(/^Utility\.batch_all0x/)
        expect(calls[1]).toMatch(/^0x/)
        expect(within(canvasElement).getAllByRole('link', {name: /Utility\.batch_all/})[0]).toHaveAttribute('href', `/multisig/${executed.op.id}`)

        const topExpandButtons = [...canvasElement.querySelectorAll<HTMLButtonElement>('table > tbody > tr button[aria-label="expand"]')]
        for (const button of topExpandButtons) await userEvent.click(button)

        const rows = [...canvasElement.querySelector('table > tbody')!.children]
        const [execPanel, pendingPanel, failPanel, cancelPanel] = [rows[1], rows[3], rows[5], rows[7]] as HTMLElement[]

        expect(within(execPanel).getByRole('link', {name: /See more details/})).toHaveAttribute('href', `/multisig/${executed.op.id}`)
        expect(detailApprovals(execPanel)).toEqual([
            {signatory: 'Polaris Guild', action: 'Opened', variant: 'outline', extrinsic: expect.stringMatching(/^\d+-\d+$/), time: expect.stringContaining('|')},
            {signatory: 'Orbit Labs', action: 'Executed', variant: 'pos', extrinsic: expect.stringMatching(/^\d+-\d+$/), time: expect.stringContaining('|')},
            {signatory: 'self', action: 'Not signed', variant: 'idle', extrinsic: '—', time: '—'},
        ])
        expect(within(execPanel).getAllByText('Balances.transfer_keep_alive')).toHaveLength(executed.tree.calls.length - 1)
        expect(within(execPanel).queryByText('Dispatched as')).toBeNull()

        const unknownAddr = ss58Encode(UNKNOWN_SIGNATORY, CHAIN.ss58)
        expect(detailApprovals(pendingPanel)).toEqual([
            {signatory: 'self', action: 'Opened', variant: 'outline', extrinsic: expect.stringMatching(/^\d+-\d+$/), time: expect.stringContaining('|')},
            {signatory: 'Polaris Guild', action: 'Approved', variant: 'outline', extrinsic: expect.stringMatching(/^\d+-\d+$/), time: expect.stringContaining('|')},
            {signatory: 'Orbit Labs', action: 'Not yet', variant: 'warn', extrinsic: '—', time: '—'},
            {signatory: shortAddr(unknownAddr), action: 'Not yet', variant: 'warn', extrinsic: '—', time: '—'},
        ])
        expect(within(pendingPanel).getByRole('link', {name: shortAddr(unknownAddr)})).toHaveAttribute('href', `/account/${unknownAddr}`)
        expect(within(pendingPanel).getByText('None')).toBeVisible()

        expect(detailApprovals(failPanel)).toEqual([
            {signatory: 'Polaris Guild', action: 'Opened', variant: 'outline', extrinsic: expect.stringMatching(/^\d+-\d+$/), time: expect.stringContaining('|')},
            {signatory: 'Orbit Labs', action: 'Exec failed', variant: 'neg', extrinsic: expect.stringMatching(/^\d+-\d+$/), time: expect.stringContaining('|')},
            {signatory: 'self', action: 'Not signed', variant: 'idle', extrinsic: '—', time: '—'},
        ])

        expect(detailApprovals(cancelPanel)).toEqual([
            {signatory: 'Polaris Guild', action: 'Opened', variant: 'outline', extrinsic: expect.stringMatching(/^\d+-\d+$/), time: expect.stringContaining('|')},
            {signatory: 'Polaris Guild', action: 'Cancelled', variant: 'idle', extrinsic: expect.stringMatching(/^\d+-\d+$/), time: expect.stringContaining('|')},
            {signatory: 'Orbit Labs', action: 'Not signed', variant: 'idle', extrinsic: '—', time: '—'},
            {signatory: 'self', action: 'Not signed', variant: 'idle', extrinsic: '—', time: '—'},
        ])
    },
}
