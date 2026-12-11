import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {bounty, CHILD_STATUSES, childBounty} from '../../../../../mock/fixtures/governance.js'
import {linkStrip, tabCount} from '../../../../.storybook/fit'
import {pageMeta} from '../../../../.storybook/page'
import BountyPage from './page'
import {detail} from './page.stories.helpers'

export default {title: 'Pages/Bounty/Tabs', ...pageMeta(BountyPage)}

const parent = bounty(12, 'Active')
const threeChildren = CHILD_STATUSES.slice(0, 3).map((status, i) => childBounty(12, i, status))

// opened without a tab the page lands on Timeline, and both tabs count their entries
export const EveryTab: StoryObj = {
    ...detail(parent, threeChildren),
    play: async ({canvas, canvasElement}) => {
        expect(within(canvas.getByRole('navigation', {name: 'Bounty'})).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Timeline/)
        expect(['timeline', 'children'].map(slug => tabCount(canvasElement, slug))).toEqual(['6', '3'])
    },
}

export const ChildBountiesActive: StoryObj = {
    ...detail(parent, threeChildren, 'children'),
    play: linkStrip('Bounty', 'Child bounties'),
}

// a bounty with no child bounty hides Child bounties and falls back to Timeline when asked for it
export const NoChildBountiesTab: StoryObj = {
    ...detail(parent, [], 'children'),
    play: async context => {
        expect(tabCount(context.canvasElement, 'children')).toBeNull()
        await linkStrip('Bounty', 'Timeline')(context)
    },
}
