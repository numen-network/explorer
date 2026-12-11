import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {WTMR} from '../../../../mock/fixtures/evm.js'
import {all, cardsFit} from '../../../.storybook/fit'
import {pageMeta} from '../../../.storybook/page'
import TokensPage from './page'
import {tokensTracker} from './page.stories.helpers'

export default {title: 'Pages/Tokens/Overview', ...pageMeta(TokensPage)}

const statCards = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>('[data-slot=card]')].slice(0, 2)

export const WithWeeklyGrowth: StoryObj = {
    ...tokensTracker({tokens: [WTMR], plain: 1_200_000, pairs: 24_500, erc721: 9_067, erc1155: 1_000, weekTokens: 1_000, weekNfts: 234}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByRole('heading', {name: 'Token Tracker'})).toBeVisible()
        const [totalCard, breakdownCard] = statCards(canvasElement)

        const totalTitles = [...totalCard.querySelectorAll('[data-slot=card-title]')]
        expect(totalTitles.map(el => el.textContent)).toEqual(['1,234,567', '+1,234'])
        expect(totalTitles[1].querySelector('span')).toHaveClass('text-good')

        const links = within(breakdownCard).getAllByRole('link')
        expect(links.map(a => [a.textContent?.trim(), a.getAttribute('href')])).toEqual([
            ['ERC20', '/tokens?tab=erc20'],
            ['LP', '/tokens?tab=lp'],
            ['ERC721', '/tokens?tab=erc721'],
            ['ERC1155', '/tokens?tab=erc1155'],
        ])
        expect([...breakdownCard.querySelectorAll('[data-slot=card-title]')].map(el => el.textContent)).toEqual(['1,200,000', '24,500', '9,067', '1,000'])
    }),
}

export const ZeroWeeklyGrowth: StoryObj = {
    ...tokensTracker({tokens: [WTMR], plain: 1, pairs: 0, erc721: 0, erc1155: 0, weekTokens: 0, weekNfts: 0}),
    play: all(cardsFit, async ({canvasElement}) => {
        const [totalCard] = statCards(canvasElement)
        const totalTitles = [...totalCard.querySelectorAll('[data-slot=card-title]')]
        expect(totalTitles.map(el => el.textContent)).toEqual(['1', '+0'])
        expect(totalTitles[1].querySelector('span')).toHaveClass('text-dim')
    }),
}

export const UnknownWeeklyGrowth: StoryObj = {
    ...tokensTracker({tokens: [WTMR], plain: 38, pairs: 14, erc721: 9, erc1155: 3, headTimestamp: null}),
    play: all(cardsFit, async ({canvasElement}) => {
        const [totalCard, breakdownCard] = statCards(canvasElement)
        const totalTitles = [...totalCard.querySelectorAll('[data-slot=card-title]')]
        expect(totalTitles.map(el => el.textContent)).toEqual(['64', '—'])
        expect(totalTitles[1].querySelector('span')).toHaveClass('text-dim')
        expect([...breakdownCard.querySelectorAll('[data-slot=card-title]')].map(el => el.textContent)).toEqual(['38', '14', '9', '3'])
    }),
}
