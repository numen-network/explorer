import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {all, cardsFit, tileText} from '../../../.storybook/fit'
import {pageMeta, pageStory} from '../../../.storybook/page'
import UsernamesPage from './page'
import {EVERY_AUTHORITY, EVERY_USERNAME, usernamesPageStory} from './page.stories.helpers'

export default {title: 'Pages/Usernames/Overview', ...pageMeta(UsernamesPage)}

export const Empty: StoryObj = {
    ...usernamesPageStory([], {authorities: []}),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(tileText(canvasElement, 'Usernames')).toEqual(['Usernames', '0', '0 · active0 · pending0 · unbinding'])
        expect(tileText(canvasElement, 'Authorities')).toEqual(['Authorities', '0', '0 · allocation left'])
    }),
}

// status chips link to their status filters and allocations left sum past INT_MAX
export const EveryStat: StoryObj = {
    ...usernamesPageStory(EVERY_USERNAME, {authorities: EVERY_AUTHORITY}),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(tileText(canvasElement, 'Usernames')).toEqual(['Usernames', '7', '5 · active1 · pending1 · unbinding'])
        const card = canvasElement.querySelector('[data-slot=card]') as HTMLElement
        expect(within(card).getAllByRole('link').map(a => a.getAttribute('href'))).toEqual(['/usernames?status=Active', '/usernames?status=Pending', '/usernames?status=Unbinding'])
        expect(tileText(canvasElement, 'Authorities')).toEqual(['Authorities', '4', '2,147,483,741 · allocation left'])
    }),
}

export const ExtremeCounts: StoryObj = {
    ...pageStory({
        usernames: EVERY_USERNAME,
        usernamesConnection: ({where}: {where?: {status_eq?: string}} = {}) => ({
            totalCount: where?.status_eq === 'Pending' ? 123_456_789 : where?.status_eq === 'Unbinding' ? 98_765_432 : where?.status_eq === 'Active' ? 1_925_261_426 : 2_147_483_647,
        }),
        usernameAuthorities: EVERY_AUTHORITY,
        usernameAuthoritiesConnection: {totalCount: EVERY_AUTHORITY.length},
    }),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(tileText(canvasElement, 'Usernames')).toEqual([
            'Usernames',
            '2,147,483,647',
            '1,925,261,426 · active123,456,789 · pending98,765,432 · unbinding',
        ])
        expect(tileText(canvasElement, 'Authorities')).toEqual(['Authorities', '4', '2,147,483,741 · allocation left'])
    }),
}
