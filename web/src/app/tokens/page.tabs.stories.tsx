import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {nftCollection, token, WTMR} from '../../../../mock/fixtures/evm.js'
import {pageMeta} from '../../../.storybook/page'
import TokensPage from './page'
import {tokensTracker} from './page.stories.helpers'

// pages get the chain's EVM id from the root layout, token logos are keyed by it
export default {title: 'Pages/Tokens/Tabs', ...pageMeta(TokensPage)}

const counts =
    (erc20: string, lp: string, erc721: string, erc1155: string): StoryObj['play'] =>
    async ({canvas}) => {
        const nav = within(canvas.getByRole('navigation', {name: 'Tokens'}))
        await expect(nav.getByRole('link', {name: new RegExp(`^ERC20\\s*${erc20}$`)})).toBeVisible()
        await expect(nav.getByRole('link', {name: new RegExp(`^LP\\s*${lp}$`)})).toBeVisible()
        await expect(nav.getByRole('link', {name: new RegExp(`^ERC721\\s*${erc721}$`)})).toBeVisible()
        await expect(nav.getByRole('link', {name: new RegExp(`^ERC1155\\s*${erc1155}$`)})).toBeVisible()
    }

// each tab counts its own kind, digits grouped
export const EveryTab: StoryObj = {
    ...tokensTracker({tokens: [WTMR, ...Array.from({length: 19}, (_, n) => token(n))], plain: 1_234_567, pairs: 42, erc721: 2_793, erc1155: 34}),
    play: async context => {
        await counts('1,234,567', '42', '2,793', '34')!(context)
        const nav = within(context.canvas.getByRole('navigation', {name: 'Tokens'}))
        expect(nav.getByRole('link', {current: 'page'})).toHaveAccessibleName(/^ERC20/)
        expect(nav.getAllByRole('link').map(a => a.getAttribute('href'))).toEqual([
            '/tokens?tab=erc20',
            '/tokens?tab=lp',
            '/tokens?tab=erc721',
            '/tokens?tab=erc1155',
        ])
    },
}

export const NoCollections: StoryObj = {
    ...tokensTracker({tokens: [WTMR], plain: 1, pairs: 0, erc721: 0, erc1155: 0}),
    play: counts('1', '0', '0', '0'),
}

export const LpOpen: StoryObj = {
    ...tokensTracker({tokens: [WTMR], plain: 1, pairs: 0, tab: 'lp'}),
    play: async ({canvas}) => expect(within(canvas.getByRole('navigation', {name: 'Tokens'})).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^LP/),
}

export const Erc721Open: StoryObj = {
    ...tokensTracker({nftCollections: [nftCollection(0, 'ERC721')], plain: 10, pairs: 2, erc721: 9, erc1155: 3, tab: 'erc721'}),
    play: async ({canvas}) => expect(within(canvas.getByRole('navigation', {name: 'Tokens'})).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^ERC721/),
}

export const Erc1155Open: StoryObj = {
    ...tokensTracker({nftCollections: [nftCollection(3, 'ERC1155')], plain: 10, pairs: 2, erc721: 9, erc1155: 3, tab: 'erc1155'}),
    play: async ({canvas}) => expect(within(canvas.getByRole('navigation', {name: 'Tokens'})).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^ERC1155/),
}

export const UnknownTab: StoryObj = {
    ...tokensTracker({tokens: [WTMR], plain: 10, pairs: 2, erc721: 9, erc1155: 3, tab: 'bogus'}),
    play: async ({canvas}) => expect(within(canvas.getByRole('navigation', {name: 'Tokens'})).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^ERC20/),
}
