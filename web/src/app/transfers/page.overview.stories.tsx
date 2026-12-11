import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {units} from '../../../../mock/fixtures/evm.js'
import {HEAD, transfer} from '../../../../mock/fixtures.js'
import {all, cardsFit, expectFits} from '../../../.storybook/fit'
import {pageMeta} from '../../../.storybook/page'
import TransfersPage from './page'
import {transfersStory, wellKnown} from './page.stories.helpers'

export default {title: 'Pages/Transfers/Overview', ...pageMeta(TransfersPage), decorators: [wellKnown]}

const SAMPLE = [transfer(HEAD, 0)]

const cardLines = (card: Element) => [...card.querySelectorAll('[data-slot=card-description], [data-slot=card-title]')].map(el => el.textContent?.trim())

// populated overview with Transfers, NUMN Transfer Volume, and Transfer Type Distribution ring
export const Populated: StoryObj = {
    ...transfersStory({
        transfers: SAMPLE,
        counts: {native: 119_755, erc20: 48_311, erc721: 128, erc1155: 42},
        totalVolume: units(18_423_512.75, 18),
        yesterday: {native: 980, erc20: 412, nft: 36, volume: units(142_854.1234, 18)},
    }),
    play: all(cardsFit, async ({canvas, canvasElement, userEvent}) => {
        const [countTile, volTile] = canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')
        const distCard = canvasElement.querySelector<HTMLElement>('[data-slot="transfer-distribution"]')!
        expectFits(countTile, volTile, distCard)

        expect(cardLines(countTile)).toEqual(['Transfers', '168,236', 'Yesterday', '+1,428'])
        expect(cardLines(volTile)).toEqual(['NUMN Transfer Volume', '≈18.42M NUMN', 'Yesterday', '≈+142.85K NUMN'])
        expect(canvas.getByRole('link', {name: 'NUMN Transfer Volume'})).toHaveAttribute('href', '/charts/transfer-volume-total')
        expect(canvas.getByRole('link', {name: 'Yesterday'})).toHaveAttribute('href', '/charts/transfer-volume')

        expect(within(distCard).getByText('Transfer Type Distribution')).toBeVisible()
        const rows = within(within(distCard).getByRole('list', {name: 'Transfer Type Distribution'})).getAllByRole('listitem')
        expect(rows).toHaveLength(4)
        expect(rows[0].textContent).toContain('NUMN Transfers')
        expect(rows[0].textContent).toContain('71.18%')
        expect(rows[1].textContent).toContain('ERC20 Transfers')
        expect(rows[2].textContent).toContain('ERC721 Transfers')
        expect(rows[3].textContent).toContain('ERC1155 Transfers')

        await userEvent.hover(rows[0])
        expect(rows[0].dataset.active).toBe('true')
        await userEvent.unhover(rows[0])
    }),
}

// quiet yesterday shows +0 and +0 NUMN while lifetime distribution stays populated
export const ZeroYesterday: StoryObj = {
    ...transfersStory({
        transfers: SAMPLE,
        counts: {native: 42, erc20: 18, erc721: 0, erc1155: 0},
        totalVolume: units(5_000, 18),
        yesterday: {native: 0, erc20: 0, nft: 0, volume: '0'},
    }),
    play: all(cardsFit, async ({canvasElement}) => {
        const [countTile, volTile] = canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')
        const distCard = canvasElement.querySelector<HTMLElement>('[data-slot="transfer-distribution"]')!
        expectFits(countTile, volTile, distCard)
        expect(cardLines(countTile)).toEqual(['Transfers', '60', 'Yesterday', '+0'])
        expect(cardLines(volTile)).toEqual(['NUMN Transfer Volume', '5,000 NUMN', 'Yesterday', '+0 NUMN'])
        const rows = within(within(distCard).getByRole('list', {name: 'Transfer Type Distribution'})).getAllByRole('listitem')
        expect(rows).toHaveLength(2)
        expect(rows[0].textContent).toContain('NUMN Transfers')
        expect(rows[1].textContent).toContain('ERC20 Transfers')
    }),
}

// empty chain before any transfer renders zero metrics and No Data in the distribution card
export const Empty: StoryObj = {
    ...transfersStory({
        counts: {native: 0, erc20: 0, erc721: 0, erc1155: 0},
        totalVolume: '0',
        yesterday: {native: 0, erc20: 0, nft: 0, volume: '0'},
    }),
    play: all(cardsFit, async ({canvasElement}) => {
        const [countTile, volTile] = canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')
        const distCard = canvasElement.querySelector<HTMLElement>('[data-slot="transfer-distribution"]')!
        expectFits(countTile, volTile, distCard)
        expect(cardLines(countTile)).toEqual(['Transfers', '0', 'Yesterday', '+0'])
        expect(cardLines(volTile)).toEqual(['NUMN Transfer Volume', '0 NUMN', 'Yesterday', '+0 NUMN'])
        expect(within(distCard).getByText('No Data')).toBeVisible()
    }),
}

// genesis carries no timestamp so yesterday deltas render dashes
export const GenesisHead: StoryObj = {
    ...transfersStory({
        counts: {native: 0, erc20: 0, erc721: 0, erc1155: 0},
        headAt: null,
        totalVolume: '0',
        yesterday: null,
    }),
    play: all(cardsFit, async ({canvasElement}) => {
        const [countTile, volTile] = canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')
        const distCard = canvasElement.querySelector<HTMLElement>('[data-slot="transfer-distribution"]')!
        expectFits(countTile, volTile, distCard)
        expect(cardLines(countTile)).toEqual(['Transfers', '0', 'Yesterday', '—'])
        expect(cardLines(volTile)).toEqual(['NUMN Transfer Volume', '0 NUMN', 'Yesterday', '—'])
        expect(within(distCard).getByText('No Data')).toBeVisible()
    }),
}

export const ExtremeCounts: StoryObj = {
    ...transfersStory({
        transfers: SAMPLE,
        counts: {native: 1_234_567_890, erc20: 987_654_321, erc721: 45_678_901, erc1155: 12_345_678},
        totalVolume: units(987_654_321_012.345, 18),
        yesterday: {native: 4_123_456, erc20: 5_601_300, nft: 98_765, volume: units(128_450_987.654, 18)},
    }),
    play: all(cardsFit, async ({canvasElement}) => {
        const [countTile, volTile] = canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')
        const distCard = canvasElement.querySelector<HTMLElement>('[data-slot="transfer-distribution"]')!
        expectFits(countTile, volTile, distCard)
        expect(cardLines(countTile)).toEqual(['Transfers', '2,280,246,790', 'Yesterday', '+9,823,521'])
        expect(cardLines(volTile)).toEqual(['NUMN Transfer Volume', '≈987.65B NUMN', 'Yesterday', '≈+128.45M NUMN'])
    }),
}

// non-native dominant sorting puts ERC20 first and formats a 1-of-162,501 slice as <0.01%
export const DistributionEdges: StoryObj = {
    ...transfersStory({
        transfers: SAMPLE,
        counts: {native: 12_500, erc20: 150_000, erc721: 0, erc1155: 1},
        totalVolume: units(500_000, 18),
        yesterday: {native: 120, erc20: 450, nft: 0, volume: units(2_500, 18)},
    }),
    play: all(cardsFit, async ({canvasElement}) => {
        const [countTile, volTile] = canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')
        const distCard = canvasElement.querySelector<HTMLElement>('[data-slot="transfer-distribution"]')!
        expectFits(countTile, volTile, distCard)
        const rows = within(within(distCard).getByRole('list', {name: 'Transfer Type Distribution'})).getAllByRole('listitem')
        expect(rows).toHaveLength(3)
        expect(rows[0].textContent).toContain('ERC20 Transfers')
        expect(rows[0].textContent).toContain('92.30%')
        expect(rows[1].textContent).toContain('NUMN Transfers')
        expect(rows[1].textContent).toContain('7.69%')
        expect(rows[2].textContent).toContain('ERC1155 Transfers')
        expect(rows[2].textContent).toContain('<0.01%')
    }),
}

// a single populated transfer type takes 100.00% while EVM activity pairs positive yesterday count with zero native volume
export const SingleTypeAndMixedYesterday: StoryObj = {
    ...transfersStory({
        counts: {native: 0, erc20: 50, erc721: 0, erc1155: 0},
        totalVolume: '0',
        yesterday: {native: 0, erc20: 17, nft: 0, volume: '0'},
    }),
    play: all(cardsFit, async ({canvasElement}) => {
        const [countTile, volTile] = canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')
        const distCard = canvasElement.querySelector<HTMLElement>('[data-slot="transfer-distribution"]')!
        expectFits(countTile, volTile, distCard)
        expect(cardLines(countTile)).toEqual(['Transfers', '50', 'Yesterday', '+17'])
        expect(cardLines(volTile)).toEqual(['NUMN Transfer Volume', '0 NUMN', 'Yesterday', '+0 NUMN'])
        expect(within(countTile).getByText('+17')).toHaveClass('text-good')
        expect(within(volTile).getByText('+0 NUMN')).toHaveClass('text-dim')
        const rows = within(within(distCard).getByRole('list', {name: 'Transfer Type Distribution'})).getAllByRole('listitem')
        expect(rows).toHaveLength(1)
        expect(rows[0].textContent).toContain('ERC20 Transfers')
        expect(rows[0].textContent).toContain('100.00%')
    }),
}
