import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, screen, within} from 'storybook/test'
import {ss58Encode} from '@/lib/ss58'
import {chainInfo} from '../../../../../mock/fixtures.js'
import {cardsFit, expectDotsBetweenFacts, expectNoHangingDots, expectTimesFit} from '../../../../.storybook/fit'
import MultisigOpPage from './page'
import {pageMeta} from '../../../../.storybook/page'
import {defaultBatch, detail, extraSignatories, FAILED_RESULT, makeOp, OP_SIGNATORIES} from './page.stories.helpers'

export default {title: 'Pages/Multisig/Overview', ...pageMeta(MultisigOpPage)}

const batch = defaultBatch()

const pendingOp = makeOp({
    status: 'MultisigApproval',
    threshold: 3,
    approvals: OP_SIGNATORIES.slice(0, 2),
    call: batch.call,
})

export const Pending: StoryObj = {
    ...detail(pendingOp, {calls: batch.calls}),
    play: async ctx => {
        const {canvas, canvasElement} = ctx
        await expect(canvas.getByText('Pending')).toBeVisible()
        await expect(canvas.getByText('2/3')).toBeVisible()
        await expect(canvas.getByText('2 of 3 required')).toBeVisible()
        await expect(canvas.getByText('1 more needed')).toBeVisible()
        await expect(canvas.getByText('20.088 NUMN')).toBeVisible()
        const segs = [...canvasElement.querySelectorAll('[data-slot=approval-segment]')]
        expect(segs).toHaveLength(3)
        expect(segs.filter(s => s.getAttribute('data-filled') === 'true')).toHaveLength(2)
        const checkAll = canvas.getByRole('link', {name: /Check all signatories/})
        expect(checkAll).toHaveAttribute('href', `/account/${ss58Encode(pendingOp.multisig.id, chainInfo.ss58)}?tab=multisig&mtab=signatories`)
        expectDotsBetweenFacts(canvasElement)
        expectNoHangingDots(canvasElement)
        expectTimesFit(canvasElement)
        await cardsFit(ctx)
    },
}

const readyOp = makeOp({
    status: 'MultisigApproval',
    threshold: 2,
    approvals: OP_SIGNATORIES.slice(0, 2),
    call: null,
})

export const ThresholdReached: StoryObj = {
    ...detail(readyOp),
    play: async ctx => {
        await expect(ctx.canvas.getByText('Pending')).toBeVisible()
        await expect(ctx.canvas.getByText('Threshold reached')).toBeVisible()
        await cardsFit(ctx)
    },
}

const executedOp = makeOp({
    status: 'MultisigExecuted',
    threshold: 3,
    approvals: OP_SIGNATORIES.slice(0, 3),
    result: {__kind: 'Ok'},
    call: batch.call,
})

export const Executed: StoryObj = {
    ...detail(executedOp, {calls: batch.calls}),
    play: async ctx => {
        await expect(ctx.canvas.getAllByText('Executed').length).toBeGreaterThanOrEqual(2)
        expect(ctx.canvas.queryByText('Deposit')).toBeNull()
        const segs = [...ctx.canvasElement.querySelectorAll('[data-slot=approval-segment]')]
        expect(segs).toHaveLength(3)
        expect(segs.every(s => s.getAttribute('data-filled') === 'true')).toBe(true)
        await cardsFit(ctx)
    },
}

const failedOp = makeOp({
    status: 'MultisigExecuted',
    threshold: 3,
    approvals: OP_SIGNATORIES.slice(0, 3),
    result: FAILED_RESULT,
    call: batch.call,
})

export const ExecFailed: StoryObj = {
    ...detail(failedOp, {calls: batch.calls}),
    play: async ctx => {
        const badge = ctx.canvas.getAllByText('Exec failed')[0]
        await expect(badge).toBeVisible()
        await expect(ctx.canvas.getByText('ConvictionVoting.NotVoter')).toBeVisible()
        await ctx.userEvent.hover(badge)
        const tip = await screen.findByRole('tooltip')
        await expect(tip).toHaveTextContent('ConvictionVoting.NotVoter')
        await expect(tip).toHaveTextContent('The given account did not vote on the poll.')
        await ctx.userEvent.unhover(badge)
        await cardsFit(ctx)
    },
}

const cancelledOp = makeOp({
    status: 'MultisigCancelled',
    threshold: 3,
    approvals: OP_SIGNATORIES.slice(0, 1),
    call: null,
})

export const Cancelled: StoryObj = {
    ...detail(cancelledOp),
    play: async ctx => {
        await expect(ctx.canvas.getAllByText('Cancelled').length).toBeGreaterThanOrEqual(2)
        await expect(ctx.canvas.getAllByText('Not signed')).toHaveLength(4)
        expect(ctx.canvas.queryByText('Not yet')).toBeNull()
        await cardsFit(ctx)
    },
}

const manySigners = extraSignatories(16)
const manySignatoriesOp = makeOp({
    status: 'MultisigApproval',
    threshold: 5,
    signatories: manySigners,
    approvals: manySigners.slice(0, 3),
    call: batch.call,
})

export const ManySignatories: StoryObj = {
    ...detail(manySignatoriesOp, {calls: batch.calls}),
    play: async ctx => {
        const [, approvalsCard] = ctx.canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')
        const btn = within(approvalsCard).getByRole('button', {name: 'Show all 16 signatories'})
        await expect(btn).toBeVisible()
        await ctx.userEvent.click(btn)
        await expect(within(approvalsCard).getByRole('button', {name: 'Show fewer signatories'})).toBeVisible()
        await cardsFit(ctx)
    },
}

const hugeSigners = extraSignatories(40)
const largeThresholdOp = makeOp({
    status: 'MultisigApproval',
    threshold: 30,
    signatories: hugeSigners,
    approvals: hugeSigners.slice(0, 18),
    call: null,
})

export const LargeThreshold: StoryObj = {
    ...detail(largeThresholdOp),
    play: async ctx => {
        await expect(ctx.canvas.getByText('18/30')).toBeVisible()
        expect(ctx.canvasElement.querySelector('[data-slot=approval-bar]')).not.toBeNull()
        expect(ctx.canvasElement.querySelectorAll('[data-slot=approval-segment]')).toHaveLength(0)
        await cardsFit(ctx)
    },
}
