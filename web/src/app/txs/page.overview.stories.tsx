import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {evmAddress, evmTx, units} from '../../../../mock/fixtures/evm.js'
import {HEAD} from '../../../../mock/fixtures.js'
import {all, cardsFit, expectFits, type Play} from '../../../.storybook/fit'
import {pageMeta} from '../../../.storybook/page'
import TxsPage from './page'
import {HYPERLANE_BRIDGE, txsStory, wellKnown} from './page.stories.helpers'

export default {title: 'Pages/EVM Transactions/Overview', ...pageMeta(TxsPage), decorators: [wellKnown]}

const SAMPLE = [
    evmTx(HEAD - 1, 0, {
        from: evmAddress(1),
        to: HYPERLANE_BRIDGE,
        value: units(1_359, 18),
        timestamp: '2026-11-20T11:55:00.000Z',
    }),
]

const cardLines = (card: Element) => [...card.querySelectorAll('[data-slot=card-description], [data-slot=card-title]')].map(el => el.textContent?.trim())
const distCardIn = (root: HTMLElement) => root.querySelector<HTMLElement>('[data-slot="tx-distribution"]')!
const overviewCardsFit: Play = all(cardsFit, async ({canvasElement}) => {
    expectFits(distCardIn(canvasElement))
})

// populated overview with Transactions, Fees/Gas tiles, and Transaction Distribution (Yesterday) ring
export const Populated: StoryObj = {
    ...txsStory(SAMPLE, {
        total: 454,
        yesterday: {
            total: 38,
            calls: 28,
            transfers: 7,
            creates: 3,
            fees: units(1.423456, 18),
            gasUsed: '3842190',
        },
    }),
    play: all(overviewCardsFit, async ({canvas, canvasElement, userEvent}) => {
        const [txTile, feeTile] = canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')
        const distCard = distCardIn(canvasElement)

        expect(cardLines(txTile)).toEqual(['Transactions', '454', 'Yesterday', '+38'])
        expect(canvas.getByRole('link', {name: 'Transactions'})).toHaveAttribute('href', '/charts/evm-transactions')
        expect(cardLines(feeTile)).toEqual(['Fees (Yesterday)', '≈1.42 NUMN', 'Gas Used (Yesterday)', '3,842,190'])
        expect(canvas.getByRole('link', {name: 'Fees (Yesterday)'})).toHaveAttribute('href', '/charts/fee-split')
        expect(canvas.getByRole('link', {name: 'Gas Used (Yesterday)'})).toHaveAttribute('href', '/charts/evm-gas-used')

        expect(within(distCard).getByText('Transaction Distribution (Yesterday)')).toBeVisible()
        expect(within(distCard).getByRole('link', {name: 'More'})).toHaveAttribute('href', '/charts/evm-transactions')
        const rows = within(within(distCard).getByRole('list', {name: 'Transaction Distribution (Yesterday)'})).getAllByRole('listitem')
        expect(rows).toHaveLength(3)
        expect(rows[0].textContent).toContain('Contract Calls')
        expect(rows[0].textContent).toContain('73.68%')
        expect(rows[1].textContent).toContain('NUMN Transfers')
        expect(rows[2].textContent).toContain('Create Contract')

        await userEvent.hover(rows[0])
        expect(rows[0].dataset.active).toBe('true')
        await userEvent.unhover(rows[0])
    }),
}

// short non-empty calldata transactions appear under Others at the end of the legend
export const WithOthers: StoryObj = {
    ...txsStory(SAMPLE, {
        total: 120,
        yesterday: {
            total: 20,
            calls: 10,
            transfers: 5,
            creates: 3,
            fees: units(0.5, 18),
            gasUsed: '980000',
        },
    }),
    play: all(overviewCardsFit, async ({canvasElement}) => {
        const distCard = distCardIn(canvasElement)
        const rows = within(within(distCard).getByRole('list', {name: 'Transaction Distribution (Yesterday)'})).getAllByRole('listitem')
        expect(rows).toHaveLength(4)
        expect(rows[3].textContent).toContain('Others')
        expect(rows[3].textContent).toContain('2')
        expect(rows[3].textContent).toContain('10.00%')
    }),
}

// zero-count categories drop out, remaining primary slices sort descending, Others stays last even when larger, and tiny slices show <0.01%
export const DistributionEdgeCases: StoryObj = {
    ...txsStory(SAMPLE, {
        total: 25_000,
        yesterday: {
            total: 20_000,
            calls: 0,
            transfers: 15_000,
            creates: 1,
            fees: units(4.2, 18),
            gasUsed: '1250000',
        },
    }),
    play: all(overviewCardsFit, async ({canvasElement}) => {
        const distCard = distCardIn(canvasElement)
        expect(within(distCard).getByText('20K')).toBeVisible()
        expect(within(distCard).queryByText('Contract Calls')).toBeNull()
        const rows = within(within(distCard).getByRole('list', {name: 'Transaction Distribution (Yesterday)'})).getAllByRole('listitem')
        expect(rows).toHaveLength(3)
        expect(rows[0].textContent).toContain('NUMN Transfers')
        expect(rows[0].textContent).toContain('15,000')
        expect(rows[0].textContent).toContain('75.00%')
        expect(rows[1].textContent).toContain('Create Contract')
        expect(rows[1].textContent).toContain('1')
        expect(rows[1].textContent).toContain('<0.01%')
        expect(rows[2].textContent).toContain('Others')
        expect(rows[2].textContent).toContain('4,999')
        expect(rows[2].textContent).toContain('24.99%')
    }),
}

// quiet yesterday renders +0, zero fees/gas, and No Data in the distribution card
export const ZeroYesterday: StoryObj = {
    ...txsStory(SAMPLE, {
        total: 42,
        yesterday: {total: 0, calls: 0, transfers: 0, creates: 0, fees: '0', gasUsed: '0'},
    }),
    play: all(overviewCardsFit, async ({canvasElement}) => {
        const [txTile, feeTile] = canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')
        const distCard = distCardIn(canvasElement)
        expect(cardLines(txTile)).toEqual(['Transactions', '42', 'Yesterday', '+0'])
        expect(cardLines(feeTile)).toEqual(['Fees (Yesterday)', '0 NUMN', 'Gas Used (Yesterday)', '0'])
        expect(within(distCard).getByText('No Data')).toBeVisible()
    }),
}

// empty chain before any EVM transaction
export const Empty: StoryObj = {
    ...txsStory([], {
        total: 0,
        yesterday: {total: 0, calls: 0, transfers: 0, creates: 0, fees: '0', gasUsed: '0'},
    }),
    play: all(overviewCardsFit, async ({canvasElement}) => {
        const [txTile] = canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')
        const distCard = distCardIn(canvasElement)
        expect(cardLines(txTile)).toEqual(['Transactions', '0', 'Yesterday', '+0'])
        expect(within(distCard).getByText('No Data')).toBeVisible()
    }),
}

// genesis carries no timestamp so yesterday deltas and metrics show dashes
export const GenesisHead: StoryObj = {
    ...txsStory([], {
        total: 0,
        headAt: null,
        yesterday: null,
    }),
    play: all(overviewCardsFit, async ({canvasElement}) => {
        const [txTile, feeTile] = canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')
        const distCard = distCardIn(canvasElement)
        expect(cardLines(txTile)).toEqual(['Transactions', '0', 'Yesterday', '—'])
        expect(cardLines(feeTile)).toEqual(['Fees (Yesterday)', '—', 'Gas Used (Yesterday)', '—'])
        expect(within(distCard).getByText('No Data')).toBeVisible()
    }),
}

export const ExtremeCounts: StoryObj = {
    ...txsStory(SAMPLE, {
        total: 1_234_567_890,
        yesterday: {
            total: 9_724_756,
            calls: 6_800_000,
            transfers: 2_400_000,
            creates: 524_756,
            fees: units(128_450.987654, 18),
            gasUsed: '2849104829104',
        },
    }),
    play: all(overviewCardsFit, async ({canvasElement}) => {
        const [txTile, feeTile] = canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')
        const distCard = distCardIn(canvasElement)
        expect(cardLines(txTile)).toEqual(['Transactions', '1,234,567,890', 'Yesterday', '+9,724,756'])
        expect(cardLines(feeTile)).toEqual(['Fees (Yesterday)', '≈128.45K NUMN', 'Gas Used (Yesterday)', '2,849,104,829,104'])
        expect(within(distCard).getByText('9.72M')).toBeVisible()
        const rows = within(within(distCard).getByRole('list', {name: 'Transaction Distribution (Yesterday)'})).getAllByRole('listitem')
        expect(rows).toHaveLength(3)
        expect(rows[0].textContent).toContain('Contract Calls')
        expect(rows[0].textContent).toContain('6,800,000')
        expect(rows[0].textContent).toContain('69.92%')
        expect(rows[1].textContent).toContain('NUMN Transfers')
        expect(rows[1].textContent).toContain('2,400,000')
        expect(rows[1].textContent).toContain('24.67%')
        expect(rows[2].textContent).toContain('Create Contract')
        expect(rows[2].textContent).toContain('524,756')
        expect(rows[2].textContent).toContain('5.39%')
    }),
}
