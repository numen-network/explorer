import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import wtmr from '@/assets/tokens/wtmr.svg'
import {shortHash} from '@/lib/format'
import {nftCollection} from '../../../../mock/fixtures/evm.js'
import {columnTexts} from '../../../.storybook/fit'
import {withNetworkConfig} from '../../../.storybook/networkConfig'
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

const second = nftCollection(1, 'ERC721')
const NFT_DESC = 'Genesis 3D stone specimens anchored via PoScan'

export const WithProfile: StoryObj = withNetworkConfig(
    {
        ...tokensTracker({nftCollections: [first, second], plain: 10, pairs: 2, erc721: 2, erc1155: 1, tab: 'erc721'}),
        play: async ({canvas}) => {
            const rows = canvas.getByRole('table').querySelectorAll('tbody tr')
            const firstCell = rows[0].children[0] as HTMLElement
            const secondCell = rows[1].children[0] as HTMLElement
            expect(firstCell.querySelector('img')!.getBoundingClientRect().width).toBe(28)
            await expect(within(firstCell).getByText(NFT_DESC)).toBeVisible()
            expect(secondCell.querySelector('img')).toBeNull()
            expect(secondCell.querySelector('p')).toBeNull()
        },
    },
    {
        tokens: {
            [first.id]: {logo: wtmr.src, description: NFT_DESC},
        },
    }
)
