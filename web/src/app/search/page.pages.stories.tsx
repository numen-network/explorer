import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {PEOPLE} from '../../../../mock/fixtures.js'
import {all, cardsFit, expectFits, expectPagersFit} from '../../../.storybook/fit'
import {pageMeta} from '../../../.storybook/page'
import SearchPage from './page'
import {NOVA, results} from './page.stories.helpers'

export default {title: 'Pages/Search/Pages', ...pageMeta(SearchPage)}

export const Empty: StoryObj = {
    ...results('nova', [PEOPLE[5]], [NOVA], {tab: 'pages'}),
    play: all(cardsFit, async ({canvas}) => {
        await expect(canvas.getByText('None')).toBeVisible()
    }),
}

export const Many: StoryObj = {
    ...results('runtime', [], [], {tab: 'pages'}),
    play: async ({canvasElement}) => {
        const links = [...canvasElement.querySelectorAll<HTMLAnchorElement>('[data-slot=card] a[href]')]
        expect(links.map(a => a.getAttribute('href'))).toEqual(['/runtime', '/runtime?tab=upgrades'])
        expect(links.map(l => l.children[1].textContent)).toEqual(['Runtime Constants', 'Runtime Upgrades'])
        expect(links.map(l => l.lastElementChild!.textContent)).toEqual(['Chain', 'Chain'])
        expect(links.map(l => l.querySelector('mark')?.textContent)).toEqual(['Runtime', 'Runtime'])
        expectFits(...links)
    },
}

export const EmptyPastLastPage: StoryObj = {
    ...results('runtime', [], [], {tab: 'pages', page: '99'}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('None')).toBeVisible()
        expect(within(canvas.getByRole('navigation', {name: 'pagination'})).queryByRole('link', {current: 'page'})).toBeNull()
        expectPagersFit(canvasElement)
    }),
}
