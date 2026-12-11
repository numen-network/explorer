import type {StoryObj} from '@storybook/nextjs-vite'
import {expect} from 'storybook/test'
import {expectFits} from '../../../.storybook/fit'
import {pageMeta} from '../../../.storybook/page'
import SearchPage from './page'
import {results} from './page.stories.helpers'

export default {title: 'Pages/Search/Calls', ...pageMeta(SearchPage)}

export const Many: StoryObj = {
    ...results('transfer', [], [], {tab: 'calls'}, [], [], [], {
        callKinds: [
            {id: 'Balances.transfer_allow_death', pallet: 'Balances', method: 'transfer_allow_death'},
            {id: 'Balances.transfer_keep_alive', pallet: 'Balances', method: 'transfer_keep_alive'},
        ],
        callKindsConnection: {totalCount: 2},
    }),
    play: async ({canvasElement}) => {
        const links = [...canvasElement.querySelectorAll<HTMLAnchorElement>('a[href^="/extrinsics?"]')]
        expect(links.map(a => a.getAttribute('href'))).toEqual([
            '/extrinsics?pallet=Balances&method=transfer_allow_death',
            '/extrinsics?pallet=Balances&method=transfer_keep_alive',
        ])
        expect(links.map(a => a.lastElementChild!.textContent)).toEqual(['Extrinsics', 'Extrinsics'])
        expect([...canvasElement.querySelectorAll('mark')].map(m => m.textContent?.toLowerCase())).toEqual(['transfer', 'transfer'])
        expectFits(...links)
    },
}
