import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, screen, waitFor, within} from 'storybook/test'
import {shortHash} from '@/lib/format'
import {NFT_TOKEN_IDS_TIP} from '@/lib/nft'
import {nftCollection} from '../../../../mock/fixtures/evm.js'
import {columnTexts, expectPagersFit} from '../../../.storybook/fit'
import {MOCK_TOKEN_LOGO, withNetworkConfig} from '../../../.storybook/networkConfig'
import {pageMeta} from '../../../.storybook/page'
import TokensPage from './page'
import {tokensTracker} from './page.stories.helpers'

export default {title: 'Pages/Tokens/ERC721', ...pageMeta(TokensPage)}

const linked = (root: HTMLElement) => [...root.querySelectorAll('tbody a[href^="/nft/"]')].map(link => link.getAttribute('href'))
const params = (a: Element) => Object.fromEntries(new URL((a as HTMLAnchorElement).href).searchParams)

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
            ...Array.from({length: 17}, (_, i) => nftCollection(3 + i, 'ERC721')),
        ],
        plain: 38,
        pairs: 14,
        erc721: 45,
        erc1155: 3,
        tab: 'erc721',
    }),
    play: async ({canvas, canvasElement, userEvent}) => {
        expect(linked(canvasElement)).toHaveLength(20)
        const table = canvas.getByRole('table')
        const rows = [...table.querySelectorAll<HTMLElement>('tbody tr')]
        expect(within(rows[2]).getByText('Unknown')).toBeVisible()
        expect(rows[2].querySelectorAll('a[href^="/nft/"] span')).toHaveLength(1)
        expect(columnTexts(table, 'Token IDs').slice(0, 3)).toEqual(['10,000', '5,000', '3,333'])
        expect(columnTexts(table, 'Holders').slice(0, 3)).toEqual(['1,842', '921', '614'])
        expect(columnTexts(table, 'Transfers').slice(0, 3)).toEqual(['24,619', '12,310', '8,206'])
        expect(columnTexts(table, 'First seen').slice(0, 3)).toEqual(['#512,000', '#516,000', '#520,000'])

        const tokenIdsTip = canvas.getByLabelText(NFT_TOKEN_IDS_TIP)
        await userEvent.hover(tokenIdsTip)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent(NFT_TOKEN_IDS_TIP)
        await userEvent.unhover(tokenIdsTip)
        await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())

        const pages = [...canvasElement.querySelectorAll('[data-slot=pagination] a[href]')]
        expect(pages.length).toBeGreaterThan(0)
        for (const a of pages) expect(params(a)).toMatchObject({tab: 'erc721'})
        expect(canvas.getByRole('link', {name: 'last page, page 3'})).toBeVisible()
        expectPagersFit(canvasElement)
    },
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
            [first.id]: {logo: MOCK_TOKEN_LOGO, description: NFT_DESC},
        },
    }
)
