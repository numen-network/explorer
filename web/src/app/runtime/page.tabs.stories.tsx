import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {all, expectNamedNavs, tabCount} from '../../../.storybook/fit'
import {pageMeta} from '../../../.storybook/page'
import RuntimePage from './page'
import {runtimeStory} from './page.stories.helpers'

export default {title: 'Pages/Runtime/Tabs', ...pageMeta(RuntimePage)}

export const EveryTab: StoryObj = {
    ...runtimeStory(),
    play: all(
        async ({canvasElement}) => expectNamedNavs(canvasElement),
        async ({canvas}) => {
            const nav = canvas.getByRole('navigation', {name: 'Runtime'})
            const slugs = within(nav).getAllByRole('link').map(a => new URL(a.getAttribute('href')!, 'http://x').searchParams.get('tab')!)
            expect(slugs).toEqual(['constants', 'upgrades'])
            expect(within(nav).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Constants/)
            expect(slugs.map(slug => tabCount(nav, slug))).toEqual(['96', '4'])
        }
    ),
}

export const UpgradesActive: StoryObj = {
    ...runtimeStory({searchParams: {tab: 'upgrades'}}),
    play: async ({canvas}) => {
        expect(within(canvas.getByRole('navigation', {name: 'Runtime'})).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Upgrades/)
    },
}

export const UnknownTab: StoryObj = {
    ...runtimeStory({searchParams: {tab: 'bogus'}}),
    play: async ({canvas}) => {
        expect(within(canvas.getByRole('navigation', {name: 'Runtime'})).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Constants/)
    },
}
