import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {at, HEAD, squidId} from '../../../../../mock/fixtures.js'
import {cardsFit, expectFits, expectTimesFit, expectWholeWords, tabPanel} from '../../../../.storybook/fit'
import {pageMeta} from '../../../../.storybook/page'
import MultisigOpPage from './page'
import {defaultBatch, detail, FAILED_RESULT, makeOp, OP_SIGNATORIES} from './page.stories.helpers'

export default {title: 'Pages/Multisig/Timeline', ...pageMeta(MultisigOpPage)}

const batch = defaultBatch()

const executedOp = makeOp({
    status: 'MultisigExecuted',
    threshold: 3,
    approvals: OP_SIGNATORIES.slice(0, 3),
    result: {__kind: 'Ok'},
    call: batch.call,
})

export const ExecutedSteps: StoryObj = {
    ...detail(executedOp, {calls: batch.calls, tab: 'timeline'}),
    play: async ctx => {
        const panel = tabPanel(ctx.canvasElement, 'Multisig')
        const card = panel.querySelector('ol')!.closest<HTMLElement>('[data-slot=card]')!
        const items = [...card.querySelectorAll<HTMLElement>('ol > li')]
        expect(items).toHaveLength(3)
        expect(items.map(li => li.querySelector('.font-medium')!.textContent)).toEqual(['Executed', 'Approved', 'Opened'])
        await expect(within(items[0]).getByText('Success')).toBeVisible()
        expectWholeWords(...items.map(li => li.querySelector('.font-medium')!))
        expectTimesFit(card)
        expectFits(card)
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

export const ExecutedFailed: StoryObj = {
    ...detail(failedOp, {calls: batch.calls, tab: 'timeline'}),
    play: async ctx => {
        const panel = tabPanel(ctx.canvasElement, 'Multisig')
        const first = panel.querySelector('ol > li') as HTMLElement
        await expect(within(first).getByText('Executed')).toBeVisible()
        await expect(within(first).getByText('Failed')).toBeVisible()
        await expect(within(first).getByText('ConvictionVoting.NotVoter')).toBeVisible()
        await cardsFit(ctx)
    },
}

const cancelledOp = makeOp({
    status: 'MultisigCancelled',
    threshold: 3,
    approvals: OP_SIGNATORIES.slice(0, 1),
    call: null,
})

export const CancelledSteps: StoryObj = {
    ...detail(cancelledOp, {tab: 'timeline'}),
    play: async ctx => {
        const panel = tabPanel(ctx.canvasElement, 'Multisig')
        const items = [...panel.querySelectorAll<HTMLElement>('ol > li')]
        expect(items).toHaveLength(2)
        expect(items.map(li => li.querySelector('.font-medium')!.textContent)).toEqual(['Cancelled', 'Opened'])
        await expect(within(items[0]).getByText('Cancelled by')).toBeVisible()
        await cardsFit(ctx)
    },
}

// approve_as_multi reaches threshold without dispatching, then the opener returns with as_multi to execute
const opener = OP_SIGNATORIES[0]
const second = OP_SIGNATORIES[1]
const executedByOpenerOp = makeOp({
    status: 'MultisigExecuted',
    threshold: 2,
    approvals: [opener, second],
    result: {__kind: 'Ok'},
    call: batch.call,
    timeline: [
        {event: squidId(HEAD - 900, 2), name: 'Multisig.NewMultisig', account: opener, block: HEAD - 900, timestamp: at(HEAD - 900), extrinsic: squidId(HEAD - 900, 1)},
        {event: squidId(HEAD - 600, 3), name: 'Multisig.MultisigApproval', account: second, block: HEAD - 600, timestamp: at(HEAD - 600), extrinsic: squidId(HEAD - 600, 2)},
        {event: squidId(HEAD - 300, 4), name: 'Multisig.MultisigExecuted', account: opener, block: HEAD - 300, timestamp: at(HEAD - 300), extrinsic: squidId(HEAD - 300, 1)},
    ],
})

export const ExecutedByOpener: StoryObj = {
    ...detail(executedByOpenerOp, {calls: batch.calls, tab: 'timeline'}),
    play: async ctx => {
        const panel = tabPanel(ctx.canvasElement, 'Multisig')
        const items = [...panel.querySelectorAll<HTMLElement>('ol > li')]
        expect(items).toHaveLength(3)
        await expect(ctx.canvas.getByText('2/2')).toBeVisible()
        await cardsFit(ctx)
    },
}
