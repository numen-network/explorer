import type {StoryObj} from '@storybook/nextjs-vite'
import {expect} from 'storybook/test'
import {PEOPLE, acct, hashOf, identity, numn} from '../../../../mock/fixtures.js'
import {expectFits} from '../../../.storybook/fit'
import {pageMeta, pageStory} from '../../../.storybook/page'
import {sourcifyByAddress, sourcifyContracts} from '../../../.storybook/sourcify'
import SearchPage from './page'
import {AUDIT_BOUNTY, hits, results} from './page.stories.helpers'

export default {title: 'Pages/Search/Expanded', ...pageMeta(SearchPage)}

const VERIFIED_ADDR = '0x059e1b38e1d3e7daa5630a3c9aa2a81aab006423'

export const AccountSocialAndAuthorityMatches: StoryObj = {
    ...results(
        'polaris',
        [acct(301, identity('Signal Node', {discord: 'polaris_ops', email: 'ops@polaris.dev'}))],
        [],
        {tab: 'accounts'},
        [],
        [],
        [],
        {
            usernames: [{id: 'polaris-alt.numen', status: 'Pending', primary: false, owner: PEOPLE[2]}],
            usernameAuthorities: [{id: 'polaris', usernameCount: 14}],
        }
    ),
    play: async ({canvas, canvasElement}) => {
        expect(canvas.getByText('Signal Node')).toBeVisible()
        expect(canvas.getByText('Email')).toBeVisible()
        expect(canvas.getByText('Pending')).toBeVisible()
        expect(canvas.getByText('Authority')).toBeVisible()
        const rows = [...canvasElement.querySelectorAll<HTMLElement>('a[href^="/account/"], a[href^="/usernames"]')]
        expect(rows).toHaveLength(3)
        expectFits(...rows)
    },
}

export const ContractsAndVerifiedMatches: StoryObj = {
    ...pageStory(hits([], []), {
        searchParams: {q: 'hyperlane', tab: 'contracts'},
        msw: [
            sourcifyContracts([{address: VERIFIED_ADDR, match: 'exact_match', matchId: '1'}]),
            sourcifyByAddress({
                [VERIFIED_ADDR]: {
                    body: {
                        compilation: {
                            name: 'HyperlaneCustomRouter',
                            fullyQualifiedName: 'contracts/HyperlaneCustomRouter.sol:HyperlaneCustomRouter',
                        },
                    },
                },
            }),
        ],
    }),
    play: async ({canvasElement}) => {
        const rows = [...canvasElement.querySelectorAll<HTMLElement>('a[href^="/address/"]')]
        const texts = rows.map(r => r.textContent ?? '')
        expect(texts.some(t => t.includes('Hyperlane Bridge'))).toBe(true)
        expect(texts.some(t => t.includes('HyperlaneCustomRouter'))).toBe(true)
        expect(rows.length).toBeGreaterThanOrEqual(8)
        expectFits(...rows)
    },
}

export const BountiesWithChildBounties: StoryObj = {
    ...results('audit', [], [], {tab: 'bounties'}, [], [], [AUDIT_BOUNTY], {
        childBounties: [
            {
                id: '5-1',
                childIndex: 1,
                description: 'Runtime pallet audit milestone',
                value: numn(30_000),
                status: 'Active',
                parent: {index: 5, description: AUDIT_BOUNTY.description},
            },
        ],
        childBountiesConnection: {totalCount: 1},
    }),
    play: async ({canvas, canvasElement}) => {
        expect(canvas.getByText('Child')).toBeVisible()
        const links = [...canvasElement.querySelectorAll<HTMLAnchorElement>('a[href^="/bounty/"]')]
        expect(links.map(a => a.getAttribute('href'))).toEqual(['/bounty/5', '/bounty/5?tab=children'])
        expectFits(...links)
    },
}

export const CallsAndEvents: StoryObj = {
    ...results('transfer', [], [], {tab: 'calls'}, [], [], [], {
        callKinds: [
            {id: 'Balances.transfer_allow_death', pallet: 'Balances', method: 'transfer_allow_death'},
            {id: 'Balances.transfer_keep_alive', pallet: 'Balances', method: 'transfer_keep_alive'},
        ],
        callKindsConnection: {totalCount: 2},
        eventKinds: [{id: 'Balances.Transfer', pallet: 'Balances', method: 'Transfer'}],
        eventKindsConnection: {totalCount: 1},
    }),
    play: async ({canvasElement}) => {
        const links = [...canvasElement.querySelectorAll<HTMLAnchorElement>('a[href^="/extrinsics?"]')]
        expect(links.map(a => a.getAttribute('href'))).toEqual([
            '/extrinsics?pallet=Balances&method=transfer_allow_death',
            '/extrinsics?pallet=Balances&method=transfer_keep_alive',
        ])
        expectFits(...links)
    },
}

export const PreimagesTracksRuntimeChartsPages: StoryObj = {
    ...results('treasury', [], [], {tab: 'runtime'}, [], [], [], {
        preimages: [{id: '0000010000-00000-000001', hash: hashOf('preimage', 9), status: 'Unrequested', title: 'Treasury report Q4', kind: 'Text'}],
        preimagesConnection: {totalCount: 1},
        tracks: [{id: '30', index: 30, name: 'small_spender', maxSpend: numn(200_000)}],
    }),
    play: async ({canvasElement}) => {
        const links = [...canvasElement.querySelectorAll<HTMLAnchorElement>('a[href^="/runtime?"]')]
        expect(links.length).toBeGreaterThan(0)
        expectFits(...links)
    },
}
