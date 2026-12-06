import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {PEOPLE} from '../../../../mock/fixtures.js'
import {pageMeta} from '../../../.storybook/page'
import SearchPage from './page'
import {AUDIT_BOUNTY, GRANT_REF, NOVA, SCANNERS, SCAN_BOUNTIES, SCAN_REFERENDA, SCAN_TOKENS, WTMRS, bountyAt, results} from './page.stories.helpers'

export default {title: 'Pages/Search/Tabs', ...pageMeta(SearchPage)}

const nav = (root: HTMLElement) => within(within(root).getByRole('navigation', {name: 'Search'}))

// each tab counts every hit of its kind
export const EveryTab: StoryObj = {
    ...results('scan', SCANNERS, SCAN_TOKENS, {}, [], SCAN_REFERENDA, SCAN_BOUNTIES),
    play: async ({canvasElement}) =>
        expect(nav(canvasElement).getAllByRole('link').map(a => [new URL(a.getAttribute('href')!, 'http://x').searchParams.get('tab'), a.querySelector('[data-slot=badge]')!.textContent])).toEqual([
            ['accounts', '45'],
            ['tokens', '65'],
            ['referenda', '45'],
            ['bounties', '45'],
        ]),
}

const opens = (tab: RegExp): StoryObj['play'] => async ({canvasElement}) => expect(nav(canvasElement).getByRole('link', {current: 'page'})).toHaveAccessibleName(tab)

// with hits on multiple tabs the page opens on the first non-empty tab
export const OpensOnAccounts: StoryObj = {...results('nova', [PEOPLE[5]], [NOVA], {}, [], [GRANT_REF], [AUDIT_BOUNTY]), play: opens(/^Accounts/)}

export const OpensOnTokens: StoryObj = {...results('wtmr', [], WTMRS, {}, [], [GRANT_REF]), play: opens(/^Tokens/)}

export const OpensOnReferenda: StoryObj = {...results('grants', [], [], {}, [], [GRANT_REF], [AUDIT_BOUNTY]), play: opens(/^Referenda/)}

export const OpensOnBounties: StoryObj = {...results('bounty', [], [], {}, [], [], [AUDIT_BOUNTY, bountyAt(6, 'Docs translation bounty')]), play: opens(/^Bounties/)}
