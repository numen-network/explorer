import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import type {NftTransferRow} from '@/lib/gql'
import {nftCollection, nftTransfer} from '../../../../../mock/fixtures/evm.js'
import {all, expectNamedNavs, tabCount} from '../../../../.storybook/fit'
import {pageMeta} from '../../../../.storybook/page'
import BlockPage from './page'
import {BUSY, QUIET, detail} from './page.stories.helpers'

export default {title: 'Pages/Block/Tabs', ...pageMeta(BlockPage)}

const slugsOf = (nav: HTMLElement) => within(nav).getAllByRole('link').map(a => new URL(a.getAttribute('href')!, 'http://x').searchParams.get('tab')!)
const sampleNft = nftTransfer(nftCollection(0, 'ERC721'), '42', BUSY.block.height, 0) as NftTransferRow

// opened without a tab the page lands on Extrinsics, and Transfers sums native, token, and NFT rows
export const EveryTab: StoryObj = {
    ...detail(BUSY, {nftTransfers: [sampleNft]}),
    play: all(
        async ({canvasElement}) => expectNamedNavs(canvasElement),
        async ({canvas}) => {
            const nav = canvas.getByRole('navigation', {name: 'Block contents'})
            const slugs = slugsOf(nav)
            expect(slugs).toEqual(['extrinsics', 'transfers', 'events', 'logs'])
            expect(within(nav).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Extrinsics/)
            expect(slugs.map(slug => tabCount(nav, slug))).toEqual(['9', '14', '88', '3'])
            expect(canvas.queryByRole('navigation', {name: 'Transfers'})).toBeNull()
        }
    ),
}

// the Transfers group opens on Native and counts Native, ERC20, and NFTs apart
export const EveryTransfersTab: StoryObj = {
    ...detail(BUSY, {tab: 'transfers', nftTransfers: [sampleNft]}),
    play: all(
        async ({canvasElement}) => expectNamedNavs(canvasElement),
        async ({canvas}) => {
            expect(within(canvas.getByRole('navigation', {name: 'Block contents'})).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Transfers/)
            const nav = canvas.getByRole('navigation', {name: 'Transfers'})
            const slugs = slugsOf(nav)
            expect(slugs).toEqual(['transfers', 'tokens', 'nfts'])
            expect(within(nav).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Native/)
            expect(slugs.map(slug => tabCount(nav, slug))).toEqual(['12', '1', '1'])
        }
    ),
}

// opening ERC20 keeps Transfers active in the block strip
export const TokensKeepsGroupActive: StoryObj = {
    ...detail(BUSY, {tab: 'tokens'}),
    play: async ({canvas}) => {
        expect(within(canvas.getByRole('navigation', {name: 'Block contents'})).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Transfers/)
        expect(within(canvas.getByRole('navigation', {name: 'Transfers'})).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^ERC20/)
    },
}

// opening NFTs keeps Transfers active in the block strip
export const NftsKeepsGroupActive: StoryObj = {
    ...detail(BUSY, {tab: 'nfts', nftTransfers: [sampleNft]}),
    play: async ({canvas}) => {
        expect(within(canvas.getByRole('navigation', {name: 'Block contents'})).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Transfers/)
        expect(within(canvas.getByRole('navigation', {name: 'Transfers'})).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^NFTs/)
    },
}

// a block with native transfers alone still shows the Transfers secondary strip
export const NativeOnlyTransfersTab: StoryObj = {
    ...detail(BUSY, {tab: 'transfers', tokenTransfers: []}),
    play: async ({canvas}) => {
        expect(tabCount(canvas.getByRole('navigation', {name: 'Block contents'}), 'transfers')).toBe('12')
        const sub = canvas.getByRole('navigation', {name: 'Transfers'})
        expect(slugsOf(sub)).toEqual(['transfers'])
        expect(tabCount(sub, 'transfers')).toBe('12')
    },
}

// a block with token transfers alone links Transfers straight to Tokens and shows its secondary strip
export const TokensOnlyTransfersTab: StoryObj = {
    ...detail(BUSY, {tab: 'tokens', transfers: []}),
    play: async ({canvas}) => {
        expect(tabCount(canvas.getByRole('navigation', {name: 'Block contents'}), 'tokens')).toBe('1')
        const sub = canvas.getByRole('navigation', {name: 'Transfers'})
        expect(slugsOf(sub)).toEqual(['tokens'])
        expect(tabCount(sub, 'tokens')).toBe('1')
    },
}

// a block with NFT transfers alone links Transfers straight to NFTs and shows its secondary strip
export const NftsOnlyTransfersTab: StoryObj = {
    ...detail(BUSY, {tab: 'nfts', transfers: [], tokenTransfers: [], nftTransfers: [sampleNft]}),
    play: async ({canvas}) => {
        expect(tabCount(canvas.getByRole('navigation', {name: 'Block contents'}), 'nfts')).toBe('1')
        const sub = canvas.getByRole('navigation', {name: 'Transfers'})
        expect(slugsOf(sub)).toEqual(['nfts'])
        expect(tabCount(sub, 'nfts')).toBe('1')
        expect(within(sub).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^NFTs/)
    },
}

// a block with neither native nor token transfers omits Transfers and falls back to Extrinsics
export const NoTransfersTab: StoryObj = {
    ...detail(QUIET, {tab: 'transfers'}),
    play: async ({canvas}) => {
        const nav = canvas.getByRole('navigation', {name: 'Block contents'})
        expect(slugsOf(nav)).toEqual(['extrinsics', 'events', 'logs'])
        expect(within(nav).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Extrinsics/)
        expect(canvas.queryByRole('navigation', {name: 'Transfers'})).toBeNull()
    },
}

// an unknown tab falls back to Extrinsics
export const UnknownTab: StoryObj = {
    ...detail(BUSY, {tab: 'bogus'}),
    play: async ({canvas}) => {
        const nav = canvas.getByRole('navigation', {name: 'Block contents'})
        expect(within(nav).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Extrinsics/)
        expect(canvas.queryByRole('navigation', {name: 'Transfers'})).toBeNull()
    },
}
