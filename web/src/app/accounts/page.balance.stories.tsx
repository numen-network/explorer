import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {MAX_LIST_ROWS} from '@/lib/paging'
import {MAX_U128, PLANCK, PRIME_KEY, TREASURY} from '../../../../mock/fixtures/accounts.js'
import {acct, HEAD, identity, issuance, numn, PEOPLE} from '../../../../mock/fixtures.js'
import {columnTexts, expectAddressForm, expectFits, expectPagersFit} from '../../../.storybook/fit'
import {pageMeta, pageStory} from '../../../.storybook/page'
import AccountsPage from './page'
import {balanceRow, balanceStory, wellKnown} from './page.stories.helpers'

export default {title: 'Pages/Accounts/Balance', ...pageMeta(AccountsPage), decorators: [wellKnown]}

export const Empty: StoryObj = {
    ...pageStory({}),
    play: async ({canvas}) => {
        await expect(canvas.getByText('None')).toBeVisible()
    },
}

export const One: StoryObj = {
    ...balanceStory([balanceRow(PEOPLE[0], numn(2_400_000), 0)]),
    play: async ({canvas, canvasElement}) => {
        const [table] = canvasElement.querySelectorAll('[data-slot=card]')
        expectFits(table)
        expectPagersFit(canvasElement)
        expect(canvas.getAllByRole('row')).toHaveLength(2)
        await expect(canvas.getByText('Polaris Guild')).toBeVisible()
    },
}

const DUST = acct(16, identity('Dust Collector', {judgements: []}))
const TOTAL = BigInt(issuance.issuanceTotal)
const [WHALE, SHARK, DOLPHIN, FISH, CRAB, SHRIMP] = ['\u{1F40B}', '\u{1F988}', '\u{1F42C}', '\u{1F41F}', '\u{1F980}', '\u{1F990}']

// every tier threshold at exact min and min - 1 planck, plus truncated, dust and zero balances
const TIERS: [object, string][] = [
    [TREASURY, issuance.treasuryPot],
    [PRIME_KEY, numn(12_500_000)],
    [PEOPLE[0], numn(2_400_000)],
    [PEOPLE[1], String(TOTAL / 1_000n)],
    [PEOPLE[2], String(TOTAL / 1_000n - 1n)],
    [PEOPLE[3], String(TOTAL / 10_000n)],
    [PEOPLE[4], String(TOTAL / 10_000n - 1n)],
    [PEOPLE[5], numn(12_345.678)],
    [PEOPLE[6], String(TOTAL / 100_000n)],
    [PEOPLE[7], String(TOTAL / 100_000n - 1n)],
    [PEOPLE[8], String(TOTAL / 1_000_000n)],
    [PEOPLE[9], String(TOTAL / 1_000_000n - 1n)],
    [acct(11), String(TOTAL / 10_000_000n)],
    [acct(12), String(TOTAL / 10_000_000n - 1n)],
    [acct(13), String(TOTAL / 100_000_000n)],
    [acct(14), String(TOTAL / 100_000_000n - 1n)],
    [DUST, numn(2.75)],
    [acct(17), numn(0.000001)],
    [acct(18), '0'],
]

// the balance and share a row reads, its tier mark left out
function holding(root: HTMLElement, row: HTMLElement) {
    const at = within(root).getAllByRole('row').indexOf(row) - 1
    return [columnTexts(root, 'Balance')[at]!.replace(/^\p{Extended_Pictographic}/u, ''), columnTexts(root, 'Share')[at]]
}

export const EveryTierAndShare: StoryObj = {
    ...balanceStory(TIERS.map(([who, balance], i) => balanceRow(who, balance, i))),
    play: async ({canvas, canvasElement}) => {
        const [table] = canvasElement.querySelectorAll('[data-slot=card]')
        expectFits(table)
        const marks = columnTexts(canvasElement, 'Balance').map(text => /^\p{Extended_Pictographic}/u.exec(text!)?.[0] ?? '')
        expect(marks).toEqual([WHALE, WHALE, WHALE, WHALE, SHARK, SHARK, DOLPHIN, DOLPHIN, DOLPHIN, FISH, FISH, CRAB, CRAB, SHRIMP, SHRIMP, '', '', '', ''])
        const named = (name: string) => canvas.getByText(name).closest('tr')!
        expect(holding(canvasElement, named('Polaris Guild'))).toEqual(['2.4M NUMN', '0.39%'])
        expect(holding(canvasElement, named('Nova Fund'))).toEqual(['≈12.34K NUMN', '<0.01%'])
        expect(holding(canvasElement, named('Dust Collector'))).toEqual(['2.75 NUMN', '<0.01%'])
        expect(holding(canvasElement, canvas.getAllByRole('row').at(-1)!)).toEqual(['0 NUMN', '0.00%'])
    },
}

// without issuance stats, tier marks stay off and shares fall back to em dashes
export const ZeroIssuance: StoryObj = {
    ...balanceStory([balanceRow(PEOPLE[0], numn(2_400_000), 0), balanceRow(acct(18), '0', 1)], {issuanceTotal: null}),
    play: async ({canvasElement}) => {
        expect(columnTexts(canvasElement, 'Balance')).toEqual(['2.4M NUMN', '0 NUMN'])
        expect(columnTexts(canvasElement, 'Share')).toEqual(['—', '—'])
    },
}

// holders without an identity read as their address
const HOLDERS = Array.from({length: 20}, (_, i) => balanceRow(i % 2 ? acct(30 + i) : PEOPLE[i / 2], numn(900_000 / (i + 1)), i))

export const Many: StoryObj = {
    ...balanceStory(HOLDERS, {total: 1_284}),
    play: async ({canvasElement}) => {
        const [table] = canvasElement.querySelectorAll('[data-slot=card]')
        expectFits(table)
        expectAddressForm(table)
        expectPagersFit(canvasElement)
    },
}

// page 2 preserves clean /accounts pager links and exact MAX_LIST_ROWS stays uncapped
export const Page2: StoryObj = {
    ...balanceStory(HOLDERS, {total: MAX_LIST_ROWS, searchParams: {page: '2'}}),
    play: async ({canvas, canvasElement}) => {
        const [table] = canvasElement.querySelectorAll('[data-slot=card]')
        expectFits(table)
        expectPagersFit(canvasElement)
        await expect(canvas.getByRole('link', {name: /page 2$/})).toHaveAttribute('aria-current', 'page')
        await expect(canvas.getByRole('link', {name: /page 1$/})).toHaveAttribute('href', '/accounts?page=1&size=20')
        await expect(canvas.getByRole('link', {name: 'last page, page 500'})).toBeVisible()
        expect(canvas.queryByText('Latest 10,000')).toBeNull()
    },
}

// totals past MAX_LIST_ROWS show the cap notice and clamp requested pages to 500
export const Capped: StoryObj = {
    ...balanceStory(HOLDERS, {total: MAX_LIST_ROWS + 1, searchParams: {page: '501'}}),
    play: async ({canvas, canvasElement}) => {
        const [table] = canvasElement.querySelectorAll('[data-slot=card]')
        expectFits(table)
        expectPagersFit(canvasElement)
        await expect(canvas.getByText('Latest 10,000')).toBeVisible()
        await expect(canvas.getByRole('link', {name: 'last page, page 500'})).toHaveAttribute('aria-current', 'page')
        expect(canvasElement.querySelector('[data-slot=pagination] a[href*="page=501"]')).toBeNull()
    },
}

export const ExtremeNumbers: StoryObj = {
    ...balanceStory([
        {...balanceRow(PEOPLE[7], MAX_U128, 0), nonce: 2_147_483_647, firstSeenBlock: 0, lastActiveBlock: HEAD},
        balanceRow(PEOPLE[8], numn(0.000001), 1),
        {...balanceRow(acct(19), PLANCK, 2), nonce: 0},
        {...balanceRow(acct(20), '0', 3), nonce: 0, firstSeenBlock: HEAD, lastActiveBlock: null},
    ]),
    play: async ({canvas, canvasElement}) => {
        const [table] = canvasElement.querySelectorAll('[data-slot=card]')
        expectFits(table)
        await expect(canvas.getByRole('cell', {name: '2,147,483,647'})).toBeVisible()
        expect(columnTexts(canvasElement, 'Balance')).toEqual([`${WHALE}≈340.28E NUMN`, '≈0 NUMN', '≈0 NUMN', '0 NUMN'])
        expect(columnTexts(canvasElement, 'Share')).toEqual(['56476634390852.85%', '<0.01%', '<0.01%', '0.00%'])
        expect(columnTexts(canvasElement, 'Last active')[3]).toBe('')
    },
}

// an account that never signed has no last active block, so the cell stays empty
export const NeverActive: StoryObj = {
    ...balanceStory([{...balanceRow(acct(21), numn(5), 0), nonce: 0, lastActiveBlock: null}]),
    play: async ({canvasElement}) => expect(columnTexts(canvasElement, 'Last active')).toEqual(['']),
}

export const EmptyPastLastPage: StoryObj = {
    ...balanceStory([], {total: 45, searchParams: {page: '99'}}),
    play: async ({canvas, canvasElement}) => {
        const [table] = canvasElement.querySelectorAll('[data-slot=card]')
        expectFits(table)
        await expect(canvas.getByText('None')).toBeVisible()
        expectPagersFit(canvasElement)
    },
}
