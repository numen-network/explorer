import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {chainInfo, HEAD, numn, PEOPLE} from '../../../../mock/fixtures.js'
import {GENESIS, sealed} from '../../../../mock/fixtures/blocks.js'
import {all, cardsFit, columnTexts, expectPagersFit, expectShortHashes} from '../../../.storybook/fit'
import {pageMeta, pageStory} from '../../../.storybook/page'
import BlocksPage from './page'

export default {title: 'Pages/Blocks/List', ...pageMeta(BlocksPage)}

const TOTAL = HEAD + 1
const chain = (count: number, from = HEAD) => Array.from({length: count}, (_, i) => sealed(from - i))
const list = (rows: object[], searchParams: Record<string, string> = {}) =>
    pageStory(
        {
            blocks: ({where}: {where?: {height_eq?: number; height_lte?: number}} = {}) =>
                where?.height_eq === 0 ? [GENESIS] : where?.height_lte != null ? rows : [sealed(HEAD)],
            blocksConnection: {totalCount: TOTAL},
        },
        {searchParams}
    )

export const Empty: StoryObj = {
    ...pageStory({
        blocks: ({where}: {where?: {height_eq?: number; height_lte?: number}} = {}) =>
            where?.height_eq === 0 ? [GENESIS] : where?.height_lte != null ? [] : [sealed(HEAD)],
        blocksConnection: {totalCount: 0},
    }),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByRole('cell', {name: 'None'})).toBeVisible()
        expectPagersFit(canvasElement)
    }),
}

export const Many: StoryObj = {
    ...list(chain(20)),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        expect(canvas.getAllByRole('row')).toHaveLength(21)
        expectShortHashes(...columnTexts(canvasElement, 'Hash'))
        expectPagersFit(canvasElement)
    }),
}

export const Extremes: StoryObj = {
    ...list([
        sealed(987_654_321, {
            timestamp: '2026-11-20T12:00:00.000Z',
            author: PEOPLE[7],
            extrinsicCount: 12_345,
            eventCount: 987_654,
            reward: numn(987_654_321.123456),
            minerFees: numn(123_456.789),
        }),
    ]),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByRole('link', {name: '#987,654,321'})).toBeVisible()
        await expect(canvas.getByRole('cell', {name: '12,345'})).toBeVisible()
        await expect(canvas.getByRole('cell', {name: '987,654'})).toBeVisible()
        expectShortHashes(...columnTexts(canvasElement, 'Hash'))
        expectPagersFit(canvasElement)
    }),
}

// each hash shortens to 0x4…4 and large counts group their digits
export const CellFormatting: StoryObj = {
    ...list([...chain(2), sealed(HEAD - 2, {extrinsicCount: 3, eventCount: 3694}), ...chain(2, HEAD - 3)]),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        expectShortHashes(...columnTexts(canvasElement, 'Hash'))
        await expect(canvas.getByRole('cell', {name: '3,694'})).toBeVisible()
    }),
}

// the status column and the height mark read the same heads across the finalizedHead cutoff
export const StatusFollowsHeads: StoryObj = {
    ...list([sealed(HEAD, {finalized: true}), sealed(chainInfo.finalizedHead + 1, {finalized: true}), sealed(chainInfo.finalizedHead, {finalized: false})]),
    play: async ({canvasElement, canvas}) => {
        await expect(columnTexts(canvasElement, 'Status')).toEqual(['Confirming', 'Confirming', 'Finalized'])
        await expect(canvas.getAllByRole('img').map(icon => icon.getAttribute('aria-label'))).toEqual(['Confirming', 'Confirming', 'Finalized'])
    },
}

// blocks stay uncapped past 10,000 rows and honour a smaller page size
export const MiddlePage: StoryObj = {
    ...list(chain(10, HEAD - 49_990), {page: '5000', size: '10'}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        expect(canvas.getAllByRole('row')).toHaveLength(11)
        const pager = within(canvas.getByRole('navigation'))
        await expect(pager.getByRole('link', {name: 'page 5000', current: 'page'})).toBeVisible()
        await expect(pager.getByRole('combobox', {name: 'Rows per page'})).toHaveTextContent('10 / page')
        await expect(canvas.queryByText(/^Latest /)).toBeNull()
        expectPagersFit(canvasElement)
    }),
}

// the pager stands on the last page with nowhere further to go
export const LastPage: StoryObj = {
    ...list([GENESIS], {page: '50001'}),
    play: async ({canvas}) => {
        const pager = within(canvas.getByRole('navigation'))
        await expect(pager.getAllByRole('link', {name: /page \d+$/}).find(link => link.getAttribute('aria-current') === 'page')).toHaveTextContent('50001')
        await expect(pager.getByRole('link', {name: /next/i})).toHaveAttribute('aria-disabled', 'true')
    },
}

// genesis carries no timestamp or author, so it uses the configured genesis time and a dash for miner
export const OnlyGenesis: StoryObj = {
    ...pageStory({blocks: [GENESIS], blocksConnection: {totalCount: 1}}),
    play: async ({canvasElement}) => {
        expect(columnTexts(canvasElement, /^Age \| Date/)).toEqual([expect.stringContaining('| 2026-09-14 01:00:00')])
        expect(columnTexts(canvasElement, 'Miner')).toEqual(['—'])
    },
}

// a network the config has no genesis time for, like the testnet, leaves the empty mark where the age and date go
export const OnlyGenesisUnconfigured: StoryObj = {
    ...pageStory({blocks: [GENESIS], blocksConnection: {totalCount: 1}, chainInfos: [{...chainInfo, evmChainId: 320261}]}),
    play: async ({canvasElement}) => expect(columnTexts(canvasElement, /^Age \| Date/)).toEqual(['—']),
}

export const EmptyPastLastPage: StoryObj = {
    ...list([], {page: '60000'}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByRole('cell', {name: 'None'})).toBeVisible()
        const pager = within(canvas.getByRole('navigation'))
        await expect(pager.getByRole('link', {name: 'last page, page 50001'})).toBeVisible()
        await expect(pager.queryByRole('link', {current: 'page'})).toBeNull()
        expectPagersFit(canvasElement)
    }),
}
