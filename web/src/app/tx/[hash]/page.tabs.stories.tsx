import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {nftCollection, nftTransfer} from '../../../../../mock/fixtures/evm.js'
import {tabCount} from '../../../../.storybook/fit'
import {pageMeta} from '../../../../.storybook/page'
import EvmTxPage from './page'
import {txPage, swap, wrap, payout, swapLogs, call, callTransfer} from './page.stories.helpers'

// pages get the chain's EVM id from the root layout, token logos are keyed by it
export default {title: 'Pages/EVM Transaction/Tabs', ...pageMeta(EvmTxPage)}

const nav = (root: HTMLElement) => within(within(root).getByRole('navigation', {name: 'Transaction'}))
const stones = nftCollection(0, 'ERC721')

// a swap moves the native coin, tokens, and NFTs and logs each step, so every tab shows.
// the page opens on Native transfers
export const EveryTab: StoryObj = {
    ...txPage(swap, {logs: swapLogs, transfers: [wrap.transfer, payout.transfer], nftTransfers: [nftTransfer(stones, '42', swap.block.height, 0)]}),
    play: async ({canvasElement}) => {
        expect(nav(canvasElement).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Native transfers/)
        expect(nav(canvasElement).getByRole('link', {name: /^ERC20 transfers/})).toBeVisible()
        expect(['native', 'transfers', 'nfts', 'logs'].map(slug => tabCount(canvasElement, slug))).toEqual(['2', '2', '1', '5'])
    },
}

// without native transfers, requesting ?tab=native omits Native and falls back to ERC20 transfers
export const NoNativeTab: StoryObj = {
    ...txPage(call, {logs: [callTransfer.log], transfers: [callTransfer.transfer], nftTransfers: [nftTransfer(stones, '42', call.block.height, 0)]}, {tab: 'native'}),
    play: async ({canvasElement}) => {
        expect(tabCount(canvasElement, 'native')).toBeNull()
        expect(nav(canvasElement).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^ERC20 transfers/)
        expect(['transfers', 'nfts', 'logs'].map(slug => tabCount(canvasElement, slug))).toEqual(['1', '1', '1'])
    },
}

// without native or ERC20 transfers, requesting ?tab=transfers falls back to NFT transfers
export const NftsAndLogsOnly: StoryObj = {
    ...txPage(call, {logs: [callTransfer.log], nftTransfers: [nftTransfer(stones, '42', call.block.height, 0)]}, {tab: 'transfers'}),
    play: async ({canvasElement}) => {
        expect(tabCount(canvasElement, 'native')).toBeNull()
        expect(tabCount(canvasElement, 'transfers')).toBeNull()
        expect(nav(canvasElement).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^NFT transfers/)
        expect(['nfts', 'logs'].map(slug => tabCount(canvasElement, slug))).toEqual(['1', '1'])
    },
}

// a call that moves no native coin, ERC20, or NFT shows Event Logs alone and falls back on absent tabs
export const LogsOnly: StoryObj = {
    ...txPage(call, {}, {tab: 'nfts'}),
    play: async ({canvasElement}) =>
        expect(nav(canvasElement).getAllByRole('link').map(a => [new URL(a.getAttribute('href')!, 'http://x').searchParams.get('tab'), a.getAttribute('aria-current')])).toEqual([['logs', 'page']]),
}

// an unknown tab slug falls back to the first available tab
export const UnknownTab: StoryObj = {
    ...txPage(swap, {logs: swapLogs, transfers: [wrap.transfer, payout.transfer], nftTransfers: [nftTransfer(stones, '42', swap.block.height, 0)]}, {tab: 'bogus'}),
    play: async ({canvasElement}) => {
        expect(nav(canvasElement).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Native transfers/)
        expect(['native', 'transfers', 'nfts', 'logs'].map(slug => tabCount(canvasElement, slug))).toEqual(['2', '2', '1', '5'])
    },
}
