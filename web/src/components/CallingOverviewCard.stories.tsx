import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {ACCENT, GRAY, GREEN, SUPPORT, WARN} from '@/lib/chartColors'
import type {MethodDistribution, TopCallersResult} from '@/lib/contractAnalysis'
import {evmAddress} from '../../../mock/fixtures/evm.js'
import {expectFits} from '../../.storybook/fit'
import CallingOverviewCard from './CallingOverviewCard'

const meta = {
    title: 'Pages/EVM Address/Overview',
    component: CallingOverviewCard,
} satisfies Meta<typeof CallingOverviewCard>

export default meta
type Story = StoryObj<typeof meta>

const CONTRACT = evmAddress(30)

const METHODS: MethodDistribution = {
    totalCalls: 12_775,
    distinctCount: 5,
    items: [
        {
            key: '0x12345678',
            selector: '0x12345678',
            label: 'executeCrossChainMultiAssetBatchDistributionWithRewards',
            signature: 'executeCrossChainMultiAssetBatchDistributionWithRewards(address[],uint256[])',
            calls: 12_345,
            failedCalls: 12,
            share: '96.63%',
            color: ACCENT,
            isOthers: false,
        },
        {
            key: '0xa9059cbb',
            selector: '0xa9059cbb',
            label: 'transfer',
            signature: 'transfer(address,uint256)',
            calls: 420,
            failedCalls: 0,
            share: '3.29%',
            color: GREEN,
            isOthers: false,
        },
        {
            key: 'fallback',
            selector: null,
            label: 'Fallback',
            signature: null,
            calls: 7,
            failedCalls: 1,
            share: '0.05%',
            color: SUPPORT,
            isOthers: false,
        },
        {
            key: 'others',
            selector: null,
            label: 'Others',
            signature: '2 other methods',
            calls: 3,
            failedCalls: 0,
            share: '0.02%',
            color: GRAY,
            isOthers: true,
        },
    ],
}

const TOP_CALLERS: TopCallersResult = {
    totalCalls: 12_775,
    callerCount: 18,
    items: [
        {caller: CONTRACT, calls: 12_345, share: '96.63%', barPct: 100, color: ACCENT},
        {caller: evmAddress(31), calls: 420, share: '3.29%', barPct: 3.4, color: GREEN},
        {caller: evmAddress(32), calls: 7, share: '0.05%', barPct: 0.1, color: SUPPORT},
        {caller: evmAddress(33), calls: 3, share: '0.02%', barPct: 0.02, color: WARN},
    ],
}

// subgrid columns keep headers, varying-digit call counts, percentages, and sm+ bar tracks aligned
export const CallingOverviewAlignedColumns: Story = {
    args: {
        address: CONTRACT,
        methods: METHODS,
        topCallers: TOP_CALLERS,
    },
    render: args => (
        <div className="max-w-2xl">
            <CallingOverviewCard {...args} />
        </div>
    ),
    play: async ({canvasElement}) => {
        const card = canvasElement.querySelector<HTMLElement>('[data-slot="calling-overview"]')!
        expectFits(card)

        const methodList = within(card).getByRole('list', {name: 'Methods Distribution'})
        const methodHeader = methodList.previousElementSibling as HTMLElement
        const methodRows = within(methodList).getAllByRole('listitem')
        expect(methodRows).toHaveLength(4)
        const methodCountRight = methodHeader.children[1].getBoundingClientRect().right
        const methodShareRight = methodHeader.children[2].getBoundingClientRect().right
        for (const row of methodRows) {
            expect(Math.abs(row.children[1].getBoundingClientRect().right - methodCountRight)).toBeLessThanOrEqual(1)
            expect(Math.abs(row.children[2].getBoundingClientRect().right - methodShareRight)).toBeLessThanOrEqual(1)
        }
        const longMethod = within(methodRows[0]).getByText(METHODS.items[0].label)
        expect(longMethod.scrollWidth).toBeGreaterThan(longMethod.clientWidth)

        const callerList = within(card).getByRole('list', {name: 'TOP 5 Accounts'})
        const callerHeader = callerList.previousElementSibling as HTMLElement
        const callerRows = within(callerList).getAllByRole('listitem')
        expect(callerRows).toHaveLength(4)
        expect(within(callerRows[0]).getByText('self')).toBeVisible()
        const callerCountRight = callerHeader.children[1].getBoundingClientRect().right
        const callerShareRight = callerHeader.children[2].getBoundingClientRect().right
        for (const row of callerRows) {
            expect(Math.abs(row.children[2].getBoundingClientRect().right - callerCountRight)).toBeLessThanOrEqual(1)
            expect(Math.abs(row.children[3].getBoundingClientRect().right - callerShareRight)).toBeLessThanOrEqual(1)
        }

        if (matchMedia('(min-width: 40rem)').matches) {
            const bars = callerRows.map(row => row.children[1].getBoundingClientRect())
            for (const bar of bars) {
                expect(bar.width).toBeGreaterThanOrEqual(56)
                expect(Math.abs(bar.left - bars[0].left)).toBeLessThanOrEqual(1)
                expect(Math.abs(bar.right - bars[0].right)).toBeLessThanOrEqual(1)
            }
        }
    },
}
