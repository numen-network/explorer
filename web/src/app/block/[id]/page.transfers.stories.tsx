import type {Decorator, StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {WellKnownProvider} from '@/components/wellKnown'
import {ss58Encode} from '@/lib/ss58'
import {chainInfo, HEAD, squidId, transfer as transferRow} from '../../../../../mock/fixtures.js'
import {PRIME_KEY, transferCases} from '../../../../../mock/fixtures/accounts.js'
import {mined, timestampSet, transfer} from '../../../../../mock/fixtures/blocks.js'
import {all, cardsFit, columnTexts, expectPagersFit, tabPanel} from '../../../../.storybook/fit'
import {lastPage, pageMeta} from '../../../../.storybook/page'
import BlockPage from './page'
import {AIRDROP, BUSY, detail} from './page.stories.helpers'

const wellKnown: Decorator = Story => (
    <WellKnownProvider treasury={ss58Encode(chainInfo.treasuryAccount, chainInfo.ss58)} prime={ss58Encode(PRIME_KEY.id, chainInfo.ss58)} evmChainId={chainInfo.evmChainId}>
        <Story />
    </WellKnownProvider>
)

export default {title: 'Pages/Block/Transfers | Native', ...pageMeta(BlockPage), decorators: [wellKnown]}

const ONE = mined(HEAD - 180, [timestampSet, transfer])

export const One: StoryObj = {
    ...detail(ONE, {tab: 'transfers'}),
    play: async ({canvas, canvasElement}) => {
        const table = canvas.getByRole('columnheader', {name: 'Extrinsic'}).closest('table')!
        const headers = within(table).getAllByRole('columnheader').map(h => h.textContent)
        expect(headers).toEqual(['Extrinsic', 'From', 'To', 'Amount', 'Call'])
        expect(columnTexts(table, 'Call')).toEqual(['transfer_keep_alive'])
        expectPagersFit(canvasElement)
    },
}

export const Many: StoryObj = {
    ...detail(BUSY, {tab: 'transfers'}),
    play: async ({canvas}) => {
        const table = canvas.getByRole('columnheader', {name: 'Extrinsic'}).closest('table')!
        const h = BUSY.block.height
        expect(columnTexts(table, 'Extrinsic')).toEqual([`${h}-2`, ...Array(7).fill(`${h}-3`), `${h}-5`, `${h}-5`, `${h}-7`, `${h}-7`])
    },
}

export const PayoutBatch: StoryObj = {
    ...detail(AIRDROP, {tab: 'transfers'}),
    play: async ({canvas}) => {
        const table = canvas.getByRole('columnheader', {name: 'Extrinsic'}).closest('table')!
        expect(columnTexts(table, 'Call')).toEqual(Array(20).fill('vested_transfer'))
    },
}

export const PayoutBatchPage2: StoryObj = {
    ...detail(AIRDROP, {tab: 'transfers', page: 2}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        const table = canvas.getByRole('columnheader', {name: 'Extrinsic'}).closest('table')!
        expect(columnTexts(table, 'Call')).toEqual(Array(20).fill('vested_transfer'))
        await expect(canvas.getByRole('link', {name: 'page 2', current: 'page'})).toBeVisible()
        expectPagersFit(canvasElement)
    }),
}

const AIRDROP_LAST = Number(lastPage(AIRDROP.transfers.length))

export const PayoutBatchLastPage: StoryObj = {
    ...detail(AIRDROP, {tab: 'transfers', page: AIRDROP_LAST}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        const table = canvas.getByRole('columnheader', {name: 'Extrinsic'}).closest('table')!
        expect(columnTexts(table, 'Call')).toHaveLength(AIRDROP.transfers.length - (AIRDROP_LAST - 1) * 20)
        expectPagersFit(canvasElement)
    }),
}

export const EmptyPastLastPage: StoryObj = {
    ...detail(AIRDROP, {tab: 'transfers', page: 99}),
    play: all(cardsFit, async ({canvasElement}) => {
        const panel = tabPanel(canvasElement, 'Transfers')
        const scope = within(panel)
        await expect(scope.getByText('No transfers yet.')).toBeVisible()
        const pager = within(scope.getByRole('navigation', {name: 'pagination'}))
        await expect(pager.getByRole('link', {name: `last page, page ${AIRDROP_LAST}`})).toBeVisible()
        expect(pager.queryByRole('link', {current: 'page'})).toBeNull()
        expectPagersFit(canvasElement)
    }),
}

export const EdgeCases: StoryObj = {
    ...detail(BUSY, {
        tab: 'transfers',
        transfers: [
            ...transferCases(BUSY.block.height).map((t, i) => ({...t, block: {height: BUSY.block.height}, extrinsic: t.extrinsic && {id: squidId(BUSY.block.height, i + 1)}})),
            transferRow(BUSY.block.height, 7, {from: PRIME_KEY}),
        ],
    }),
    play: all(cardsFit, async ({canvas}) => {
        const table = canvas.getByRole('columnheader', {name: 'Extrinsic'}).closest('table')!
        expect(columnTexts(table, 'Extrinsic')[0]).toBe('—')
        expect(columnTexts(table, 'Call')[0]).toBe('—')
        await expect(within(table).getByRole('link', {name: 'Treasury'})).toBeVisible()
        await expect(within(table).getByRole('link', {name: 'Prime'})).toBeVisible()
        const amounts = columnTexts(table, 'Amount')
        expect(amounts[4]).toBe('0.000000000000000001 NUMN')
        expect(amounts[5]).toBe('340,282,366,920,938,463,463.374607431768211455 NUMN')
    }),
}
