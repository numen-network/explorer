import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, screen, within} from 'storybook/test'
import {shortHash} from '@/lib/format'
import {ss58Encode} from '@/lib/ss58'
import {at, PEOPLE, chainInfo, hashOf, squidId} from '../../../../../mock/fixtures.js'
import {multisigBatch, multisigCancelled, multisigExecFailed, multisigExecuted, multisigExecutedByOpener, multisigPending, multisigThreshold1, signedCall} from '../../../../../mock/fixtures/blocks.js'
import {cardsFit, expectAddressForm} from '../../../../.storybook/fit'
import {pageMeta} from '../../../../.storybook/page'
import ExtrinsicPage from './page'
import {H, of, detail} from './page.stories.helpers'

export default {title: 'Pages/Extrinsic/Multisig', ...pageMeta(ExtrinsicPage)}

const multisig = (picked: Parameters<typeof detail>[0]) => detail(picked, {tab: 'multisig'})

const cardRow = (card: HTMLElement, label: string) => within(within(card).getByText(label).nextElementSibling as HTMLElement)

const executedScene = of(multisigExecuted)

export const Executed: StoryObj = {
    ...multisig(executedScene),
    play: async ctx => {
        const [, card] = ctx.canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')
        const op = executedScene.multisigOps[0]
        await expect(cardRow(card, 'Call hash').getByRole('link', {name: op.callHash})).toHaveAttribute('href', `/multisig/${op.id}`)
        await expect(cardRow(card, 'Multisig address').getByText(ss58Encode(op.multisig.id, chainInfo.ss58))).toBeVisible()
        await expect(cardRow(card, 'Threshold').getByText('2 of 3')).toBeVisible()
        const steps = cardRow(card, 'Signature list').getAllByRole('listitem')
        expect(steps).toHaveLength(2)
        await expect(within(steps[0]).getByText(ss58Encode(PEOPLE[2].id, chainInfo.ss58))).toBeVisible()
        await expect(within(steps[0]).getByRole('link', {name: `${H - 24}-1`})).toBeVisible()
        await expect(within(steps[1]).getByText('Polaris Guild')).toBeVisible()
        expect(within(steps[1]).queryByRole('link', {name: `${H}-1`})).toBeNull()
        await expect(cardRow(card, 'Executed by').getByText('Polaris Guild')).toBeVisible()
        expect(cardRow(card, 'Executed by').queryByRole('link', {name: `${H}-1`})).toBeNull()
        await expect(cardRow(card, 'Result').getByText('Executed')).toBeVisible()
        expectAddressForm(card)
        await cardsFit(ctx)
    },
}

// approve_as_multi reaches threshold without dispatching, so the opener coming
// back with as_multi becomes the executor without duplicating its approval
export const ExecutedByOpener: StoryObj = {
    ...multisig(of(multisigExecutedByOpener)),
    play: async ctx => {
        const [, card] = ctx.canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')
        const steps = cardRow(card, 'Signature list').getAllByRole('listitem')
        expect(steps).toHaveLength(2)
        await expect(within(steps[0]).getByText('Polaris Guild')).toBeVisible()
        await expect(within(steps[0]).getByRole('link', {name: `${H - 40}-1`})).toBeVisible()
        await expect(within(steps[1]).getByText('Orbit Labs')).toBeVisible()
        await expect(within(steps[1]).getByRole('link', {name: `${H - 15}-2`})).toBeVisible()
        await expect(cardRow(card, 'Executed by').getByText('Polaris Guild')).toBeVisible()
        expect(cardRow(card, 'Executed by').queryByText('Orbit Labs')).toBeNull()
        expectAddressForm(card)
        await cardsFit(ctx)
    },
}

const executedLaterScene = (() => {
    const base = of(multisigCancelled)
    const [x] = base.extrinsics
    const [orig] = base.multisigOps
    const execHeight = H + 24
    const execId = squidId(execHeight, 2)
    return {
        ...base,
        multisigOps: [
            {
                ...orig,
                approvals: [PEOPLE[2].id, PEOPLE[0].id],
                status: 'MultisigExecuted',
                result: {__kind: 'Ok'},
                call: {id: `${execId}-000000`, pallet: 'Balances', method: 'transfer_keep_alive', block: {specVersion: x.block.specVersion}},
                timeline: [
                    orig.timeline[0],
                    {event: squidId(execHeight, 3), name: 'Multisig.MultisigExecuted', account: PEOPLE[0].id, block: execHeight, timestamp: at(execHeight), extrinsic: execId},
                ],
            },
        ],
    }
})()

// viewing the opening approve_as_multi extrinsic links Executed by to the later executing extrinsic
export const ExecutedLater: StoryObj = {
    ...multisig(executedLaterScene),
    play: async ctx => {
        const [, card] = ctx.canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')
        const steps = cardRow(card, 'Signature list').getAllByRole('listitem')
        expect(steps).toHaveLength(2)
        expect(within(steps[0]).queryByRole('link', {name: `${H}-1`})).toBeNull()
        await expect(within(steps[1]).getByRole('link', {name: `${H + 24}-2`})).toHaveAttribute('href', `/extrinsic/${H + 24}-2`)
        const executedBy = cardRow(card, 'Executed by')
        await expect(executedBy.getByText('Polaris Guild')).toBeVisible()
        await expect(executedBy.getByRole('link', {name: `${H + 24}-2`})).toHaveAttribute('href', `/extrinsic/${H + 24}-2`)
        await expect(cardRow(card, 'Result').getByText('Executed')).toBeVisible()
        expectAddressForm(card)
        await cardsFit(ctx)
    },
}

export const ExecFailed: StoryObj = {
    ...multisig(of(multisigExecFailed)),
    play: async ctx => {
        await expect(ctx.canvas.getAllByText('Success')[0]).toBeVisible()
        const [, card] = ctx.canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')
        const result = cardRow(card, 'Result')
        const badge = result.getByText('Exec failed')
        await expect(badge).toBeVisible()
        await expect(result.getByText('ConvictionVoting.NotVoter')).toBeVisible()
        await ctx.userEvent.hover(badge)
        const tip = await screen.findByRole('tooltip')
        await expect(tip).toHaveTextContent('ConvictionVoting.NotVoter')
        await expect(tip).toHaveTextContent('The given account did not vote on the poll.')
        await ctx.userEvent.unhover(badge)
        expectAddressForm(card)
        await cardsFit(ctx)
    },
}

export const Pending: StoryObj = {
    ...multisig(of(multisigPending)),
    play: async ctx => {
        const [, card] = ctx.canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')
        await expect(cardRow(card, 'Threshold').getByText('3 of 4')).toBeVisible()
        const steps = cardRow(card, 'Signature list').getAllByRole('listitem')
        expect(steps).toHaveLength(2)
        await expect(within(steps[0]).getByText('Polaris Guild')).toBeVisible()
        await expect(within(steps[0]).getByRole('link', {name: `${H - 18}-1`})).toBeVisible()
        await expect(within(steps[1]).getByText(ss58Encode(PEOPLE[2].id, chainInfo.ss58))).toBeVisible()
        expect((within(card).getByText('Executed by').nextElementSibling as HTMLElement).textContent).toBe('—')
        await expect(cardRow(card, 'Result').getByText('Pending')).toBeVisible()
        expectAddressForm(card)
        await cardsFit(ctx)
    },
}

export const Cancelled: StoryObj = {
    ...multisig(of(multisigCancelled)),
    play: async ctx => {
        const [, card] = ctx.canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')
        const steps = cardRow(card, 'Signature list').getAllByRole('listitem')
        expect(steps).toHaveLength(1)
        expect((within(card).getByText('Executed by').nextElementSibling as HTMLElement).textContent).toBe('—')
        const result = cardRow(card, 'Result')
        await expect(result.getByText('Cancelled')).toBeVisible()
        await expect(result.getByRole('link', {name: `${H + 30}-2`})).toBeVisible()
        expectAddressForm(card)
        await cardsFit(ctx)
    },
}

const cancelledSelfScene = (() => {
    const signers = [PEOPLE[2], PEOPLE[0], PEOPLE[1]]
    const opener = PEOPLE[2]
    const sorted = [...signers.map(s => s.id)].sort()
    const otherSignatories = sorted.filter(id => id !== opener.id)
    const msig = {id: hashOf('multisig', 2, ...sorted), identityDisplay: null}
    const timepoint = {height: H - 30, index: 1}
    const callHash = hashOf('msig-cancelled-self', H)
    const cancelSpec = (height: number) =>
        signedCall(
            height,
            'Multisig.cancel_as_multi',
            {threshold: 2, otherSignatories, timepoint, callHash},
            {from: opener, events: [['Multisig.MultisigCancelled', {cancelling: opener.id, timepoint, multisig: msig.id, callHash}]]}
        )
    const base = of(cancelSpec)
    const [x] = base.extrinsics
    const cancelEvent = base.events.find((e: {method: string}) => e.method === 'MultisigCancelled')!
    return {
        ...base,
        multisigOps: [
            {
                id: `${msig.id}-${callHash}-${timepoint.height}-${timepoint.index}`,
                callHash,
                approvals: [opener.id],
                threshold: 2,
                signatories: sorted,
                status: 'MultisigCancelled',
                result: null,
                createdBlock: timepoint.height,
                multisig: msig,
                depositor: opener,
                call: null,
                timeline: [
                    {event: squidId(timepoint.height, 2), name: 'Multisig.NewMultisig', account: opener.id, block: timepoint.height, timestamp: at(timepoint.height), extrinsic: squidId(timepoint.height, timepoint.index)},
                    {event: cancelEvent.id, name: 'Multisig.MultisigCancelled', account: opener.id, block: H, timestamp: at(H), extrinsic: x.id},
                ],
            },
        ],
    }
})()

// viewing cancel_as_multi itself omits the self-link beside Cancelled while linking the opener
export const CancelledBySelf: StoryObj = {
    ...multisig(cancelledSelfScene),
    play: async ctx => {
        const [main, card] = ctx.canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')
        await expect(cardRow(main, 'Call').getByText('Multisig.cancel_as_multi')).toBeVisible()
        const steps = cardRow(card, 'Signature list').getAllByRole('listitem')
        expect(steps).toHaveLength(1)
        await expect(within(steps[0]).getByRole('link', {name: `${H - 30}-1`})).toHaveAttribute('href', `/extrinsic/${H - 30}-1`)
        expect((within(card).getByText('Executed by').nextElementSibling as HTMLElement).textContent).toBe('—')
        const result = cardRow(card, 'Result')
        await expect(result.getByText('Cancelled')).toBeVisible()
        expect(result.queryByRole('link')).toBeNull()
        expectAddressForm(card)
        await cardsFit(ctx)
    },
}

export const Threshold1: StoryObj = {
    ...multisig(of(multisigThreshold1)),
    play: async ctx => {
        const [main, card] = ctx.canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')
        await expect(cardRow(main, 'Call').getByText('Proxy.proxy')).toBeVisible()
        await expect(cardRow(main, 'Signer').getByText('Orbit Labs')).toBeVisible()
        expect(cardRow(card, 'Call hash').queryByRole('link')).toBeNull()
        await expect(cardRow(card, 'Threshold').getByText('1 of 3')).toBeVisible()
        const steps = cardRow(card, 'Signature list').getAllByRole('listitem')
        expect(steps).toHaveLength(1)
        await expect(within(steps[0]).getByText('Polaris Guild')).toBeVisible()
        await expect(cardRow(card, 'Executed by').getByText('Polaris Guild')).toBeVisible()
        await expect(cardRow(card, 'Result').getByText('Executed')).toBeVisible()
        expectAddressForm(card)
        await cardsFit(ctx)
    },
}

const batchScene = of(multisigBatch)

export const BatchMultiple: StoryObj = {
    ...multisig(batchScene),
    play: async ctx => {
        const [, first, second] = ctx.canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')
        await expect(within(first).getByText('Balances.transfer_keep_alive')).toBeVisible()
        await expect(cardRow(first, 'Result').getByText('Executed')).toBeVisible()
        await expect(within(second).getByText(shortHash(batchScene.multisigOps[1].callHash))).toBeVisible()
        expect((within(second).getByText('Executed by').nextElementSibling as HTMLElement).textContent).toBe('—')
        await expect(cardRow(second, 'Result').getByText('Pending')).toBeVisible()
        expectAddressForm(first)
        expectAddressForm(second)
        await cardsFit(ctx)
    },
}
