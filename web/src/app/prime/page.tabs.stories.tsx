import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {all, expectNamedNavs, tabCount} from '../../../.storybook/fit'
import {pageMeta} from '../../../.storybook/page'
import PrimePage from './page'
import {keyChangeEvent, OLD_PRIME, PRIME_KEY, primeCall, primeStory, SINCE_BLOCK, SINCE_ISO, wellKnown} from './page.stories.helpers'

export default {title: 'Pages/Prime/Tabs', ...pageMeta(PrimePage), decorators: [wellKnown]}

const primeChanges = [
    keyChangeEvent(SINCE_BLOCK, 4, OLD_PRIME, PRIME_KEY, 1, SINCE_ISO),
    keyChangeEvent(200_000, 2, PRIME_KEY, OLD_PRIME, 1),
]

const primeCalls = Array.from({length: 6}, (_, i) =>
    primeCall({height: SINCE_BLOCK + 1_000 + i * 100, pallet: 'Referenda', method: 'cancel', args: {index: i}})
)

export const EveryTab: StoryObj = {
    ...primeStory({calls: primeCalls, keyChanges: primeChanges}),
    play: all(
        async ({canvasElement}) => expectNamedNavs(canvasElement),
        async ({canvas}) => {
            const nav = canvas.getByRole('navigation', {name: 'Prime'})
            const slugs = within(nav).getAllByRole('link').map(a => new URL(a.getAttribute('href')!, 'http://x').searchParams.get('tab')!)
            expect(slugs).toEqual(['calls', 'keys'])
            expect(within(nav).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Calls/)
            expect(slugs.map(slug => tabCount(nav, slug))).toEqual(['6', '2'])
        }
    ),
}

export const KeyChangesActive: StoryObj = {
    ...primeStory({calls: primeCalls, keyChanges: primeChanges, searchParams: {tab: 'keys'}}),
    play: async ({canvas}) => {
        expect(within(canvas.getByRole('navigation', {name: 'Prime'})).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Key changes/)
    },
}

export const UnknownTab: StoryObj = {
    ...primeStory({calls: primeCalls, keyChanges: primeChanges, searchParams: {tab: 'bogus'}}),
    play: async ({canvas}) => {
        expect(within(canvas.getByRole('navigation', {name: 'Prime'})).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Calls/)
    },
}
