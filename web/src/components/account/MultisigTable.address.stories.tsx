import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {withCallViews} from '@/lib/args'
import {type CallRow, MULTISIG_CALLS, type MultisigOpRow} from '@/lib/gql'
import {ME, MULTISIG_ENDS, multisigCall, multisigOp, SIGNATORIES} from '../../../../mock/fixtures/accounts.js'
import {vestingPayout} from '../../../../mock/fixtures/blocks.js'
import {HEAD} from '../../../../mock/fixtures.js'
import {columnTexts} from '../../../.storybook/fit'
import {headers, table, expand} from './MultisigTable.stories.helpers'

const meta = {title: 'Pages/Account/Multisig | As a multisig address'} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

// the account as the multisig over five signatories, the first of them approving
const addressOp = (i: number, id?: string) => {
    const end = MULTISIG_ENDS[i]
    return multisigOp(i, {
        ...(id ? {id} : {}),
        threshold: 3,
        ...end,
        approvals: SIGNATORIES.slice(0, end.approvals?.length ?? 2),
        multisig: ME,
        signatories: SIGNATORIES,
    })
}

const cappedCall = (op: MultisigOpRow, count: number, height: number) => {
    const tree = multisigCall(op.multisig, (h: number) => vestingPayout(h, {count}), height)
    return {op: {...op, call: tree.call}, tree: {calls: withCallViews(tree.calls.slice(0, MULTISIG_CALLS) as CallRow[]), total: tree.calls.length}}
}

export const OperationsEmpty: Story = {
    render: () => table([], 'address'),
    play: ({canvas, canvasElement}) => {
        expect(headers(canvasElement)).toEqual(['When', 'Call', 'Approving', 'Signatories', 'Opened by', 'Status', ''])
        expect(canvas.getByText('None')).toBeVisible()
    },
}

// the account is the multisig itself, so the list has no Multisig address or Signed column, and Signatories counts its members
export const OperationsOne: Story = {
    render: () => table([addressOp(2)], 'address'),
    play: ({canvasElement}) => {
        expect(headers(canvasElement)).toEqual(['When', 'Call', 'Approving', 'Signatories', 'Opened by', 'Status', ''])
        expect(columnTexts(canvasElement, 'Signatories')).toEqual(['5'])
    },
}

export const EveryStatus: Story = {
    render: () => table(MULTISIG_ENDS.map((_, i) => addressOp(i)), 'address'),
    play: ({canvasElement}) => expect(columnTexts(canvasElement, 'Status')).toEqual(['Pending', 'Pending', 'Executed', 'Exec failed', 'Cancelled', 'Pending']),
}

// exact cap (50 calls -> no link), one over cap (51 -> singular), and many over cap (61 -> plural)
const atCap = cappedCall(addressOp(2, 'multisig-at-cap'), MULTISIG_CALLS - 1, HEAD - 120)
const oneOver = cappedCall(addressOp(2, 'multisig-one-over'), MULTISIG_CALLS, HEAD - 121)
const manyOver = cappedCall(addressOp(3, 'multisig-many-over'), MULTISIG_CALLS + 10, HEAD - 122)

export const ExpandedManyCalls: Story = {
    render: () =>
        table([atCap.op, oneOver.op, manyOver.op], 'address', {
            [atCap.op.call!.id]: atCap.tree,
            [oneOver.op.call!.id]: oneOver.tree,
            [manyOver.op.call!.id]: manyOver.tree,
        }),
    play: async ({canvasElement}) => {
        await expand(canvasElement, 0)
        expect(within(canvasElement).queryByRole('link', {name: /more call/})).toBeNull()
        await expand(canvasElement, 0)

        await expand(canvasElement, 1)
        expect(within(canvasElement).getByRole('link', {name: /1 more call on the extrinsic page/})).toHaveAttribute('href', expect.stringMatching(/\?tab=calls$/))
        await expand(canvasElement, 1)

        await expand(canvasElement, 2)
        expect(within(canvasElement).getByRole('link', {name: /11 more calls on the extrinsic page/})).toHaveAttribute('href', expect.stringMatching(/\?tab=calls$/))
    },
}
