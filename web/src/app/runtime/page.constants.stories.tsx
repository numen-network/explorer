import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, userEvent, within} from 'storybook/test'
import {Card} from '@/components/ui/card'
import type {ChainProps} from '@/lib/chain'
import {shortHash} from '@/lib/format'
import {ss58Encode} from '@/lib/ss58'
import {chainInfo, GENESIS_HASH, squidId} from '../../../../mock/fixtures.js'
import {all, cardsFit, columnTexts, expectNamedNavs, filterOptions, tileText} from '../../../.storybook/fit'
import {pageMeta} from '../../../.storybook/page'
import RuntimePage from './page'
import {ConstantsTable} from './runtime'
import {ALL_FIXTURES, runtimeStory, SPEC_BLOCKS} from './page.stories.helpers'

export default {title: 'Pages/Runtime/Constants', ...pageMeta(RuntimePage)}

const TREASURY_ADDR = ss58Encode(chainInfo.treasuryAccount, chainInfo.ss58)
const rowOf = (root: HTMLElement, paramName: string) => within(within(root).getByText(paramName, {exact: true}).closest('tr')!)
const statLines = (card: Element) => [...card.querySelectorAll('[data-slot=card-description], [data-slot=card-title]')].map(e => e.textContent)

export const AllPallets: StoryObj = {
    ...runtimeStory(),
    play: all(
        cardsFit,
        async ({canvasElement}) => expectNamedNavs(canvasElement),
        async ({canvasElement}) => {
            expect(tileText(canvasElement, 'Spec version')).toEqual([
                'Spec version',
                '10200',
                'Pallets',
                '32',
                'Constants',
                '96',
                'numen-runtime · spec1 · impl1 · tx',
            ])
            const upgradesTile = canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')[1]
            expect(statLines(upgradesTile)).toEqual(['Upgrades', '3', 'Valid At', '#520,212'])
            await expect(within(upgradesTile).getByRole('link', {name: '#520,212'})).toHaveAttribute('href', '/block/520212')
            await expect(within(upgradesTile).getByRole('link', {name: /#5\s*·\s*referendum/})).toHaveAttribute('href', '/referendum/5')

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
            await expect(rowOf(canvasElement, 'pot_account').getByRole('link', {name: 'Treasury'})).toHaveAttribute('href', `/account/${TREASURY_ADDR}`)
            await expect(rowOf(canvasElement, 'Protocol').getByText('poscan-v1')).toBeVisible()
            await expect(rowOf(canvasElement, 'AllowEVMBytecode').getByText('true')).toBeVisible()
            await expect(rowOf(canvasElement, 'SS58Prefix').getByText('14240')).toBeVisible()
            await expect(rowOf(canvasElement, 'ChainId').getByText('320262')).toBeVisible()
            await expect(rowOf(canvasElement, 'BalancesErc20').getByRole('link', {name: /NUMN|0x0000/})).toHaveAttribute('href', '/address/0x0000000000000000000000000000000000000802')
        }
    ),
}

const HISTORICAL_VERSIONS = [
    ...ALL_FIXTURES.slice(0, 3),
    {
        specVersion: 10200,
        firstBlock: SPEC_BLOCKS[10200].firstBlock,
        timestamp: SPEC_BLOCKS[10200].timestamp,
        extrinsicId: squidId(520_211, 1),
    },
]

export const ExpandHistoricalChanges: StoryObj = {
    ...runtimeStory({versions: HISTORICAL_VERSIONS, searchParams: {pallet: 'Balances'}}),
    play: all(async ({canvasElement}) => {
        const edRow = within(canvasElement).getByText('ExistentialDeposit', {exact: true}).closest('tr')!
        await expect(within(edRow).getByRole('link', {name: '520211-1'})).toHaveAttribute('href', '/extrinsic/520211-1')
        await userEvent.click(within(edRow).getByRole('button', {name: 'expand'}))
        const panel = edRow.nextElementSibling as HTMLElement
        await expect(within(panel).getByText('Historical Changes')).toBeVisible()
        await expect(within(panel).getByText('Current')).toBeVisible()
        await expect(within(panel).getByText('Initial Value')).toBeVisible()
        await expect(within(panel).getByText('0 NUMN')).toBeVisible()
        await expect(within(panel).getByText('0.000001 NUMN')).toBeVisible()
        await expect(within(panel).getByRole('link', {name: '520211-1'})).toHaveAttribute('href', '/extrinsic/520211-1')
        await expect(within(panel).getByRole('link', {name: /#1\s*·\s*Runtime v10000/})).toHaveAttribute('href', '/referendum/1')
        expect(columnTexts(panel.querySelector('table')!, 'Updated by')[2]).toBe('—')
    }, cardsFit),
}

export const ExpandedComplexValues: StoryObj = {
    ...runtimeStory(),
    play: all(async ({canvasElement}) => {
        const tracksRow = within(canvasElement).getByText('Tracks', {exact: true}).closest('tr')!
        await userEvent.click(within(tracksRow).getByRole('button', {name: 'expand'}))
        const tracksPanel = tracksRow.nextElementSibling as HTMLElement
        await expect(within(tracksPanel).getByText('Parameter Value')).toBeVisible()
        await expect(within(tracksPanel).getByText('Runtime Upgrade')).toBeVisible()
        await expect(within(tracksPanel).getByRole('link', {name: 'Tracks →'})).toHaveAttribute('href', '/governance?tab=tracks')

        const spendCapsRow = within(canvasElement).getByText('SpendCaps', {exact: true}).closest('tr')!
        await expect(within(spendCapsRow).getByText('3 tracks')).toBeVisible()
        await userEvent.click(within(spendCapsRow).getByRole('button', {name: 'expand'}))
        const spendCapsPanel = spendCapsRow.nextElementSibling as HTMLElement
        const spendCapsTable = spendCapsPanel.querySelector('table')!
        await expect(within(spendCapsPanel).getByText('Parameter Value')).toBeVisible()
        expect(columnTexts(spendCapsTable, 'Track')).toEqual(['#30', '#31', '#32'])
        expect(columnTexts(spendCapsTable, 'Origin')).toEqual(['SmallSpender', 'MediumSpender', 'BigSpender'])
        expect(columnTexts(spendCapsTable, 'Max spend')).toEqual(['200,000 NUMN', '1,000,000 NUMN', '10,000,000 NUMN'])

        const lengthRow = within(canvasElement).getByText('BlockLength', {exact: true}).closest('tr')!
        await expect(within(lengthRow).getByText('Max 5 MiB')).toBeVisible()
        await userEvent.click(within(lengthRow).getByRole('button', {name: 'expand'}))
        const lengthPanel = lengthRow.nextElementSibling as HTMLElement
        await expect(within(lengthPanel).getByText('3,932,160 bytes (3.75 MiB)')).toBeVisible()
        await expect(within(lengthPanel).getAllByText('5,242,880 bytes (5 MiB)')).toHaveLength(2)
        await expect(lengthPanel.querySelector('pre')).toBeVisible()
    }, cardsFit),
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
        const options = await filterOptions(canvasElement, 'Pallet')
        expect(options).toHaveLength(26)
        expect(options![0]).toBe('[All 26]')
        expect(options).toContain('Balances 1')
        expect(options).toContain('Bounties 6')
        expect(options).toContain('Identity 4')
        expect(options).toContain('Multisig 2')
        expect(options).toContain('Origins 2')
        expect(options).toContain('Proxy 4')
        expect(options).toContain('Referenda 1')
        expect(options).toContain('Revive 5')
        expect(options).toContain('Session 1')
        expect(options).toContain('System 0')
    }),
}

export const PalletAndSearchEmpty: StoryObj = {
    ...runtimeStory({searchParams: {pallet: 'System', q: 'deposit'}}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('No matching parameters.')).toBeVisible()
        const options = await filterOptions(canvasElement, 'Pallet')
        expect(options).toContain('All 26')
        expect(options).toContain('[System 0]')
        expect(options).toContain('Balances 1')
        expect(options).toContain('Bounties 6')
        expect(options).toContain('Revive 5')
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
    play: all(cardsFit, async ({canvasElement}) => {
        expect(tileText(canvasElement, 'Spec version')).toEqual([
            'Spec version',
            '10000',
            'Pallets',
            '32',
            'Constants',
            '85',
            'numen-runtime · spec1 · impl1 · tx',
        ])
        const upgradesTile = canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')[1]
        expect(statLines(upgradesTile)).toEqual(['Upgrades', '0', 'Valid At', '#0'])
        await expect(within(upgradesTile).getByRole('link', {name: '#0'})).toHaveAttribute('href', '/block/0')
        await expect(within(upgradesTile).getByText('Genesis')).toBeVisible()
        expect(within(canvasElement).queryByText(/change/)).toBeNull()
    }),
}

export const Empty: StoryObj = {
    ...runtimeStory({versions: []}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        expect(tileText(canvasElement, 'Spec version')).toEqual(['Spec version', '—', 'Pallets', '0', 'Constants', '0'])
        expect(tileText(canvasElement, 'Upgrades')).toEqual(['Upgrades', '0', 'Valid At', '—'])
        expect(canvas.queryByRole('combobox', {name: 'Pallet'})).toBeNull()
        expect(canvas.queryByPlaceholderText('Search parameter or description')).toBeNull()
        await expect(canvas.getByText('No parameters yet.')).toBeVisible()
    }),
}

export const InvalidPalletFallback: StoryObj = {
    ...runtimeStory({searchParams: {pallet: 'Bogus'}}),
    play: all(cardsFit, async ({canvasElement}) => {
        const page = within(canvasElement)
        await expect(page.getByText('ExistentialDeposit', {exact: true})).toBeVisible()
        await expect(page.getByText('SpendPeriod', {exact: true})).toBeVisible()
        const options = await filterOptions(canvasElement, 'Pallet')
        expect(options?.[0]).toBe('[All 96]')
    }),
}

const CHAIN: ChainProps = {...chainInfo, chain: chainInfo.name, genesis: GENESIS_HASH}
const RAW_HEX = '0xdeadbeefcafebabe00112233445566778899aabbccddeeff'

export const NoneAndHexValues: StoryObj = {
    ...runtimeStory({versions: []}),
    render: () => (
        <Card size="flush">
            <ConstantsTable
                chain={CHAIN}
                filtered={false}
                groups={[
                    {
                        pallet: 'Custom',
                        items: [
                            {
                                id: 'Custom.OptionalCap',
                                pallet: 'Custom',
                                name: 'OptionalCap',
                                doc: 'Optional cap unset at genesis.',
                                value: {kind: 'none'},
                                sinceSpec: 10200,
                                sinceBlock: 0,
                                validAt: null,
                                referendum: null,
                                extrinsicId: null,
                                history: [],
                                changes: 0,
                            },
                            {
                                id: 'Custom.MagicBytes',
                                pallet: 'Custom',
                                name: 'MagicBytes',
                                doc: 'Opaque non-ASCII byte constant.',
                                value: {kind: 'hex', hex: RAW_HEX},
                                sinceSpec: 10200,
                                sinceBlock: 0,
                                validAt: null,
                                referendum: null,
                                extrinsicId: null,
                                history: [],
                                changes: 0,
                            },
                        ],
                    },
                ]}
            />
        </Card>
    ),
    play: all(cardsFit, async ({canvasElement}) => {
        await expect(rowOf(canvasElement, 'OptionalCap').getByText('None')).toBeVisible()
        await expect(rowOf(canvasElement, 'MagicBytes').getByText(shortHash(RAW_HEX))).toBeVisible()
    }),
}
