import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {shortHash} from '@/lib/format'
import {nftCollection} from '../../../../mock/fixtures/evm.js'
import {columnTexts, expectPagersFit} from '../../../.storybook/fit'
import {pageMeta} from '../../../.storybook/page'
import TokensPage from './page'
import {tokensTracker} from './page.stories.helpers'

export default {title: 'Pages/Tokens/ERC1155', ...pageMeta(TokensPage)}

const params = (a: Element) => Object.fromEntries(new URL((a as HTMLAnchorElement).href).searchParams)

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
        nftCollections: [
            first,
            nftCollection(4, 'ERC1155', {name: null, symbol: null}),
            ...Array.from({length: 18}, (_, i) => nftCollection(5 + i, 'ERC1155')),
        ],
        plain: 38,
        pairs: 14,
        erc721: 9,
        erc1155: 25,
        tab: 'erc1155',
    }),
    play: async ({canvas, canvasElement}) => {
        expect(canvasElement.querySelectorAll('tbody a[href^="/nft/"]')).toHaveLength(20)
        const table = canvas.getByRole('table')
        const rows = [...table.querySelectorAll<HTMLElement>('tbody tr')]
        expect(within(rows[1]).getByText('Unknown')).toBeVisible()
        expect(rows[1].querySelectorAll('a[href^="/nft/"] span')).toHaveLength(1)
        expect(columnTexts(table, 'Contract').slice(0, 2)).toEqual([`SC ${shortHash(first.id)}`, `SC ${shortHash(nftCollection(4, 'ERC1155').id)}`])
        expect(columnTexts(table, 'Token IDs').slice(0, 2)).toEqual(['25', '20'])
        expect(columnTexts(table, 'Holders').slice(0, 2)).toEqual(['129', '104'])
        expect(columnTexts(table, 'Transfers').slice(0, 2)).toEqual(['821', '671'])

        const pages = [...canvasElement.querySelectorAll('[data-slot=pagination] a[href]')]
        expect(pages.length).toBeGreaterThan(0)
        for (const a of pages) expect(params(a)).toMatchObject({tab: 'erc1155'})
        expect(canvas.getByRole('link', {name: 'last page, page 2'})).toBeVisible()
        expectPagersFit(canvasElement)
    },
}
