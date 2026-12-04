import type {StoryObj} from '@storybook/nextjs-vite'
import {expect} from 'storybook/test'
import {WTMR} from '../../../../mock/fixtures/evm.js'
import {pageMeta} from '../../../.storybook/page'
import TokensPage from './page'
import {tokensTracker} from './page.stories.helpers'

export default {title: 'Pages/Tokens/Overview', ...pageMeta(TokensPage)}

export const WithWeeklyGrowth: StoryObj = {
    ...tokensTracker({tokens: [WTMR], plain: 38, pairs: 14, erc721: 9, erc1155: 3, weekTokens: 4, weekNfts: 2}),
    play: async ({canvas}) => {
        await expect(canvas.getByRole('heading', {name: 'Token Tracker'})).toBeVisible()
        await expect(canvas.getByText('64')).toBeVisible()
        await expect(canvas.getByText('+6')).toBeVisible()
    },
}

export const ZeroWeeklyGrowth: StoryObj = {
    ...tokensTracker({tokens: [WTMR], plain: 1, pairs: 0, erc721: 0, erc1155: 0, weekTokens: 0, weekNfts: 0}),
    play: async ({canvas}) => {
        await expect(canvas.getByText('+0')).toBeVisible()
    },
}
