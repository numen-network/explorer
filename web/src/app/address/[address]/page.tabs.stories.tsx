import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {
    evmAddress,
    evmLog,
    evmTx,
    holding,
    NOT_HELD,
    token,
    tokenApproval,
    tokenApprovalEvent,
    tokenTransfer,
    TOPIC,
    topicOf,
    units,
    WTMR,
    ZERO_ADDRESS,
} from '../../../../../mock/fixtures/evm.js'
import {NST} from '../../../../../mock/fixtures/sourcify.js'
import {tabCount} from '../../../../.storybook/fit'
import {pageMeta} from '../../../../.storybook/page'
import {sourcify} from '../../../../.storybook/sourcify'
import EvmAddressPage from './page'
import {addressPage, alice, contract, deploy, everyTx} from './page.stories.helpers'

// pages get the chain's EVM id from the root layout, token logos are keyed by it
export default {title: 'Pages/EVM Address/Tabs', ...pageMeta(EvmAddressPage)}

const TXS = [evmTx(999_990, 0, everyTx[0])]
const PUBLISHED = [{id: evmAddress(90), deployBlock: 999_500, deployTimestamp: '2026-11-29T18:10:04.000Z', txCount: 4}]
const nav = (root: HTMLElement) => within(within(root).getByRole('navigation', {name: 'Address'}))

// a factory contract holding tokens shows every tab and opens on Transactions. Contract has no count
export const EveryTab: StoryObj = {
    ...addressPage(contract, {
        txs: [deploy],
        transfers: [tokenTransfer(WTMR, 999_990, 0, {from: contract, to: alice})],
        created: [deploy],
        holdings: [holding(WTMR, units(1_234.5, 1))],
        approvals: [tokenApproval({token: WTMR.id, owner: contract, spender: alice, amount: units(500, 1)})],
        approvalEvents: [tokenApprovalEvent({token: WTMR.id, owner: contract, spender: alice, amount: units(500, 1)})],
        logs: [evmLog(deploy, 0, {address: contract, topics: [TOPIC.ownershipTransferred, topicOf(ZERO_ADDRESS), topicOf(alice)]})],
        published: PUBLISHED,
    }),
    play: async ({canvasElement}) => {
        expect(nav(canvasElement).getAllByRole('link').map(a => [new URL(a.getAttribute('href')!, 'http://x').searchParams.get('tab'), a.querySelector('[data-slot=badge]')?.textContent ?? null, a.getAttribute('aria-current')])).toEqual([
            ['txs', '1', 'page'],
            ['transfers', '1', null],
            ['holdings', '1', null],
            ['approvals', '1', null],
            ['contract', null, null],
            ['events', '1', null],
            ['analysis', null, null],
            ['contracts', '1', null],
        ])
    },
}

// a token at a zero balance or with no answer to balanceOf goes uncounted
export const EoaTokensCountSkipsNotHeld: StoryObj = {
    ...addressPage(alice, {txs: TXS, holdings: [holding(token(1), units(5_000_000, 18)), holding(WTMR, units(1_234.5, 1))], notHeld: NOT_HELD}),
    play: async ({canvasElement}) => expect(tabCount(canvasElement, 'holdings')).toBe('2'),
}

// a plain EOA hides all six conditional tabs and falls back to Transactions when an unavailable tab is requested
export const EoaHiddenTabsFallback: StoryObj = {
    ...addressPage(alice, {txs: TXS, notHeld: NOT_HELD}, {tab: 'holdings'}),
    play: async ({canvasElement}) => {
        expect(nav(canvasElement).getAllByRole('link').map(a => [new URL(a.getAttribute('href')!, 'http://x').searchParams.get('tab'), a.querySelector('[data-slot=badge]')?.textContent ?? null, a.getAttribute('aria-current')])).toEqual([
            ['txs', '1', 'page'],
            ['transfers', '0', null],
        ])
    },
}

// an EOA that deployed contracts shows Contracts Published without Contract or Events tabs
export const EoaWithContractsPublishedTab: StoryObj = {
    ...addressPage(alice, {txs: TXS, published: PUBLISHED}),
    play: async ({canvasElement}) => {
        expect(nav(canvasElement).getAllByRole('link').map(a => [new URL(a.getAttribute('href')!, 'http://x').searchParams.get('tab'), a.querySelector('[data-slot=badge]')?.textContent ?? null])).toEqual([
            ['txs', '1'],
            ['transfers', '0'],
            ['contracts', '1'],
        ])
        expect(nav(canvasElement).queryByRole('link', {name: /^Contract$/})).toBeNull()
    },
}

// a precompile without a Contract or Token row still counts as a contract once it emits logs
export const PrecompileWithLogsShowsEventsTab: StoryObj = {
    ...addressPage(
        '0x0000000000000000000000000000000000000802',
        {
            contractInfo: null,
            asToken: null,
            logs: [evmLog(TXS[0], 0, {address: '0x0000000000000000000000000000000000000802', topics: [TOPIC.transfer, topicOf(alice), topicOf(alice)], data: '0x'})],
        },
        {tab: 'events'}
    ),
    play: async ({canvasElement}) => {
        expect(nav(canvasElement).queryByRole('link', {name: /^Contract/})).not.toBeNull()
        expect(tabCount(canvasElement, 'events')).toBe('1')
        expect(nav(canvasElement).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Events/)
    },
}

// an address whose approvals were all revoked still shows the Approvals tab at zero so history stays reachable
export const RevokedAllApprovalsShowsZeroTab: StoryObj = {
    ...addressPage(
        alice,
        {
            txs: TXS,
            approvals: [tokenApproval({token: WTMR.id, owner: alice, spender: evmAddress(20), amount: '0', active: false, eventCount: 2})],
            approvalEvents: [
                tokenApprovalEvent({token: WTMR.id, owner: alice, spender: evmAddress(20), amount: '0', height: 999_990}),
                tokenApprovalEvent({token: WTMR.id, owner: alice, spender: evmAddress(20), amount: units(500, 1), height: 999_985}),
            ],
        },
        {tab: 'approvals'}
    ),
    play: async ({canvasElement}) => {
        expect(tabCount(canvasElement, 'approvals')).toBe('0')
        expect(nav(canvasElement).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Approvals/)
    },
}

// a verified contract shows the checkmark on the Contract tab even when opened on Transactions
export const VerifiedContractTab: StoryObj = {
    ...addressPage(contract, {txs: [deploy], created: [deploy]}, {}, [sourcify({body: NST})]),
    play: async ({canvasElement}) => {
        const strip = nav(canvasElement)
        expect(strip.getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Transactions/)
        const contractTab = strip.getByRole('link', {name: 'Contract'})
        expect(contractTab.querySelector('[data-slot=verified]')).toBeVisible()
    },
}

// an unknown tab falls back to Transactions and still fetches and renders the transaction table
export const UnknownTabFallsBack: StoryObj = {
    ...addressPage(contract, {txs: [deploy], created: [deploy]}, {tab: 'bogus'}),
    play: async ({canvasElement}) => {
        expect(nav(canvasElement).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Transactions/)
        expect(within(canvasElement).getByRole('table').querySelectorAll('tbody tr')).toHaveLength(1)
    },
}
