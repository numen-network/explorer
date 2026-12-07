import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {at, HEAD, person} from '../../../../mock/fixtures.js'
import {lastPage, pageMeta} from '../../../.storybook/page'
import UsernamesPage from './page'
import {Authority, EVERY_AUTHORITY, EVERY_USERNAME, NAMED_OWNER, authority, bare, usernamesPageStory} from './page.stories.helpers'

export default {title: 'Pages/Usernames/Authorities', ...pageMeta(UsernamesPage)}

const authoritiesTab = (authorities: Authority[], {page = '1', q = '', matchedAuthorities}: {page?: string; q?: string; matchedAuthorities?: Authority[]} = {}) =>
    usernamesPageStory(EVERY_USERNAME, {authorities, matchedAuthorities, tab: 'authorities', page, q})

export const Empty: StoryObj = {
    ...authoritiesTab([]),
    play: async ({canvas}) => expect(canvas.getByText('No authorities yet.')).toBeInTheDocument(),
}

export const One = authoritiesTab([authority('numen', NAMED_OWNER)])

// every suffix links to the usernames tab filtered to that suffix
export const EveryCase: StoryObj = {
    ...authoritiesTab(EVERY_AUTHORITY),
    play: async ({canvas}) => {
        const rows = [...(await canvas.findAllByRole('row'))].slice(1)
        const cells = rows.map(r => [...r.querySelectorAll('td')].map(td => td.textContent))
        expect(cells.map(([, suffix, added, names, left]) => [suffix, added, names, left])).toEqual([
            ['.genesis', '—', '3', '47'],
            ['.numen', expect.stringMatching(/ago/), '3', '47'],
            ['.spent', expect.stringMatching(/ago/), '0', '0'],
            ['.maxed', expect.stringMatching(/ago/), '2,147,483,647', '2,147,483,647'],
        ])
        expect(rows.map(r => within(r.querySelectorAll('td')[1]).getByRole('link').getAttribute('href'))).toEqual([
            '/usernames?suffix=genesis',
            '/usernames?suffix=numen',
            '/usernames?suffix=spent',
            '/usernames?suffix=maxed',
        ])
    },
}

const MANY_AUTHORITIES = Array.from({length: 45}, (_, i) => authority(`sfx${String(i).padStart(2, '0')}`, i % 2 ? bare(400 + i) : person(i), {addedBlock: HEAD - 50_000 + i * 100, addedAt: at(HEAD - 50_000 + i * 100)}))

export const Many = authoritiesTab(MANY_AUTHORITIES)

export const Page2 = authoritiesTab(MANY_AUTHORITIES, {page: '2'})

export const LastPage = authoritiesTab(MANY_AUTHORITIES, {page: lastPage(MANY_AUTHORITIES.length)})

export const Search: StoryObj = {
    ...authoritiesTab(EVERY_AUTHORITY, {q: '.numen', matchedAuthorities: [authority('numen', NAMED_OWNER)]}),
    play: async ({canvas}) => expect(canvas.getByPlaceholderText('Search suffix or authority')).toHaveValue('.numen'),
}

export const NoMatch: StoryObj = {
    ...authoritiesTab(EVERY_AUTHORITY, {q: 'missing', matchedAuthorities: []}),
    play: async ({canvas}) => expect(canvas.getByText('No matching authorities.')).toBeInTheDocument(),
}
