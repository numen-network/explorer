import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {pageMeta} from '../../../.storybook/page'
import UsernamesPage from './page'
import {EVERY_AUTHORITY, EVERY_USERNAME, usernamesPageStory} from './page.stories.helpers'

export default {title: 'Pages/Usernames/Tabs', ...pageMeta(UsernamesPage)}

// opened without a tab the page lands on Usernames, and every tab counts its list
export const EveryTab: StoryObj = {
    ...usernamesPageStory(EVERY_USERNAME, {authorities: EVERY_AUTHORITY}),
    play: async ({canvas}) => {
        const links = within(canvas.getByRole('navigation', {name: 'Usernames'})).getAllByRole('link')
        expect(links.map(a => [a.getAttribute('href'), a.querySelector('[data-slot=badge]')!.textContent, a.getAttribute('aria-current')])).toEqual([
            ['/usernames', '7', 'page'],
            ['/usernames?tab=authorities', '4', null],
        ])
    },
}
