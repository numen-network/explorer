import type {StoryObj} from '@storybook/nextjs-vite'
import {expect} from 'storybook/test'
import {matchRuntimeConstants} from '@/lib/searchCatalog'
import {expectFits} from '../../../.storybook/fit'
import {pageMeta} from '../../../.storybook/page'
import SearchPage from './page'
import {CHAIN, results} from './page.stories.helpers'

export default {title: 'Pages/Search/Runtime', ...pageMeta(SearchPage)}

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
