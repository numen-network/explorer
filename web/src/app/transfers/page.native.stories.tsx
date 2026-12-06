import type {StoryObj} from '@storybook/nextjs-vite'
import {expect} from 'storybook/test'
import {PRIME_KEY, transferCases} from '../../../../mock/fixtures/accounts.js'
import {HEAD, rows, transfer} from '../../../../mock/fixtures.js'
import {all, cardsFit, expectPagersFit} from '../../../.storybook/fit'
import {pageMeta} from '../../../.storybook/page'
import TransfersPage from './page'
import {transfersStory, wellKnown} from './page.stories.helpers'

export default {title: 'Pages/Transfers/Native', ...pageMeta(TransfersPage), decorators: [wellKnown]}

export const Empty: StoryObj = {
    ...transfersStory({counts: {native: 0}}),
    play: all(cardsFit, async ({canvas}) => {
        await expect(canvas.getByText('A total of 0 NUMN transfers')).toBeVisible()
        await expect(canvas.getByText('No transfers yet.')).toBeVisible()
    }),
}

export const One: StoryObj = {
    ...transfersStory({transfers: [transfer(HEAD, 0)], counts: {native: 1}}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('A total of 1 NUMN transfer')).toBeVisible()
        expectPagersFit(canvasElement)
    }),
}

export const Many: StoryObj = {
    ...transfersStory({transfers: rows(20, transfer), counts: {native: 48_213, erc20: 1_204}}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('A total of 48,213 NUMN transfers')).toBeVisible()
        expectPagersFit(canvasElement)
    }),
}

// the edge cases, then the prime key paying out, so both well known accounts read by their label
export const EdgeCases = transfersStory({
    transfers: [...transferCases(), transfer(HEAD - 9, 6, {from: PRIME_KEY})],
})

export const Pagination: StoryObj = {
    ...transfersStory({transfers: rows(20, transfer), counts: {native: 48_213}, searchParams: {page: '2'}}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByRole('link', {name: 'page 2', current: 'page'})).toBeVisible()
        const pages = [...canvasElement.querySelectorAll<HTMLAnchorElement>('[data-slot=pagination] a[href]')]
        expect(pages.length).toBeGreaterThan(0)
        for (const a of pages) expect(new URL(a.href).pathname).toBe('/transfers')
        expectPagersFit(canvasElement)
    }),
}
