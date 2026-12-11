import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {EVERY_PAYOUT, payout, payouts} from '../../../../../mock/fixtures/accounts.js'
import {numn} from '../../../../../mock/fixtures.js'
import {columnTexts, filterChips} from '../../../../.storybook/fit'
import {lastPage, pageMeta} from '../../../../.storybook/page'
import AccountPage from './page'
import {wellKnown, story, voting, summaries} from './page.stories.helpers'

export default {title: 'Pages/Account/Governance | Treasury', ...pageMeta(AccountPage), decorators: [wellKnown]}

// totals by source and a chip per source counting its payments
export const Totals: StoryObj = {
    ...story({account: voting(numn(1_000)), payouts: EVERY_PAYOUT}, {tab: 'treasury'}),
    play: async ({canvasElement}) => {
        expect(summaries(canvasElement)).toEqual([{'Total received': '≈28.6K NUMN', Spends: '22K NUMN', Bounties: '5,700 NUMN', 'Child bounties': '500 NUMN', 'Curator fees': '405 NUMN'}])
        expect(filterChips(canvasElement, 'Source')).toEqual(['[All 7]', 'Spends 2', 'Bounties 3', 'Child bounties 2'])
    },
}

export const Bounties: StoryObj = {
    ...story({account: voting(numn(1_000)), payouts: EVERY_PAYOUT}, {tab: 'treasury', source: 'Bounty'}),
    play: async ({canvasElement}) => {
        expect(filterChips(canvasElement, 'Source')).toEqual(['All 7', 'Spends 2', '[Bounties 3]', 'Child bounties 2'])
        expect(columnTexts(canvasElement, 'Source')).toEqual(['Bounty #3 · Wallet audit', 'Bounty #3 · Wallet audit', 'Bounty #2'])
    },
}

// a curator fee alone fills the tab, zero-count source chips drop, and a null bounty referendum falls back to —
export const CuratorOnly: StoryObj = {
    ...story({account: voting(numn(1_000)), payouts: [payout(0, 'Bounty', 'Curator', 380, {bounty: {index: 3, description: 'Wallet audit', referendum: null}})]}, {tab: 'treasury'}),
    play: async ({canvasElement}) => {
        expect(columnTexts(canvasElement, 'Role')).toEqual(['Curator'])
        expect(columnTexts(canvasElement, 'Referendum')).toEqual(['—'])
        expect(filterChips(canvasElement, 'Source')).toEqual(['[All 1]', 'Bounties 1'])
        expect(summaries(canvasElement)).toEqual([{'Total received': '380 NUMN', Spends: '0 NUMN', Bounties: '0 NUMN', 'Child bounties': '0 NUMN', 'Curator fees': '380 NUMN'}])
    },
}

// an active zero-count source chip stays visible while inactive zero-count chips drop and the table shows the filtered empty message
export const SourceFilteredEmpty: StoryObj = {
    ...story({account: voting(numn(1_000)), payouts: payouts(2)}, {tab: 'treasury', source: 'ChildBounty'}),
    play: async ({canvasElement}) => {
        expect(filterChips(canvasElement, 'Source')).toEqual(['All 2', 'Spends 2', '[Child bounties 0]'])
        expect(within(canvasElement).getByRole('table').querySelector('tbody td')!.textContent).toBe('No matching payments.')
    },
}

const manyPayouts = payouts(25)

export const Many = story({account: voting(numn(1_000)), payouts: manyPayouts}, {tab: 'treasury'})

export const LastPage = story({account: voting(numn(1_000)), payouts: manyPayouts}, {tab: 'treasury', page: lastPage(manyPayouts.length)})
