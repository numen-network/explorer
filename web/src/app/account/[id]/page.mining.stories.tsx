import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, screen, userEvent, waitFor, within} from 'storybook/test'
import {shortHash} from '@/lib/format'
import {ss58Encode} from '@/lib/ss58'
import {CHAIN, minedBlockRows, minedDays, minerWindow, SUBJECT} from '../../../../../mock/fixtures/accounts.js'
import {chainInfo, numn} from '../../../../../mock/fixtures.js'
import {categoriesIn, columnTexts} from '../../../../.storybook/fit'
import {pageMeta} from '../../../../.storybook/page'
import AccountPage from './page'
import {wellKnown, story, activePage, pagerHrefs} from './page.stories.helpers'

export default {title: 'Pages/Account/Mining', ...pageMeta(AccountPage), decorators: [wellKnown]}

const SUBJECT_ADDR = ss58Encode(SUBJECT, chainInfo.ss58)

// a figure on the mining tile, read off the label above it
const tileFigure = (root: HTMLElement, label: string) =>
    [...root.querySelectorAll('[data-slot=card-description]')].find(d => d.textContent.trim() === label)!.parentElement!.querySelector('[data-slot=card-title]')!.textContent

// how many days the chart draws a bar for
const chartDays = (root: HTMLElement) => categoriesIn(root).map(days => days.length)

const ONE_BLOCK = [{...minedDays(1)[0], blocks: 1, rewards: numn(150)}]

export const OneBlock: StoryObj = {
    ...story({minerDays: ONE_BLOCK, minerWindow: minerWindow(ONE_BLOCK, [400, 20]), mined: minedBlockRows(1)}, {tab: 'mining'}),
    play: async ({canvasElement}) => {
        const block = minedBlockRows(1)[0]
        await expect(tileFigure(canvasElement, 'Blocks produced')).toBe('1')
        await expect(tileFigure(canvasElement, 'Cumulative rewards')).toBe('150 NUMN')
        await expect(canvasElement.querySelector('[aria-label="Block production rewards (150 NUMN) + fees (0 NUMN)."]')).not.toBeNull()
        await expect(tileFigure(canvasElement, '30-day ranking/share')).toBe('#3 / 0.23%')
        await expect(tileFigure(canvasElement, 'Latest block')).toBe(`#${block.height.toLocaleString('en-US')}`)
        await waitFor(() => expect(chartDays(canvasElement)).toEqual([1]))

        const hashTrigger = within(canvasElement).getByText(shortHash(block.hash))
        await userEvent.hover(hashTrigger)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent(block.hash)
        await userEvent.unhover(hashTrigger)
        await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())
    },
}

// sixty days mined and the chart draws the last thirty, fees of 0.0021 on every other day run the lifetime total past two decimals
export const Many: StoryObj = {
    ...story({minerDays: minedDays(60), minerWindow: minerWindow(minedDays(30), [900, 2_400, 40]), mined: minedBlockRows(20)}, {tab: 'mining'}),
    play: async ({canvasElement}) => {
        await waitFor(() => expect(chartDays(canvasElement)).toEqual([30]))
        await expect(tileFigure(canvasElement, 'Blocks produced')).toBe('3,390')
        await expect(tileFigure(canvasElement, 'Cumulative rewards')).toBe('≈508.5K NUMN')
        await expect(canvasElement.querySelector('[aria-label="Block production rewards (508,500 NUMN) + fees (0.063 NUMN)."]')).not.toBeNull()
        await expect(tileFigure(canvasElement, '30-day ranking/share')).toBe('#2 / 33.66%')

        await expect(columnTexts(canvasElement, 'Production reward')).toContain(`150 ${CHAIN.symbol}`)
        const fees = columnTexts(canvasElement, 'Fees')
        await expect(fees).toContain(`0.0021 ${CHAIN.symbol}`)
        await expect(fees).toContain(`0 ${CHAIN.symbol}`)

        expect(activePage(canvasElement)).toBe('1')
        const hrefs = pagerHrefs(canvasElement)
        expect(hrefs.every(h => h.startsWith(`/account/${SUBJECT_ADDR}?tab=mining&`))).toBe(true)
        expect(hrefs).toContain(`/account/${SUBJECT_ADDR}?tab=mining&page=2&size=20`)
        expect(within(canvasElement).queryByText('Latest 10,000')).toBeNull()
    },
}

// sole miner in the 30-day window on page 2 with lifetime blocks past the 10,000 pager cap
export const Capped: StoryObj = {
    ...story({minerDays: minedDays(30), minerWindow: minerWindow(minedDays(30), []), mined: minedBlockRows(20), counts: {mined: 10_001}}, {tab: 'mining', page: '2'}),
    play: async ({canvas, canvasElement}) => {
        await expect(tileFigure(canvasElement, 'Blocks produced')).toBe('10,001')
        await expect(tileFigure(canvasElement, '30-day ranking/share')).toBe('#1 / 100.00%')
        expect(activePage(canvasElement)).toBe('2')
        const hrefs = pagerHrefs(canvasElement)
        expect(hrefs.every(h => h.startsWith(`/account/${SUBJECT_ADDR}?tab=mining&`))).toBe(true)
        expect(hrefs).toContain(`/account/${SUBJECT_ADDR}?tab=mining&page=500&size=20`)
        expect(hrefs.some(h => h.includes('page=501'))).toBe(false)
        await expect(canvas.getByText('Latest 10,000')).toBeVisible()
    },
}

// share below 0.01% truncates to <0.01% rather than 0%
export const TinyShare: StoryObj = {
    ...story({minerDays: ONE_BLOCK, minerWindow: minerWindow(ONE_BLOCK, [20_000]), mined: minedBlockRows(1)}, {tab: 'mining'}),
    play: async ({canvasElement}) => expect(tileFigure(canvasElement, '30-day ranking/share')).toBe('#2 / <0.01%'),
}

// mined before the window opened, so the window has no rank for it
export const OutsideWindow: StoryObj = {
    ...story({minerDays: minedDays(60).slice(40), minerWindow: minerWindow([], [500]), mined: minedBlockRows(20)}, {tab: 'mining'}),
    play: async ({canvasElement}) => expect(tileFigure(canvasElement, '30-day ranking/share')).toBe('—'),
}
