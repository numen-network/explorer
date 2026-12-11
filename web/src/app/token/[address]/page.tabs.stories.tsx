import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {NUMN, pair, WTMR} from '../../../../../mock/fixtures/evm.js'
import {NST} from '../../../../../mock/fixtures/sourcify.js'
import {tabCount} from '../../../../.storybook/fit'
import {pageMeta} from '../../../../.storybook/page'
import {sourcify} from '../../../../.storybook/sourcify'
import TokenPage from './page'
import {orbit, tokenPage} from './page.stories.helpers'

// pages get the chain's EVM id from the root layout, token logos are keyed by it
export default {title: 'Pages/Token/Tabs', ...pageMeta(TokenPage)}

const lpPair = pair(10, NUMN, {address: WTMR.id, symbol: WTMR.symbol, decimals: WTMR.decimals})
const metaPool = pair(11, NUMN, {address: lpPair.id, symbol: lpPair.symbol, decimals: lpPair.decimals})

// opened without a tab the page lands on Holders, the three lists are counted and the contract is unverified
export const EveryTab: StoryObj = {
    ...tokenPage(orbit, {poolCount: 2}),
    play: async ({canvas}) => {
        const nav = within(canvas.getByRole('navigation', {name: 'Token'}))
        expect(
            nav.getAllByRole('link').map(a => [
                new URL(a.getAttribute('href')!, 'http://x').searchParams.get('tab'),
                a.querySelector('[data-slot=badge]')?.textContent ?? null,
                a.getAttribute('aria-current'),
            ])
        ).toEqual([
            ['holders', '4,286', 'page'],
            ['transfers', '30,000', null],
            ['pools', '2', null],
            ['contract', null, null],
            ['analysis', null, null],
        ])
        expect(nav.getByRole('link', {name: 'Contract'}).querySelector('[data-slot=verified]')).toBeNull()
    },
}

// a plain token with zero pools still shows the Pools tab with count 0
export const NonLpZeroPools: StoryObj = {
    ...tokenPage(orbit, {poolCount: 0}),
    play: async ({canvasElement}) => {
        expect(tabCount(canvasElement, 'pools')).toBe('0')
    },
}

// an LP token itself is a pool, so it omits an empty Pools tab and ?tab=pools falls back to Holders
export const LpWithoutPools: StoryObj = {
    ...tokenPage(lpPair, {}, {tab: 'pools'}),
    play: async ({canvas, canvasElement}) => {
        const nav = canvas.getByRole('navigation', {name: 'Token'})
        expect(tabCount(canvasElement, 'pools')).toBeNull()
        expect(within(nav).queryByRole('link', {name: /^Pools/})).toBeNull()
        expect(within(nav).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Holders/)
        expect(within(nav).getByRole('link', {name: 'Contract'})).toBeVisible()
        expect(within(nav).getByRole('link', {name: 'Analysis'})).toBeVisible()
    },
}

// an LP token that is itself pooled keeps the Pools tab visible and lets ?tab=pools open it
export const LpWithPools: StoryObj = {
    ...tokenPage(lpPair, {pools: [metaPool]}, {tab: 'pools'}),
    play: async ({canvas, canvasElement}) => {
        const nav = canvas.getByRole('navigation', {name: 'Token'})
        expect(tabCount(canvasElement, 'pools')).toBe('1')
        expect(within(nav).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Pools/)
    },
}

// an unrecognized tab query falls back to Holders
export const UnknownTab: StoryObj = {
    ...tokenPage(orbit, {poolCount: 2}, {tab: 'bogus'}),
    play: async ({canvas}) => {
        const nav = canvas.getByRole('navigation', {name: 'Token'})
        expect(within(nav).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Holders/)
    },
}

export const TransfersOpen: StoryObj = {
    ...tokenPage(orbit, {poolCount: 2}, {tab: 'transfers'}),
    play: async ({canvas}) => {
        const nav = canvas.getByRole('navigation', {name: 'Token'})
        expect(within(nav).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Transfers/)
    },
}

export const AnalysisOpen: StoryObj = {
    ...tokenPage(orbit, {poolCount: 2}, {tab: 'analysis'}),
    play: async ({canvas}) => {
        const nav = canvas.getByRole('navigation', {name: 'Token'})
        expect(within(nav).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Analysis/)
    },
}

// a verified token contract shows the checkmark on the Contract tab while on Holders
export const VerifiedContractTab: StoryObj = {
    ...tokenPage(orbit, {msw: [sourcify({body: NST})]}),
    play: async ({canvas}) => {
        const nav = canvas.getByRole('navigation', {name: 'Token'})
        expect(within(nav).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Holders/)
        expect(within(nav).getByRole('link', {name: 'Contract'}).querySelector('[data-slot=verified]')).toBeVisible()
    },
}
