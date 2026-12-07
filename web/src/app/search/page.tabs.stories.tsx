import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {PEOPLE, hashOf} from '../../../../mock/fixtures.js'
import {pageMeta} from '../../../.storybook/page'
import SearchPage from './page'
import {AUDIT_BOUNTY, GRANT_REF, NOVA, SCANNERS, SCAN_BOUNTIES, SCAN_REFERENDA, SCAN_TOKENS, WTMRS, bountyAt, results} from './page.stories.helpers'

export default {title: 'Pages/Search/Tabs', ...pageMeta(SearchPage)}

const nav = (root: HTMLElement) => within(within(root).getByRole('navigation', {name: 'Search'}))

// each non-empty tab counts every hit of its kind in tab order
export const EveryTab: StoryObj = {
    ...results('treasury', SCANNERS, SCAN_TOKENS, {}, [], SCAN_REFERENDA, SCAN_BOUNTIES, {
        preimages: [{id: '0000010000-00000-000001', hash: hashOf('preimage', 1), status: 'Unrequested', title: 'Treasury policy update', kind: 'Text'}],
        preimagesConnection: {totalCount: 1},
        callKinds: [{id: 'Treasury.spend', pallet: 'Treasury', method: 'spend'}],
        callKindsConnection: {totalCount: 1},
        eventKinds: [{id: 'Treasury.SpendApproved', pallet: 'Treasury', method: 'SpendApproved'}],
        eventKindsConnection: {totalCount: 1},
        tracks: [{id: '30', index: 30, name: 'small_spender', maxSpend: null}],
    }),
    play: async ({canvasElement}) => {
        const tabs = nav(canvasElement)
            .getAllByRole('link')
            .map(a => [new URL(a.getAttribute('href')!, 'http://x').searchParams.get('tab'), a.querySelector('[data-slot=badge]')!.textContent])
        expect(tabs.map(([slug]) => slug)).toEqual(['accounts', 'tokens', 'referenda', 'bounties', 'preimages', 'calls', 'events', 'tracks', 'runtime', 'charts', 'pages'])
        expect(tabs.slice(0, 8)).toEqual([
            ['accounts', '46'],
            ['tokens', '65'],
            ['referenda', '45'],
            ['bounties', '45'],
            ['preimages', '1'],
            ['calls', '1'],
            ['events', '1'],
            ['tracks', '1'],
        ])
    },
}

const opens = (tab: RegExp): StoryObj['play'] => async ({canvasElement}) => expect(nav(canvasElement).getByRole('link', {current: 'page'})).toHaveAccessibleName(tab)

// with hits on multiple tabs the page opens on the first non-empty tab
export const OpensOnAccounts: StoryObj = {...results('nova', [PEOPLE[5]], [NOVA], {}, [], [GRANT_REF], [AUDIT_BOUNTY]), play: opens(/^Accounts/)}

export const OpensOnTokens: StoryObj = {...results('wtmr', [], WTMRS, {}, [], [GRANT_REF]), play: opens(/^Tokens/)}

export const OpensOnReferenda: StoryObj = {...results('grants', [], [], {}, [], [GRANT_REF], [AUDIT_BOUNTY]), play: opens(/^Referenda/)}

export const OpensOnBounties: StoryObj = {...results('bounty', [], [], {}, [], [], [AUDIT_BOUNTY, bountyAt(6, 'Docs translation bounty')]), play: opens(/^Bounties/)}
