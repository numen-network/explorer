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

// opened without a tab the page lands on Holders, the three lists are counted and the contract is not
export const EveryTab: StoryObj = {
    ...tokenPage(orbit, {poolCount: 2}),
    play: async ({canvas, canvasElement}) => {
        const nav = canvas.getByRole('navigation', {name: 'Token'})
        expect(within(nav).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Holders/)
        expect(['holders', 'transfers', 'pools'].map(slug => tabCount(canvasElement, slug))).toEqual(['4,286', '30,000', '2'])
        expect(within(nav).getByRole('link', {name: 'Contract'})).toBeVisible()
        expect(within(nav).getByRole('link', {name: 'Analysis'})).toBeVisible()
    },
}

// an LP token itself is a pool, so it omits an empty Pools tab
export const LpWithoutPools: StoryObj = {
    ...tokenPage(lpPair),
    play: async ({canvas, canvasElement}) => {
        const nav = canvas.getByRole('navigation', {name: 'Token'})
        expect(tabCount(canvasElement, 'pools')).toBeNull()
        expect(within(nav).queryByRole('link', {name: /^Pools/})).toBeNull()
        expect(within(nav).getByRole('link', {name: 'Contract'})).toBeVisible()
        expect(within(nav).getByRole('link', {name: 'Analysis'})).toBeVisible()
    },
}

// an LP token that is itself pooled keeps the Pools tab visible with its count
export const LpWithPools: StoryObj = {
    ...tokenPage(lpPair, {pools: [metaPool]}),
    play: async ({canvasElement}) => {
        expect(tabCount(canvasElement, 'pools')).toBe('1')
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
