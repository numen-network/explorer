import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {MAX_U128, PLANCK} from '../../../../mock/fixtures/accounts.js'
import {acct, numn, PEOPLE} from '../../../../mock/fixtures.js'
import {columnTexts, expectAddressForm, expectFits, expectPagersFit} from '../../../.storybook/fit'
import {pageMeta} from '../../../.storybook/page'
import AccountsPage from './page'
import {lockedRow, lockedStory, wellKnown} from './page.stories.helpers'

export default {title: 'Pages/Accounts/Locked', ...pageMeta(AccountsPage), decorators: [wellKnown]}

export const Empty: StoryObj = {
    ...lockedStory([], {total: 0, totalLocked: '0'}),
    play: async ({canvas}) => {
        await expect(canvas.getByText('No locked accounts.')).toBeVisible()
        await expect(canvas.queryByText('Top Accounts by NUMN Locked')).not.toBeInTheDocument()
    },
}

export const One: StoryObj = {
    ...lockedStory([lockedRow(PEOPLE[0], {locked: numn(2_124_000)})], {total: 1, totalLocked: numn(2_124_000)}),
    play: async ({canvas}) => {
        await expect(canvas.getByText('Top Accounts by NUMN Locked')).toBeVisible()
        await expect(canvas.queryByText('All other accounts')).not.toBeInTheDocument()
    },
}

// exact top-5 cap fills the ring without pooling into "All other accounts"
const FIVE_LOCKED = [
    lockedRow(PEOPLE[0], {locked: numn(3_000_000), balance: numn(3_100_000)}),
    lockedRow(PEOPLE[1], {locked: numn(2_000_000), balance: numn(2_000_000)}),
    lockedRow(PEOPLE[3], {locked: numn(1_500_000), balance: numn(1_600_000)}),
    lockedRow(PEOPLE[4], {locked: numn(1_000_000), balance: numn(1_250_000)}),
    lockedRow(acct(31), {locked: numn(500_000), balance: numn(600_000)}),
]

export const Few: StoryObj = {
    ...lockedStory(FIVE_LOCKED, {total: 5, totalLocked: numn(8_000_000)}),
    play: async ({canvas}) => {
        const items = within(canvas.getByRole('list', {name: 'Top Accounts by NUMN Locked'})).getAllByRole('listitem')
        expect(items).toHaveLength(5)
        await expect(canvas.queryByText('All other accounts')).not.toBeInTheDocument()
    },
}

// a sixth account crosses the top-5 cap and creates the pooled "All other accounts" slice
export const SixAccounts: StoryObj = {
    ...lockedStory([...FIVE_LOCKED, lockedRow(acct(32), {locked: numn(250_000), balance: numn(300_000)})], {total: 6, totalLocked: numn(8_250_000)}),
    play: async ({canvas}) => {
        const items = within(canvas.getByRole('list', {name: 'Top Accounts by NUMN Locked'})).getAllByRole('listitem')
        expect(items).toHaveLength(6)
        await expect(canvas.getByText('All other accounts')).toBeVisible()
    },
}

const MANY_LOCKED = Array.from({length: 25}, (_, i) =>
    lockedRow(i % 2 === 0 && i / 2 < PEOPLE.length ? PEOPLE[i / 2] : acct(40 + i), {
        locked: numn(Math.round(3_000_000 / (i + 1))),
        frozen: numn(Math.round(3_000_000 / (i + 1))),
        reserved: i % 3 === 0 ? numn(15.5) : '0',
        balance: numn(Math.round(3_200_000 / (i + 1))),
    })
)

export const Many: StoryObj = {
    ...lockedStory(MANY_LOCKED, {total: 649, totalLocked: numn(52_530_589)}),
    play: async ({canvas, canvasElement}) => {
        const [ring, table] = canvasElement.querySelectorAll('[data-slot=card]')
        expectFits(ring, table)
        expectAddressForm(table)
        expectPagersFit(canvasElement)
        await expect(canvas.getByText('All other accounts')).toBeVisible()
    },
}

export const Page2: StoryObj = {
    ...lockedStory(MANY_LOCKED, {total: 25, totalLocked: numn(52_530_589), searchParams: {tab: 'locked', page: '2'}}),
    play: async ({canvas, canvasElement}) => {
        const [ring, table] = canvasElement.querySelectorAll('[data-slot=card]')
        expectFits(ring, table)
        expectAddressForm(table)
        expectPagersFit(canvasElement)
        expect(columnTexts(table as HTMLElement, '#')).toEqual(['21', '22', '23', '24', '25'])
        const ringList = canvas.getByRole('list', {name: 'Top Accounts by NUMN Locked'})
        expect(within(ringList).getAllByRole('listitem')).toHaveLength(6)
        await expect(within(ringList).getByText('Polaris Guild')).toBeVisible()
        await expect(within(ringList).getByText('Orbit Labs')).toBeVisible()
        await expect(within(ringList).getByText('All other accounts')).toBeVisible()
        await expect(canvas.getByRole('link', {name: /page 2$/})).toHaveAttribute('aria-current', 'page')
        const pagerLinks = [...canvasElement.querySelectorAll<HTMLAnchorElement>('[data-slot=pagination] a[href]')]
        expect(pagerLinks.length).toBeGreaterThan(0)
        for (const a of pagerLinks) expect(new URL(a.getAttribute('href')!, 'http://x').searchParams.get('tab')).toBe('locked')
    },
}

// without daily stats, totalLocked falls back to zero, hiding the ring card and rendering em dashes in Percentage
export const ZeroTotalLocked: StoryObj = {
    ...lockedStory(
        [
            lockedRow(PEOPLE[0], {locked: numn(1_000_000), balance: numn(1_200_000)}),
            lockedRow(PEOPLE[1], {locked: numn(500_000), balance: numn(600_000)}),
        ],
        {total: 2, totalLocked: null}
    ),
    play: async ({canvas, canvasElement}) => {
        await expect(canvas.queryByText('Top Accounts by NUMN Locked')).not.toBeInTheDocument()
        expect(columnTexts(canvasElement, 'Percentage')).toEqual(['—', '—'])
    },
}

// an account whose reserved deposits exceed its frozen locks still ranks by full locked balance
export const ReservedDominant: StoryObj = {
    ...lockedStory(
        [
            lockedRow(PEOPLE[0], {locked: numn(1_000_000), frozen: numn(1_000_000), reserved: numn(15.66), balance: numn(1_194_499)}),
            lockedRow(PEOPLE[1], {locked: numn(12_749.38), frozen: numn(1_679), reserved: numn(12_749.38), balance: numn(25_000)}),
        ],
        {total: 2, totalLocked: numn(1_012_749.38)}
    ),
    play: async ({canvasElement}) => {
        expect(columnTexts(canvasElement, 'Locked')).toEqual(['1M NUMN', '≈12.74K NUMN'])
        expect(columnTexts(canvasElement, 'Frozen')).toEqual(['1M NUMN', '1,679 NUMN'])
        expect(columnTexts(canvasElement, 'Reserved')).toEqual(['15.66 NUMN', '≈12.74K NUMN'])
    },
}

export const ExtremeNumbers: StoryObj = {
    ...lockedStory(
        [
            lockedRow(PEOPLE[7], {locked: MAX_U128, frozen: MAX_U128, reserved: '0', balance: MAX_U128}),
            lockedRow(acct(45), {locked: PLANCK, frozen: '0', reserved: '0', balance: numn(10)}),
        ],
        {total: 2, totalLocked: String(BigInt(MAX_U128) + BigInt(PLANCK))}
    ),
    play: async ({canvasElement}) => {
        const [ring, table] = canvasElement.querySelectorAll('[data-slot=card]')
        expectFits(ring, table)
        expect(columnTexts(canvasElement, 'Percentage')).toEqual(['99.99%', '<0.01%'])
    },
}

export const EmptyPastLastPage: StoryObj = {
    ...lockedStory(MANY_LOCKED, {total: 25, totalLocked: numn(52_530_589), searchParams: {tab: 'locked', page: '99'}}),
    play: async ({canvas, canvasElement}) => {
        const [ring, table] = canvasElement.querySelectorAll('[data-slot=card]')
        expectFits(ring, table)
        await expect(canvas.getByText('No locked accounts.')).toBeVisible()
        expectPagersFit(canvasElement)
    },
}
