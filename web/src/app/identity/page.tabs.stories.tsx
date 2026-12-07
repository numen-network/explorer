import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {pageMeta} from '../../../.storybook/page'
import IdentityPage from './page'
import {identities, WITH_SUBS} from './page.stories.helpers'

export default {title: 'Pages/Identity/Tabs', ...pageMeta(IdentityPage)}

// opened without a tab the page lands on Identities, and every tab counts its list
export const EveryTab: StoryObj = {
    ...identities(WITH_SUBS, {tab: ''}),
    play: async ({canvas}) => {
        const links = within(canvas.getByRole('navigation', {name: 'Identity'})).getAllByRole('link')
        expect(links.map(a => [a.getAttribute('href'), a.querySelector('[data-slot=badge]')!.textContent, a.getAttribute('aria-current')])).toEqual([
            ['/identity', '4', 'page'],
            ['/identity?tab=pending', '0', null],
            ['/identity?tab=registrars', '3', null],
        ])
    },
}
