import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import data from '../../../../mock/data.js'
import {all, expectNamedNavs, tabCount} from '../../../.storybook/fit'
import {pageMeta, pageStory} from '../../../.storybook/page'
import DelegationPage from './page'

export default {title: 'Pages/Delegation/Tabs', ...pageMeta(DelegationPage)}

const tabData = {
    ...data,
    delegatesConnection: {totalCount: 3},
    delegationsConnection: {totalCount: 8},
}

export const EveryTab: StoryObj = {
    ...pageStory(tabData),
    play: all(
        async ({canvasElement}) => expectNamedNavs(canvasElement),
        async ({canvas}) => {
            const nav = canvas.getByRole('navigation', {name: 'Delegation'})
            const slugs = within(nav).getAllByRole('link').map(a => new URL(a.getAttribute('href')!, 'http://x').searchParams.get('tab')!)
            expect(slugs).toEqual(['delegates', 'delegators'])
            expect(within(nav).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Delegates/)
            expect(slugs.map(slug => tabCount(nav, slug))).toEqual(['3', '8'])
        }
    ),
}

export const DelegatorsActive: StoryObj = {
    ...pageStory(tabData, {searchParams: {tab: 'delegators'}}),
    play: async ({canvas}) => {
        expect(within(canvas.getByRole('navigation', {name: 'Delegation'})).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Delegators/)
    },
}

export const UnknownTab: StoryObj = {
    ...pageStory(tabData, {searchParams: {tab: 'bogus'}}),
    play: async ({canvas}) => {
        expect(within(canvas.getByRole('navigation', {name: 'Delegation'})).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Delegates/)
    },
}
