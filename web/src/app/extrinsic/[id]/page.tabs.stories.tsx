import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {heartbeat, multisigBatch, multisigPending} from '../../../../../mock/fixtures/blocks.js'
import {tabCount} from '../../../../.storybook/fit'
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
