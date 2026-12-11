import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, screen, within} from 'storybook/test'
import {ss58Encode} from '@/lib/ss58'
import {at, chainInfo, HEAD, squidId} from '../../../../../mock/fixtures.js'
import {cardsFit, expectFits, expectTimesFit, expectWholeWords, tabPanel} from '../../../../.storybook/fit'
import {pageMeta} from '../../../../.storybook/page'
import MultisigOpPage from './page'
import {BAD_ORIGIN_RESULT, defaultBatch, detail, FAILED_RESULT, makeOp, makeTimeline, OP_SIGNATORIES, SPEC_VERSION} from './page.stories.helpers'

export default {title: 'Pages/Multisig/Timeline', ...pageMeta(MultisigOpPage)}

const batch = defaultBatch()

const emptyTimelineOp = makeOp({
    status: 'NewMultisig',
    threshold: 3,
    approvals: OP_SIGNATORIES.slice(0, 1),
    call: null,
    timeline: [],
})

export const Empty: StoryObj = {
    ...detail(emptyTimelineOp, {tab: 'timeline'}),
    play: async ctx => {
        const panel = tabPanel(ctx.canvasElement, 'Multisig')
        await expect(within(panel).getByText('None')).toBeVisible()
        expect(panel.querySelectorAll('ol > li')).toHaveLength(0)
        await cardsFit(ctx)
    },
}

const openedOp = makeOp({
    status: 'NewMultisig',
    threshold: 3,
    approvals: OP_SIGNATORIES.slice(0, 1),
    call: null,
})

export const One: StoryObj = {
    ...detail(openedOp, {tab: 'timeline'}),
    play: async ctx => {
        const panel = tabPanel(ctx.canvasElement, 'Multisig')
        const items = [...panel.querySelectorAll<HTMLElement>('ol > li')]
        expect(items).toHaveLength(1)
        expect(items[0].querySelector('.font-medium')!.textContent).toBe('Opened')
        await expect(within(items[0]).getByText('Depositor')).toBeVisible()
        expect(items[0].querySelector('a[href^="/account/"]')).toHaveAttribute('href', `/account/${ss58Encode(OP_SIGNATORIES[0], chainInfo.ss58)}`)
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
        const err = within(first).getByText('ConvictionVoting.NotVoter')
        await expect(err).toBeVisible()
        await ctx.userEvent.hover(err)
        const tip = await screen.findByRole('tooltip')
        await expect(tip).toHaveTextContent('The given account did not vote on the poll.')
        await ctx.userEvent.unhover(err)
        await cardsFit(ctx)
    },
}

const failedWithoutDocTimeline = makeTimeline(OP_SIGNATORIES.slice(0, 3), 'MultisigExecuted', HEAD - 1200, HEAD - 300).map((step, i, list) =>
    i === list.length - 1 ? {...step, extrinsic: null} : step
)
const failedWithoutDocOp = makeOp({
    status: 'MultisigExecuted',
    threshold: 3,
    approvals: OP_SIGNATORIES.slice(0, 3),
    result: BAD_ORIGIN_RESULT,
    call: null,
    timeline: failedWithoutDocTimeline,
})

export const ExecutedFailedWithoutDoc: StoryObj = {
    ...detail(failedWithoutDocOp, {tab: 'timeline', blockSpec: SPEC_VERSION}),
    play: async ctx => {
        const panel = tabPanel(ctx.canvasElement, 'Multisig')
        const first = panel.querySelector('ol > li') as HTMLElement
        const err = within(first).getByText('BadOrigin')
        await expect(err).toBeVisible()
        expect(err.closest('[data-slot=tooltip-trigger]')).toBeNull()
        expect(first.querySelector('a[href^="/extrinsic/"]')).toBeNull()
        expect(first.querySelector('a[href^="/block/"]')).not.toBeNull()
        expect(first.querySelector('a[href^="/event/"]')).not.toBeNull()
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

export const ExecutedFailedUnknownError: StoryObj = {
    ...detail(failedUnknownErrorOp, {tab: 'timeline', blockSpec: null}),
    play: async ctx => {
        const panel = tabPanel(ctx.canvasElement, 'Multisig')
        const first = panel.querySelector('ol > li') as HTMLElement
        await expect(within(first).getByText('Executed')).toBeVisible()
        await expect(within(first).getByText('Failed')).toBeVisible()
        await expect(within(first).getByText('Executed by')).toBeVisible()
        expect(within(first).queryByText('Error')).toBeNull()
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
        expect(items.map(li => li.querySelector('.font-medium')!.textContent)).toEqual(['Executed', 'Approved', 'Opened'])
        await expect(within(items[0]).getByText('Executed by')).toBeVisible()
        await expect(within(items[1]).getByText('Approving')).toBeVisible()
        await expect(within(items[2]).getByText('Depositor')).toBeVisible()
        const openerHref = `/account/${ss58Encode(opener, chainInfo.ss58)}`
        const secondHref = `/account/${ss58Encode(second, chainInfo.ss58)}`
        expect(items.map(li => li.querySelector('a[href^="/account/"]')?.getAttribute('href'))).toEqual([openerHref, secondHref, openerHref])
        await expect(ctx.canvas.getByText('2/2')).toBeVisible()
        await cardsFit(ctx)
    },
}
