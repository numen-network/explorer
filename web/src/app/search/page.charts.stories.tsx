import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {matchCharts} from '@/lib/searchCatalog'
import {PEOPLE} from '../../../../mock/fixtures.js'
import {all, cardsFit, expectFits, expectPagersFit} from '../../../.storybook/fit'
import {pageMeta} from '../../../.storybook/page'
import SearchPage from './page'
import {NOVA, results} from './page.stories.helpers'

export default {title: 'Pages/Search/Charts', ...pageMeta(SearchPage)}

export const Empty: StoryObj = {
    ...results('nova', [PEOPLE[5]], [NOVA], {tab: 'charts'}),
    play: all(cardsFit, async ({canvas}) => {
        await expect(canvas.getByText('None')).toBeVisible()
    }),
}

export const Many: StoryObj = {
    ...results('transfer', [], [], {tab: 'charts'}),
    play: async ({canvasElement}) => {
        const links = [...canvasElement.querySelectorAll<HTMLAnchorElement>('a[href^="/charts/"]')]
        expect(links.map(a => a.getAttribute('href'))).toEqual([
            '/charts/transfers',
            '/charts/transfers-total',
            '/charts/transfer-volume',
            '/charts/transfer-volume-total',
            '/charts/transferable-issuance',
        ])
        expect(links.map(l => l.querySelector('[data-slot=badge]')!.textContent)).toEqual(['Transfers', 'Transfers', 'Transfers', 'Transfers', 'Supply'])
        expect(links.every(l => l.querySelector('mark')?.textContent?.toLowerCase() === 'transfer')).toBe(true)
        expectFits(...links)
    },
}

export const PageTwo: StoryObj = {
    ...results('act', [], [], {tab: 'charts', size: '10', page: '2'}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        const total = matchCharts('act').length
        expect(total).toBeGreaterThan(10)
        const links = [...canvasElement.querySelectorAll<HTMLAnchorElement>('a[href^="/charts/"]')]
        expect(links).toHaveLength(Math.min(10, total - 10))
        await expect(canvas.getByRole('link', {name: `last page, page ${Math.ceil(total / 10)}`})).toBeVisible()
        expectPagersFit(canvasElement)
        expectFits(...links)
    }),
}

export const EmptyPastLastPage: StoryObj = {
    ...results('transfer', [], [], {tab: 'charts', page: '99'}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('None')).toBeVisible()
        expect(within(canvas.getByRole('navigation', {name: 'pagination'})).queryByRole('link', {current: 'page'})).toBeNull()
        expectPagersFit(canvasElement)
    }),
}
