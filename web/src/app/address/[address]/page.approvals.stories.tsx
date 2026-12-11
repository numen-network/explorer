import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, screen, within} from 'storybook/test'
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
import {approvalAmountTip, UNLIMITED_THRESHOLD} from '@/lib/approvals'
import {fmtBalance, shortHash} from '@/lib/format'
import {shortTokenId} from '@/lib/nft'
import {all, cardsFit, columnTexts, expectPagersFit} from '../../../../.storybook/fit'
import {pageMeta} from '../../../../.storybook/page'
import EvmAddressPage from './page'
import {addressPage, alice, everyTx} from './page.stories.helpers'

export default {title: 'Pages/EVM Address/Approvals', ...pageMeta(EvmAddressPage)}

const HYPERLANE_BRIDGE = '0x0cd52bf83734f86bf3c1e74b702a816001299e96'
const ROUTER = evmAddress(50)
const MARKETPLACE = evmAddress(51)
const EOA_SPENDER = evmAddress(52)
const UNINDEXED_TOKEN = evmAddress(53)
const UNINDEXED_NFT = evmAddress(54)

const BELOW_UNLIMITED = (UNLIMITED_THRESHOLD - 1n).toString()
const AT_UNLIMITED = UNLIMITED_THRESHOLD.toString()

const LP = pair(10, NUMN, {address: WTMR.id, symbol: WTMR.symbol, decimals: WTMR.decimals})
const NULL_META_TOKEN = token(3, {name: null, symbol: null, decimals: null})
const ERC721_COL = nftCollection(0, 'ERC721')
const ERC1155_COL = nftCollection(1, 'ERC1155')

const ALL_TOKENS = [WTMR, LP, NULL_META_TOKEN]
const ALL_NFTS = [ERC721_COL, ERC1155_COL]
const ALL_CONTRACTS = [HYPERLANE_BRIDGE, ROUTER, MARKETPLACE, UNINDEXED_TOKEN, UNINDEXED_NFT]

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
        token: WTMR.id,
        owner: alice,
        spender: MARKETPLACE,
        amount: AT_UNLIMITED,
        eventCount: 1,
        lastBlock: HEAD - 18,
        lastLogIndex: 0,
    }),
    tokenApproval({
        kind: 'ERC20',
        token: WTMR.id,
        owner: alice,
        spender: EOA_SPENDER,
        amount: BELOW_UNLIMITED,
        eventCount: 1,
        lastBlock: HEAD - 24,
        lastLogIndex: 0,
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
        kind: 'ERC721',
        token: UNINDEXED_NFT,
        owner: alice,
        spender: EOA_SPENDER,
        tokenId: '7',
        eventCount: 1,
        lastBlock: HEAD - 110,
        lastLogIndex: 0,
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
        token: NULL_META_TOKEN.id,
        owner: alice,
        spender: ROUTER,
        amount: '42000',
        eventCount: 1,
        lastBlock: HEAD - 170,
        lastLogIndex: 0,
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

// active approvals covering native unlimited, 2^255 threshold boundary, LP pair, indexed/unindexed ERC721, ApprovalForAll, null-metadata token, and unindexed raw units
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
    play: all(cardsFit, async ({canvasElement, userEvent}) => {
        const ui = within(canvasElement)
        const switcher = within(ui.getByRole('navigation', {name: 'Approvals view'}))
        expect(switcher.getByRole('link', {name: 'Active'})).toHaveAttribute('aria-current', 'page')
        expect(switcher.getByRole('link', {name: 'History'})).not.toHaveAttribute('aria-current')

        const headers = ui.getAllByRole('columnheader').map(h => h.textContent?.trim())
        expect(headers[0]).toBe('Token')
        expect(headers[1]).toBe('Spender')
        expect(headers[2]).toBe('Approved Amount')
        expect(headers[3]).toMatch(/^Last Action at\s*\(UTC\)/)
        expect(headers[4]).toBe('History')

        expect(ui.getByText('Native')).toBeVisible()
        expect(ui.getByText('Hyperlane Bridge')).toBeVisible()
        const unlimitedBadges = ui.getAllByText('Unlimited')
        expect(unlimitedBadges).toHaveLength(2)
        await userEvent.hover(unlimitedBadges[1])
        await expect(await screen.findByRole('tooltip')).toHaveTextContent(approvalAmountTip(AT_UNLIMITED, WTMR.decimals, WTMR.symbol))
        await userEvent.unhover(unlimitedBadges[1])

        expect(ui.getByText(fmtBalance(BELOW_UNLIMITED, WTMR.decimals, WTMR.symbol))).toBeVisible()
        expect(ui.getByText('1,250.5 wWTMR')).toBeVisible()
        expect(ui.getByText('LP NUMN/wWTMR')).toBeVisible()
        expect(ui.getByText('500 NDEX-LP')).toBeVisible()
        expect(ui.getByRole('link', {name: '#42'})).toHaveAttribute('href', `/nft/${ERC721_COL.id}/42`)

        const unlinkedId = ui.getByText('#7')
        expect(unlinkedId.closest('a')).toBeNull()
        expect(ui.getByText('All')).toBeVisible()

        const nullMetaLink = ui.getByRole('link', {name: shortHash(NULL_META_TOKEN.id)})
        expect(nullMetaLink).toHaveAttribute('href', `/token/${NULL_META_TOKEN.id}`)
        const rawAmount = ui.getByText('987,654,321,000')
        expect(rawAmount).toBeVisible()
        await userEvent.hover(rawAmount)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent('Raw base units (token decimals unknown)')
        await userEvent.unhover(rawAmount)

        const drillDown = ui.getByRole('link', {name: '3 records'})
        const url = new URL(drillDown.getAttribute('href')!, 'http://x')
        expect(url.searchParams.get('tab')).toBe('approvals')
        expect(url.searchParams.get('view')).toBe('history')
        expect(url.searchParams.get('token')).toBe(chainInfo.nativeErc20.toLowerCase())
        expect(url.searchParams.get('spender')).toBe(HYPERLANE_BRIDGE)
        expect(ui.getAllByRole('link', {name: '1 record'}).length).toBeGreaterThan(0)
        expectPagersFit(canvasElement)
    }),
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
        const historyLink = within(ui.getByRole('navigation', {name: 'Approvals view'})).getByRole('link', {name: 'History'})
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
    play: async ({canvasElement, userEvent}) => {
        const ui = within(canvasElement)
        const switcher = within(ui.getByRole('navigation', {name: 'Approvals view'}))
        expect(switcher.getByRole('link', {name: 'History'})).toHaveAttribute('aria-current', 'page')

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

        const table = canvasElement.querySelector('table')!
        const bodyRows = [...table.querySelectorAll('tbody tr')]
        expect(bodyRows[5].querySelector('a[href^="/extrinsic/"]')).not.toBeNull()
        expect(columnTexts(table, 'Transaction')[6]).toBe('—')

        const longIdLink = ui.getByRole('link', {name: `#${shortTokenId(NFT_LONG_ID)}`})
        expect(longIdLink).toHaveAttribute('href', `/nft/${ERC721_COL.id}/${NFT_LONG_ID}`)
        await userEvent.hover(longIdLink)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent(`#${NFT_LONG_ID}`)
        await userEvent.unhover(longIdLink)
        expectPagersFit(canvasElement)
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

// history filtered by token alone shows the Token prefix chip
export const FilteredHistoryByTokenOnly: StoryObj = {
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
        {tab: 'approvals', view: 'history', token: WTMR.id}
    ),
    play: async ({canvasElement}) => {
        const ui = within(canvasElement)
        const chip = ui.getByRole('link', {name: 'Clear filter'}).parentElement!
        expect(chip.textContent).toBe('TokenwWTMR')
        expect(ui.getAllByRole('row')).toHaveLength(3)
    },
}

// history filtered by spender alone shows the Spender prefix chip
export const FilteredHistoryBySpenderOnly: StoryObj = {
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
        {tab: 'approvals', view: 'history', spender: MARKETPLACE}
    ),
    play: async ({canvasElement}) => {
        const ui = within(canvasElement)
        const chip = ui.getByRole('link', {name: 'Clear filter'}).parentElement!
        expect(chip.textContent).toBe(`Spender${shortHash(MARKETPLACE)}`)
        expect(ui.getAllByRole('row')).toHaveLength(3)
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

// non-H160 token and spender query values are ignored so unfiltered history renders without a filter chip
export const InvalidHistoryFilterIgnored: StoryObj = {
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
        {tab: 'approvals', view: 'history', token: 'not-an-address', spender: '0x1234'}
    ),
    play: async ({canvasElement}) => {
        const ui = within(canvasElement)
        expect(ui.queryByRole('link', {name: 'Clear filter'})).toBeNull()
        expect(ui.getAllByRole('row')).toHaveLength(HISTORY_EVENTS.length + 1)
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
        expectPagersFit(canvasElement)
    },
}

// multi-page approval history preserves view=history and active token filter across pager links
export const ManyApprovalHistory: StoryObj = {
    ...addressPage(
        alice,
        {
            txs: TXS,
            approvals: ACTIVE_APPROVALS,
            approvalEvents: [
                ...Array.from({length: 30}, (_, i) =>
                    tokenApprovalEvent({
                        kind: 'ERC20',
                        token: WTMR.id,
                        owner: alice,
                        spender: evmAddress(220 + i),
                        amount: i % 4 === 0 ? '0' : units(50 * (i + 1), WTMR.decimals),
                        height: HEAD - i * 3,
                        logIndex: i,
                    })
                ),
                tokenApprovalEvent({
                    kind: 'ERC20',
                    token: LP.id,
                    owner: alice,
                    spender: ROUTER,
                    amount: units(10, LP.decimals),
                    height: HEAD - 120,
                    logIndex: 0,
                }),
            ],
            tokens: ALL_TOKENS,
            nfts: ALL_NFTS,
            contracts: ALL_CONTRACTS,
        },
        {tab: 'approvals', view: 'history', token: WTMR.id, page: '2', size: '20'}
    ),
    play: all(cardsFit, async ({canvasElement}) => {
        const ui = within(canvasElement)
        expect(ui.getAllByRole('row')).toHaveLength(11)
        const pager = within(ui.getByRole('navigation', {name: 'pagination'}))
        const p2 = pager.getByRole('link', {current: 'page'})
        expect(p2).toHaveTextContent(/^2$/)
        const links = [...canvasElement.querySelectorAll('[data-slot=pagination] a[href]')]
        expect(links.length).toBeGreaterThan(0)
        for (const a of links) {
            const sp = new URL(a.getAttribute('href')!, 'http://x').searchParams
            expect(sp.get('tab')).toBe('approvals')
            expect(sp.get('view')).toBe('history')
            expect(sp.get('token')).toBe(WTMR.id.toLowerCase())
        }
        expectPagersFit(canvasElement)
    }),
}

export const EmptyPastLastPage: StoryObj = {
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
        {tab: 'approvals', page: '99'}
    ),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('No approval information found.')).toBeVisible()
        expectPagersFit(canvasElement)
    }),
}

export const HistoryEmptyPastLastPage: StoryObj = {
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
        {tab: 'approvals', view: 'history', page: '99'}
    ),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('No approval information found.')).toBeVisible()
        expectPagersFit(canvasElement)
    }),
}
