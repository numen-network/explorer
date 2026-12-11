import type {StoryObj} from '@storybook/nextjs-vite'
import {expect} from 'storybook/test'
import {WTMR} from '../../../../mock/fixtures/evm.js'
import {expectFits, tileText} from '../../../.storybook/fit'
import {pageMeta} from '../../../.storybook/page'
import {sourcifyContractsDown} from '../../../.storybook/sourcify'
import ContractsPage from './page'
import {contractListRow, contractsListStory, HYPERLANE_BRIDGE, LP_TOKEN, NATIVE_ERC20, plainContract, wellKnown} from './page.stories.helpers'

export default {title: 'Pages/Contracts/Overview', ...pageMeta(ContractsPage), decorators: [wellKnown]}

const TWENTY = [
    contractListRow(WTMR.id, {calls: 80}),
    contractListRow(HYPERLANE_BRIDGE, {calls: 60}),
    contractListRow(LP_TOKEN.id, {calls: 40}),
    contractListRow(NATIVE_ERC20, {calls: 20}),
    ...Array.from({length: 16}, (_, i) => contractListRow(plainContract(i), {calls: 16 - i})),
]

const cardLines = (card: Element) => [...card.querySelectorAll('[data-slot=card-description], [data-slot=card-title]')].map(el => el.textContent?.trim())

// yesterday UTC window for PINNED_HEAD_AT (2026-11-20T12:00Z) is [2026-11-19T00:00Z, 2026-11-20T00:00Z);
// unindexed Sourcify entries and timestamps outside the half-open window are excluded from the counts
export const Populated: StoryObj = {
    ...contractsListStory(TWENTY, {
        yesterdayDeployed: 3,
        verified: [
            {address: WTMR.id, name: 'WrappedTMR', verifiedAt: '2026-11-19T00:00:00Z'},
            {address: HYPERLANE_BRIDGE, name: 'Mailbox', verifiedAt: '2026-11-19T23:59:59Z'},
            {address: LP_TOKEN.id, name: 'Pair', verifiedAt: '2026-11-20T00:00:00Z'},
            {address: plainContract(0), name: 'Vault', verifiedAt: '2026-11-18T23:59:59Z'},
            {address: plainContract(99), name: 'NotIndexed', verifiedAt: '2026-11-19T12:00:00Z'},
        ],
    }),
    play: async ({canvas, canvasElement}) => {
        const [deployed, verified] = canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')
        expectFits(deployed, verified)
        expect(cardLines(deployed)).toEqual(['Deployed Contracts', '20', 'Yesterday', '+3'])
        expect(canvas.getByRole('link', {name: 'Deployed Contracts'})).toHaveAttribute('href', '/charts/contracts-deployed')
        expect(tileText(canvasElement, 'Verified Contracts')).toEqual(['Verified Contracts', '4(20.00%)', 'Yesterday', '+2'])
    },
}

export const ZeroYesterday: StoryObj = {
    ...contractsListStory(TWENTY.slice(0, 5), {
        yesterdayDeployed: 0,
        verified: [{address: WTMR.id, name: 'WrappedTMR', verifiedAt: '2026-11-10T08:00:00Z'}],
    }),
    play: async ({canvasElement}) => {
        const [deployed, verified] = canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')
        expectFits(deployed, verified)
        expect(cardLines(deployed)).toEqual(['Deployed Contracts', '5', 'Yesterday', '+0'])
        expect(tileText(canvasElement, 'Verified Contracts')).toEqual(['Verified Contracts', '1(20.00%)', 'Yesterday', '+0'])
    },
}

export const ZeroVerified: StoryObj = {
    ...contractsListStory(TWENTY.slice(0, 5), {
        yesterdayDeployed: 0,
        verified: [],
    }),
    play: async ({canvasElement}) => {
        const [deployed, verified] = canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')
        expectFits(deployed, verified)
        expect(cardLines(deployed)).toEqual(['Deployed Contracts', '5', 'Yesterday', '+0'])
        expect(tileText(canvasElement, 'Verified Contracts')).toEqual(['Verified Contracts', '0(0.00%)', 'Yesterday', '+0'])
    },
}

export const Empty: StoryObj = {
    ...contractsListStory([]),
    play: async ({canvasElement}) => {
        const [deployed, verified] = canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')
        expectFits(deployed, verified)
        expect(cardLines(deployed)).toEqual(['Deployed Contracts', '0', 'Yesterday', '+0'])
        // share percentage is omitted when total deployed contracts is zero
        expect(tileText(canvasElement, 'Verified Contracts')).toEqual(['Verified Contracts', '0', 'Yesterday', '+0'])
    },
}

// genesis carries no block timestamp, so yesterday deltas render the empty mark
export const GenesisHead: StoryObj = {
    ...contractsListStory(TWENTY.slice(0, 2), {
        headAt: null,
        yesterdayDeployed: 2,
        verified: [{address: WTMR.id, name: 'WrappedTMR', verifiedAt: '2026-11-19T10:00:00Z'}],
    }),
    play: async ({canvasElement}) => {
        const [deployed, verified] = canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')
        expectFits(deployed, verified)
        expect(cardLines(deployed)).toEqual(['Deployed Contracts', '2', 'Yesterday', '—'])
        expect(tileText(canvasElement, 'Verified Contracts')).toEqual(['Verified Contracts', '1(50.00%)', 'Yesterday', '—'])
    },
}

// Sourcify downtime leaves Deployed Contracts intact and marks Verified Contracts unavailable instead of zero
export const SourcifyUnavailable: StoryObj = {
    ...contractsListStory(TWENTY.slice(0, 4), {
        yesterdayDeployed: 1,
        sourcifyHandler: sourcifyContractsDown,
    }),
    play: async ({canvasElement}) => {
        const [deployed, verified] = canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')
        expectFits(deployed, verified)
        expect(cardLines(deployed)).toEqual(['Deployed Contracts', '4', 'Yesterday', '+1'])
        expect(tileText(canvasElement, 'Verified Contracts')).toEqual(['Verified Contracts', '—Unavailable', 'Yesterday', '—'])
    },
}

export const TinyVerifiedShare: StoryObj = {
    ...contractsListStory(TWENTY.slice(0, 2), {
        total: 1_234_567,
        yesterdayDeployed: 12_345,
        verified: [{address: WTMR.id, name: 'WrappedTMR', verifiedAt: '2026-11-19T10:00:00Z'}],
    }),
    play: async ({canvasElement}) => {
        const [deployed, verified] = canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')
        expectFits(deployed, verified)
        expect(cardLines(deployed)).toEqual(['Deployed Contracts', '1,234,567', 'Yesterday', '+12,345'])
        expect(tileText(canvasElement, 'Verified Contracts')).toEqual(['Verified Contracts', '1(<0.01%)', 'Yesterday', '+1'])
    },
}

export const ExtremeCounts: StoryObj = {
    ...contractsListStory(TWENTY.slice(0, 2), {
        total: 1_234_567,
        yesterdayDeployed: 12_345,
        verifiedTotal: 987_654,
        verifiedYesterday: 12_345,
        verified: [
            {address: WTMR.id, name: 'WrappedTMR', verifiedAt: '2026-11-19T10:00:00Z'},
            {address: HYPERLANE_BRIDGE, name: 'Mailbox', verifiedAt: '2026-11-10T09:00:00Z'},
        ],
    }),
    play: async ({canvasElement}) => {
        const [deployed, verified] = canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')
        expectFits(deployed, verified)
        expect(cardLines(deployed)).toEqual(['Deployed Contracts', '1,234,567', 'Yesterday', '+12,345'])
        expect(tileText(canvasElement, 'Verified Contracts')).toEqual(['Verified Contracts', '987,654(80.00%)', 'Yesterday', '+12,345'])
    },
}
