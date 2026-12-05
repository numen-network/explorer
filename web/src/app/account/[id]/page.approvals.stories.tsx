import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {SUBJECT_EVM} from '../../../../../mock/fixtures/accounts.js'
import {chainInfo, HEAD} from '../../../../../mock/fixtures.js'
import {evmAddress, nftCollection, tokenApproval, tokenApprovalEvent, UINT256_MAX, units, WTMR} from '../../../../../mock/fixtures/evm.js'
import {pageMeta} from '../../../../.storybook/page'
import AccountPage from './page'
import {mapped, story, wellKnown} from './page.stories.helpers'

export default {title: 'Pages/Account/Approvals', ...pageMeta(AccountPage), decorators: [wellKnown]}

const HYPERLANE_BRIDGE = '0x0cd52bf83734f86bf3c1e74b702a816001299e96'
const ROUTER = evmAddress(50)
const ERC721_COL = nftCollection(0, 'ERC721')

const ACTIVE_APPROVALS = [
    tokenApproval({
        kind: 'ERC20',
        token: chainInfo.nativeErc20,
        owner: SUBJECT_EVM,
        spender: HYPERLANE_BRIDGE,
        amount: UINT256_MAX,
        eventCount: 2,
        lastBlock: HEAD - 4,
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

// account page Approvals tab keeps all view and drill-down links anchored under /account/<ss58>
export const CurrentApprovals: StoryObj = {
    ...story(
        {
            account: mapped(),
            approvals: ACTIVE_APPROVALS,
            approvalEvents: HISTORY_EVENTS,
            labelTokens: [WTMR],
            labelNfts: [ERC721_COL],
            contracts: [HYPERLANE_BRIDGE, ROUTER],
        },
        {tab: 'approvals'}
    ),
    play: async ({canvasElement}) => {
        const ui = within(canvasElement)
        expect(ui.getByText('Unlimited')).toBeVisible()
        expect(ui.getByText('250 wWTMR')).toBeVisible()
        expect(ui.getByText('#7')).toBeVisible()
        const drillDown = ui.getByRole('link', {name: '2 records'})
        expect(drillDown.getAttribute('href')).toMatch(/^\/account\/.+\?tab=approvals&view=history/)
    },
}

// history sub-view on the account page shows approval events and supports filtering
export const ApprovalChangeHistory: StoryObj = {
    ...story(
        {
            account: mapped(),
            approvals: ACTIVE_APPROVALS,
            approvalEvents: HISTORY_EVENTS,
            labelTokens: [WTMR],
            labelNfts: [ERC721_COL],
            contracts: [HYPERLANE_BRIDGE, ROUTER],
        },
        {tab: 'approvals', view: 'history', token: chainInfo.nativeErc20, spender: HYPERLANE_BRIDGE}
    ),
    play: async ({canvasElement}) => {
        const ui = within(canvasElement)
        expect(ui.getByText('NUMN (native)')).toBeVisible()
        expect(ui.getByText('Cancelled')).toBeVisible()
        const clear = ui.getByRole('link', {name: 'Clear filter'})
        expect(clear.getAttribute('href')).toMatch(/^\/account\/.+\?tab=approvals&view=history$/)
        expect(ui.getAllByRole('row')).toHaveLength(3)
    },
}
