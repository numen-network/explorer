import type {Decorator, StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {WellKnownProvider} from '@/components/wellKnown'
import {ss58Encode} from '@/lib/ss58'
import {chainInfo, transfer as transferRow} from '../../../../../mock/fixtures.js'
import {PRIME_KEY, transferCases} from '../../../../../mock/fixtures/accounts.js'
import {batchAll, multisigBatch, proxied, transfer} from '../../../../../mock/fixtures/blocks.js'
import {all, cardsFit, columnTexts, expectPagersFit, tabCount} from '../../../../.storybook/fit'
import {lastPage, pageMeta} from '../../../../.storybook/page'
import ExtrinsicPage from './page'
import {H, of, detail, payout} from './page.stories.helpers'

const wellKnown: Decorator = Story => (
    <WellKnownProvider treasury={ss58Encode(chainInfo.treasuryAccount, chainInfo.ss58)} prime={ss58Encode(PRIME_KEY.id, chainInfo.ss58)} evmChainId={chainInfo.evmChainId}>
        <Story />
    </WellKnownProvider>
)

export default {title: 'Pages/Extrinsic/Transfers', ...pageMeta(ExtrinsicPage), decorators: [wellKnown]}

export const One: StoryObj = {
    ...detail(of(transfer)),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        const table = canvas.getByRole('columnheader', {name: 'From'}).closest('table')!
        const headers = within(table).getAllByRole('columnheader').map(h => h.textContent)
        expect(headers).toEqual(['From', 'To', 'Amount', 'Call'])
        expect(columnTexts(table, 'Call')).toEqual(['transfer_keep_alive'])
        expectPagersFit(canvasElement)
    }),
}

export const BatchAll: StoryObj = {
    ...detail(of(batchAll)),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(columnTexts(canvasElement, 'Call')).toHaveLength(7)
        expectPagersFit(canvasElement)
    }),
}

// a proxy runs a batch for the account it stands in for, so the transfers come from that account
export const ProxyNested: StoryObj = {
    ...detail(of(proxied)),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(columnTexts(canvasElement, 'From')).toEqual(['Polaris Guild/payouts', 'Polaris Guild/payouts'])
        expectPagersFit(canvasElement)
    }),
}

export const PayoutBatch: StoryObj = {
    ...detail(payout),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        expect(columnTexts(canvasElement, 'Call')).toEqual(Array(20).fill('vested_transfer'))
        await expect(canvas.getByRole('link', {name: 'page 1', current: 'page'})).toBeVisible()
        expectPagersFit(canvasElement)
    }),
}

export const PayoutBatchPage2: StoryObj = {
    ...detail(payout, {tab: 'transfers', page: '2'}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        expect(columnTexts(canvasElement, 'Call')).toEqual(Array(20).fill('vested_transfer'))
        await expect(canvas.getByRole('link', {name: 'page 2', current: 'page'})).toBeVisible()
        expectPagersFit(canvasElement)
    }),
}

const PAYOUT_LAST = lastPage(payout.transfers.length)

export const PayoutBatchLastPage: StoryObj = {
    ...detail(payout, {tab: 'transfers', page: PAYOUT_LAST}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        expect(columnTexts(canvasElement, 'Call')).toHaveLength(payout.transfers.length - (Number(PAYOUT_LAST) - 1) * 20)
        await expect(canvas.getByRole('link', {name: `last page, page ${PAYOUT_LAST}`, current: 'page'})).toBeVisible()
        expectPagersFit(canvasElement)
    }),
}

export const EmptyPastLastPage: StoryObj = {
    ...detail(payout, {tab: 'transfers', page: '99'}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('No transfers yet.')).toBeVisible()
        await expect(canvas.getByRole('link', {name: `last page, page ${PAYOUT_LAST}`})).toBeVisible()
        expect(within(canvas.getByRole('navigation', {name: 'pagination'})).queryByRole('link', {current: 'page'})).toBeNull()
        expectPagersFit(canvasElement)
    }),
}

export const EdgeCases: StoryObj = {
    ...detail({...of(batchAll), transfers: [...transferCases(H), transferRow(H, 6, {from: PRIME_KEY})]}),
    play: all(cardsFit, async ({canvas}) => {
        const table = canvas.getByRole('columnheader', {name: 'From'}).closest('table')!
        expect(columnTexts(table, 'Call')[0]).toBe('—')
        await expect(within(table).getByRole('link', {name: 'Treasury'})).toBeVisible()
        await expect(within(table).getByRole('link', {name: 'Prime'})).toBeVisible()
        const amounts = columnTexts(table, 'Amount')
        expect(amounts[4]).toBe('0.000000000000000001 NUMN')
        expect(amounts[5]).toBe('340,282,366,920,938,463,463.374607431768211455 NUMN')
    }),
}

export const UnknownTabShowsTransfers: StoryObj = {
    ...detail(of(transfer), {tab: 'bogus'}),
    play: all(cardsFit, async ({canvas}) => {
        const table = canvas.getByRole('columnheader', {name: 'From'}).closest('table')!
        expect(columnTexts(table, 'Call')).toEqual(['transfer_keep_alive'])
    }),
}

// when Multisig events exist but no multisig op resolves, ?tab=multisig falls back to Transfers with its rows loaded
export const UnstoredMultisigShowsTransfers: StoryObj = {
    ...detail({...of(multisigBatch), multisigOps: []}, {tab: 'multisig'}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        expect(tabCount(canvasElement, 'multisig')).toBeNull()
        const table = canvas.getByRole('columnheader', {name: 'From'}).closest('table')!
        expect(columnTexts(table, 'Call')).toEqual(['transfer_keep_alive'])
    }),
}
