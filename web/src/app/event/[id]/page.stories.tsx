import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {HEAD, hashOf} from '../../../../../mock/fixtures.js'
import {busy, mined, sessionStart, timestampSet} from '../../../../../mock/fixtures/blocks.js'
import {all, cardsFit} from '../../../../.storybook/fit'
import {pageMeta, pageStory} from '../../../../.storybook/page'
import EventPage from './page'

export default {title: 'Pages/Event/Overview', ...pageMeta(EventPage)}

type Row = ReturnType<typeof busy>['events'][number]

const BUSY = busy(HEAD - 120)
const SESSION = mined(HEAD - 160, [timestampSet], {initialization: sessionStart(HEAD - 160)})

const find = (events: Row[], name: string, extrinsic?: number) => events.find(e => `${e.pallet}.${e.method}` === name && (extrinsic == null || e.extrinsic?.id.endsWith(`-${String(extrinsic).padStart(6, '0')}`)))!
const detail = (e: Row) => pageStory({events: [e]}, {params: {id: `${e.block.height}-${e.indexInBlock}`}})
const value = (root: HTMLElement, label: string) => within(root.querySelector('[data-slot=card]') as HTMLElement).getByText(label, {exact: true}).nextElementSibling as HTMLElement

const transferEvent = find(BUSY.events, 'Balances.Transfer', 2)

export const Transfer: StoryObj = {
    ...detail(transferEvent),
    play: all(cardsFit, async ({canvasElement, userEvent}) => {
        await expect(value(canvasElement, 'Event')).toHaveTextContent('Balances.Transfer')
        await expect(value(canvasElement, 'Phase')).toHaveTextContent('ApplyExtrinsic')
        await expect(within(value(canvasElement, 'Extrinsic')).getByRole('link', {name: `${transferEvent.block.height}-2`})).toHaveAttribute('href', `/extrinsic/${transferEvent.block.height}-2`)
        await expect(value(canvasElement, 'Call')).toHaveTextContent('Balances.transfer_keep_alive')
        const args = within(value(canvasElement, 'Args'))
        await expect(args.getByText('from')).toBeVisible()
        await expect(args.getByText('amount')).toBeVisible()
        await userEvent.click(args.getByRole('tab', {name: 'JSON'}))
        await expect(args.getByText(/"amount"/)).toBeVisible()
        await userEvent.click(args.getByRole('tab', {name: 'Table'}))
        await expect(args.getByText('amount')).toBeVisible()
    }),
}

const successEvent = find(BUSY.events, 'System.ExtrinsicSuccess', 2)

export const ExtrinsicSuccessWithoutCall: StoryObj = {
    ...detail(successEvent),
    play: async ({canvasElement}) => {
        await expect(value(canvasElement, 'Event')).toHaveTextContent('System.ExtrinsicSuccess')
        await expect(value(canvasElement, 'Phase')).toHaveTextContent('ApplyExtrinsic')
        await expect(within(value(canvasElement, 'Extrinsic')).getByRole('link', {name: `${successEvent.block.height}-2`})).toBeVisible()
        await expect(value(canvasElement, 'Call')).toHaveTextContent('—')
        await expect(within(value(canvasElement, 'Args')).getByText('dispatchInfo')).toBeVisible()
    },
}

export const BlockRewardAtFinalization: StoryObj = {
    ...detail(find(BUSY.events, 'Balances.Issued')),
    play: async ({canvasElement}) => {
        await expect(value(canvasElement, 'Event')).toHaveTextContent('Balances.Issued')
        await expect(value(canvasElement, 'Phase')).toHaveTextContent('Finalization')
        await expect(value(canvasElement, 'Extrinsic')).toHaveTextContent('—')
        await expect(value(canvasElement, 'Call')).toHaveTextContent('—')
        await expect(within(value(canvasElement, 'Args')).getByText('amount')).toBeVisible()
    },
}

export const SessionAtInitialization: StoryObj = {
    ...detail(find(SESSION.events, 'Session.NewSession')),
    play: async ({canvasElement}) => {
        await expect(value(canvasElement, 'Event')).toHaveTextContent('Session.NewSession')
        await expect(value(canvasElement, 'Phase')).toHaveTextContent('Initialization')
        await expect(value(canvasElement, 'Extrinsic')).toHaveTextContent('—')
        await expect(value(canvasElement, 'Call')).toHaveTextContent('—')
        await expect(within(value(canvasElement, 'Args')).getByText('sessionIndex')).toBeVisible()
    },
}

export const ArgsNull: StoryObj = {
    ...detail(find(BUSY.events, 'Utility.ItemCompleted', 3)),
    play: async ({canvasElement}) => {
        await expect(value(canvasElement, 'Event')).toHaveTextContent('Utility.ItemCompleted')
        await expect(value(canvasElement, 'Call')).toHaveTextContent('Utility.batch_all')
        const args = value(canvasElement, 'Args')
        expect(within(args).queryByRole('tab', {name: 'Table'})).toBeNull()
        expect(args.querySelector('pre')).toBeNull()
        expect(args.textContent).toBe('—')
    },
}

export const UnknownRuntime: StoryObj = {
    ...detail({...transferEvent, block: {...transferEvent.block, specVersion: 999}}),
    play: all(cardsFit, async ({canvasElement}) => {
        const args = value(canvasElement, 'Args')
        expect(within(args).queryByRole('tab', {name: 'Table'})).toBeNull()
        await expect(args.querySelector('pre')).toBeVisible()
        expect(args.textContent).toContain('"amount"')
    }),
}

const log = find(BUSY.events, 'EVM.Log')
const words = Array.from({length: 16}, (_, i) => hashOf('word', i).slice(2)).join('')

export const LongArgs: StoryObj = {
    ...detail({...log, args: {log: {...(log.args as {log: object}).log, data: '0x' + words}}}),
    play: all(cardsFit, async ({canvasElement}) => {
        await expect(value(canvasElement, 'Event')).toHaveTextContent('EVM.Log')
        await expect(value(canvasElement, 'Args')).toHaveTextContent('0x' + words)
    }),
}
