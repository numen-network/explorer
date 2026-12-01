import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {heartbeat} from '../../../../../mock/fixtures/blocks.js'
import {tabCount} from '../../../../.storybook/fit'
import {pageMeta} from '../../../../.storybook/page'
import ExtrinsicPage from './page'
import {detail, of, payout} from './page.stories.helpers'

export default {title: 'Pages/Extrinsic/Tabs', ...pageMeta(ExtrinsicPage)}

const nav = (root: HTMLElement) => within(within(root).getByRole('navigation', {name: 'Extrinsic'}))

// opened without a tab the page lands on Transfers, and every tab counts its list
export const EveryTab: StoryObj = {
    ...detail(payout),
    play: async ({canvasElement}) => {
        expect(nav(canvasElement).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Transfers/)
        expect(['transfers', 'calls', 'events'].map(slug => tabCount(canvasElement, slug))).toEqual(['526', '527', '3,689'])
    },
}

// an extrinsic that moved no funds shows Calls and Events alone
export const NoTransfersTab: StoryObj = {
    ...detail(of(heartbeat), {tab: 'transfers'}),
    play: async ({canvasElement}) => {
        expect(tabCount(canvasElement, 'transfers')).toBeNull()
        expect(nav(canvasElement).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Calls/)
    },
}
