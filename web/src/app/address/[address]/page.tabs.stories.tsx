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

// with nothing held there is no tokens tab, transfers still shows at zero, and a link to holdings opens Transactions
export const EoaNoTokensTab: StoryObj = {
    ...addressPage(alice, {txs: TXS, notHeld: NOT_HELD}, {tab: 'holdings'}),
    play: async ({canvasElement}) => {
        expect(tabCount(canvasElement, 'transfers')).toBe('0')
        expect(tabCount(canvasElement, 'holdings')).toBeNull()
        expect(nav(canvasElement).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Transactions/)
    },
}

// an account has no contract tab, so a link to one opens the first tab
export const EoaNoContractTab: StoryObj = {
    ...addressPage(alice, {txs: TXS}, {tab: 'contract'}),
    play: async ({canvasElement}) => {
        expect(nav(canvasElement).queryByRole('link', {name: /^Contract/})).toBeNull()
        expect(nav(canvasElement).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Transactions/)
    },
}

// an account has no events tab, so a link to one opens the first tab
export const EoaNoEventsTab: StoryObj = {
    ...addressPage(alice, {txs: TXS}, {tab: 'events'}),
    play: async ({canvasElement}) => {
        expect(nav(canvasElement).queryByRole('link', {name: /^Events/})).toBeNull()
        expect(nav(canvasElement).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Transactions/)
    },
}

// an account has no analysis tab, so a link to one opens the first tab
export const EoaNoAnalysisTab: StoryObj = {
    ...addressPage(alice, {txs: TXS}, {tab: 'analysis'}),
    play: async ({canvasElement}) => {
        expect(nav(canvasElement).queryByRole('link', {name: /^Analysis/})).toBeNull()
        expect(nav(canvasElement).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Transactions/)
    },
}

// an account that deployed nothing has no Contracts Published tab, so a link to it opens Transactions
export const EoaNoContractsPublishedTab: StoryObj = {
    ...addressPage(alice, {txs: TXS}, {tab: 'contracts'}),
    play: async ({canvasElement}) => {
        expect(nav(canvasElement).queryByRole('link', {name: /^Contracts Published/})).toBeNull()
        expect(nav(canvasElement).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Transactions/)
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

// an account that never approved anything has no Approvals tab, so a link to it opens Transactions
export const EoaNoApprovalsTab: StoryObj = {
    ...addressPage(alice, {txs: TXS}, {tab: 'approvals'}),
    play: async ({canvasElement}) => {
        expect(tabCount(canvasElement, 'approvals')).toBeNull()
        expect(nav(canvasElement).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Transactions/)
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
        expect(within(canvasElement).getByText('No approval information found.')).toBeVisible()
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
