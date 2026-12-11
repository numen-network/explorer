import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {HEAD, person} from '../../../../../mock/fixtures.js'
import {heartbeat, mined, timestampSet, transfer, vestingPayout} from '../../../../../mock/fixtures/blocks.js'
import {all, cardsFit, columnTexts, expectPagersFit, tabPanel} from '../../../../.storybook/fit'
import {pageMeta} from '../../../../.storybook/page'
import BlockPage from './page'
import {QUIET, detail, genesis} from './page.stories.helpers'

export default {title: 'Pages/Block/Extrinsics', ...pageMeta(BlockPage)}

const crowd = (i: number) => (i % 4 === 0 ? heartbeat : (height: number) => transfer(height, {from: person(i), to: person(i + 3)}))
const CROWDED = mined(HEAD - 400, [timestampSet, ...Array.from({length: 44}, (_, i) => crowd(i))])
const PAYOUT_SIZES = [526, 731, 412, 650]
const PAYOUTS = mined(HEAD - 520, [timestampSet, ...PAYOUT_SIZES.map(count => (height: number) => vestingPayout(height, {count}))])

export const One: StoryObj = {
    ...detail(QUIET),
    play: all(cardsFit, async ({canvasElement}) => {
        const table = within(tabPanel(canvasElement, 'Block contents')).getByRole('table')
        expect(columnTexts(table, 'Call')).toEqual(['Timestamp.set'])
        expectPagersFit(canvasElement)
    }),
}

export const Many: StoryObj = {
    ...detail(CROWDED),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        const table = within(tabPanel(canvasElement, 'Block contents')).getByRole('table')
        expect(columnTexts(table, 'Call')).toHaveLength(20)
        await expect(canvas.getByRole('link', {name: 'last page, page 3'})).toBeVisible()
        expectPagersFit(canvasElement)
    }),
}

export const ManyLastPage: StoryObj = {
    ...detail(CROWDED, {page: 3}),
    play: all(cardsFit, async ({canvasElement}) => {
        const table = within(tabPanel(canvasElement, 'Block contents')).getByRole('table')
        expect(columnTexts(table, 'Call')).toHaveLength(5)
        expectPagersFit(canvasElement)
    }),
}

export const EmptyPastLastPage: StoryObj = {
    ...detail(CROWDED, {page: 99}),
    play: all(cardsFit, async ({canvasElement}) => {
        const panel = tabPanel(canvasElement, 'Block contents')
        const scope = within(panel)
        await expect(scope.getByText('None')).toBeVisible()
        await expect(scope.getByRole('link', {name: 'last page, page 3'})).toBeVisible()
        expect(scope.queryByRole('link', {current: 'page'})).toBeNull()
        expectPagersFit(canvasElement)
    }),
}

// requesting a hidden transfer tab on a quiet block triggers blockDetail's fallback extrinsics query
export const AbsentTabFallback: StoryObj = {
    ...detail(QUIET, {tab: 'transfers'}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        const nav = canvas.getByRole('navigation', {name: 'Block contents'})
        expect(within(nav).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Extrinsics/)
        const table = within(tabPanel(canvasElement, 'Block contents')).getByRole('table')
        expect(columnTexts(table, 'Call')).toEqual(['Timestamp.set'])
        expectPagersFit(canvasElement)
    }),
}

// thousands of leaf calls across one block, each row counting its own
export const PayoutBatches: StoryObj = {
    ...detail(PAYOUTS),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        for (const count of PAYOUT_SIZES) await expect(canvas.getByText(`${count}× Vesting.vested_transfer`)).toBeVisible()
        expectPagersFit(canvasElement)
    }),
}

export const EmptyGenesis = genesis()
