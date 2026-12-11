import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, userEvent, within} from 'storybook/test'
import {all, cardsFit, columnTexts, expectPagersFit} from '../../../.storybook/fit'
import {squidId} from '../../../../mock/fixtures.js'
import {lastPage, pageMeta} from '../../../.storybook/page'
import RuntimePage from './page'
import {ALL_FIXTURES, runtimeStory, SPEC_BLOCKS, type RuntimeSpecFixture} from './page.stories.helpers'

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
    play: all(async ({canvasElement}) => {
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
    }, cardsFit),
}

export const NoInterfaceChanges: StoryObj = {
    ...runtimeStory({
        versions: [
            {specVersion: 10100, firstBlock: 0, timestamp: null},
            {
                specVersion: 10101,
                cloneFrom: 10100,
                firstBlock: 450_000,
                timestamp: '2026-11-08T10:00:00.000Z',
                refIndex: 4,
                refTitle: 'Runtime v10101 logic fix',
                codeHash: '0x2222222222222222222222222222222222222222222222222222222222222222',
            },
        ],
        searchParams: {tab: 'upgrades'},
    }),
    play: all(async ({canvasElement}) => {
        const v10101Row = specRowEl(canvasElement, '10101')
        await expect(within(v10101Row).getByText('No interface changes')).toBeVisible()
        await userEvent.click(within(v10101Row).getByRole('button', {name: 'expand'}))
        const expandRow = v10101Row.nextElementSibling as HTMLElement
        await expect(within(expandRow).getByText('No interface changes')).toBeVisible()
        await expect(within(expandRow).getByText('Interface changes only')).toBeVisible()
        await expect(within(expandRow).getByRole('link', {name: '449999-0'})).toHaveAttribute('href', '/event/449999-0')
        await expect(within(expandRow).getByRole('link', {name: 'Referendum #4 Upgrade tab →'})).toHaveAttribute('href', '/referendum/4?tab=upgrade')
    }, cardsFit),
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
    play: all(async ({canvasElement}) => {
        const upgradesTile = canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')[1]
        await expect(within(upgradesTile).getByRole('link', {name: '437944-1'})).toHaveAttribute('href', '/extrinsic/437944-1')
        await expect(within(upgradesTile).getByText('· extrinsic')).toBeVisible()

        const v10100Row = specRowEl(canvasElement, '10100')
        await expect(within(v10100Row).getByRole('link', {name: '437944-1'})).toHaveAttribute('href', '/extrinsic/437944-1')
        await userEvent.click(within(v10100Row).getByRole('button', {name: 'expand'}))
        const expandRow = v10100Row.nextElementSibling as HTMLElement
        await expect(within(expandRow).getByText('Extrinsic', {exact: true})).toBeVisible()
        await expect(within(expandRow).getByRole('link', {name: '437944-1'})).toHaveAttribute('href', '/extrinsic/437944-1')
        await expect(within(expandRow).getAllByText('1 → 2')).toHaveLength(2)
        await expect(within(expandRow).getByText('GenesisRegistrars')).toBeVisible()
    }, cardsFit),
}

const MANY_VERSIONS: RuntimeSpecFixture[] = [
    ALL_FIXTURES[0],
    ALL_FIXTURES[1],
    ...Array.from({length: 20}, (_, i) => ({
        specVersion: 10001 + i,
        cloneFrom: 10000,
        firstBlock: 130_000 + i * 10_000,
        timestamp: new Date(Date.UTC(2026, 9, 2 + i, 8, 0, 0)).toISOString(),
    })),
    ALL_FIXTURES[2],
    ALL_FIXTURES[3],
]

export const Many: StoryObj = {
    ...runtimeStory({versions: MANY_VERSIONS, searchParams: {tab: 'upgrades'}}),
    play: all(
        cardsFit,
        async ({canvasElement}) => expectPagersFit(canvasElement),
        async ({canvas, canvasElement}) => {
            const table = canvasElement.querySelector('table')!
            expect(table.querySelectorAll('tbody tr')).toHaveLength(20)
            expect(columnTexts(table, 'Spec Version')[0]).toBe('10200Current')
            await expect(canvas.getByRole('link', {name: /page 1$/})).toHaveAttribute('aria-current', 'page')
        }
    ),
}

export const LastPage: StoryObj = {
    ...runtimeStory({versions: MANY_VERSIONS, searchParams: {tab: 'upgrades', page: lastPage(MANY_VERSIONS.length)}}),
    play: all(
        cardsFit,
        async ({canvasElement}) => expectPagersFit(canvasElement),
        async ({canvas, canvasElement}) => {
            const table = canvasElement.querySelector('table')!
            expect(table.querySelectorAll('tbody tr')).toHaveLength(4)
            expect(columnTexts(table, 'Spec Version')).toEqual(['10002', '10001', '10000', '100Genesis'])
            await expect(canvas.getByRole('link', {name: /page 2$/})).toHaveAttribute('aria-current', 'page')
        }
    ),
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
        expect(canvas.queryByRole('navigation', {name: /pagination/i})).toBeNull()
    }),
}

export const EmptyPastLastPage: StoryObj = {
    ...runtimeStory({versions: MANY_VERSIONS, searchParams: {tab: 'upgrades', page: '99'}}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('No runtime versions yet.')).toBeVisible()
        await expect(canvas.getByRole('link', {name: 'last page, page 2'})).toBeVisible()
        expect(within(canvas.getByRole('navigation', {name: 'pagination'})).queryByRole('link', {current: 'page'})).toBeNull()
        expectPagersFit(canvasElement)
    }),
}

// a non-genesis version without an indexed predecessor has no metadata diff and renders — in Changes
export const NonGenesisWithoutPrevious: StoryObj = {
    ...runtimeStory({
        versions: [
            {
                specVersion: 10200,
                firstBlock: SPEC_BLOCKS[10200].firstBlock,
                timestamp: SPEC_BLOCKS[10200].timestamp,
                refIndex: 5,
                refTitle: 'Runtime v10200',
            },
        ],
        searchParams: {tab: 'upgrades'},
    }),
    play: all(cardsFit, async ({canvasElement}) => {
        const table = canvasElement.querySelector('table')!
        expect(columnTexts(table, 'Changes')).toEqual(['—'])
        expect(specRow(canvasElement, '10200').queryByText('Genesis')).toBeNull()
    }),
}
