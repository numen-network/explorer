import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {at, HEAD, person} from '../../../../mock/fixtures.js'
import {all, cardsFit, columnTexts, expectPagersFit} from '../../../.storybook/fit'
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

export const One: StoryObj = {
    ...authoritiesTab([authority('numen', NAMED_OWNER)]),
    play: all(cardsFit, async ({canvasElement}) => {
        expectPagersFit(canvasElement)
        expect(columnTexts(canvasElement, 'Suffix')).toEqual(['.numen'])
    }),
}

// every suffix links to the usernames tab filtered to that suffix
export const EveryCase: StoryObj = {
    ...authoritiesTab(EVERY_AUTHORITY),
    play: all(cardsFit, async ({canvas}) => {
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
    }),
}

const MANY_AUTHORITIES = Array.from({length: 45}, (_, i) => authority(`sfx${String(i).padStart(2, '0')}`, i % 2 ? bare(400 + i) : person(i), {addedBlock: HEAD - 50_000 + i * 100, addedAt: at(HEAD - 50_000 + i * 100)}))

const expectAuthoritiesPage =
    (pageNum: number, rowCount: number): StoryObj['play'] =>
    all(cardsFit, async ({canvas, canvasElement}) => {
        expect((await canvas.findAllByRole('row')).slice(1)).toHaveLength(rowCount)
        expectPagersFit(canvasElement)
        await expect(canvas.getByRole('link', {name: new RegExp(`page ${pageNum}$`)})).toHaveAttribute('aria-current', 'page')
        const pagerLinks = [...canvasElement.querySelectorAll<HTMLAnchorElement>('[data-slot=pagination] a[href]')]
        expect(pagerLinks.length).toBeGreaterThan(0)
        for (const a of pagerLinks) expect(new URL(a.getAttribute('href')!, 'http://x').searchParams.get('tab')).toBe('authorities')
    })

export const Many: StoryObj = {
    ...authoritiesTab(MANY_AUTHORITIES),
    play: expectAuthoritiesPage(1, 20),
}

export const Page2: StoryObj = {
    ...authoritiesTab(MANY_AUTHORITIES, {page: '2'}),
    play: expectAuthoritiesPage(2, 20),
}

export const LastPage: StoryObj = {
    ...authoritiesTab(MANY_AUTHORITIES, {page: lastPage(MANY_AUTHORITIES.length)}),
    play: expectAuthoritiesPage(3, 5),
}

export const Search: StoryObj = {
    ...authoritiesTab(EVERY_AUTHORITY, {q: '.numen', matchedAuthorities: [authority('numen', NAMED_OWNER)]}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        expect(canvas.getByPlaceholderText('Search suffix or authority')).toHaveValue('.numen')
        expect(columnTexts(canvasElement, 'Authority')).toEqual(['Polaris Guild'])
        expect(columnTexts(canvasElement, 'Suffix')).toEqual(['.numen'])
        expectPagersFit(canvasElement)
        const pagerLinks = [...canvasElement.querySelectorAll<HTMLAnchorElement>('[data-slot=pagination] a[href]')]
        expect(pagerLinks.length).toBeGreaterThan(0)
        for (const a of pagerLinks) {
            const params = new URL(a.getAttribute('href')!, 'http://x').searchParams
            expect(params.get('tab')).toBe('authorities')
            expect(params.get('q')).toBe('.numen')
        }
    }),
}

export const NoMatch: StoryObj = {
    ...authoritiesTab(EVERY_AUTHORITY, {q: 'missing', matchedAuthorities: []}),
    play: async ({canvas}) => {
        expect(canvas.getByText('No matching authorities.')).toBeInTheDocument()
        expect(canvas.getByPlaceholderText('Search suffix or authority')).toHaveValue('missing')
    },
}
