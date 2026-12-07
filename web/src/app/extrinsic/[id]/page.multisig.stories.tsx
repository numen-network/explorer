import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, screen, within} from 'storybook/test'
import {shortHash} from '@/lib/format'
import {ss58Encode} from '@/lib/ss58'
import {PEOPLE, chainInfo} from '../../../../../mock/fixtures.js'
import {multisigBatch, multisigCancelled, multisigExecFailed, multisigExecuted, multisigExecutedByOpener, multisigPending, multisigThreshold1} from '../../../../../mock/fixtures/blocks.js'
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
