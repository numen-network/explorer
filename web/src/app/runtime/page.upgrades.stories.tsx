import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, userEvent, within} from 'storybook/test'
import {all, cardsFit, expectPagersFit} from '../../../.storybook/fit'
import {squidId} from '../../../../mock/fixtures.js'
import {pageMeta} from '../../../.storybook/page'
import RuntimePage from './page'
import {runtimeStory, SPEC_BLOCKS} from './page.stories.helpers'

export default {title: 'Pages/Runtime/Upgrades', ...pageMeta(RuntimePage)}

const specRowEl = (root: HTMLElement, spec: string) => within(root.querySelector('table')!).getByText(spec, {exact: true}).closest('tr')!
const specRow = (root: HTMLElement, spec: string) => within(specRowEl(root, spec))

export const MultipleUpgrades: StoryObj = {
    ...runtimeStory({searchParams: {tab: 'upgrades'}}),
    play: all(
        cardsFit,
        async ({canvasElement}) => expectPagersFit(canvasElement),
        async ({canvasElement}) => {
            const v10200 = specRow(canvasElement, '10200')
            await expect(v10200.getByText('Current')).toBeVisible()
            await expect(v10200.getByRole('link', {name: '#520,212'})).toHaveAttribute('href', '/block/520212')
            await expect(v10200.getByRole('link', {name: /#5\s*·\s*Runtime v10200/})).toHaveAttribute('href', '/referendum/5')

            const v10100 = specRow(canvasElement, '10100')
            await expect(v10100.getByText('+1')).toBeVisible()
            await expect(v10100.getByText('pallet')).toBeVisible()

            const genesis = specRow(canvasElement, '100')
            await expect(genesis.getByText('Genesis')).toBeVisible()
            await expect(genesis.getByText(/Initial release/)).toBeVisible()
            expect(genesis.queryByRole('button', {name: 'expand'})).toBeNull()
        }
    ),
}

export const ExpandUpgradeDiff: StoryObj = {
    ...runtimeStory({searchParams: {tab: 'upgrades'}}),
    play: async ({canvasElement}) => {
        const v10200Row = specRowEl(canvasElement, '10200')
        await userEvent.click(within(v10200Row).getByRole('button', {name: 'expand'}))
        const page = within(canvasElement)
        await expect(page.getByText('Interface changes only')).toBeVisible()
        await expect(page.getByRole('link', {name: '520211-0'})).toHaveAttribute('href', '/event/520211-0')
        await expect(page.getByRole('link', {name: 'Referendum #5 Upgrade tab →'})).toHaveAttribute('href', '/referendum/5?tab=upgrade')

        const ed = within(page.getByText('Balances.ExistentialDeposit').closest('tr')!)
        await expect(ed.getByText('0 NUMN')).toBeVisible()
        await expect(ed.getByText('0.000000000000000001 NUMN')).toBeVisible()

        const weight = within(page.getByText('Revive.MaxEthExtrinsicWeight').closest('tr')!)
        await expect(weight.getByText('Null')).toBeVisible()
        await expect(weight.getByText('90%')).toBeVisible()

        const revive = within(page.getByText('Revive', {exact: true}).closest('tr')!)
        await expect(revive.getByText('Added')).toBeVisible()
    },
}

export const DirectExtrinsicUpgrade: StoryObj = {
    ...runtimeStory({
        versions: [
            {specVersion: 10000, firstBlock: 0, timestamp: null, implVersion: 1, transactionVersion: 1},
            {
                specVersion: 10100,
                firstBlock: 437_945,
                timestamp: SPEC_BLOCKS[10100].timestamp,
                implVersion: 2,
                transactionVersion: 2,
                extrinsicId: squidId(437_944, 1),
            },
        ],
        searchParams: {tab: 'upgrades'},
    }),
    play: async ({canvasElement}) => {
        const v10100Row = specRowEl(canvasElement, '10100')
        await expect(within(v10100Row).getByRole('link', {name: '437944-1'})).toHaveAttribute('href', '/extrinsic/437944-1')
        await userEvent.click(within(v10100Row).getByRole('button', {name: 'expand'}))
        const page = within(canvasElement)
        await expect(page.getAllByText('1 → 2')).toHaveLength(2)
        await expect(page.getByText('GenesisRegistrars')).toBeVisible()
    },
}

export const GenesisOnly: StoryObj = {
    ...runtimeStory({
        versions: [{specVersion: 10000, firstBlock: 0, timestamp: null}],
        searchParams: {tab: 'upgrades'},
    }),
    play: all(
        cardsFit,
        async ({canvasElement}) => expectPagersFit(canvasElement),
        async ({canvasElement}) => {
            const genesis = specRow(canvasElement, '10000')
            await expect(genesis.getByText('Current')).toBeVisible()
            await expect(genesis.getByText('Genesis')).toBeVisible()
            expect(genesis.queryByRole('button', {name: 'expand'})).toBeNull()
        }
    ),
}

export const Empty: StoryObj = {
    ...runtimeStory({versions: [], searchParams: {tab: 'upgrades'}}),
    play: all(cardsFit, async ({canvas}) => {
        await expect(canvas.getByText('No runtime versions yet.')).toBeVisible()
    }),
}
