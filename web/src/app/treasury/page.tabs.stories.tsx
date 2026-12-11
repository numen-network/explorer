import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import data from '../../../../mock/data.js'
import {bounty, BOUNTY_STATUSES, counted, listed, SPEND_STATUSES, spend} from '../../../../mock/fixtures/governance.js'
import {all, expectNamedNavs, tabCount} from '../../../.storybook/fit'
import {pageMeta, pageStory} from '../../../.storybook/page'
import TreasuryPage from './page'

export default {title: 'Pages/Treasury/Tabs', ...pageMeta(TreasuryPage)}

const spends = SPEND_STATUSES.map((status, i) => spend(i, status))
const bounties = BOUNTY_STATUSES.slice(0, 3).map((status, i) => bounty(i, status))

const tabData = {
    ...data,
    treasurySpends: listed(spends),
    treasurySpendsConnection: counted(spends),
    bounties: listed(bounties),
    bountiesConnection: counted(bounties),
}

export const EveryTab: StoryObj = {
    ...pageStory(tabData),
    play: all(
        async ({canvasElement}) => expectNamedNavs(canvasElement),
        async ({canvas}) => {
            const nav = canvas.getByRole('navigation', {name: 'Treasury'})
            const slugs = within(nav).getAllByRole('link').map(a => new URL(a.getAttribute('href')!, 'http://x').searchParams.get('tab')!)
            expect(slugs).toEqual(['spends', 'bounties'])
            expect(within(nav).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Spends/)
            expect(slugs.map(slug => tabCount(nav, slug))).toEqual(['8', '3'])
        }
    ),
}

export const BountiesActive: StoryObj = {
    ...pageStory(tabData, {searchParams: {tab: 'bounties'}}),
    play: async ({canvas}) => {
        expect(within(canvas.getByRole('navigation', {name: 'Treasury'})).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Bounties/)
    },
}

export const UnknownTab: StoryObj = {
    ...pageStory(tabData, {searchParams: {tab: 'bogus'}}),
    play: async ({canvas}) => {
        expect(within(canvas.getByRole('navigation', {name: 'Treasury'})).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Spends/)
    },
}
