import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {PEOPLE, paged} from '../../../../mock/fixtures.js'
import {all, cardsFit, expectFits, expectPagersFit} from '../../../.storybook/fit'
import {pageMeta} from '../../../.storybook/page'
import SearchPage from './page'
import {NOVA, results} from './page.stories.helpers'

export default {title: 'Pages/Search/Events', ...pageMeta(SearchPage)}

const MANY_EVENTS = Array.from({length: 25}, (_, i) => ({
    id: `Balances.TransferVariant${String(i + 1).padStart(2, '0')}`,
    pallet: 'Balances',
    method: `TransferVariant${String(i + 1).padStart(2, '0')}`,
}))

export const Empty: StoryObj = {
    ...results('nova', [PEOPLE[5]], [NOVA], {tab: 'events'}),
    play: all(cardsFit, async ({canvas}) => {
        await expect(canvas.getByText('None')).toBeVisible()
    }),
}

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

export const PageTwo: StoryObj = {
    ...results('transfer', [], [], {tab: 'events', page: '2'}, [], [], [], {
        eventKinds: paged(MANY_EVENTS),
        eventKindsConnection: {totalCount: MANY_EVENTS.length},
    }),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        const links = [...canvasElement.querySelectorAll<HTMLAnchorElement>('a[href^="/events?"]')]
        expect(links).toHaveLength(5)
        await expect(canvas.getByRole('link', {name: 'last page, page 2'})).toBeVisible()
        expectPagersFit(canvasElement)
        expectFits(...links)
    }),
}

export const EmptyPastLastPage: StoryObj = {
    ...results('transfer', [], [], {tab: 'events', page: '99'}, [], [], [], {
        eventKinds: paged(MANY_EVENTS),
        eventKindsConnection: {totalCount: MANY_EVENTS.length},
    }),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('None')).toBeVisible()
        await expect(canvas.getByRole('link', {name: 'last page, page 2'})).toBeVisible()
        expect(within(canvas.getByRole('navigation', {name: 'pagination'})).queryByRole('link', {current: 'page'})).toBeNull()
        expectPagersFit(canvasElement)
    }),
}

export const LongNames: StoryObj = {
    ...results('transfer', [PEOPLE[5]], [], {tab: 'events'}, [], [], [], {
        eventKinds: [
            {
                id: 'SuperLongUnbreakablePalletName.TransferWithExtraordinarilyLongEventVariantName',
                pallet: 'SuperLongUnbreakablePalletName',
                method: 'TransferWithExtraordinarilyLongEventVariantName',
            },
        ],
        eventKindsConnection: {totalCount: 1},
    }),
    play: all(cardsFit, async ({canvasElement}) => {
        const links = [...canvasElement.querySelectorAll<HTMLAnchorElement>('a[href^="/events?"]')]
        expect(links).toHaveLength(1)
        expectFits(...links)
    }),
}
