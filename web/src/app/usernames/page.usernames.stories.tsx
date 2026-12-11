import type {StoryObj} from '@storybook/nextjs-vite'
import {getRouter} from '@storybook/nextjs-vite/navigation.mock'
import {expect, screen, waitFor, within} from 'storybook/test'
import {usernameFiltersUrl} from '@/lib/actionFilters'
import {ss58Encode} from '@/lib/ss58'
import {at, chainInfo, HEAD, person} from '../../../../mock/fixtures.js'
import {all, cardsFit, expectPagersFit, filterOptions} from '../../../.storybook/fit'
import {lastPage, pageMeta} from '../../../.storybook/page'
import UsernamesPage from './page'
import {EVERY_USERNAME, NAMED_OWNER, authority, bare, short, username, usernamesPageStory} from './page.stories.helpers'

export default {title: 'Pages/Usernames/Usernames', ...pageMeta(UsernamesPage)}

export const Empty: StoryObj = {
    ...usernamesPageStory([], {authorities: []}),
    play: async ({canvas, canvasElement}) => {
        expect(canvas.getByText('No usernames yet.')).toBeInTheDocument()
        expect(await filterOptions(canvasElement, 'Authority')).toEqual(['[All 0]'])
        expect(await filterOptions(canvasElement, 'Status')).toEqual(['[All 0]', 'Active 0', 'Pending 0', 'Unbinding 0'])
    },
}

export const One: StoryObj = {
    ...usernamesPageStory([username('polaris.numen', NAMED_OWNER)]),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        expectPagersFit(canvasElement)
        const rows = [...(await canvas.findAllByRole('row'))].slice(1)
        expect(rows).toHaveLength(1)
        expect(rows[0].querySelector('td')!.textContent).toBe('polaris.numenPrimary')
    }),
}

// the owner column names the owner by identity or address, never by the username beside it
export const EveryCase: StoryObj = {
    ...usernamesPageStory(EVERY_USERNAME),
    play: all(cardsFit, async ({canvas}) => {
        const rows = [...(await canvas.findAllByRole('row'))].slice(1).map(r => [...r.querySelectorAll('td')].map(td => td.textContent))
        expect(rows.map(([name, owner, , status, expires, provider, deposit]) => [name, owner, status, expires, provider, deposit])).toEqual([
            ['polaris.numenPrimary', 'Polaris Guild', 'Active', '—', 'Allocation', '—'],
            ['polarispool.numen', 'Polaris Guild', 'Active', '—', 'Deposit', '0.32 NUMN'],
            ['anon.numenPrimary', short(EVERY_USERNAME[2].owner), 'Active', '—', 'Allocation', '—'],
            ['waiting.numen', short(EVERY_USERNAME[3].owner), 'Pending', `#${(HEAD + 60_000).toLocaleString('en-US')}`, 'Allocation', '—'],
            ['leaving.poolPrimary', short(EVERY_USERNAME[4].owner), 'Unbinding', `#${(HEAD + 250_000).toLocaleString('en-US')}`, 'Deposit', '340,282,366,920,938,463,463.374607431768211455 NUMN'],
            ['legacy.dotPrimary', short(EVERY_USERNAME[5].owner), 'Active', '—', 'System', '—'],
            [`${'w'.repeat(27)}.numenPrimary`, short(EVERY_USERNAME[6].owner), 'Active', '—', 'Allocation', '—'],
        ])
    }),
}

const MANY_USERNAMES = Array.from({length: 45}, (_, i) =>
    username(`user${String(i).padStart(2, '0')}.numen`, i % 3 ? bare(300 + i) : person(i), {primary: i % 4 !== 1, grantedBlock: HEAD - 1_000 * (i + 1), grantedAt: at(HEAD - 1_000 * (i + 1))})
)

const expectUsernamesPage =
    (pageNum: number, rowCount: number): StoryObj['play'] =>
    all(cardsFit, async ({canvas, canvasElement}) => {
        expect((await canvas.findAllByRole('row')).slice(1)).toHaveLength(rowCount)
        expectPagersFit(canvasElement)
        await expect(canvas.getByRole('link', {name: new RegExp(`page ${pageNum}$`)})).toHaveAttribute('aria-current', 'page')
    })

export const Many: StoryObj = {
    ...usernamesPageStory(MANY_USERNAMES),
    play: expectUsernamesPage(1, 20),
}

export const Page2: StoryObj = {
    ...usernamesPageStory(MANY_USERNAMES, {page: '2'}),
    play: expectUsernamesPage(2, 20),
}

export const LastPage: StoryObj = {
    ...usernamesPageStory(MANY_USERNAMES, {page: lastPage(MANY_USERNAMES.length)}),
    play: expectUsernamesPage(3, 5),
}

// every status and authority suffix is listed even when its count is zero
const SUFFIXED = [...EVERY_USERNAME, username('genesis.genesis', bare(206))]
const SUFFIX_AUTHORITIES = [authority('dot', bare(212)), authority('genesis', bare(210)), authority('numen', NAMED_OWNER), authority('pool', bare(213))]

export const EveryFilterOption: StoryObj = {
    ...usernamesPageStory(
        SUFFIXED.filter(u => u.status !== 'Pending'),
        {authorities: [...SUFFIX_AUTHORITIES, authority('spent', bare(211), {allocation: 0, usernameCount: 0})]}
    ),
    play: async ({canvasElement}) => {
        expect(await filterOptions(canvasElement, 'Status')).toEqual(['[All 7]', 'Active 6', 'Pending 0', 'Unbinding 1'])
        expect(await filterOptions(canvasElement, 'Authority')).toEqual(['[All 7]', '.dot 1', '.genesis 1', '.numen 4', '.pool 1', '.spent 0'])
    },
}

export const BySuffix: StoryObj = {
    ...usernamesPageStory(SUFFIXED, {authorities: SUFFIX_AUTHORITIES, suffix: 'pool'}),
    play: async ({canvas, canvasElement}) => {
        expect(within(canvasElement).getByRole('combobox', {name: 'Authority'})).toHaveTextContent('.pool')
        const rows = [...(await canvas.findAllByRole('row'))].slice(1)
        expect(rows.map(r => r.querySelector('td')!.textContent)).toEqual(['leaving.poolPrimary'])
        const pagerLinks = [...canvasElement.querySelectorAll<HTMLAnchorElement>('[data-slot=pagination] a[href]')]
        expect(pagerLinks.length).toBeGreaterThan(0)
        for (const a of pagerLinks) expect(new URL(a.getAttribute('href')!, 'http://x').searchParams.get('suffix')).toBe('pool')
    },
}

export const ByStatus: StoryObj = {
    ...usernamesPageStory(EVERY_USERNAME, {authorities: SUFFIX_AUTHORITIES, status: 'Pending'}),
    play: async ({canvas, canvasElement}) => {
        expect(within(canvasElement).getByRole('combobox', {name: 'Status'})).toHaveTextContent('Pending')
        const rows = [...(await canvas.findAllByRole('row'))].slice(1)
        expect(rows.map(r => r.querySelector('td')!.textContent)).toEqual(['waiting.numen'])
        const pagerLinks = [...canvasElement.querySelectorAll<HTMLAnchorElement>('[data-slot=pagination] a[href]')]
        expect(pagerLinks.length).toBeGreaterThan(0)
        for (const a of pagerLinks) expect(new URL(a.getAttribute('href')!, 'http://x').searchParams.get('status')).toBe('Pending')
    },
}

// status and suffix cross-filter each other's option counts
export const ByStatusAndSuffix: StoryObj = {
    ...usernamesPageStory(EVERY_USERNAME, {authorities: SUFFIX_AUTHORITIES, status: 'Unbinding', suffix: 'pool'}),
    play: async ({canvas, canvasElement}) => {
        expect(within(canvasElement).getByRole('combobox', {name: 'Status'})).toHaveTextContent('Unbinding')
        expect(within(canvasElement).getByRole('combobox', {name: 'Authority'})).toHaveTextContent('.pool')
        const rows = [...(await canvas.findAllByRole('row'))].slice(1)
        expect(rows.map(r => r.querySelector('td')!.textContent)).toEqual(['leaving.poolPrimary'])
        expect(await filterOptions(canvasElement, 'Status')).toEqual(['All 1', 'Active 0', 'Pending 0', '[Unbinding 1]'])
        expect(await filterOptions(canvasElement, 'Authority')).toEqual(['All 1', '.dot 0', '.genesis 0', '.numen 0', '[.pool 1]'])
    },
}

// unrecognized suffix and status query values both fall back to All
export const UnknownFilters: StoryObj = {
    ...usernamesPageStory(SUFFIXED, {authorities: SUFFIX_AUTHORITIES, suffix: 'gone', status: 'Bogus'}),
    play: async ({canvas, canvasElement}) => {
        expect(within(canvasElement).getByRole('combobox', {name: 'Status'})).toHaveTextContent('All')
        expect(within(canvasElement).getByRole('combobox', {name: 'Authority'})).toHaveTextContent('All')
        expect((await canvas.findAllByRole('row')).slice(1)).toHaveLength(SUFFIXED.length)
    },
}

const SEARCH_USERNAMES = [
    ...Array.from({length: 22}, (_, i) => username(`polaris${String(i).padStart(2, '0')}.numen`, NAMED_OWNER, {grantedBlock: HEAD - 1_000 * (i + 1), grantedAt: at(HEAD - 1_000 * (i + 1))})),
    username('other.pool', bare(220)),
    username('other.dot', bare(221)),
]

export const Search: StoryObj = {
    ...usernamesPageStory(SEARCH_USERNAMES, {authorities: SUFFIX_AUTHORITIES, q: 'polaris'}),
    play: async ({canvas, canvasElement, userEvent}) => {
        const router = getRouter()
        expect(canvas.getByPlaceholderText('Search username or account')).toHaveValue('polaris')
        const rows = [...(await canvas.findAllByRole('row'))].slice(1)
        expect(rows).toHaveLength(20)
        expect(canvas.queryByText('other.pool')).toBeNull()
        expectPagersFit(canvasElement)
        await expect(canvas.getByRole('link', {name: /page 2$/})).toHaveAttribute('href', '/usernames?q=polaris&page=2&size=20')

        await userEvent.click(within(canvasElement).getByRole('combobox', {name: 'Status'}))
        await userEvent.click(await screen.findByRole('option', {name: /^Active/}))
        await expect(router.push).toHaveBeenLastCalledWith(usernameFiltersUrl('/usernames', {q: 'polaris', status: 'Active'}), {scroll: false})
        await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull())

        await userEvent.click(within(canvasElement).getByRole('combobox', {name: 'Authority'}))
        await userEvent.click(await screen.findByRole('option', {name: /^\.numen/}))
        await expect(router.push).toHaveBeenLastCalledWith(usernameFiltersUrl('/usernames', {q: 'polaris', suffix: 'numen'}), {scroll: false})
        await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull())
    },
}

export const SearchAddress: StoryObj = {
    ...usernamesPageStory(EVERY_USERNAME, {authorities: SUFFIX_AUTHORITIES, q: ss58Encode(NAMED_OWNER.id, chainInfo.ss58)}),
    play: async ({canvas, canvasElement}) => {
        const addr = ss58Encode(NAMED_OWNER.id, chainInfo.ss58)
        expect(canvas.getByPlaceholderText('Search username or account')).toHaveValue(addr)
        const rows = [...(await canvas.findAllByRole('row'))].slice(1)
        expect(rows.map(r => r.querySelector('td')!.textContent)).toEqual(['polaris.numenPrimary', 'polarispool.numen'])
        expect(await filterOptions(canvasElement, 'Status')).toEqual(['[All 2]', 'Active 2', 'Pending 0', 'Unbinding 0'])
    },
}

// combining Pending with .pool narrows counts to zero while keeping both filters selected
export const NoMatch: StoryObj = {
    ...usernamesPageStory(EVERY_USERNAME, {authorities: SUFFIX_AUTHORITIES, suffix: 'pool', status: 'Pending'}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        expect(within(canvasElement).getByRole('combobox', {name: 'Status'})).toHaveTextContent('Pending')
        expect(within(canvasElement).getByRole('combobox', {name: 'Authority'})).toHaveTextContent('.pool')
        expect(await filterOptions(canvasElement, 'Status')).toEqual(['All 1', 'Active 0', '[Pending 0]', 'Unbinding 1'])
        expect(await filterOptions(canvasElement, 'Authority')).toEqual(['All 1', '.dot 0', '.genesis 0', '.numen 1', '[.pool 0]'])
        expect(canvas.getByText('No matching usernames.')).toBeInTheDocument()
    }),
}

export const EmptyPastLastPage: StoryObj = {
    ...usernamesPageStory(MANY_USERNAMES, {page: '99'}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        expect(canvas.getByText('No usernames yet.')).toBeInTheDocument()
        expectPagersFit(canvasElement)
    }),
}
