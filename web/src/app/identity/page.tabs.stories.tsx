import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {pageMeta} from '../../../.storybook/page'
import IdentityPage from './page'
import {identities, WITH_SUBS} from './page.stories.helpers'

export default {title: 'Pages/Identity/Tabs', ...pageMeta(IdentityPage)}

const expectTabs =
    (activeHref: string): StoryObj['play'] =>
    async ({canvas}) => {
        const links = within(canvas.getByRole('navigation', {name: 'Identity'})).getAllByRole('link')
        expect(links.map(a => [a.getAttribute('href'), a.querySelector('[data-slot=badge]')!.textContent, a.getAttribute('aria-current')])).toEqual([
            ['/identity', '4', activeHref === '/identity' ? 'page' : null],
            ['/identity?tab=pending', '0', activeHref === '/identity?tab=pending' ? 'page' : null],
            ['/identity?tab=registrars', '3', activeHref === '/identity?tab=registrars' ? 'page' : null],
        ])
    }

// opened without a tab the page lands on Identities, and every tab counts its list
export const EveryTab: StoryObj = {
    ...identities(WITH_SUBS, {tab: ''}),
    play: expectTabs('/identity'),
}

export const PendingOpen: StoryObj = {
    ...identities(WITH_SUBS, {tab: 'pending'}),
    play: expectTabs('/identity?tab=pending'),
}

export const RegistrarsOpen: StoryObj = {
    ...identities(WITH_SUBS, {tab: 'registrars'}),
    play: expectTabs('/identity?tab=registrars'),
}

export const UnknownTabFallsBack: StoryObj = {
    ...identities(WITH_SUBS, {tab: 'bogus'}),
    play: expectTabs('/identity'),
}
