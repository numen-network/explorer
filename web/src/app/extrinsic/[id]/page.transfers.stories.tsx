import type {Decorator, StoryObj} from '@storybook/nextjs-vite'
import {expect} from 'storybook/test'
import {WellKnownProvider} from '@/components/wellKnown'
import {ss58Encode} from '@/lib/ss58'
import {chainInfo, transfer as transferRow} from '../../../../../mock/fixtures.js'
import {PRIME_KEY, transferCases} from '../../../../../mock/fixtures/accounts.js'
import {batchAll, batchInterrupted, proxied, transfer} from '../../../../../mock/fixtures/blocks.js'
import {columnTexts} from '../../../../.storybook/fit'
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
    play: async ({canvasElement}) => expect(columnTexts(canvasElement, 'Call')).toEqual(['transfer_keep_alive']),
}

export const BatchAll: StoryObj = {
    ...detail(of(batchAll)),
    play: async ({canvasElement}) => expect(columnTexts(canvasElement, 'Call')).toHaveLength(7),
}

// a plain batch stops at the first failing item, so only the transfers before it ran
export const BatchInterrupted: StoryObj = {
    ...detail(of(batchInterrupted)),
    play: async ({canvasElement}) => expect(columnTexts(canvasElement, 'Call')).toEqual(['transfer_keep_alive', 'transfer_keep_alive']),
}

// a proxy runs a batch for the account it stands in for, so the transfers come from that account
export const ProxyNested: StoryObj = {
    ...detail(of(proxied)),
    play: async ({canvasElement}) => expect(columnTexts(canvasElement, 'From')).toEqual(['Polaris Guild/payouts', 'Polaris Guild/payouts']),
}

export const PayoutBatch: StoryObj = {
    ...detail(payout),
    play: async ({canvasElement}) => expect(columnTexts(canvasElement, 'Call')).toEqual(Array(20).fill('vested_transfer')),
}

export const PayoutBatchPage2 = detail(payout, {tab: 'transfers', page: '2'})

export const PayoutBatchLastPage = detail(payout, {tab: 'transfers', page: lastPage(payout.transfers.length)})

export const EdgeCases = detail({...of(batchAll), transfers: [...transferCases(H), transferRow(H, 6, {from: PRIME_KEY})]})
