import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {HEAD} from '../../../../../mock/fixtures.js'
import {batchAll, mined, sessionStart, timestampSet} from '../../../../../mock/fixtures/blocks.js'
import {all, cardsFit, columnTexts, expectPagersFit, tabPanel} from '../../../../.storybook/fit'
import {lastPage, pageMeta} from '../../../../.storybook/page'
import BlockPage from './page'
import {AIRDROP, QUIET, detail, genesis} from './page.stories.helpers'

export default {title: 'Pages/Block/Events', ...pageMeta(BlockPage)}

const ONE_EVENT = {...QUIET, block: {...QUIET.block, eventCount: 1}, events: QUIET.events.slice(0, 1)}

export const One: StoryObj = {
    ...detail(ONE_EVENT, {tab: 'events'}),
    play: all(cardsFit, async ({canvasElement}) => {
        const table = within(tabPanel(canvasElement, 'Block contents')).getByRole('table')
        expect(columnTexts(table, '#')).toEqual(['0'])
        expectPagersFit(canvasElement)
    }),
}

const SESSION_HEIGHT = HEAD - 160
const SESSION_AND_BATCH = mined(SESSION_HEIGHT, [timestampSet, (height: number) => batchAll(height, {count: 2})], {
    initialization: sessionStart(SESSION_HEIGHT),
})

export const SessionAndBatch: StoryObj = {
    ...detail(SESSION_AND_BATCH, {tab: 'events'}),
    play: async ({canvasElement}) => {
        const table = within(tabPanel(canvasElement, 'Block contents')).getByRole('table')
        const phases = columnTexts(table, 'Phase')
        const extrinsics = columnTexts(table, 'Extrinsic')
        const events = columnTexts(table, 'Event')
        expect(phases.slice(0, 3)).toEqual(['Initialization', 'Initialization', 'Initialization'])
        expect(phases.slice(-2)).toEqual(['Finalization', 'Finalization'])
        expect(extrinsics.slice(0, 3)).toEqual(['—', '—', '—'])
        expect(extrinsics.slice(-2)).toEqual(['—', '—'])
        expect(extrinsics[3]).toBe(`${SESSION_HEIGHT}-0`)
        expect(extrinsics[4]).toBe(`${SESSION_HEIGHT}-1`)
        await expect(within(table).getAllByText('from Balances.transfer_keep_alive')).toHaveLength(3)
        await expect(within(table).getAllByText('from Utility.batch_all')).toHaveLength(7)
        expect(events[3]).toBe('System.ExtrinsicSuccess')
        expect(events[14]).toBe('System.ExtrinsicSuccess')
        expectPagersFit(canvasElement)
    },
}

export const Many: StoryObj = {
    ...detail(AIRDROP, {tab: 'events'}),
    play: async ({canvasElement}) => {
        const table = within(tabPanel(canvasElement, 'Block contents')).getByRole('table')
        expect(columnTexts(table, '#')).toHaveLength(20)
        expectPagersFit(canvasElement)
    },
}

const AIRDROP_LAST = Number(lastPage(AIRDROP.events.length))

export const ManyLastPage: StoryObj = {
    ...detail(AIRDROP, {tab: 'events', page: AIRDROP_LAST}),
    play: all(cardsFit, async ({canvasElement}) => {
        const table = within(tabPanel(canvasElement, 'Block contents')).getByRole('table')
        const expected = AIRDROP.events.slice((AIRDROP_LAST - 1) * 20).map((e: {indexInBlock: number}) => String(e.indexInBlock))
        expect(columnTexts(table, '#')).toEqual(expected)
        expectPagersFit(canvasElement)
    }),
}

export const EmptyPastLastPage: StoryObj = {
    ...detail(AIRDROP, {tab: 'events', page: 999}),
    play: all(cardsFit, async ({canvasElement}) => {
        const panel = tabPanel(canvasElement, 'Block contents')
        const scope = within(panel)
        await expect(scope.getByText('None')).toBeVisible()
        await expect(scope.getByRole('link', {name: `last page, page ${AIRDROP_LAST}`})).toBeVisible()
        expect(scope.queryByRole('link', {current: 'page'})).toBeNull()
        expectPagersFit(canvasElement)
    }),
}

export const EmptyGenesis = genesis('events')
