import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {PEOPLE, hashOf, paged} from '../../../../mock/fixtures.js'
import {all, cardsFit, expectFits, expectPagersFit} from '../../../.storybook/fit'
import {fourbyte} from '../../../.storybook/fourbyte'
import {lastPage, pageMeta, pageStory} from '../../../.storybook/page'
import SearchPage from './page'
import {NOVA, hexPrefixHits} from './page.stories.helpers'

export default {title: 'Pages/Search/Transactions', ...pageMeta(SearchPage)}

const HEX_PREFIX = '0x123456'
const SELECTOR = '0xdeadbeef'

const txRows = (root: Element) => [...root.querySelectorAll<HTMLElement>('a[href^="/tx/"]')]

const txAt = (i: number, traits: {height?: number; success?: boolean; inputSelector?: string | null} = {}) => ({
    id: `${HEX_PREFIX}${hashOf('search-tx', i).slice(8)}`,
    success: traits.success ?? i % 5 !== 0,
    block: {height: traits.height ?? 500_000 - i * 10},
    inputSelector: traits.inputSelector ?? null,
})

const MANY_TXS = Array.from({length: 45}, (_, i) => txAt(i))

export const Empty: StoryObj = {
    ...pageStory(
        hexPrefixHits({
            accounts: [PEOPLE[5]],
            accountsConnection: {totalCount: 1},
            tokens: [NOVA],
            tokensConnection: {totalCount: 1},
        }),
        {searchParams: {q: HEX_PREFIX, tab: 'transactions'}}
    ),
    play: all(cardsFit, async ({canvas}) => {
        await expect(canvas.getByText('None')).toBeVisible()
    }),
}

export const One: StoryObj = {
    ...pageStory(
        hexPrefixHits({
            evmTransactions: [MANY_TXS[1]],
            evmTransactionsConnection: {totalCount: 1},
        }),
        {searchParams: {q: HEX_PREFIX, tab: 'transactions'}}
    ),
    play: all(cardsFit, async ({canvasElement}) => {
        const rows = txRows(canvasElement)
        expect(rows.map(r => r.getAttribute('href'))).toEqual([`/tx/${MANY_TXS[1].id}`])
        expectPagersFit(canvasElement)
        expectFits(...rows)
    }),
}

export const Many: StoryObj = {
    ...pageStory(
        hexPrefixHits({
            evmTransactions: paged(MANY_TXS),
            evmTransactionsConnection: {totalCount: MANY_TXS.length},
        }),
        {searchParams: {q: HEX_PREFIX, tab: 'transactions'}}
    ),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        const rows = txRows(canvasElement)
        expect(rows).toHaveLength(20)
        expect(canvasElement.querySelector('nav[aria-label="Search"] a[href*="tab=transactions"] [data-slot=badge]')!.textContent).toBe('45')
        await expect(canvas.getByRole('link', {name: 'last page, page 3'})).toBeVisible()
        expectPagersFit(canvasElement)
        expectFits(...rows)
    }),
}

export const PageTwo: StoryObj = {
    ...pageStory(
        hexPrefixHits({
            evmTransactions: paged(MANY_TXS),
            evmTransactionsConnection: {totalCount: MANY_TXS.length},
        }),
        {searchParams: {q: HEX_PREFIX, tab: 'transactions', page: '2'}}
    ),
    play: all(cardsFit, async ({canvasElement}) => {
        const rows = txRows(canvasElement)
        expect(rows.map(r => r.getAttribute('href'))).toEqual(MANY_TXS.slice(20, 40).map(tx => `/tx/${tx.id}`))
        expectPagersFit(canvasElement)
        expectFits(...rows)
    }),
}

export const LastPage: StoryObj = {
    ...pageStory(
        hexPrefixHits({
            evmTransactions: paged(MANY_TXS),
            evmTransactionsConnection: {totalCount: MANY_TXS.length},
        }),
        {searchParams: {q: HEX_PREFIX, tab: 'transactions', page: lastPage(MANY_TXS.length)}}
    ),
    play: all(cardsFit, async ({canvasElement}) => {
        const rows = txRows(canvasElement)
        expect(rows.map(r => r.getAttribute('href'))).toEqual(MANY_TXS.slice(40).map(tx => `/tx/${tx.id}`))
        expectPagersFit(canvasElement)
        expectFits(...rows)
    }),
}

export const EmptyPastLastPage: StoryObj = {
    ...pageStory(
        hexPrefixHits({
            evmTransactions: paged(MANY_TXS),
            evmTransactionsConnection: {totalCount: MANY_TXS.length},
        }),
        {searchParams: {q: HEX_PREFIX, tab: 'transactions', page: '99'}}
    ),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('None')).toBeVisible()
        await expect(canvas.getByRole('link', {name: 'last page, page 3'})).toBeVisible()
        expect(within(canvas.getByRole('navigation', {name: 'pagination'})).queryByRole('link', {current: 'page'})).toBeNull()
        expectPagersFit(canvasElement)
    }),
}

const LONG_SIG = 'executeComplexMultiHopArbitrageSwapWithPermitAndDeadline(address,address,uint256,uint256,bytes32,bytes)'

export const ExtremeValues: StoryObj = {
    ...pageStory(
        hexPrefixHits({
            evmTransactions: [
                txAt(0, {height: 987_654_321, success: false, inputSelector: SELECTOR}),
                txAt(1, {height: 2_147_483_647, success: true, inputSelector: SELECTOR}),
            ],
            evmTransactionsConnection: {totalCount: 2},
        }),
        {
            searchParams: {q: SELECTOR, tab: 'transactions'},
            msw: [fourbyte({functions: {[SELECTOR]: [{name: LONG_SIG, hasVerifiedContract: true}]}})],
        }
    ),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        const rows = txRows(canvasElement)
        expect(rows).toHaveLength(2)
        await expect(canvas.getByText('Block #987,654,321')).toBeVisible()
        await expect(canvas.getByText('Block #2,147,483,647')).toBeVisible()
        await expect(canvas.getByText('Failed')).toBeVisible()
        expectPagersFit(canvasElement)
        expectFits(...rows)
    }),
}
