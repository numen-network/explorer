import type {StoryObj} from '@storybook/nextjs-vite'
import {expect} from 'storybook/test'
import {expectFits} from '../../../.storybook/fit'
import {pageMeta} from '../../../.storybook/page'
import SearchPage from './page'
import {results} from './page.stories.helpers'

export default {title: 'Pages/Search/Events', ...pageMeta(SearchPage)}

export const Many: StoryObj = {
    ...results('transfer', [], [], {tab: 'events'}, [], [], [], {
        eventKinds: [
            {id: 'Balances.Transfer', pallet: 'Balances', method: 'Transfer'},
            {id: 'Assets.Transferred', pallet: 'Assets', method: 'Transferred'},
        ],
        eventKindsConnection: {totalCount: 2},
    }),
    play: async ({canvasElement}) => {
        const links = [...canvasElement.querySelectorAll<HTMLAnchorElement>('a[href^="/events?"]')]
        expect(links.map(a => a.getAttribute('href'))).toEqual([
            '/events?pallet=Balances&method=Transfer',
            '/events?pallet=Assets&method=Transferred',
        ])
        expect(links.map(a => a.lastElementChild!.textContent)).toEqual(['Events', 'Events'])
        expect([...canvasElement.querySelectorAll('mark')].map(m => m.textContent?.toLowerCase())).toEqual(['transfer', 'transfer'])
        expectFits(...links)
    },
}
