import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {HEAD} from '../../../../../mock/fixtures.js'
import {batchAll, mined, sessionStart, timestampSet} from '../../../../../mock/fixtures/blocks.js'
import {columnTexts, expectPagersFit, tabPanel} from '../../../../.storybook/fit'
import {lastPage, pageMeta} from '../../../../.storybook/page'
import BlockPage from './page'
import {AIRDROP, detail, genesis} from './page.stories.helpers'

export default {title: 'Pages/Block/Events', ...pageMeta(BlockPage)}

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
    play: async ({canvasElement}) => {
        const table = within(tabPanel(canvasElement, 'Block contents')).getByRole('table')
        const expected = AIRDROP.events.slice((AIRDROP_LAST - 1) * 20).map((e: {indexInBlock: number}) => String(e.indexInBlock))
        expect(columnTexts(table, '#')).toEqual(expected)
        expectPagersFit(canvasElement)
    },
}

export const EmptyGenesis = genesis('events')
