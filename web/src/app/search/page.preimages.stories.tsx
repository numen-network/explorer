import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {shortHash} from '@/lib/format'
import {PEOPLE, hashOf, paged} from '../../../../mock/fixtures.js'
import {all, cardsFit, expectFits, expectPagersFit} from '../../../.storybook/fit'
import {pageMeta} from '../../../.storybook/page'
import SearchPage from './page'
import {NOVA, results} from './page.stories.helpers'

export default {title: 'Pages/Search/Preimages', ...pageMeta(SearchPage)}

const PREIMAGE_H1 = hashOf('preimage', 1)
const PREIMAGE_H2 = hashOf('preimage', 2)
const PREIMAGE_H3 = hashOf('preimage', 3)

const MANY_PREIMAGES = Array.from({length: 25}, (_, i) => ({
    id: `0000010000-00000-${String(i + 1).padStart(6, '0')}`,
    hash: hashOf('preimage-many', i),
    status: i % 3 === 0 ? 'Unrequested' : i % 3 === 1 ? 'Requested' : 'Cleared',
    title: `Treasury preimage ${String(i + 1).padStart(2, '0')}`,
    kind: 'Text',
}))

export const Empty: StoryObj = {
    ...results('nova', [PEOPLE[5]], [NOVA], {tab: 'preimages'}),
    play: all(cardsFit, async ({canvas}) => {
        await expect(canvas.getByText('None')).toBeVisible()
    }),
}

export const EveryStatus: StoryObj = {
    ...results('treasury', [], [], {tab: 'preimages'}, [], [], [], {
        preimages: [
            {id: '0000010000-00000-000001', hash: PREIMAGE_H1, status: 'Unrequested', title: 'Treasury report Q4', kind: 'Text'},
            {id: '0000010000-00000-000002', hash: PREIMAGE_H2, status: 'Requested', title: null, kind: 'Call'},
            {id: '0000010000-00000-000003', hash: PREIMAGE_H3, status: 'Cleared', title: 'Cleared treasury draft', kind: 'Text'},
        ],
        preimagesConnection: {totalCount: 3},
    }),
    play: async ({canvas, canvasElement}) => {
        const links = [...canvasElement.querySelectorAll<HTMLAnchorElement>('a[href^="/preimages?"]')]
        expect(links.map(a => a.getAttribute('href'))).toEqual([
            `/preimages?q=${PREIMAGE_H1}`,
            `/preimages?q=${PREIMAGE_H2}`,
            `/preimages?q=${PREIMAGE_H3}`,
        ])
        expect(canvas.getByText('Unrequested')).toBeVisible()
        expect(canvas.getByText('Requested')).toBeVisible()
        expect(canvas.getByText('Cleared')).toBeVisible()
        expect(links[0].querySelector('mark')?.textContent).toBe('Treasury')
        expect(links[1].querySelector('mark')).toBeNull()
        expect(links[1].children[1].textContent).toBe(shortHash(PREIMAGE_H2))
        expect(links[2].querySelector('mark')?.textContent).toBe('treasury')
        expectFits(...links)
    },
}

export const PageTwo: StoryObj = {
    ...results('treasury', [], [], {tab: 'preimages', page: '2'}, [], [], [], {
        preimages: paged(MANY_PREIMAGES),
        preimagesConnection: {totalCount: MANY_PREIMAGES.length},
    }),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        const links = [...canvasElement.querySelectorAll<HTMLAnchorElement>('a[href^="/preimages?"]')]
        expect(links.map(a => a.getAttribute('href'))).toEqual(MANY_PREIMAGES.slice(20).map(p => `/preimages?q=${p.hash}`))
        await expect(canvas.getByRole('link', {name: 'last page, page 2'})).toBeVisible()
        expectPagersFit(canvasElement)
        expectFits(...links)
    }),
}

export const EmptyPastLastPage: StoryObj = {
    ...results('treasury', [], [], {tab: 'preimages', page: '99'}, [], [], [], {
        preimages: paged(MANY_PREIMAGES),
        preimagesConnection: {totalCount: MANY_PREIMAGES.length},
    }),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('None')).toBeVisible()
        await expect(canvas.getByRole('link', {name: 'last page, page 2'})).toBeVisible()
        expect(within(canvas.getByRole('navigation', {name: 'pagination'})).queryByRole('link', {current: 'page'})).toBeNull()
        expectPagersFit(canvasElement)
    }),
}

export const LongTitles: StoryObj = {
    ...results('treasury', [], [], {tab: 'preimages'}, [], [], [], {
        preimages: [
            {
                id: '0000010000-00000-000099',
                hash: PREIMAGE_H1,
                status: 'Unrequested',
                title: 'superlongunbreakabletreasurypreimagetitlewithoutanyspacesanywhere',
                kind: 'Text',
            },
        ],
        preimagesConnection: {totalCount: 1},
    }),
    play: all(cardsFit, async ({canvasElement}) => {
        const links = [...canvasElement.querySelectorAll<HTMLAnchorElement>('a[href^="/preimages?"]')]
        expect(links).toHaveLength(1)
        expectFits(...links)
    }),
}
