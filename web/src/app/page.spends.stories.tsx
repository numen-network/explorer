import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {HEAD, PEOPLE} from '../../../mock/fixtures.js'
import {spend} from '../../../mock/fixtures/governance.js'
import {expectDotsBetweenFacts, expectFits} from '../../.storybook/fit'
import {pageMeta, pageStory} from '../../.storybook/page'
import Home from './page'
import {NEAREST, UPCOMING, UPCOMING_SPENDS, expectLevel, expectReferendaFit, home, listCard, listRows, many, strips, viewAll} from './page.stories.helpers'

export default {title: 'Pages/Home/Spends', ...pageMeta(Home)}

const titled = (n: number, status: string, title: string | null = `Grant number ${n}`, traits: object = {}) => spend(n, status, {referendum: {index: 100 + n, title}, ...traits})
const spendsTab = (spends: object[]) => pageStory(home({...many, spends}), {searchParams: {tab: 'spends'}})
const badges = (root: HTMLElement) => listRows(root, 'Governance').map(row => row.querySelector('[data-slot=badge]')?.textContent)

export const Empty: StoryObj = {
    ...spendsTab([]),
    play: async ({canvasElement}) => expect(within(listCard(canvasElement, 'Governance')).getByText('No spends yet.')).toBeVisible(),
}

export const One: StoryObj = {
    ...spendsTab([titled(4, 'AssetSpendApproved', 'Wallet audit, second stage', {beneficiary: PEOPLE[2]})]),
    play: async ({canvasElement}) => {
        const [row] = listRows(canvasElement, 'Governance')
        expect(within(row).getByRole('link', {name: '#4'})).toHaveAttribute('href', '/referendum/104')
        expect(within(row).getByText('Wallet audit, second stage')).toBeVisible()
        expect(within(row).getByText('Spend')).toBeVisible()
        expect(within(row).getByRole('link', {name: '#104'})).toBeVisible()
        expect(within(row).getByText('Claimable')).toBeVisible()
        expect(row.querySelector('[data-slot=dot-row]')!.children).toHaveLength(3)
        expectDotsBetweenFacts(row)
    },
}

export const Many: StoryObj = {
    ...spendsTab([0, 1, 2, 3, 4].map(n => titled(n, 'Paid'))),
    play: async ({canvasElement}) => {
        expect(listRows(canvasElement, 'Governance')).toHaveLength(5)
        expect(viewAll(canvasElement, 'Governance')).toHaveAttribute('href', '/treasury')
    },
}

// every status, exact head-bound edge, and SpendProcessed paidAt branch mapped to its state at HEAD
const everyState = [
    titled(0, 'SpendApproved'),
    titled(1, 'Awarded'),
    titled(2, 'Removed'),
    titled(3, 'AssetSpendApproved', 'Grant number 3', {validFrom: HEAD + 1, expireAt: HEAD + 100}),
    titled(4, 'AssetSpendApproved', 'Grant number 4', {validFrom: HEAD, expireAt: HEAD + 1}),
    titled(5, 'AssetSpendApproved', 'Grant number 5', {validFrom: HEAD - 100, expireAt: HEAD}),
    titled(6, 'Paid'),
    titled(7, 'PaymentFailed'),
    titled(8, 'AssetSpendVoided'),
    titled(9, 'SpendProcessed', 'Grant number 9', {paidAt: HEAD - 10}),
    titled(10, 'SpendProcessed', 'Grant number 10', {paidAt: null}),
]

export const EveryState: StoryObj = {
    ...spendsTab(everyState),
    play: async ({canvasElement}) => {
        const rows = listRows(canvasElement, 'Governance')
        expect(badges(canvasElement)).toEqual(['Approved', 'Paid', 'Voided', 'Pending', 'Claimable', 'Expired', 'Paid', 'Failed', 'Voided', 'Paid', 'Expired'])
        expect(within(rows[0]).getByText('Local')).toBeVisible()
        expect(within(rows[3]).getByText('Spend')).toBeVisible()
        expectReferendaFit(canvasElement)
    },
}

// without a referendum the row names itself and links to /treasury; an untitled referendum still links to it
export const ReferendumFallbacks: StoryObj = {
    ...spendsTab([spend(1, 'Awarded', {referendum: null}), titled(2, 'Paid', null)]),
    play: async ({canvasElement}) => {
        const [noRef, untitled] = listRows(canvasElement, 'Governance')
        expect(within(noRef).getByText('Treasury spend #1')).toBeVisible()
        expect(within(noRef).getByRole('link', {name: '#1'})).toHaveAttribute('href', '/treasury')
        expect(within(noRef).getByText('Local')).toBeVisible()
        expect(within(noRef).queryByText(/^Referendum/)).toBeNull()
        expect(within(untitled).getByText('Treasury spend #2')).toBeVisible()
        expect(within(untitled).getByRole('link', {name: '#2'})).toHaveAttribute('href', '/referendum/102')
        expect(within(untitled).getByText('Spend')).toBeVisible()
        expect(within(untitled).getByRole('link', {name: '#102'})).toHaveAttribute('href', '/referendum/102')
    },
}

const extremeSpends = [
    spend(123_456, 'AssetSpendApproved', {
        amount: '199999999999999999999999',
        validFrom: HEAD - 600,
        expireAt: HEAD + 10_000,
        beneficiary: PEOPLE[7],
        referendum: {index: 123_456, title: 'Fund the multi-year protocol security audit and continuous formal verification program across every pallet'},
    }),
    spend(123_455, 'SpendApproved', {
        amount: '987654321000000000000000000',
        beneficiary: PEOPLE[8],
        referendum: null,
    }),
]

// the widest amount, title, and beneficiary name a home spend row carries
export const Extremes: StoryObj = {
    ...spendsTab(extremeSpends),
    play: async ({canvasElement}) => {
        expectReferendaFit(canvasElement)
        expectDotsBetweenFacts(listCard(canvasElement, 'Governance'))
    },
}

// the strips sit over the spends as they do over the referenda, and side by side both spends still fit
export const Deadlines: StoryObj = {
    ...pageStory(home({...many, spends: UPCOMING_SPENDS, upcoming: UPCOMING}), {searchParams: {tab: 'spends'}}),
    play: async ({canvasElement}) => {
        const card = listCard(canvasElement, 'Governance')
        expect(strips(canvasElement)).toEqual(NEAREST.slice(0, 3))
        expect(within(card).getByRole('button', {name: 'Show 4 more'})).toBeVisible()
        expectFits(card, ...card.querySelectorAll('.bg-muted'))
        expectLevel(canvasElement, 2, 2)
    },
}
