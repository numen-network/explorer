import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {matchRuntimeConstants} from '@/lib/searchCatalog'
import {PEOPLE} from '../../../../mock/fixtures.js'
import {all, cardsFit, expectFits, expectPagersFit} from '../../../.storybook/fit'
import {pageMeta} from '../../../.storybook/page'
import SearchPage from './page'
import {CHAIN, NOVA, results} from './page.stories.helpers'

export default {title: 'Pages/Search/Runtime', ...pageMeta(SearchPage)}

export const Empty: StoryObj = {
    ...results('nova', [PEOPLE[5]], [NOVA], {tab: 'runtime'}),
    play: all(cardsFit, async ({canvas}) => {
        await expect(canvas.getByText('None')).toBeVisible()
    }),
}

export const VersionsAndConstants: StoryObj = {
    ...results('treasury', [], [], {tab: 'runtime'}, [], [], [], {
        runtimeVersions: [{specVersion: 10200, specName: 'numen-treasury', firstBlock: 500_000}],
    }),
    play: async ({canvasElement}) => {
        const upgrade = canvasElement.querySelector<HTMLAnchorElement>('a[href="/runtime?tab=upgrades"]')
        expect(upgrade).not.toBeNull()
        expect(upgrade!.textContent).toContain('v10200')
        expect(upgrade!.textContent).toContain('Block #500,000')
        expect(upgrade!.querySelector('mark')?.textContent).toBe('treasury')
        const constants = [...canvasElement.querySelectorAll<HTMLAnchorElement>('a[href^="/runtime?pallet="]')]
        expect(constants).toHaveLength(Math.min(19, matchRuntimeConstants('treasury', CHAIN).length))
        const valueSpan = constants[0].lastElementChild as HTMLElement
        const wide = matchMedia('(width >= 40rem)').matches
        if (wide) expect(valueSpan).toBeVisible()
        else expect(valueSpan).not.toBeVisible()
        expectFits(upgrade!, ...constants)
    },
}

export const PageTwo: StoryObj = {
    ...results('max', [], [], {tab: 'runtime', page: '2'}),
    play: all(cardsFit, async ({canvasElement}) => {
        const total = matchRuntimeConstants('max', CHAIN).length
        expect(total).toBeGreaterThan(20)
        const constants = [...canvasElement.querySelectorAll<HTMLAnchorElement>('a[href^="/runtime?pallet="]')]
        expect(constants).toHaveLength(Math.min(20, total - 20))
        expectPagersFit(canvasElement)
        expectFits(...constants)
    }),
}

export const EmptyPastLastPage: StoryObj = {
    ...results('max', [], [], {tab: 'runtime', page: '99'}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('None')).toBeVisible()
        expect(within(canvas.getByRole('navigation', {name: 'pagination'})).queryByRole('link', {current: 'page'})).toBeNull()
        expectPagersFit(canvasElement)
    }),
}

export const LongSpecName: StoryObj = {
    ...results('numen', [PEOPLE[5]], [], {tab: 'runtime'}, [], [], [], {
        runtimeVersions: [
            {
                specVersion: 10200,
                specName: 'superlongunbreakablenumenruntimespecnamewithoutspaces',
                firstBlock: 987_654_321,
            },
        ],
    }),
    play: all(cardsFit, async ({canvasElement}) => {
        const links = [...canvasElement.querySelectorAll<HTMLAnchorElement>('[data-slot=card] a[href]')]
        expect(links.length).toBeGreaterThanOrEqual(1)
        expectFits(...links)
    }),
}
