import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {PEOPLE, chainInfo, numn} from '../../../../mock/fixtures.js'
import {all, cardsFit, expectFits, expectPagersFit} from '../../../.storybook/fit'
import {pageMeta} from '../../../.storybook/page'
import SearchPage from './page'
import {NOVA, results} from './page.stories.helpers'

export default {title: 'Pages/Search/Tracks', ...pageMeta(SearchPage)}

const MANY_TRACKS = Array.from({length: 25}, (_, i) => ({
    id: String(100 + i),
    index: 100 + i,
    name: `spender_tier_${String(i + 1).padStart(2, '0')}`,
    maxSpend: numn((i + 1) * 10_000),
}))

export const Empty: StoryObj = {
    ...results('nova', [PEOPLE[5]], [NOVA], {tab: 'tracks'}),
    play: all(cardsFit, async ({canvas}) => {
        await expect(canvas.getByText('None')).toBeVisible()
    }),
}

export const Many: StoryObj = {
    ...results('spender', [], [], {tab: 'tracks'}, [], [], [], {
        tracks: [
            {id: '30', index: 30, name: 'small_spender', maxSpend: numn(200_000)},
            {id: '0', index: 0, name: 'root', maxSpend: null},
        ],
    }),
    play: async ({canvasElement}) => {
        const links = [...canvasElement.querySelectorAll<HTMLAnchorElement>('a[href^="/governance?track="]')]
        expect(links.map(a => a.getAttribute('href'))).toEqual(['/governance?track=30', '/governance?track=0'])
        expect(links[0].querySelector('mark')?.textContent).toBe('Spender')
        expect(links[0].textContent).toContain('200K')
        expect(links[0].textContent).toContain(chainInfo.symbol)
        expect(links[0].children).toHaveLength(4)
        expect(links[1].textContent).toContain('Root')
        expect(links[1].textContent).not.toContain(chainInfo.symbol)
        expect(links[1].children).toHaveLength(3)
        expectFits(...links)
    },
}

export const PageTwo: StoryObj = {
    ...results('spender', [], [], {tab: 'tracks', page: '2'}, [], [], [], {
        tracks: MANY_TRACKS,
    }),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        const links = [...canvasElement.querySelectorAll<HTMLAnchorElement>('a[href^="/governance?track="]')]
        expect(links).toHaveLength(5)
        await expect(canvas.getByRole('link', {name: 'last page, page 2'})).toBeVisible()
        expectPagersFit(canvasElement)
        expectFits(...links)
    }),
}

export const EmptyPastLastPage: StoryObj = {
    ...results('spender', [], [], {tab: 'tracks', page: '99'}, [], [], [], {
        tracks: MANY_TRACKS,
    }),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('None')).toBeVisible()
        await expect(canvas.getByRole('link', {name: 'last page, page 2'})).toBeVisible()
        expect(within(canvas.getByRole('navigation', {name: 'pagination'})).queryByRole('link', {current: 'page'})).toBeNull()
        expectPagersFit(canvasElement)
    }),
}

export const LongNamesAndExtremeSpend: StoryObj = {
    ...results('spender', [PEOPLE[5]], [], {tab: 'tracks'}, [], [], [], {
        tracks: [
            {
                id: '999999',
                index: 999_999,
                name: 'superlongunbreakablespendertracknamewithoutunderscores',
                maxSpend: ((1n << 128n) - 1n).toString(),
            },
        ],
    }),
    play: all(cardsFit, async ({canvasElement}) => {
        const links = [...canvasElement.querySelectorAll<HTMLAnchorElement>('a[href^="/governance?track="]')]
        expect(links).toHaveLength(1)
        expectFits(...links)
    }),
}
