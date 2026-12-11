import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {shortHash} from '@/lib/format'
import {EVERY_HOLDING, evmTx, holding, holdings, NOT_HELD, token, units, WTMR} from '../../../../../mock/fixtures/evm.js'
import {all, cardsFit, expectPagersFit, tabCount, tokenLabels} from '../../../../.storybook/fit'
import {lastPage, pageMeta} from '../../../../.storybook/page'
import EvmAddressPage from './page'
import {addressPage, alice, everyTx} from './page.stories.helpers'

// pages get the chain's EVM id from the root layout, token logos are keyed by it
export default {title: 'Pages/EVM Address/Tokens', ...pageMeta(EvmAddressPage)}

const HOLDINGS_TAB = {tab: 'holdings'}
const params = (a: Element) => Object.fromEntries(new URL((a as HTMLAnchorElement).href).searchParams)
const activePage = (root: Element) => within(root.querySelector<HTMLElement>('[data-slot=pagination]')!).getByRole('link', {current: 'page'}).textContent
const expectHoldingsPager = (root: Element, page: string) => {
    expect(activePage(root)).toBe(page)
    const links = [...root.querySelectorAll('[data-slot=pagination] a[href]')]
    expect(links.length).toBeGreaterThan(0)
    for (const a of links) expect(params(a)).toMatchObject({tab: 'holdings'})
    expectPagersFit(root)
}

export const EoaEveryCase: StoryObj = {
    ...addressPage(alice, {txs: [evmTx(999_990, 0, everyTx[0])], holdings: EVERY_HOLDING}, HOLDINGS_TAB),
    play: all(cardsFit, async ({canvasElement}) =>
        expect(tokenLabels(canvasElement)).toEqual([
            'A token name long enough to crowd its balance off a phone screen',
            'Comet Points',
            'Kuiper Belt Dust',
            'Nova Fund Share',
            'NumenDEX LP Token',
            'Orbit Dollar',
            'Polaris Governance',
            'Spectral Shard',
            'Wrapped WTMR',
            shortHash(token(2).id),
        ])
    ),
}

export const EoaOne: StoryObj = {
    ...addressPage(alice, {txs: [evmTx(999_990, 0, everyTx[0])], holdings: [holding(WTMR, units(1_234.5, 1))]}, HOLDINGS_TAB),
    play: async ({canvasElement}) => {
        expect(tabCount(canvasElement, 'holdings')).toBe('1')
        expect(canvasElement.querySelectorAll('tbody tr')).toHaveLength(1)
        expect(tokenLabels(canvasElement)).toEqual(['Wrapped WTMR'])
        const pager = canvasElement.querySelector<HTMLElement>('[data-slot=pagination]')!
        expect(pager.querySelector('[aria-label="previous page"]')).toHaveAttribute('aria-disabled', 'true')
        expect(pager.querySelector('[aria-label="next page"]')).toHaveAttribute('aria-disabled', 'true')
        expectHoldingsPager(canvasElement, '1')
    },
}

// a token at a zero balance or with no answer to balanceOf stays out of the list
export const EoaSkipNotHeld: StoryObj = {
    ...addressPage(alice, {txs: [evmTx(999_990, 0, everyTx[0])], holdings: [holding(token(1), units(5_000_000, 18)), holding(WTMR, units(1_234.5, 1))], notHeld: NOT_HELD}, HOLDINGS_TAB),
    play: async ({canvasElement}) => expect(tokenLabels(canvasElement)).toEqual(['Polaris Governance', 'Wrapped WTMR']),
}

const manyHoldings = holdings(50)

// fifty holdings share ten token names, five rows to a name
const fiveEach = (...names: string[]) => names.flatMap(name => Array(5).fill(name))

export const EoaMany: StoryObj = {
    ...addressPage(alice, {txs: [evmTx(999_990, 0, everyTx[0])], holdings: manyHoldings}, HOLDINGS_TAB),
    play: async ({canvasElement}) => {
        expect(tabCount(canvasElement, 'holdings')).toBe('50')
        expect(tokenLabels(canvasElement)).toEqual(fiveEach('Asteroid Ore', 'Comet Points', 'Kuiper Belt Dust', 'Lunar Bond'))
        expectHoldingsPager(canvasElement, '1')
    },
}

export const EoaPage2: StoryObj = {
    ...addressPage(alice, {txs: [evmTx(999_990, 0, everyTx[0])], holdings: manyHoldings}, {...HOLDINGS_TAB, page: '2'}),
    play: async ({canvasElement}) => {
        expect(canvasElement.querySelectorAll('tbody tr')).toHaveLength(20)
        expectHoldingsPager(canvasElement, '2')
    },
}

export const EoaLastPage: StoryObj = {
    ...addressPage(alice, {txs: [evmTx(999_990, 0, everyTx[0])], holdings: manyHoldings}, {...HOLDINGS_TAB, page: lastPage(manyHoldings.length)}),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(canvasElement.querySelectorAll('tbody tr')).toHaveLength(10)
        expectHoldingsPager(canvasElement, '3')
    }),
}

export const EoaEmptyPastLastPage: StoryObj = {
    ...addressPage(alice, {txs: [evmTx(999_990, 0, everyTx[0])], holdings: manyHoldings}, {...HOLDINGS_TAB, page: '99'}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('None')).toBeVisible()
        expectPagersFit(canvasElement)
    }),
}
