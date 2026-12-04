import type {StoryObj} from '@storybook/nextjs-vite'
import {expect} from 'storybook/test'
import {shortHash} from '@/lib/format'
import {nftCollection} from '../../../../mock/fixtures/evm.js'
import {columnTexts} from '../../../.storybook/fit'
import {pageMeta} from '../../../.storybook/page'
import TokensPage from './page'
import {tokensTracker} from './page.stories.helpers'

export default {title: 'Pages/Tokens/ERC721', ...pageMeta(TokensPage)}

const linked = (root: HTMLElement) => [...root.querySelectorAll('tbody a[href^="/nft/"]')].map(link => link.getAttribute('href'))

export const Empty: StoryObj = {
    ...tokensTracker({nftCollections: [], plain: 10, pairs: 2, erc721: 0, erc1155: 1, tab: 'erc721'}),
    play: async ({canvas}) => expect(canvas.getByText('No ERC721 collections seen yet.')).toBeVisible(),
}

const first = nftCollection(0, 'ERC721')

export const One: StoryObj = {
    ...tokensTracker({nftCollections: [first], plain: 10, pairs: 2, erc721: 1, erc1155: 1, tab: 'erc721'}),
    play: async ({canvasElement}) => {
        expect(linked(canvasElement)).toEqual([`/nft/${first.id}`])
        expect(columnTexts(canvasElement, 'Contract')).toEqual([`SC ${shortHash(first.id)}`])
    },
}

export const Many: StoryObj = {
    ...tokensTracker({
        nftCollections: [
            nftCollection(0, 'ERC721'),
            nftCollection(1, 'ERC721'),
            nftCollection(2, 'ERC721', {name: null, symbol: null, deployTx: null}),
        ],
        plain: 38,
        pairs: 14,
        erc721: 9,
        erc1155: 3,
        tab: 'erc721',
    }),
    play: async ({canvasElement}) => expect(linked(canvasElement)).toHaveLength(3),
}
