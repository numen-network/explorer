import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, userEvent, within} from 'storybook/test'
import {all, cardsFit, expectNamedNavs} from '../../../.storybook/fit'
import {pageMeta} from '../../../.storybook/page'
import RuntimePage from './page'
import {runtimeStory, SPEC_BLOCKS} from './page.stories.helpers'

export default {title: 'Pages/Runtime/Constants', ...pageMeta(RuntimePage)}

const rowOf = (root: HTMLElement, paramName: string) => within(within(root).getByText(paramName, {exact: true}).closest('tr')!)

export const AllPallets: StoryObj = {
    ...runtimeStory(),
    play: all(
        cardsFit,
        async ({canvasElement}) => expectNamedNavs(canvasElement),
        async ({canvasElement}) => {
            // Balance u128 constant with multi-spec change history
            const ed = rowOf(canvasElement, 'ExistentialDeposit')
            await expect(ed.getByText('0.000000000000000001 NUMN')).toBeVisible()
            await expect(ed.getByText('2 changes')).toBeVisible()
            await expect(ed.getByRole('link', {name: '10200'})).toBeVisible()
            await expect(ed.getByRole('link', {name: '#5'})).toHaveAttribute('href', '/referendum/5')

            // FixedU128 & Perbill & Permill percentage decoding (never misformatted as NUMN)
            await expect(rowOf(canvasElement, 'MaxEthExtrinsicWeight').getByText('90%')).toBeVisible()
            await expect(rowOf(canvasElement, 'CodeHashLockupDepositPercent').getByText('30%')).toBeVisible()
            await expect(rowOf(canvasElement, 'CuratorDepositMultiplier').getByText('50%')).toBeVisible()
            await expect(rowOf(canvasElement, 'Burn').getByText('0%')).toBeVisible()

            // Block count, millisecond, second, ASCII, AccountId32, H160, Bool decoding
            const spend = rowOf(canvasElement, 'SpendPeriod')
            await expect(spend.getByText(/8,640 blocks/)).toBeVisible()
            await expect(spend.getByText(/≈ 1d/)).toBeVisible()
            await expect(rowOf(canvasElement, 'MinimumPeriod').getByText(/2,000 ms/)).toBeVisible()
            await expect(rowOf(canvasElement, 'Halflife').getByText(/1,800s/)).toBeVisible()
            await expect(rowOf(canvasElement, 'PalletId').getByText('py/trsry')).toBeVisible()
            await expect(rowOf(canvasElement, 'Protocol').getByText('poscan-v1')).toBeVisible()
            await expect(rowOf(canvasElement, 'AllowEVMBytecode').getByText('true')).toBeVisible()
            await expect(rowOf(canvasElement, 'SS58Prefix').getByText('14240')).toBeVisible()
            await expect(rowOf(canvasElement, 'ChainId').getByText('320262')).toBeVisible()
            await expect(rowOf(canvasElement, 'BalancesErc20').getByRole('link', {name: /NUMN|0x0000/})).toHaveAttribute('href', '/address/0x0000000000000000000000000000000000000802')
        }
    ),
}

export const ExpandHistoricalChanges: StoryObj = {
    ...runtimeStory({searchParams: {pallet: 'Balances'}}),
    play: async ({canvasElement}) => {
        const edRow = within(canvasElement).getByText('ExistentialDeposit', {exact: true}).closest('tr')!
        await userEvent.click(within(edRow).getByRole('button', {name: 'expand'}))
        const panel = within(canvasElement)
        await expect(panel.getByText('Historical Changes')).toBeVisible()
        await expect(panel.getByText('Current')).toBeVisible()
        await expect(panel.getByText('Initial Value')).toBeVisible()
        await expect(panel.getByText('0 NUMN')).toBeVisible()
        await expect(panel.getByText('0.000001 NUMN')).toBeVisible()
    },
}

export const ExpandComplexTracks: StoryObj = {
    ...runtimeStory({searchParams: {pallet: 'Referenda'}}),
    play: all(cardsFit, async ({canvasElement}) => {
        const tracksRow = within(canvasElement).getByText('Tracks', {exact: true}).closest('tr')!
        await userEvent.click(within(tracksRow).getByRole('button', {name: 'expand'}))
        const panel = within(canvasElement)
        await expect(panel.getByText('Parameter Value')).toBeVisible()
        await expect(panel.getByText('Runtime Upgrade')).toBeVisible()
        await expect(panel.getByRole('link', {name: 'Tracks →'})).toHaveAttribute('href', '/governance?tab=tracks')
    }),
}

export const ExpandComplexBlockLength: StoryObj = {
    ...runtimeStory({searchParams: {pallet: 'System'}}),
    play: all(cardsFit, async ({canvasElement}) => {
        const lengthRow = within(canvasElement).getByText('BlockLength', {exact: true}).closest('tr')!
        await expect(within(lengthRow).getByText('Max 5 MiB')).toBeVisible()
        await userEvent.click(within(lengthRow).getByRole('button', {name: 'expand'}))
        const panel = within(canvasElement)
        await expect(panel.getByText('3,932,160 bytes (3.75 MiB)')).toBeVisible()
        await expect(panel.getAllByText('5,242,880 bytes (5 MiB)')).toHaveLength(2)
    }),
}

export const FilteredByPallet: StoryObj = {
    ...runtimeStory({searchParams: {pallet: 'Treasury'}}),
    play: all(cardsFit, async ({canvasElement}) => {
        const page = within(canvasElement)
        await expect(page.getByText('SpendPeriod', {exact: true})).toBeVisible()
        await expect(page.getByText('PayoutPeriod', {exact: true})).toBeVisible()
        expect(page.queryByText('ExistentialDeposit', {exact: true})).toBeNull()
    }),
}

export const SearchMatched: StoryObj = {
    ...runtimeStory({searchParams: {q: 'deposit'}}),
    play: all(cardsFit, async ({canvasElement}) => {
        const page = within(canvasElement)
        await expect(page.getByText('ExistentialDeposit', {exact: true})).toBeVisible()
        await expect(page.getByText('SubmissionDeposit', {exact: true})).toBeVisible()
        expect(page.queryByText('BlockHashCount', {exact: true})).toBeNull()
    }),
}

export const SearchEmpty: StoryObj = {
    ...runtimeStory({searchParams: {q: 'nonexistent-constant-xyz'}}),
    play: all(cardsFit, async ({canvas}) => {
        await expect(canvas.getByText('No matching parameters.')).toBeVisible()
    }),
}

export const GenesisOnly: StoryObj = {
    ...runtimeStory({versions: [{specVersion: 10000, firstBlock: 0, timestamp: SPEC_BLOCKS[100].timestamp}]}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('Genesis')).toBeVisible()
        expect(within(canvasElement).queryByText(/change/)).toBeNull()
    }),
}

export const Empty: StoryObj = {
    ...runtimeStory({versions: []}),
    play: all(cardsFit, async ({canvas}) => {
        await expect(canvas.getByText('No parameters yet.')).toBeVisible()
    }),
}
