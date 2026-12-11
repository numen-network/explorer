import type {StoryObj} from '@storybook/nextjs-vite'
import {expect} from 'storybook/test'
import {PRIME_KEY, transferCases} from '../../../../mock/fixtures/accounts.js'
import {HEAD, rows, transfer} from '../../../../mock/fixtures.js'
import {all, cardsFit, columnTexts, expectPagersFit} from '../../../.storybook/fit'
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
        await expect(canvas.getByText('Latest 10,000')).toBeVisible()
        await expect(canvas.getByRole('link', {name: 'last page, page 500'})).toBeVisible()
        expectPagersFit(canvasElement)
    }),
}

// the edge cases, then the prime key paying out, so both well known accounts read by their label
export const EdgeCases: StoryObj = {
    ...transfersStory({
        transfers: [...transferCases(), transfer(HEAD - 9, 6, {from: PRIME_KEY})],
    }),
    play: all(cardsFit, async ({canvas}) => {
        const table = canvas.getByRole('columnheader', {name: 'Extrinsic'}).closest('table')!
        const froms = columnTexts(table, 'From')
        expect(froms[0]).toContain('Treasury')
        expect(froms[6]).toContain('Prime')
        expect(columnTexts(table, 'Extrinsic')[0]).toBe('—')
        expect(columnTexts(table, 'Call')[0]).toBe('—')
        const amounts = columnTexts(table, 'Amount')
        expect(amounts[4]).toBe('0.000000000000000001 NUMN')
        expect(amounts[5]).toBe('340,282,366,920,938,463,463.374607431768211455 NUMN')
    }),
}

// exact 10,000 total stays uncapped without the Latest 10,000 notice
export const Pagination: StoryObj = {
    ...transfersStory({transfers: rows(20, transfer), counts: {native: 10_000}, searchParams: {page: '2'}}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('A total of 10,000 NUMN transfers')).toBeVisible()
        await expect(canvas.getByRole('link', {name: 'page 2', current: 'page'})).toBeVisible()
        await expect(canvas.getByRole('link', {name: 'last page, page 500'})).toBeVisible()
        await expect(canvas.queryByText(/^Latest /)).toBeNull()
        const pages = [...canvasElement.querySelectorAll<HTMLAnchorElement>('[data-slot=pagination] a[href]')]
        expect(pages.length).toBeGreaterThan(0)
        for (const a of pages) expect(new URL(a.href).pathname).toBe('/transfers')
        expectPagersFit(canvasElement)
    }),
}

export const EmptyPastLastPage: StoryObj = {
    ...transfersStory({transfers: [], counts: {native: 40}, searchParams: {page: '5'}}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('A total of 40 NUMN transfers')).toBeVisible()
        await expect(canvas.getByText('No transfers yet.')).toBeVisible()
        await expect(canvas.getByRole('link', {name: 'last page, page 2'})).toBeVisible()
        expect(canvasElement.querySelector('[data-slot=pagination] [aria-current="page"]')).toBeNull()
        expectPagersFit(canvasElement)
    }),
}
