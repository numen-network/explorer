import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {heartbeat, multisigBatch, multisigPending} from '../../../../../mock/fixtures/blocks.js'
import {columnTexts, tabCount} from '../../../../.storybook/fit'
import {pageMeta} from '../../../../.storybook/page'
import ExtrinsicPage from './page'
import {detail, of, payout} from './page.stories.helpers'

export default {title: 'Pages/Extrinsic/Tabs', ...pageMeta(ExtrinsicPage)}

const nav = (root: HTMLElement) => within(within(root).getByRole('navigation', {name: 'Extrinsic'}))

// opened without a tab the page lands on Transfers, and every tab counts its list
export const EveryTab: StoryObj = {
    ...detail(of(multisigBatch)),
    play: async ({canvasElement}) => {
        expect(nav(canvasElement).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Transfers/)
        expect(['transfers', 'multisig', 'calls', 'events'].map(slug => tabCount(canvasElement, slug))).toEqual(['1', '2', '4', '14'])
    },
}

// an extrinsic with no multisig operations omits Multisig
export const NoMultisigTab: StoryObj = {
    ...detail(payout, {tab: 'multisig'}),
    play: async ({canvasElement}) => {
        expect(tabCount(canvasElement, 'multisig')).toBeNull()
        expect(nav(canvasElement).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Transfers/)
        expect(['transfers', 'calls', 'events'].map(slug => tabCount(canvasElement, slug))).toEqual(['526', '527', '3,689'])
    },
}

// a multisig extrinsic that moved no funds lands on Multisig
export const NoTransfersTab: StoryObj = {
    ...detail(of(multisigPending), {tab: 'transfers'}),
    play: async ({canvasElement}) => {
        expect(tabCount(canvasElement, 'transfers')).toBeNull()
        expect(nav(canvasElement).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Multisig/)
    },
}

// an extrinsic with neither transfers nor multisig shows Calls and Events alone
export const CallsAndEventsOnly: StoryObj = {
    ...detail(of(heartbeat), {tab: 'transfers'}),
    play: async ({canvasElement}) => {
        expect(tabCount(canvasElement, 'transfers')).toBeNull()
        expect(tabCount(canvasElement, 'multisig')).toBeNull()
        expect(nav(canvasElement).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Calls/)
    },
}

// an unknown tab falls back to Transfers with populated rows rather than an empty panel
export const UnknownTabFallsBackToTransfers: StoryObj = {
    ...detail(payout, {tab: 'bogus'}),
    play: async ({canvasElement}) => {
        expect(nav(canvasElement).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Transfers/)
        expect(columnTexts(canvasElement, 'Call')).toHaveLength(20)
    },
}

// Multisig events that resolve to no operations still hide Multisig and load fallback Calls
export const EmptyMultisigFallsBackToCalls: StoryObj = {
    ...(() => {
        const base = of(heartbeat)
        return detail(
            {
                ...base,
                events: [
                    ...base.events,
                    {id: `${base.extrinsics[0].id}-msig`, indexInBlock: 99, phase: 'ApplyExtrinsic', pallet: 'Multisig', method: 'MultisigDeposit', args: null, call: null},
                ],
                multisigOps: [],
            },
            {tab: 'multisig'}
        )
    })(),
    play: async ({canvas, canvasElement}) => {
        expect(tabCount(canvasElement, 'multisig')).toBeNull()
        expect(nav(canvasElement).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Calls/)
        await expect(canvas.getAllByText('ImOnline.heartbeat').length).toBeGreaterThanOrEqual(2)
    },
}
