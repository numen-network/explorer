import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {nftTransfer, tokenTransfer, WTMR} from '../../../../mock/fixtures/evm.js'
import {HEAD, transfer} from '../../../../mock/fixtures.js'
import {pageMeta} from '../../../.storybook/page'
import TransfersPage from './page'
import {GENESIS_STONES, NUMEN_BADGES, transfersStory, wellKnown} from './page.stories.helpers'

export default {title: 'Pages/Transfers/Tabs', ...pageMeta(TransfersPage), decorators: [wellKnown]}

const tabNav = (canvas: ReturnType<typeof within>) => within(canvas.getByRole('navigation', {name: 'Transfers'}))

// every tab shows its own count with grouped digits, NUMN open by default
export const EveryTab: StoryObj = {
    ...transfersStory({
        transfers: [transfer(HEAD, 0)],
        counts: {native: 119_755, erc20: 48_311, erc721: 128, erc1155: 42},
    }),
    play: async ({canvas}) => {
        const nav = tabNav(canvas)
        const native = nav.getByRole('link', {name: /^NUMN\s*119,755$/})
        const erc20 = nav.getByRole('link', {name: /^ERC20\s*48,311$/})
        const erc721 = nav.getByRole('link', {name: /^ERC721\s*128$/})
        const erc1155 = nav.getByRole('link', {name: /^ERC1155\s*42$/})
        expect(native).toHaveAttribute('href', '/transfers')
        expect(native).toHaveAttribute('aria-current', 'page')
        expect(erc20).toHaveAttribute('href', '/transfers?tab=erc20')
        expect(erc721).toHaveAttribute('href', '/transfers?tab=erc721')
        expect(erc1155).toHaveAttribute('href', '/transfers?tab=erc1155')
    },
}

export const Erc20Open: StoryObj = {
    ...transfersStory({
        tokenTransfers: [tokenTransfer(WTMR, HEAD - 1, 0)],
        counts: {native: 100, erc20: 42, erc721: 5, erc1155: 2},
        searchParams: {tab: 'erc20'},
    }),
    play: async ({canvas}) => expect(tabNav(canvas).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^ERC20/),
}

export const Erc721Open: StoryObj = {
    ...transfersStory({
        nftTransfers: [nftTransfer(GENESIS_STONES, '42', HEAD - 1, 0)],
        counts: {native: 100, erc20: 42, erc721: 5, erc1155: 2},
        searchParams: {tab: 'erc721'},
    }),
    play: async ({canvas}) => expect(tabNav(canvas).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^ERC721/),
}

export const Erc1155Open: StoryObj = {
    ...transfersStory({
        nftTransfers: [nftTransfer(NUMEN_BADGES, '7', HEAD - 1, 0)],
        counts: {native: 100, erc20: 42, erc721: 5, erc1155: 2},
        searchParams: {tab: 'erc1155'},
    }),
    play: async ({canvas}) => expect(tabNav(canvas).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^ERC1155/),
}

export const Empty: StoryObj = {
    ...transfersStory({counts: {native: 0, erc20: 0, erc721: 0, erc1155: 0}}),
    play: async ({canvas}) => {
        const nav = tabNav(canvas)
        await expect(nav.getByRole('link', {name: /^NUMN\s*0$/})).toBeVisible()
        await expect(nav.getByRole('link', {name: /^ERC20\s*0$/})).toBeVisible()
        await expect(nav.getByRole('link', {name: /^ERC721\s*0$/})).toBeVisible()
        await expect(nav.getByRole('link', {name: /^ERC1155\s*0$/})).toBeVisible()
    },
}

export const UnknownTabFallsBack: StoryObj = {
    ...transfersStory({
        transfers: [transfer(HEAD, 0)],
        counts: {native: 100, erc20: 42, erc721: 5, erc1155: 2},
        searchParams: {tab: 'unknown'},
    }),
    play: async ({canvas}) => expect(tabNav(canvas).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^NUMN/),
}
