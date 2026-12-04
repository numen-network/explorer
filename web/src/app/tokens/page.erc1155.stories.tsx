import type {StoryObj} from '@storybook/nextjs-vite'
import {expect} from 'storybook/test'
import {nftCollection} from '../../../../mock/fixtures/evm.js'
import {pageMeta} from '../../../.storybook/page'
import TokensPage from './page'
import {tokensTracker} from './page.stories.helpers'

export default {title: 'Pages/Tokens/ERC1155', ...pageMeta(TokensPage)}

export const Empty: StoryObj = {
    ...tokensTracker({nftCollections: [], plain: 10, pairs: 2, erc721: 2, erc1155: 0, tab: 'erc1155'}),
    play: async ({canvas}) => expect(canvas.getByText('No ERC1155 collections seen yet.')).toBeVisible(),
}

const first = nftCollection(3, 'ERC1155')

export const One: StoryObj = {
    ...tokensTracker({nftCollections: [first], plain: 10, pairs: 2, erc721: 2, erc1155: 1, tab: 'erc1155'}),
    play: async ({canvas}) => expect(canvas.getByRole('link', {name: /Numen Badges/})).toHaveAttribute('href', `/nft/${first.id}`),
}

export const Many: StoryObj = {
    ...tokensTracker({
        nftCollections: [first, nftCollection(4, 'ERC1155', {name: null, symbol: null})],
        plain: 38,
        pairs: 14,
        erc721: 9,
        erc1155: 2,
        tab: 'erc1155',
    }),
    play: async ({canvasElement}) => expect(canvasElement.querySelectorAll('tbody a[href^="/nft/"]')).toHaveLength(2),
}
