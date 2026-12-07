import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {tileText} from '../../../.storybook/fit'
import {pageMeta} from '../../../.storybook/page'
import UsernamesPage from './page'
import {EVERY_AUTHORITY, EVERY_USERNAME, usernamesPageStory} from './page.stories.helpers'

export default {title: 'Pages/Usernames/Overview', ...pageMeta(UsernamesPage)}

export const Empty: StoryObj = {
    ...usernamesPageStory([], {authorities: []}),
    play: async ({canvasElement}) => {
        expect(tileText(canvasElement, 'Usernames')).toEqual(['Usernames', '0', '0 · active0 · pending0 · unbinding'])
        expect(tileText(canvasElement, 'Authorities')).toEqual(['Authorities', '0', '0 · allocation left'])
    },
}

// the tile splits the usernames by status and each chip links to its status filter
export const UsernamesEveryStatus: StoryObj = {
    ...usernamesPageStory(EVERY_USERNAME),
    play: async ({canvasElement}) => {
        expect(tileText(canvasElement, 'Usernames')).toEqual(['Usernames', '7', '5 · active1 · pending1 · unbinding'])
        const card = canvasElement.querySelector('[data-slot=card]') as HTMLElement
        expect(within(card).getAllByRole('link').map(a => a.getAttribute('href'))).toEqual(['/usernames?status=Active', '/usernames?status=Pending', '/usernames?status=Unbinding'])
    },
}

// the allocations left add up past the largest count one authority can hold
export const AuthoritiesAllocationLeft: StoryObj = {
    ...usernamesPageStory(EVERY_USERNAME, {authorities: EVERY_AUTHORITY}),
    play: async ({canvasElement}) => expect(tileText(canvasElement, 'Authorities')).toEqual(['Authorities', '4', '2,147,483,741 · allocation left']),
}
