import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, screen, within} from 'storybook/test'
import {fmtInt} from '@/lib/format'
import {ss58Encode} from '@/lib/ss58'
import {MAX_U128} from '../../../../../mock/fixtures/accounts.js'
import {acct, at, chainInfo, HEAD, identity, PEOPLE, squidId} from '../../../../../mock/fixtures.js'
import {cardsFit, expectDotsBetweenFacts, expectNoHangingDots, expectTimesFit} from '../../../../.storybook/fit'
import MultisigOpPage from './page'
import {pageMeta} from '../../../../.storybook/page'
import {BAD_ORIGIN_RESULT, defaultBatch, detail, extraSignatories, FAILED_RESULT, makeOp, OP_SIGNATORIES, SPEC_VERSION} from './page.stories.helpers'

export default {title: 'Pages/Multisig/Overview', ...pageMeta(MultisigOpPage)}

const detailValue = (card: HTMLElement, label: string) =>
    [...card.children].find(row => row.firstElementChild?.textContent === label)?.lastElementChild as HTMLElement

const signatoryRows = (card: HTMLElement) => [...card.querySelectorAll<HTMLElement>('.divide-y > div')]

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
        const [, approvalsCard] = canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')
        await expect(canvas.getByText('Pending')).toBeVisible()
        await expect(canvas.getByText('2/3')).toBeVisible()
        await expect(canvas.getByText('2 of 3 required')).toBeVisible()
        await expect(canvas.getByText('1 more needed')).toBeVisible()
        await expect(canvas.getByText('20.088 NUMN')).toBeVisible()
        const segs = [...canvasElement.querySelectorAll('[data-slot=approval-segment]')]
        expect(segs).toHaveLength(3)
        expect(segs.filter(s => s.getAttribute('data-filled') === 'true')).toHaveLength(2)
        expect(signatoryRows(approvalsCard).map(r => r.lastElementChild!.textContent)).toEqual(['Approved', 'Approved', 'Not yet', 'Not yet', 'Not yet'])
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
        const [overviewCard] = ctx.canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')
        await expect(ctx.canvas.getByText('Pending')).toBeVisible()
        await expect(ctx.canvas.getByText('Threshold reached')).toBeVisible()
        expect(detailValue(overviewCard, 'Call').textContent).toBe('—')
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

const failedWithoutCallOp = makeOp({
    status: 'MultisigExecuted',
    threshold: 3,
    approvals: OP_SIGNATORIES.slice(0, 3),
    result: BAD_ORIGIN_RESULT,
    call: null,
})

export const ExecFailedWithoutCall: StoryObj = {
    ...detail(failedWithoutCallOp, {blockSpec: SPEC_VERSION}),
    play: async ctx => {
        const [overviewCard] = ctx.canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')
        expect(detailValue(overviewCard, 'Call').textContent).toBe('—')
        const resultCell = detailValue(overviewCard, 'Result')
        await expect(within(resultCell).getByText('BadOrigin')).toBeVisible()
        const badge = within(resultCell).getByText('Exec failed')
        await ctx.userEvent.hover(badge)
        const tip = await screen.findByRole('tooltip')
        await expect(tip).toHaveTextContent(/^BadOrigin$/)
        await ctx.userEvent.unhover(badge)
        await cardsFit(ctx)
    },
}

const failedUnknownErrorOp = makeOp({
    status: 'MultisigExecuted',
    threshold: 3,
    approvals: OP_SIGNATORIES.slice(0, 3),
    result: FAILED_RESULT,
    call: null,
})

export const ExecFailedUnknownError: StoryObj = {
    ...detail(failedUnknownErrorOp, {blockSpec: null}),
    play: async ctx => {
        const [overviewCard] = ctx.canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')
        expect(detailValue(overviewCard, 'Call').textContent).toBe('—')
        const resultCell = detailValue(overviewCard, 'Result')
        expect(resultCell.textContent).toBe('Exec failed')
        expect(within(resultCell).getByText('Exec failed').closest('[data-slot=tooltip-trigger]')).toBeNull()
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
        const [overviewCard] = ctx.canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')
        await expect(ctx.canvas.getAllByText('Cancelled').length).toBeGreaterThanOrEqual(2)
        await expect(ctx.canvas.getAllByText('Not signed')).toHaveLength(4)
        expect(ctx.canvas.queryByText('Not yet')).toBeNull()
        expect(detailValue(overviewCard, 'Call').textContent).toBe('—')
        await cardsFit(ctx)
    },
}

const blockTimepointOp = makeOp({
    status: 'NewMultisig',
    threshold: 3,
    approvals: OP_SIGNATORIES.slice(0, 1),
    call: null,
    timeline: [
        {
            event: squidId(HEAD - 1200, 3),
            name: 'Multisig.NewMultisig',
            account: OP_SIGNATORIES[0],
            block: HEAD - 1200,
            timestamp: at(HEAD - 1200),
            extrinsic: null,
        },
    ],
})

export const BlockTimepoint: StoryObj = {
    ...detail(blockTimepointOp),
    play: async ctx => {
        const [overviewCard] = ctx.canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')
        const link = within(detailValue(overviewCard, 'Timepoint')).getByRole('link')
        expect(link).toHaveAttribute('href', `/block/${blockTimepointOp.createdBlock}`)
        expect(link).toHaveTextContent(`#${fmtInt(blockTimepointOp.createdBlock)}`)
        await cardsFit(ctx)
    },
}

const twelveSigners = extraSignatories(12)
const twelveSignatoriesOp = makeOp({
    status: 'MultisigApproval',
    threshold: 12,
    signatories: twelveSigners,
    approvals: twelveSigners.slice(0, 7),
    call: batch.call,
})

export const TwelveSignatories: StoryObj = {
    ...detail(twelveSignatoriesOp, {calls: batch.calls}),
    play: async ctx => {
        const [, approvalsCard] = ctx.canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')
        expect(signatoryRows(approvalsCard)).toHaveLength(12)
        expect(within(approvalsCard).queryByRole('button', {name: /Show/})).toBeNull()
        const segments = approvalsCard.querySelector('[data-slot=approval-segments]')!
        expect(segments).toHaveClass('gap-1')
        expect(approvalsCard.querySelectorAll('[data-slot=approval-segment]')).toHaveLength(12)
        await cardsFit(ctx)
    },
}

const thirteenSigners = extraSignatories(13)
const manySignatoriesOp = makeOp({
    status: 'MultisigApproval',
    threshold: 5,
    signatories: thirteenSigners,
    approvals: thirteenSigners.slice(0, 3),
    call: batch.call,
})

export const ManySignatories: StoryObj = {
    ...detail(manySignatoriesOp, {calls: batch.calls}),
    play: async ctx => {
        const [, approvalsCard] = ctx.canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')
        expect(signatoryRows(approvalsCard)).toHaveLength(12)
        const expand = within(approvalsCard).getByRole('button', {name: 'Show all 13 signatories'})
        await expect(expand).toBeVisible()
        await ctx.userEvent.click(expand)
        expect(signatoryRows(approvalsCard)).toHaveLength(13)
        const collapse = within(approvalsCard).getByRole('button', {name: 'Show fewer signatories'})
        await expect(collapse).toBeVisible()
        await ctx.userEvent.click(collapse)
        expect(signatoryRows(approvalsCard)).toHaveLength(12)
        await expect(within(approvalsCard).getByRole('button', {name: 'Show all 13 signatories'})).toBeVisible()
        await cardsFit(ctx)
    },
}

const maxSegmentSigners = extraSignatories(24)
const maxSegmentsThresholdOp = makeOp({
    status: 'MultisigApproval',
    threshold: 24,
    signatories: maxSegmentSigners,
    approvals: maxSegmentSigners.slice(0, 18),
    call: null,
})

export const MaxSegmentsThreshold: StoryObj = {
    ...detail(maxSegmentsThresholdOp),
    play: async ctx => {
        const [, approvalsCard] = ctx.canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')
        await expect(within(approvalsCard).getByText('18/24')).toBeVisible()
        const segments = approvalsCard.querySelector('[data-slot=approval-segments]')!
        expect(segments).toHaveClass('gap-0.5')
        const cells = [...approvalsCard.querySelectorAll('[data-slot=approval-segment]')]
        expect(cells).toHaveLength(24)
        expect(cells.filter(s => s.getAttribute('data-filled') === 'true')).toHaveLength(18)
        expect(approvalsCard.querySelector('[data-slot=approval-bar]')).toBeNull()
        await cardsFit(ctx)
    },
}

const continuousSigners = extraSignatories(25)
const largeThresholdOp = makeOp({
    status: 'MultisigApproval',
    threshold: 25,
    signatories: continuousSigners,
    approvals: continuousSigners.slice(0, 18),
    call: null,
})

export const LargeThreshold: StoryObj = {
    ...detail(largeThresholdOp),
    play: async ctx => {
        await expect(ctx.canvas.getByText('18/25')).toBeVisible()
        expect(ctx.canvasElement.querySelector('[data-slot=approval-bar]')).not.toBeNull()
        expect(ctx.canvasElement.querySelectorAll('[data-slot=approval-segment]')).toHaveLength(0)
        await cardsFit(ctx)
    },
}

// 32-char display names on multisig, depositor, and signatories plus u128 max deposit stay inside both cards at 320px
const WIDE_NAME = 'W'.repeat(32)
const wideMultisig = acct(90, identity(WIDE_NAME, {judgements: ['KnownGood']}))
const wideSigners = [acct(91, identity(WIDE_NAME, {judgements: ['KnownGood']})), acct(92, identity(WIDE_NAME, {judgements: ['Reasonable']})), acct(93, identity(WIDE_NAME))]
const longAndExtremeOp = makeOp({
    status: 'MultisigApproval',
    threshold: 2,
    multisig: wideMultisig,
    depositor: wideSigners[0],
    signatories: wideSigners.map(s => s.id),
    approvals: [wideSigners[0].id],
    deposit: MAX_U128,
    call: batch.call,
})

export const LongNamesAndExtremeDeposit: StoryObj = {
    ...detail(longAndExtremeOp, {calls: batch.calls, refs: [...PEOPLE, wideMultisig, ...wideSigners]}),
    play: async ctx => {
        const [overviewCard] = ctx.canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')
        expect(detailValue(overviewCard, 'Deposit').textContent).toContain('340,282,366,920,938,463,463.374607431768211455 NUMN')
        await expect(ctx.canvas.getByText('1/2')).toBeVisible()
        await cardsFit(ctx)
    },
}

// an executed operation with null dispatch result still resolves as Executed rather than failed
const executedNullResultOp = makeOp({
    status: 'MultisigExecuted',
    threshold: 3,
    approvals: OP_SIGNATORIES.slice(0, 3),
    result: null,
    call: batch.call,
})

export const ExecutedNullResult: StoryObj = {
    ...detail(executedNullResultOp, {calls: batch.calls}),
    play: async ctx => {
        const [overviewCard] = ctx.canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')
        expect(detailValue(overviewCard, 'Result').textContent).toBe('Executed')
        expect(ctx.canvas.queryByText('Exec failed')).toBeNull()
        await cardsFit(ctx)
    },
}

// 1-of-1 operation with zero deposit renders 0 NUMN and Threshold reached
const zeroDepositOneOfOneOp = makeOp({
    status: 'NewMultisig',
    threshold: 1,
    signatories: [OP_SIGNATORIES[0]],
    approvals: [OP_SIGNATORIES[0]],
    deposit: '0',
    call: null,
})

export const ZeroDepositOneOfOne: StoryObj = {
    ...detail(zeroDepositOneOfOneOp),
    play: async ctx => {
        const [overviewCard] = ctx.canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')
        expect(detailValue(overviewCard, 'Deposit').textContent).toBe('0 NUMN')
        expect(detailValue(overviewCard, 'Threshold').textContent).toBe('1 of 1')
        await expect(ctx.canvas.getByText('1/1')).toBeVisible()
        await expect(ctx.canvas.getByText('Threshold reached')).toBeVisible()
        await cardsFit(ctx)
    },
}
