import type {StoryObj} from '@storybook/nextjs-vite'
import {expect} from 'storybook/test'
import {expectFits} from '../../../.storybook/fit'
import {pageMeta} from '../../../.storybook/page'
import SearchPage from './page'
import {results} from './page.stories.helpers'

export default {title: 'Pages/Search/Charts', ...pageMeta(SearchPage)}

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
