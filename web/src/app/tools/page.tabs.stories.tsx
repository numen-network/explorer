import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {all, expectNamedNavs} from '../../../.storybook/fit'
import {pageMeta} from '../../../.storybook/page'
import ToolsPage from './page'
import {toolsStory} from './page.stories.helpers'

export default {title: 'Pages/Tools/Tabs', ...pageMeta(ToolsPage)}

export const EveryTab: StoryObj = {
    ...toolsStory(),
    play: all(
        async ({canvasElement}) => expectNamedNavs(canvasElement),
        async ({canvas}) => {
            const nav = canvas.getByRole('navigation', {name: 'Tools'})
            const slugs = within(nav).getAllByRole('link').map(a => new URL(a.getAttribute('href')!, 'http://x').searchParams.get('tab')!)
            expect(slugs).toEqual(['address', 'decode', 'verify'])
            expect(within(nav).getByRole('link', {current: 'page'})).toHaveAccessibleName('Address')
        }
    ),
}

export const DecodeActive: StoryObj = {
    ...toolsStory({searchParams: {tab: 'decode'}}),
    play: async ({canvas}) => {
        expect(within(canvas.getByRole('navigation', {name: 'Tools'})).getByRole('link', {current: 'page'})).toHaveAccessibleName('Decode')
    },
}

export const VerifyActive: StoryObj = {
    ...toolsStory({searchParams: {tab: 'verify'}}),
    play: async ({canvas}) => {
        expect(within(canvas.getByRole('navigation', {name: 'Tools'})).getByRole('link', {current: 'page'})).toHaveAccessibleName('Verify')
    },
}

export const UnknownTab: StoryObj = {
    ...toolsStory({searchParams: {tab: 'bogus'}}),
    play: async ({canvas}) => {
        expect(within(canvas.getByRole('navigation', {name: 'Tools'})).getByRole('link', {current: 'page'})).toHaveAccessibleName('Address')
    },
}
