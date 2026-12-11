import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {matchCharts, matchPages, matchRuntimeConstants} from '@/lib/searchCatalog'
import {PEOPLE, hashOf} from '../../../../mock/fixtures.js'
import {expectNamedNavs} from '../../../.storybook/fit'
import {pageMeta, pageStory} from '../../../.storybook/page'
import {sourcifyByAddress, sourcifyContracts} from '../../../.storybook/sourcify'
import SearchPage from './page'
import {AUDIT_BOUNTY, CHAIN, GRANT_REF, NOVA, SCANNERS, SCAN_BOUNTIES, SCAN_REFERENDA, SCAN_TOKENS, WTMRS, bountyAt, hexPrefixHits, hits, results} from './page.stories.helpers'

export default {title: 'Pages/Search/Tabs', ...pageMeta(SearchPage)}

const nav = (root: HTMLElement) => within(within(root).getByRole('navigation', {name: 'Search'}))

const tabBadges = (root: HTMLElement) =>
    nav(root)
        .getAllByRole('link')
        .map(a => [new URL(a.getAttribute('href')!, 'http://x').searchParams.get('tab'), a.querySelector('[data-slot=badge]')!.textContent])

const TREASURY_VAULT = '0x059e1b38e1d3e7daa5630a3c9aa2a81aab006423'

// each non-empty text-search tab counts every hit of its kind in tab order
export const EveryTab: StoryObj = {
    ...pageStory(
        hits(SCANNERS, SCAN_TOKENS, [], SCAN_REFERENDA, SCAN_BOUNTIES, {
            preimages: [{id: '0000010000-00000-000001', hash: hashOf('preimage', 1), status: 'Unrequested', title: 'Treasury policy update', kind: 'Text'}],
            preimagesConnection: {totalCount: 1},
            callKinds: [{id: 'Treasury.spend', pallet: 'Treasury', method: 'spend'}],
            callKindsConnection: {totalCount: 1},
            eventKinds: [{id: 'Treasury.SpendApproved', pallet: 'Treasury', method: 'SpendApproved'}],
            eventKindsConnection: {totalCount: 1},
            tracks: [{id: '30', index: 30, name: 'small_spender', maxSpend: null}],
            runtimeVersions: [{specVersion: 10200, specName: 'numen-treasury', firstBlock: 500_000}],
        }),
        {
            searchParams: {q: 'treasury'},
            msw: [
                sourcifyContracts([{address: TREASURY_VAULT, match: 'exact_match', matchId: '1'}]),
                sourcifyByAddress({
                    [TREASURY_VAULT]: {
                        body: {
                            compilation: {
                                name: 'TreasuryVault',
                                fullyQualifiedName: 'contracts/TreasuryVault.sol:TreasuryVault',
                            },
                        },
                    },
                }),
            ],
        }
    ),
    play: async ({canvasElement}) => {
        expect(tabBadges(canvasElement)).toEqual([
            ['accounts', '46'],
            ['tokens', '65'],
            ['contracts', '1'],
            ['referenda', '45'],
            ['bounties', '45'],
            ['preimages', '1'],
            ['calls', '1'],
            ['events', '1'],
            ['tracks', '1'],
            ['runtime', String(1 + matchRuntimeConstants('treasury', CHAIN).length)],
            ['charts', String(matchCharts('treasury').length)],
            ['pages', String(matchPages('treasury').length)],
        ])
        expect(nav(canvasElement).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Accounts/)
        expectNamedNavs(canvasElement)
    },
}

// hex-prefix search surfaces the Transactions tab alongside matching accounts, tokens, contracts, and preimages
export const HexPrefixTabs: StoryObj = {
    ...pageStory(
        hexPrefixHits({
            accounts: [PEOPLE[0]],
            accountsConnection: {totalCount: 1},
            tokens: [NOVA],
            tokensConnection: {totalCount: 1},
            evmAddresses: [{id: '0x123456' + '0'.repeat(34), isContract: true}],
            evmAddressesConnection: {totalCount: 1},
            preimages: [{id: '0000010000-00000-000001', hash: '0x123456' + 'a'.repeat(58), status: 'Unrequested', title: null, kind: 'Call'}],
            preimagesConnection: {totalCount: 1},
            evmTransactions: [
                {id: '0x123456' + 'b'.repeat(58), success: true, block: {height: 50001}, inputSelector: null},
                {id: '0x123456' + 'c'.repeat(58), success: false, block: {height: 50000}, inputSelector: null},
            ],
            evmTransactionsConnection: {totalCount: 2},
        }),
        {searchParams: {q: '0x123456', tab: 'transactions'}}
    ),
    play: async ({canvasElement}) => {
        expect(tabBadges(canvasElement)).toEqual([
            ['accounts', '1'],
            ['tokens', '1'],
            ['contracts', '1'],
            ['preimages', '1'],
            ['transactions', '2'],
        ])
        expect(nav(canvasElement).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Transactions/)
        expectNamedNavs(canvasElement)
    },
}

const opens = (tab: RegExp): StoryObj['play'] => async ({canvasElement}) => expect(nav(canvasElement).getByRole('link', {current: 'page'})).toHaveAccessibleName(tab)

// with hits on multiple tabs the page opens on the first non-empty tab
export const OpensOnAccounts: StoryObj = {...results('nova', [PEOPLE[5]], [NOVA], {}, [], [GRANT_REF], [AUDIT_BOUNTY]), play: opens(/^Accounts/)}

export const OpensOnTokens: StoryObj = {...results('wtmr', [], WTMRS, {}, [], [GRANT_REF]), play: opens(/^Tokens/)}

export const OpensOnReferenda: StoryObj = {...results('grants', [], [], {}, [], [GRANT_REF], [AUDIT_BOUNTY]), play: opens(/^Referenda/)}

export const OpensOnBounties: StoryObj = {...results('bounty', [], [], {}, [], [], [AUDIT_BOUNTY, bountyAt(6, 'Docs translation bounty')]), play: opens(/^Bounties/)}

export const RequestedEmptyTab: StoryObj = {
    ...results('nova', [PEOPLE[5]], [NOVA], {tab: 'bounties'}),
    play: async ({canvasElement}) => {
        expect(tabBadges(canvasElement)).toEqual([
            ['accounts', '1'],
            ['tokens', '1'],
            ['bounties', '0'],
        ])
        expect(nav(canvasElement).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Bounties/)
    },
}

export const UnknownTabFallsBack: StoryObj = {
    ...results('nova', [PEOPLE[5]], [NOVA], {tab: 'bogus'}),
    play: async ({canvasElement}) => {
        expect(tabBadges(canvasElement)).toEqual([
            ['accounts', '1'],
            ['tokens', '1'],
        ])
        expect(nav(canvasElement).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Accounts/)
    },
}
