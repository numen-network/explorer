import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {PEOPLE, paged} from '../../../../mock/fixtures.js'
import {all, cardsFit, expectFits, expectPagersFit} from '../../../.storybook/fit'
import {pageMeta} from '../../../.storybook/page'
import SearchPage from './page'
import {NOVA, results} from './page.stories.helpers'

export default {title: 'Pages/Search/Calls', ...pageMeta(SearchPage)}

const MANY_CALLS = Array.from({length: 25}, (_, i) => ({
    id: `Balances.transfer_variant_${String(i + 1).padStart(2, '0')}`,
    pallet: 'Balances',
    method: `transfer_variant_${String(i + 1).padStart(2, '0')}`,
}))

export const Empty: StoryObj = {
    ...results('nova', [PEOPLE[5]], [NOVA], {tab: 'calls'}),
    play: all(cardsFit, async ({canvas}) => {
        await expect(canvas.getByText('None')).toBeVisible()
    }),
}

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

export const PageTwo: StoryObj = {
    ...results('transfer', [], [], {tab: 'calls', page: '2'}, [], [], [], {
        callKinds: paged(MANY_CALLS),
        callKindsConnection: {totalCount: MANY_CALLS.length},
    }),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        const links = [...canvasElement.querySelectorAll<HTMLAnchorElement>('a[href^="/extrinsics?"]')]
        expect(links).toHaveLength(5)
        await expect(canvas.getByRole('link', {name: 'last page, page 2'})).toBeVisible()
        expectPagersFit(canvasElement)
        expectFits(...links)
    }),
}

export const EmptyPastLastPage: StoryObj = {
    ...results('transfer', [], [], {tab: 'calls', page: '99'}, [], [], [], {
        callKinds: paged(MANY_CALLS),
        callKindsConnection: {totalCount: MANY_CALLS.length},
    }),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('None')).toBeVisible()
        await expect(canvas.getByRole('link', {name: 'last page, page 2'})).toBeVisible()
        expect(within(canvas.getByRole('navigation', {name: 'pagination'})).queryByRole('link', {current: 'page'})).toBeNull()
        expectPagersFit(canvasElement)
    }),
}

export const LongNames: StoryObj = {
    ...results('transfer', [PEOPLE[5]], [], {tab: 'calls'}, [], [], [], {
        callKinds: [
            {
                id: 'SuperLongUnbreakablePalletName.transfer_with_extraordinarily_long_method_identifier_name',
                pallet: 'SuperLongUnbreakablePalletName',
                method: 'transfer_with_extraordinarily_long_method_identifier_name',
            },
        ],
        callKindsConnection: {totalCount: 1},
    }),
    play: all(cardsFit, async ({canvasElement}) => {
        const links = [...canvasElement.querySelectorAll<HTMLAnchorElement>('a[href^="/extrinsics?"]')]
        expect(links).toHaveLength(1)
        expectFits(...links)
    }),
}
