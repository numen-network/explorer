import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import data from '../../../../mock/data.js'
import {counted, listed, SPEND_STATUSES, spend} from '../../../../mock/fixtures/governance.js'
import {all, expectNamedNavs, tabCount} from '../../../.storybook/fit'
import {pageMeta, pageStory} from '../../../.storybook/page'
import GovernancePage from './page'

export default {title: 'Pages/Governance/Tabs', ...pageMeta(GovernancePage)}

const spends = SPEND_STATUSES.map((status, i) => spend(i, status))

const tabData = {
    ...data,
    treasurySpends: listed(spends),
    treasurySpendsConnection: counted(spends),
    voterStatsConnection: {totalCount: 4},
    delegatesConnection: {totalCount: 3},
    delegationsConnection: {totalCount: 8},
    preimagesConnection: {totalCount: 5},
}

// opened without a tab the page lands on Referenda, and every tab counts its list
export const EveryTab: StoryObj = {
    ...pageStory(tabData),
    play: all(
        async ({canvasElement}) => expectNamedNavs(canvasElement),
        async ({canvas}) => {
            const nav = canvas.getByRole('navigation', {name: 'Governance'})
            const slugs = within(nav).getAllByRole('link').map(a => new URL(a.getAttribute('href')!, 'http://x').searchParams.get('tab')!)
            expect(slugs).toEqual(['referenda', 'treasury', 'tracks', 'voters', 'delegates', 'statistics', 'preimages'])
            expect(within(nav).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Referenda/)
            expect(['referenda', 'treasury', 'tracks', 'voters', 'delegates', 'preimages'].map(slug => tabCount(nav, slug))).toEqual(['12', '7', '9', '4', '3', '5'])
            expect(nav.querySelector('a[href$="?tab=statistics"] [data-slot=badge]')).toBeNull()
        }
    ),
}

// the Delegates tab opens its sub-strip on Delegates and counts delegates and delegations apart
export const EveryDelegatesTab: StoryObj = {
    ...pageStory(tabData, {searchParams: {tab: 'delegates'}}),
    play: all(
        async ({canvasElement}) => expectNamedNavs(canvasElement),
        async ({canvas}) => {
            expect(within(canvas.getByRole('navigation', {name: 'Governance'})).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Delegates/)
            const nav = canvas.getByRole('navigation', {name: 'Delegates'})
            const slugs = within(nav).getAllByRole('link').map(a => new URL(a.getAttribute('href')!, 'http://x').searchParams.get('tab')!)
            expect(slugs).toEqual(['delegates', 'delegators'])
            expect(within(nav).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Delegates/)
            expect(slugs.map(slug => tabCount(nav, slug))).toEqual(['3', '8'])
        }
    ),
}

// opening Delegators keeps Delegates active in the Governance strip
export const DelegatorsKeepsGroupActive: StoryObj = {
    ...pageStory(tabData, {searchParams: {tab: 'delegators'}}),
    play: async ({canvas}) => {
        expect(within(canvas.getByRole('navigation', {name: 'Governance'})).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Delegates/)
        expect(within(canvas.getByRole('navigation', {name: 'Delegates'})).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Delegators/)
    },
}
