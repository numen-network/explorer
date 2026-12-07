import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import data from '../../../../mock/data.js'
import {all, expectNamedNavs, tabCount} from '../../../.storybook/fit'
import {pageMeta, pageStory} from '../../../.storybook/page'
import GovernancePage from './page'

export default {title: 'Pages/Governance/Tabs', ...pageMeta(GovernancePage)}

const tabData = {
    ...data,
    voterStatsConnection: {totalCount: 4},
}

// opened without a tab the page lands on Referenda, and every tab counts its list
export const EveryTab: StoryObj = {
    ...pageStory(tabData),
    play: all(
        async ({canvasElement}) => expectNamedNavs(canvasElement),
        async ({canvas}) => {
            const nav = canvas.getByRole('navigation', {name: 'Referenda'})
            const slugs = within(nav).getAllByRole('link').map(a => new URL(a.getAttribute('href')!, 'http://x').searchParams.get('tab')!)
            expect(slugs).toEqual(['referenda', 'tracks', 'voters', 'statistics'])
            expect(within(nav).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Referenda/)
            expect(['referenda', 'tracks', 'voters'].map(slug => tabCount(nav, slug))).toEqual(['12', '9', '4'])
            expect(nav.querySelector('a[href$="?tab=statistics"] [data-slot=badge]')).toBeNull()
        }
    ),
}

export const LegacyDelegatesRedirects = pageStory(tabData, {
    searchParams: {tab: 'delegates', track: '30'},
    redirect: '/delegation?track=30',
})

export const LegacyDelegatorsRedirects = pageStory(tabData, {
    searchParams: {tab: 'delegators', track: '30'},
    redirect: '/delegation?track=30&tab=delegators',
})

export const LegacyTreasuryRedirects = pageStory(tabData, {
    searchParams: {tab: 'treasury', status: 'Claimable'},
    redirect: '/treasury?status=Claimable',
})

export const LegacyPrimeRedirects = pageStory(tabData, {
    searchParams: {tab: 'prime', pallet: 'Referenda'},
    redirect: '/prime?pallet=Referenda',
})

export const LegacyPrimeKeysRedirects = pageStory(tabData, {
    searchParams: {tab: 'prime-keys'},
    redirect: '/prime?tab=keys',
})

export const LegacyPreimagesRedirects = pageStory(tabData, {
    searchParams: {tab: 'preimages', status: 'Cleared'},
    redirect: '/preimages?status=Cleared',
})

export const LegacySchedulerRedirects = pageStory(tabData, {
    searchParams: {tab: 'scheduler', page: '2'},
    redirect: '/scheduler?page=2',
})

export const LegacySchedulerExecutedRedirects = pageStory(tabData, {
    searchParams: {tab: 'scheduler-executed', status: 'Failed'},
    redirect: '/scheduler?status=Failed&tab=executed',
})
