import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {at, HEAD, person} from '../../../../mock/fixtures.js'
import {filterOptions} from '../../../.storybook/fit'
import {lastPage, pageMeta} from '../../../.storybook/page'
import UsernamesPage from './page'
import {EVERY_AUTHORITY, EVERY_USERNAME, NAMED_OWNER, authority, bare, short, username, usernamesPageStory} from './page.stories.helpers'

export default {title: 'Pages/Usernames/Usernames', ...pageMeta(UsernamesPage)}

export const Empty: StoryObj = {
    ...usernamesPageStory([]),
    play: async ({canvas}) => expect(canvas.getByText('No usernames yet.')).toBeInTheDocument(),
}

export const One = usernamesPageStory([username('polaris.numen', NAMED_OWNER)])

// the owner column names the owner by identity or address, never by the username beside it
export const EveryCase: StoryObj = {
    ...usernamesPageStory(EVERY_USERNAME),
    play: async ({canvas}) => {
        const rows = [...(await canvas.findAllByRole('row'))].slice(1).map(r => [...r.querySelectorAll('td')].map(td => td.textContent))
        expect(rows.map(([name, owner, , status, expires, provider]) => [name, owner, status, expires, provider])).toEqual([
            ['polaris.numenPrimary', 'Polaris Guild', 'Active', '—', 'Allocation'],
            ['polarispool.numen', 'Polaris Guild', 'Active', '—', 'Deposit'],
            ['anon.numenPrimary', short(EVERY_USERNAME[2].owner), 'Active', '—', 'Allocation'],
            ['waiting.numen', short(EVERY_USERNAME[3].owner), 'Pending', `#${(HEAD + 60_000).toLocaleString('en-US')}`, 'Allocation'],
            ['leaving.poolPrimary', short(EVERY_USERNAME[4].owner), 'Unbinding', `#${(HEAD + 250_000).toLocaleString('en-US')}`, 'Deposit'],
            ['legacy.dotPrimary', short(EVERY_USERNAME[5].owner), 'Active', '—', 'System'],
            [`${'w'.repeat(27)}.numenPrimary`, short(EVERY_USERNAME[6].owner), 'Active', '—', 'Allocation'],
        ])
    },
}

const MANY_USERNAMES = Array.from({length: 45}, (_, i) =>
    username(`user${String(i).padStart(2, '0')}.numen`, i % 3 ? bare(300 + i) : person(i), {primary: i % 4 !== 1, grantedBlock: HEAD - 1_000 * (i + 1), grantedAt: at(HEAD - 1_000 * (i + 1))})
)

export const Many = usernamesPageStory(MANY_USERNAMES)

export const Page2 = usernamesPageStory(MANY_USERNAMES, {page: '2'})

export const LastPage = usernamesPageStory(MANY_USERNAMES, {page: lastPage(MANY_USERNAMES.length)})

// every authority's suffix is an option, counting the usernames under it
const SUFFIXED = [...EVERY_USERNAME, username('genesis.genesis', bare(206))]
const SUFFIX_AUTHORITIES = [authority('dot', bare(212)), authority('genesis', bare(210)), authority('numen', NAMED_OWNER), authority('pool', bare(213))]

export const EverySuffix: StoryObj = {
    ...usernamesPageStory(SUFFIXED, {authorities: SUFFIX_AUTHORITIES}),
    play: async ({canvasElement}) => expect(await filterOptions(canvasElement, 'Authority')).toEqual(['[All 8]', '.dot 1', '.genesis 1', '.numen 5', '.pool 1']),
}

export const BySuffix: StoryObj = {
    ...usernamesPageStory(SUFFIXED, {authorities: SUFFIX_AUTHORITIES, suffix: 'pool'}),
    play: async ({canvasElement}) => expect(within(canvasElement).getByRole('combobox', {name: 'Authority'})).toHaveTextContent('.pool'),
}

// a suffix no authority holds leaves the list on every suffix
export const UnknownSuffix: StoryObj = {
    ...usernamesPageStory(SUFFIXED, {authorities: SUFFIX_AUTHORITIES, suffix: 'gone'}),
    play: async ({canvasElement}) => expect(within(canvasElement).getByRole('combobox', {name: 'Authority'})).toHaveTextContent('All'),
}

// every status is listed even when its count is zero
export const EveryStatus: StoryObj = {
    ...usernamesPageStory(EVERY_USERNAME, {authorities: SUFFIX_AUTHORITIES}),
    play: async ({canvasElement}) => expect(await filterOptions(canvasElement, 'Status')).toEqual(['[All 7]', 'Active 5', 'Pending 1', 'Unbinding 1']),
}

export const ByStatus: StoryObj = {
    ...usernamesPageStory(EVERY_USERNAME, {authorities: SUFFIX_AUTHORITIES, status: 'Pending'}),
    play: async ({canvas, canvasElement}) => {
        expect(within(canvasElement).getByRole('combobox', {name: 'Status'})).toHaveTextContent('Pending')
        const rows = [...(await canvas.findAllByRole('row'))].slice(1)
        expect(rows.map(r => r.querySelector('td')!.textContent)).toEqual(['waiting.numen'])
    },
}

// status and suffix cross-filter each other's option counts
export const ByStatusAndSuffix: StoryObj = {
    ...usernamesPageStory(EVERY_USERNAME, {authorities: SUFFIX_AUTHORITIES, status: 'Unbinding', suffix: 'pool'}),
    play: async ({canvasElement}) => {
        expect(within(canvasElement).getByRole('combobox', {name: 'Status'})).toHaveTextContent('Unbinding')
        expect(within(canvasElement).getByRole('combobox', {name: 'Authority'})).toHaveTextContent('.pool')
        expect(await filterOptions(canvasElement, 'Status')).toEqual(['All 1', 'Active 0', 'Pending 0', '[Unbinding 1]'])
    },
}

export const UnknownStatus: StoryObj = {
    ...usernamesPageStory(EVERY_USERNAME, {authorities: EVERY_AUTHORITY, status: 'Bogus'}),
    play: async ({canvasElement}) => expect(within(canvasElement).getByRole('combobox', {name: 'Status'})).toHaveTextContent('All'),
}

export const Search: StoryObj = {
    ...usernamesPageStory([username('polaris.numen', NAMED_OWNER)], {q: 'polaris'}),
    play: async ({canvas}) => expect(canvas.getByPlaceholderText('Search username or account')).toHaveValue('polaris'),
}

export const NoMatch: StoryObj = {
    ...usernamesPageStory([], {q: 'polaris', suffix: 'numen', status: 'Active'}),
    play: async ({canvas}) => expect(canvas.getByText('No matching usernames.')).toBeInTheDocument(),
}
