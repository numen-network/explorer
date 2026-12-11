import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {MULTISIG_CALLS} from '@/lib/gql'
import {vestingPayout} from '../../../../../mock/fixtures/blocks.js'
import {cardsFit, tabPanel} from '../../../../.storybook/fit'
import {pageMeta} from '../../../../.storybook/page'
import MultisigOpPage from './page'
import {defaultBatch, detail, makeOp, OP_SIGNATORIES, opWithCall} from './page.stories.helpers'

export default {title: 'Pages/Multisig/Call', ...pageMeta(MultisigOpPage)}

const batch = defaultBatch()
const decodedOp = makeOp({
    status: 'MultisigExecuted',
    threshold: 3,
    approvals: OP_SIGNATORIES.slice(0, 3),
    result: {__kind: 'Ok'},
    call: batch.call,
})

export const DecodedCall: StoryObj = {
    ...detail(decodedOp, {calls: batch.calls, tab: 'call'}),
    play: async ctx => {
        const panel = tabPanel(ctx.canvasElement, 'Multisig')
        await expect(within(panel).getByText('Utility.batch_all')).toBeVisible()
        expect(within(panel).getAllByText('Balances.transfer_keep_alive')).toHaveLength(batch.calls.length - 1)
        expect(within(panel).queryByText('Dispatched as')).toBeNull()
        await cardsFit(ctx)
    },
}

const hashOnlyOp = makeOp({
    status: 'NewMultisig',
    threshold: 3,
    approvals: OP_SIGNATORIES.slice(0, 1),
    call: null,
})

export const CallNotSubmitted: StoryObj = {
    ...detail(hashOnlyOp, {tab: 'call'}),
    play: async ctx => {
        const panel = tabPanel(ctx.canvasElement, 'Multisig')
        await expect(within(panel).getByText('Call data not submitted on chain')).toBeVisible()
        await cardsFit(ctx)
    },
}

const exactBatch = opWithCall((height: number) => vestingPayout(height, {count: MULTISIG_CALLS - 1}))
const exactCapOp = makeOp({
    status: 'MultisigExecuted',
    threshold: 3,
    approvals: OP_SIGNATORIES.slice(0, 3),
    result: {__kind: 'Ok'},
    call: exactBatch.call,
})

export const ExactCallCap: StoryObj = {
    ...detail(exactCapOp, {calls: exactBatch.calls, tab: 'call'}),
    play: async ctx => {
        const panel = tabPanel(ctx.canvasElement, 'Multisig')
        expect(within(panel).getAllByText('Vesting.vested_transfer')).toHaveLength(MULTISIG_CALLS - 1)
        expect(within(panel).queryByRole('link', {name: /more call/})).toBeNull()
        await cardsFit(ctx)
    },
}

const oneHiddenBatch = opWithCall((height: number) => vestingPayout(height, {count: MULTISIG_CALLS}))
const oneHiddenOp = makeOp({
    status: 'MultisigExecuted',
    threshold: 3,
    approvals: OP_SIGNATORIES.slice(0, 3),
    result: {__kind: 'Ok'},
    call: oneHiddenBatch.call,
})

export const OneCallHidden: StoryObj = {
    ...detail(oneHiddenOp, {calls: oneHiddenBatch.calls, tab: 'call'}),
    play: async ctx => {
        const panel = tabPanel(ctx.canvasElement, 'Multisig')
        const link = within(panel).getByRole('link', {name: /^1 more call on the extrinsic page/})
        expect(link).toHaveAttribute('href', expect.stringMatching(/\?tab=calls$/))
        await cardsFit(ctx)
    },
}

const bigBatch = opWithCall((height: number) => vestingPayout(height, {count: 60}))
const cappedOp = makeOp({
    status: 'MultisigExecuted',
    threshold: 3,
    approvals: OP_SIGNATORIES.slice(0, 3),
    result: {__kind: 'Ok'},
    call: bigBatch.call,
})

export const ManyCallsCapped: StoryObj = {
    ...detail(cappedOp, {calls: bigBatch.calls, tab: 'call'}),
    play: async ctx => {
        const panel = tabPanel(ctx.canvasElement, 'Multisig')
        const hidden = bigBatch.calls.length - MULTISIG_CALLS
        const link = within(panel).getByRole('link', {name: new RegExp(`${hidden} more calls on the extrinsic page`)})
        expect(link).toHaveAttribute('href', expect.stringMatching(/\?tab=calls$/))
        await cardsFit(ctx)
    },
}

const cappedNoExtrinsicOp = makeOp({
    status: 'MultisigExecuted',
    threshold: 3,
    approvals: OP_SIGNATORIES.slice(0, 3),
    result: {__kind: 'Ok'},
    call: {...bigBatch.call, extrinsic: null},
})

export const CappedWithoutExtrinsic: StoryObj = {
    ...detail(cappedNoExtrinsicOp, {calls: bigBatch.calls, tab: 'call'}),
    play: async ctx => {
        const panel = tabPanel(ctx.canvasElement, 'Multisig')
        expect(within(panel).getAllByText('Vesting.vested_transfer')).toHaveLength(MULTISIG_CALLS - 1)
        expect(within(panel).queryByRole('link', {name: /more call/})).toBeNull()
        await cardsFit(ctx)
    },
}
