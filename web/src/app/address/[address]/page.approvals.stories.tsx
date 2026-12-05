import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {chainInfo, HEAD} from '../../../../../mock/fixtures.js'
import {
    evmAddress,
    evmTx,
    nftCollection,
    NFT_LONG_ID,
    NUMN,
    pair,
    token,
    tokenApproval,
    tokenApprovalEvent,
    UINT256_MAX,
    units,
    WTMR,
    ZERO_ADDRESS,
} from '../../../../../mock/fixtures/evm.js'
import {pageMeta} from '../../../../.storybook/page'
import EvmAddressPage from './page'
import {addressPage, alice, everyTx} from './page.stories.helpers'

export default {title: 'Pages/EVM Address/Approvals', ...pageMeta(EvmAddressPage)}

const HYPERLANE_BRIDGE = '0x0cd52bf83734f86bf3c1e74b702a816001299e96'
const ROUTER = evmAddress(50)
const MARKETPLACE = evmAddress(51)
const EOA_SPENDER = evmAddress(52)
const UNINDEXED_TOKEN = evmAddress(53)

const LP = pair(10, NUMN, {address: WTMR.id, symbol: WTMR.symbol, decimals: WTMR.decimals})
const ERC721_COL = nftCollection(0, 'ERC721')
const ERC1155_COL = nftCollection(1, 'ERC1155')

const ALL_TOKENS = [WTMR, LP]
const ALL_NFTS = [ERC721_COL, ERC1155_COL]
const ALL_CONTRACTS = [HYPERLANE_BRIDGE, ROUTER, MARKETPLACE, UNINDEXED_TOKEN]

const TXS = [evmTx(HEAD - 5, 0, everyTx[0])]

const ACTIVE_APPROVALS = [
    tokenApproval({
        kind: 'ERC20',
        token: chainInfo.nativeErc20,
        owner: alice,
        spender: HYPERLANE_BRIDGE,
        amount: UINT256_MAX,
        eventCount: 3,
        lastBlock: HEAD - 4,
        lastLogIndex: 2,
    }),
    tokenApproval({
        kind: 'ERC20',
        token: WTMR.id,
        owner: alice,
        spender: ROUTER,
        amount: units(1_250.5, WTMR.decimals),
        eventCount: 2,
        lastBlock: HEAD - 12,
        lastLogIndex: 1,
    }),
    tokenApproval({
        kind: 'ERC20',
        token: LP.id,
        owner: alice,
        spender: ROUTER,
        amount: units(500, LP.decimals),
        eventCount: 1,
        lastBlock: HEAD - 40,
        lastLogIndex: 0,
    }),
    tokenApproval({
        kind: 'ERC721',
        token: ERC721_COL.id,
        owner: alice,
        spender: EOA_SPENDER,
        tokenId: '42',
        eventCount: 1,
        lastBlock: HEAD - 90,
        lastLogIndex: 3,
    }),
    tokenApproval({
        kind: 'ApprovalForAll',
        token: ERC1155_COL.id,
        owner: alice,
        spender: MARKETPLACE,
        approvedForAll: true,
        eventCount: 2,
        lastBlock: HEAD - 140,
        lastLogIndex: 1,
    }),
    tokenApproval({
        kind: 'ERC20',
        token: UNINDEXED_TOKEN,
        owner: alice,
        spender: EOA_SPENDER,
        amount: '987654321000',
        eventCount: 1,
        lastBlock: HEAD - 200,
        lastLogIndex: 0,
    }),
]

const HISTORY_EVENTS = [
    tokenApprovalEvent({
        kind: 'ERC20',
        token: chainInfo.nativeErc20,
        owner: alice,
        spender: HYPERLANE_BRIDGE,
        amount: UINT256_MAX,
        height: HEAD - 4,
        logIndex: 2,
    }),
    tokenApprovalEvent({
        kind: 'ERC20',
        token: WTMR.id,
        owner: alice,
        spender: ROUTER,
        amount: '0',
        height: HEAD - 10,
        logIndex: 1,
    }),
    tokenApprovalEvent({
        kind: 'ERC20',
        token: WTMR.id,
        owner: alice,
        spender: ROUTER,
        amount: units(1_250.5, WTMR.decimals),
        height: HEAD - 12,
        logIndex: 1,
    }),
    tokenApprovalEvent({
        kind: 'ERC721',
        token: ERC721_COL.id,
        owner: alice,
        spender: ZERO_ADDRESS,
        tokenId: NFT_LONG_ID,
        height: HEAD - 80,
        logIndex: 4,
    }),
    tokenApprovalEvent({
        kind: 'ERC721',
        token: ERC721_COL.id,
        owner: alice,
        spender: EOA_SPENDER,
        tokenId: '42',
        height: HEAD - 90,
        logIndex: 3,
    }),
    tokenApprovalEvent({
        kind: 'ApprovalForAll',
        token: ERC1155_COL.id,
        owner: alice,
        spender: MARKETPLACE,
        approvedForAll: false,
        height: HEAD - 135,
        logIndex: 2,
        transaction: null,
    }),
    tokenApprovalEvent({
        kind: 'ApprovalForAll',
        token: ERC1155_COL.id,
        owner: alice,
        spender: MARKETPLACE,
        approvedForAll: true,
        height: HEAD - 140,
        logIndex: 1,
        transaction: null,
        extrinsic: null,
    }),
    tokenApprovalEvent({
        kind: 'ERC20',
        token: chainInfo.nativeErc20,
        owner: alice,
        spender: HYPERLANE_BRIDGE,
        amount: units(250, 18),
        height: HEAD - 180,
        logIndex: 0,
    }),
    tokenApprovalEvent({
        kind: 'ERC20',
        token: chainInfo.nativeErc20,
        owner: alice,
        spender: HYPERLANE_BRIDGE,
        amount: '0',
        height: HEAD - 220,
        logIndex: 0,
    }),
]

// active approvals covering native 0x0802 unlimited, ERC20 finite, LP pair, ERC721 token id, ERC1155 ApprovalForAll and an unindexed contract
export const CurrentApprovals: StoryObj = {
    ...addressPage(
        alice,
        {
            txs: TXS,
            approvals: ACTIVE_APPROVALS,
            approvalEvents: HISTORY_EVENTS,
            tokens: ALL_TOKENS,
            nfts: ALL_NFTS,
            contracts: ALL_CONTRACTS,
        },
        {tab: 'approvals'}
    ),
    play: async ({canvasElement}) => {
        const ui = within(canvasElement)
        const switcher = within(ui.getByRole('navigation', {name: 'Approvals view'}))
        expect(switcher.getByRole('link', {name: 'Approvals'})).toHaveAttribute('aria-current', 'page')
        expect(switcher.getByRole('link', {name: 'Approval change history'})).not.toHaveAttribute('aria-current')

        const headers = ui.getAllByRole('columnheader').map(h => h.textContent?.trim())
        expect(headers[0]).toBe('Token')
        expect(headers[1]).toBe('Spender')
        expect(headers[2]).toBe('Approved Amount')
        expect(headers[3]).toMatch(/^Last Action at\s*\(UTC\)/)
        expect(headers[4]).toBe('History')

        expect(ui.getByText('Native')).toBeVisible()
        expect(ui.getByText('Hyperlane Bridge')).toBeVisible()
        expect(ui.getByText('Unlimited')).toBeVisible()
        expect(ui.getByText('1,250.5 wWTMR')).toBeVisible()
        expect(ui.getByText('LP NUMN/wWTMR')).toBeVisible()
        expect(ui.getByText('500 NDEX-LP')).toBeVisible()
        expect(ui.getByText('#42')).toBeVisible()
        expect(ui.getByText('All')).toBeVisible()
        expect(ui.getByText('987,654,321,000')).toBeVisible()

        const drillDown = ui.getByRole('link', {name: '3 records'})
        const url = new URL(drillDown.getAttribute('href')!, 'http://x')
        expect(url.searchParams.get('tab')).toBe('approvals')
        expect(url.searchParams.get('view')).toBe('history')
        expect(url.searchParams.get('token')).toBe(chainInfo.nativeErc20.toLowerCase())
        expect(url.searchParams.get('spender')).toBe(HYPERLANE_BRIDGE)
    },
}

// all approvals were revoked so the current view is empty while the history switch remains available
export const EmptyActiveApprovals: StoryObj = {
    ...addressPage(
        alice,
        {
            txs: TXS,
            approvals: [
                tokenApproval({
                    kind: 'ERC20',
                    token: WTMR.id,
                    owner: alice,
                    spender: ROUTER,
                    amount: '0',
                    active: false,
                    eventCount: 2,
                }),
            ],
            approvalEvents: HISTORY_EVENTS.slice(1, 3),
            tokens: ALL_TOKENS,
            contracts: ALL_CONTRACTS,
        },
        {tab: 'approvals'}
    ),
    play: async ({canvasElement}) => {
        const ui = within(canvasElement)
        expect(ui.getByText('No approval information found.')).toBeVisible()
        const historyLink = within(ui.getByRole('navigation', {name: 'Approvals view'})).getByRole('link', {name: 'Approval change history'})
        expect(historyLink.getAttribute('href')).toContain('view=history')
    },
}

// full approval change history including unlimited grants, finite values, zero cancels, ERC721 zero-address cancel, ApprovalForAll toggle, and extrinsic/empty tx fallbacks
export const ApprovalChangeHistory: StoryObj = {
    ...addressPage(
        alice,
        {
            txs: TXS,
            approvals: ACTIVE_APPROVALS,
            approvalEvents: HISTORY_EVENTS,
            tokens: ALL_TOKENS,
            nfts: ALL_NFTS,
            contracts: ALL_CONTRACTS,
        },
        {tab: 'approvals', view: 'history'}
    ),
    play: async ({canvasElement}) => {
        const ui = within(canvasElement)
        const switcher = within(ui.getByRole('navigation', {name: 'Approvals view'}))
        expect(switcher.getByRole('link', {name: 'Approval change history'})).toHaveAttribute('aria-current', 'page')

        const headers = ui.getAllByRole('columnheader').map(h => h.textContent?.trim())
        expect(headers[0]).toBe('Transaction')
        expect(headers[1]).toBe('Block')
        expect(headers[2]).toMatch(/^Age \| Date \(UTC\)/)
        expect(headers[3]).toBe('Token')
        expect(headers[4]).toBe('Spender')
        expect(headers[5]).toBe('Approved Amount')

        // 4 cancelled rows: WTMR 0, ERC721 zero-address revoke, ApprovalForAll false, NUMN 0
        expect(ui.getAllByText('Cancelled')).toHaveLength(4)
        expect(ui.getByText('Zero Address')).toBeVisible()
        expect(ui.getByText('Unlimited')).toBeVisible()
        expect(ui.getByText('250 NUMN')).toBeVisible()
    },
}

// history filtered by clicking a row's History link shows the active filter chip with a clear link
export const FilteredHistory: StoryObj = {
    ...addressPage(
        alice,
        {
            txs: TXS,
            approvals: ACTIVE_APPROVALS,
            approvalEvents: HISTORY_EVENTS,
            tokens: ALL_TOKENS,
            nfts: ALL_NFTS,
            contracts: ALL_CONTRACTS,
        },
        {tab: 'approvals', view: 'history', token: chainInfo.nativeErc20, spender: HYPERLANE_BRIDGE}
    ),
    play: async ({canvasElement}) => {
        const ui = within(canvasElement)
        expect(ui.getByText('NUMN (native)')).toBeVisible()
        const clear = ui.getByRole('link', {name: 'Clear filter'})
        const clearUrl = new URL(clear.getAttribute('href')!, 'http://x')
        expect(clearUrl.searchParams.get('view')).toBe('history')
        expect(clearUrl.searchParams.get('token')).toBeNull()
        expect(clearUrl.searchParams.get('spender')).toBeNull()
        // 3 NUMN -> Hyperlane Bridge rows + 1 header row
        expect(ui.getAllByRole('row')).toHaveLength(4)
    },
}

// filtered history with no matching records keeps the filter chip visible and shows the filtered empty message
export const FilteredHistoryEmpty: StoryObj = {
    ...addressPage(
        alice,
        {
            txs: TXS,
            approvals: ACTIVE_APPROVALS,
            approvalEvents: HISTORY_EVENTS,
            tokens: ALL_TOKENS,
            nfts: ALL_NFTS,
            contracts: ALL_CONTRACTS,
        },
        {tab: 'approvals', view: 'history', token: WTMR.id, spender: HYPERLANE_BRIDGE}
    ),
    play: async ({canvasElement}) => {
        const ui = within(canvasElement)
        expect(ui.getByText('No approval records match this filter.')).toBeVisible()
        expect(ui.getByRole('link', {name: 'Clear filter'})).toBeVisible()
    },
}

// more than one page of active approvals shows pagination preserving tab=approvals
export const ManyApprovals: StoryObj = {
    ...addressPage(
        alice,
        {
            txs: TXS,
            approvals: Array.from({length: 30}, (_, i) =>
                tokenApproval({
                    kind: 'ERC20',
                    token: token(i % 10).id,
                    owner: alice,
                    spender: evmAddress(200 + i),
                    amount: i % 5 === 0 ? UINT256_MAX : units(100 * (i + 1), token(i % 10).decimals),
                    eventCount: (i % 4) + 1,
                    lastBlock: HEAD - i * 3,
                    lastLogIndex: i,
                })
            ),
            approvalEvents: HISTORY_EVENTS,
            tokens: Array.from({length: 10}, (_, i) => token(i)),
        },
        {tab: 'approvals', page: '2', size: '20'}
    ),
    play: async ({canvasElement}) => {
        const ui = within(canvasElement)
        // page 2 of 30 at size 20 has 10 data rows + 1 header row
        expect(ui.getAllByRole('row')).toHaveLength(11)
        const pager = within(ui.getByRole('navigation', {name: 'pagination'}))
        const p2 = pager.getByRole('link', {current: 'page'})
        expect(p2).toHaveTextContent(/^2$/)
        expect(new URL(p2.getAttribute('href')!, 'http://x').searchParams.get('tab')).toBe('approvals')
    },
}
