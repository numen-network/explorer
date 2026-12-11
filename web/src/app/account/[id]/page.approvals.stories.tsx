import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, screen, userEvent, waitFor, within} from 'storybook/test'
import {UNLIMITED_THRESHOLD} from '@/lib/approvals'
import {fmtBalance} from '@/lib/format'
import {ss58Encode} from '@/lib/ss58'
import {SUBJECT, SUBJECT_EVM} from '../../../../../mock/fixtures/accounts.js'
import {chainInfo, HEAD} from '../../../../../mock/fixtures.js'
import {evmAddress, nftCollection, token, tokenApproval, tokenApprovalEvent, UINT256_MAX, units, WTMR} from '../../../../../mock/fixtures/evm.js'
import {pageMeta} from '../../../../.storybook/page'
import AccountPage from './page'
import {activePage, mapped, pagerHrefs, story, wellKnown} from './page.stories.helpers'

export default {title: 'Pages/Account/Approvals', ...pageMeta(AccountPage), decorators: [wellKnown]}

const SUBJECT_ADDR = ss58Encode(SUBJECT, chainInfo.ss58)
const HYPERLANE_BRIDGE = '0x0cd52bf83734f86bf3c1e74b702a816001299e96'
const ROUTER = evmAddress(50)
const SPENDER_2 = evmAddress(51)
const ERC721_COL = nftCollection(0, 'ERC721')
const RAW_TOKEN = token(9, {name: 'Raw Token', symbol: 'RAW', decimals: null})
const BELOW_UNLIMITED = (UNLIMITED_THRESHOLD - 1n).toString()
const AT_UNLIMITED = UNLIMITED_THRESHOLD.toString()

const ACTIVE_APPROVALS = [
    tokenApproval({
        kind: 'ERC20',
        token: chainInfo.nativeErc20,
        owner: SUBJECT_EVM,
        spender: HYPERLANE_BRIDGE,
        amount: AT_UNLIMITED,
        eventCount: 2,
        lastBlock: HEAD - 4,
    }),
    tokenApproval({
        kind: 'ERC20',
        token: WTMR.id,
        owner: SUBJECT_EVM,
        spender: SPENDER_2,
        amount: BELOW_UNLIMITED,
        eventCount: 1,
        lastBlock: HEAD - 8,
    }),
    tokenApproval({
        kind: 'ERC20',
        token: WTMR.id,
        owner: SUBJECT_EVM,
        spender: ROUTER,
        amount: units(250, WTMR.decimals),
        eventCount: 1,
        lastBlock: HEAD - 12,
    }),
    tokenApproval({
        kind: 'ERC20',
        token: RAW_TOKEN.id,
        owner: SUBJECT_EVM,
        spender: ROUTER,
        amount: '1234567',
        eventCount: 1,
        lastBlock: HEAD - 16,
    }),
    tokenApproval({
        kind: 'ERC721',
        token: ERC721_COL.id,
        owner: SUBJECT_EVM,
        spender: ROUTER,
        tokenId: '7',
        eventCount: 1,
        lastBlock: HEAD - 20,
    }),
]

const HISTORY_EVENTS = [
    tokenApprovalEvent({
        kind: 'ERC20',
        token: chainInfo.nativeErc20,
        owner: SUBJECT_EVM,
        spender: HYPERLANE_BRIDGE,
        amount: UINT256_MAX,
        height: HEAD - 4,
    }),
    tokenApprovalEvent({
        kind: 'ERC20',
        token: WTMR.id,
        owner: SUBJECT_EVM,
        spender: ROUTER,
        amount: units(250, WTMR.decimals),
        height: HEAD - 12,
    }),
    tokenApprovalEvent({
        kind: 'ERC20',
        token: chainInfo.nativeErc20,
        owner: SUBJECT_EVM,
        spender: HYPERLANE_BRIDGE,
        amount: '0',
        height: HEAD - 30,
    }),
]

const SHARED_LABELS = {
    labelTokens: [WTMR, RAW_TOKEN],
    labelNfts: [ERC721_COL],
    contracts: [HYPERLANE_BRIDGE, ROUTER, SPENDER_2],
}

// account page Approvals tab tests the exact UNLIMITED_THRESHOLD boundary, decimals-null raw units, ERC721, and /account/<ss58> links
export const CurrentApprovals: StoryObj = {
    ...story({account: mapped(), approvals: ACTIVE_APPROVALS, approvalEvents: HISTORY_EVENTS, ...SHARED_LABELS}, {tab: 'approvals'}),
    play: async ({canvasElement}) => {
        const ui = within(canvasElement)
        const unlimited = ui.getAllByText('Unlimited')
        expect(unlimited).toHaveLength(1)
        expect(unlimited[0].dataset.variant).toBe('warn')
        unlimited[0].scrollIntoView({block: 'nearest', inline: 'nearest'})
        await userEvent.hover(unlimited[0])
        await waitFor(() => expect(screen.getByRole('tooltip')).toHaveTextContent(fmtBalance(AT_UNLIMITED, chainInfo.decimals, chainInfo.symbol)))
        await userEvent.unhover(unlimited[0])
        await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())

        expect(ui.getByText(fmtBalance(BELOW_UNLIMITED, WTMR.decimals, WTMR.symbol))).toBeVisible()
        expect(ui.getByText('250 wWTMR')).toBeVisible()

        const rawAmount = ui.getByText('1,234,567')
        expect(rawAmount).toBeVisible()
        rawAmount.scrollIntoView({block: 'nearest', inline: 'nearest'})
        await userEvent.hover(rawAmount)
        await waitFor(() => expect(screen.getByRole('tooltip')).toHaveTextContent('Raw base units (token decimals unknown)'))
        await userEvent.unhover(rawAmount)
        await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())

        expect(ui.getByText('#7')).toBeVisible()
        const drillDown = ui.getByRole('link', {name: '2 records'})
        expect(drillDown.getAttribute('href')).toBe(`/account/${SUBJECT_ADDR}?tab=approvals&view=history&token=${encodeURIComponent(chainInfo.nativeErc20)}&spender=${encodeURIComponent(HYPERLANE_BRIDGE)}`)
        const views = within(ui.getByRole('navigation', {name: 'Approvals view'}))
        expect(views.getByRole('link', {name: 'History'})).toHaveAttribute('href', `/account/${SUBJECT_ADDR}?tab=approvals&view=history`)
    },
}

// all approvals revoked leaves Active empty while keeping History anchored under /account/<ss58>
export const EmptyActiveApprovals: StoryObj = {
    ...story(
        {
            account: mapped(),
            approvals: [tokenApproval({token: WTMR.id, owner: SUBJECT_EVM, spender: ROUTER, amount: '0', active: false, eventCount: 2})],
            approvalEvents: HISTORY_EVENTS,
            ...SHARED_LABELS,
        },
        {tab: 'approvals'}
    ),
    play: async ({canvasElement}) => {
        const ui = within(canvasElement)
        expect(ui.getByText('No approval information found.')).toBeVisible()
        const views = within(ui.getByRole('navigation', {name: 'Approvals view'}))
        expect(views.getByRole('link', {name: 'History'})).toHaveAttribute('href', `/account/${SUBJECT_ADDR}?tab=approvals&view=history`)
    },
}

const MANY_APPROVALS = Array.from({length: 25}, (_, i) =>
    tokenApproval({
        token: WTMR.id,
        owner: SUBJECT_EVM,
        spender: evmAddress(100 + i),
        amount: units(100 + i, WTMR.decimals),
        lastBlock: HEAD - i,
    })
)

// multi-page active approvals keep Pager links anchored under /account/<ss58>?tab=approvals
export const Page2: StoryObj = {
    ...story({account: mapped(), approvals: MANY_APPROVALS, approvalEvents: HISTORY_EVENTS, ...SHARED_LABELS}, {tab: 'approvals', page: '2'}),
    play: async ({canvasElement}) => {
        expect(within(canvasElement).getAllByRole('row')).toHaveLength(6)
        expect(activePage(canvasElement)).toBe('2')
        const hrefs = pagerHrefs(canvasElement)
        expect(hrefs.length).toBeGreaterThan(0)
        expect(hrefs.every(h => h.startsWith(`/account/${SUBJECT_ADDR}?tab=approvals&`))).toBe(true)
    },
}

// unfiltered history shows all approval events with no filter chip
export const ApprovalChangeHistory: StoryObj = {
    ...story({account: mapped(), approvals: ACTIVE_APPROVALS, approvalEvents: HISTORY_EVENTS, ...SHARED_LABELS}, {tab: 'approvals', view: 'history'}),
    play: async ({canvasElement}) => {
        const ui = within(canvasElement)
        expect(ui.queryByRole('link', {name: 'Clear filter'})).toBeNull()
        expect(ui.getAllByRole('row')).toHaveLength(4)
        expect(ui.getByText('Cancelled')).toBeVisible()
        const views = within(ui.getByRole('navigation', {name: 'Approvals view'}))
        expect(views.getByRole('link', {name: 'Active'})).toHaveAttribute('href', `/account/${SUBJECT_ADDR}?tab=approvals`)
        expect(views.getByRole('link', {name: 'History'})).toHaveAttribute('aria-current', 'page')
    },
}

// history filtered by both token and spender renders the arrow chip and matching rows
export const FilteredHistory: StoryObj = {
    ...story(
        {account: mapped(), approvals: ACTIVE_APPROVALS, approvalEvents: HISTORY_EVENTS, ...SHARED_LABELS},
        {tab: 'approvals', view: 'history', token: chainInfo.nativeErc20, spender: HYPERLANE_BRIDGE}
    ),
    play: async ({canvasElement}) => {
        const ui = within(canvasElement)
        const clear = ui.getByRole('link', {name: 'Clear filter'})
        expect(clear).toHaveAttribute('href', `/account/${SUBJECT_ADDR}?tab=approvals&view=history`)
        const chip = clear.parentElement!
        expect(within(chip).getByText('NUMN (native)')).toBeVisible()
        expect(within(chip).getByText('→')).toBeVisible()
        expect(within(chip).getByText('Hyperlane Bridge')).toBeVisible()
        expect(ui.getByText('Cancelled')).toBeVisible()
        expect(ui.getAllByRole('row')).toHaveLength(3)
    },
}

// history filtered by token alone renders the Token chip shape
export const FilteredHistoryTokenOnly: StoryObj = {
    ...story({account: mapped(), approvals: ACTIVE_APPROVALS, approvalEvents: HISTORY_EVENTS, ...SHARED_LABELS}, {tab: 'approvals', view: 'history', token: WTMR.id}),
    play: async ({canvasElement}) => {
        const ui = within(canvasElement)
        const clear = ui.getByRole('link', {name: 'Clear filter'})
        const chip = clear.parentElement!
        expect(within(chip).getByText('Token')).toBeVisible()
        expect(within(chip).getByText('wWTMR')).toBeVisible()
        expect(chip.textContent).not.toContain('→')
        expect(ui.getAllByRole('row')).toHaveLength(2)
    },
}

// history filtered by spender alone renders the Spender chip shape
export const FilteredHistorySpenderOnly: StoryObj = {
    ...story({account: mapped(), approvals: ACTIVE_APPROVALS, approvalEvents: HISTORY_EVENTS, ...SHARED_LABELS}, {tab: 'approvals', view: 'history', spender: HYPERLANE_BRIDGE}),
    play: async ({canvasElement}) => {
        const ui = within(canvasElement)
        const clear = ui.getByRole('link', {name: 'Clear filter'})
        const chip = clear.parentElement!
        expect(within(chip).getByText('Spender')).toBeVisible()
        expect(within(chip).getByText('Hyperlane Bridge')).toBeVisible()
        expect(chip.textContent).not.toContain('→')
        expect(ui.getAllByRole('row')).toHaveLength(3)
    },
}

// non-H160 token and spender params are ignored instead of showing an invalid filter chip
export const FilteredHistoryInvalidParams: StoryObj = {
    ...story(
        {account: mapped(), approvals: ACTIVE_APPROVALS, approvalEvents: HISTORY_EVENTS, ...SHARED_LABELS},
        {tab: 'approvals', view: 'history', token: 'not-an-address', spender: '0x1234'}
    ),
    play: async ({canvasElement}) => {
        const ui = within(canvasElement)
        expect(ui.queryByRole('link', {name: 'Clear filter'})).toBeNull()
        expect(ui.getAllByRole('row')).toHaveLength(4)
    },
}

// a valid history filter with no matching events shows the filtered-empty message alongside Clear filter
export const FilteredHistoryEmpty: StoryObj = {
    ...story(
        {account: mapped(), approvals: ACTIVE_APPROVALS, approvalEvents: HISTORY_EVENTS, ...SHARED_LABELS},
        {tab: 'approvals', view: 'history', token: WTMR.id, spender: HYPERLANE_BRIDGE}
    ),
    play: async ({canvasElement}) => {
        const ui = within(canvasElement)
        expect(ui.getByText('No approval records match this filter.')).toBeVisible()
        const clear = ui.getByRole('link', {name: 'Clear filter'})
        expect(clear).toHaveAttribute('href', `/account/${SUBJECT_ADDR}?tab=approvals&view=history`)
        const chip = clear.parentElement!
        expect(within(chip).getByText('wWTMR')).toBeVisible()
        expect(within(chip).getByText('Hyperlane Bridge')).toBeVisible()
    },
}
