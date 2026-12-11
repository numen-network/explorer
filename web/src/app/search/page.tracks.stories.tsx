import type {StoryObj} from '@storybook/nextjs-vite'
import {expect} from 'storybook/test'
import {chainInfo, numn} from '../../../../mock/fixtures.js'
import {expectFits} from '../../../.storybook/fit'
import {pageMeta} from '../../../.storybook/page'
import SearchPage from './page'
import {results} from './page.stories.helpers'

export default {title: 'Pages/Search/Tracks', ...pageMeta(SearchPage)}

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
