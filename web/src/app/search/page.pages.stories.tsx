import type {StoryObj} from '@storybook/nextjs-vite'
import {expect} from 'storybook/test'
import {expectFits} from '../../../.storybook/fit'
import {pageMeta} from '../../../.storybook/page'
import SearchPage from './page'
import {results} from './page.stories.helpers'

export default {title: 'Pages/Search/Pages', ...pageMeta(SearchPage)}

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
