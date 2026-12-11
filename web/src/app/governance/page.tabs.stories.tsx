import type {StoryObj} from '@storybook/nextjs-vite'
import {getURLFromRedirectError} from 'next/dist/client/components/redirect'
import {isRedirectError} from 'next/dist/client/components/redirect-error'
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

const activeTab = (tab: string, label: string): StoryObj => ({
    ...pageStory(tabData, {searchParams: {tab}}),
    play: async ({canvas}) => {
        const nav = canvas.getByRole('navigation', {name: 'Referenda'})
        const active = within(nav).getAllByRole('link', {current: 'page'})
        expect(active).toHaveLength(1)
        expect(active[0]).toHaveAccessibleName(new RegExp(`^${label}`))
    },
})

export const TracksActive = activeTab('tracks', 'Tracks')
export const VotersActive = activeTab('voters', 'Voters')
export const StatisticsActive = activeTab('statistics', 'Statistics')
export const UnknownTab = activeTab('bogus', 'Referenda')

const LEGACY_REDIRECTS: [Record<string, string>, string][] = [
    [{tab: 'delegates'}, '/delegation'],
    [{tab: 'delegates', status: 'Executed'}, '/delegation'],
    [{tab: 'delegates', track: '30'}, '/delegation?track=30'],
    [{tab: 'delegators', track: '30'}, '/delegation?track=30&tab=delegators'],
    [{tab: 'treasury'}, '/treasury'],
    [{tab: 'treasury', status: 'Claimable'}, '/treasury?status=Claimable'],
    [{tab: 'prime', pallet: 'Referenda'}, '/prime?pallet=Referenda'],
    [{tab: 'prime-keys'}, '/prime?tab=keys'],
    [{tab: 'preimages', status: 'Cleared'}, '/preimages?status=Cleared'],
    [{tab: 'scheduler', page: '2'}, '/scheduler?page=2'],
    [{tab: 'scheduler-executed', status: 'Failed'}, '/scheduler?status=Failed&tab=executed'],
]

export const LegacyRedirects: StoryObj = {
    ...pageStory(tabData, {
        searchParams: {tab: 'delegates', track: '30'},
        redirect: '/delegation?track=30',
    }),
    play: async () => {
        for (const [searchParams, expected] of LEGACY_REDIRECTS) {
            let target: string | null = null
            try {
                await GovernancePage({params: Promise.resolve({}), searchParams: Promise.resolve(searchParams)})
            } catch (e) {
                if (isRedirectError(e)) target = getURLFromRedirectError(e)
                else throw e
            }
            expect(target).toBe(expected)
        }
    },
}
