import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {all, expectNamedNavs, tabCount} from '../../../.storybook/fit'
import {pageMeta} from '../../../.storybook/page'
import SchedulerPage from './page'
import {scheduledTask, schedulerStory} from './page.stories.helpers'

export default {title: 'Pages/Scheduler/Tabs', ...pageMeta(SchedulerPage)}

const NUDGE = {__kind: 'Referenda', value: {__kind: 'nudge_referendum', index: 5}}
const scheduled = Array.from({length: 3}, (_, i) => scheduledTask({n: i, call: NUDGE}))
const executed = Array.from({length: 4}, (_, i) => scheduledTask({n: 10 + i, status: 'Dispatched', call: NUDGE}))

export const EveryTab: StoryObj = {
    ...schedulerStory({scheduled, executed}),
    play: all(
        async ({canvasElement}) => expectNamedNavs(canvasElement),
        async ({canvas}) => {
            const nav = canvas.getByRole('navigation', {name: 'Scheduler'})
            const slugs = within(nav).getAllByRole('link').map(a => new URL(a.getAttribute('href')!, 'http://x').searchParams.get('tab')!)
            expect(slugs).toEqual(['scheduled', 'executed'])
            expect(within(nav).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Scheduled/)
            expect(slugs.map(slug => tabCount(nav, slug))).toEqual(['3', '4'])
        }
    ),
}

export const ExecutedActive: StoryObj = {
    ...schedulerStory({scheduled, executed, searchParams: {tab: 'executed', status: 'Failed'}}),
    play: async ({canvas}) => {
        const nav = canvas.getByRole('navigation', {name: 'Scheduler'})
        expect(within(nav).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Executed/)
        expect(['scheduled', 'executed'].map(slug => tabCount(nav, slug))).toEqual(['3', '4'])
    },
}

export const UnknownTab: StoryObj = {
    ...schedulerStory({scheduled, executed, searchParams: {tab: 'bogus'}}),
    play: async ({canvas}) => {
        const nav = canvas.getByRole('navigation', {name: 'Scheduler'})
        expect(within(nav).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Scheduled/)
    },
}
