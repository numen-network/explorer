import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {ACCENT, GREEN, SUPPORT, WARN} from '@/lib/chartColors'
import {expectFits} from '../../.storybook/fit'
import DistributionCard from './DistributionCard'

const meta = {
    title: 'Components/DistributionCard',
    component: DistributionCard,
} satisfies Meta<typeof DistributionCard>

export default meta
type Story = StoryObj<typeof meta>

const ITEMS = [
    {key: 'native', label: 'NUMN Transfers', count: 119_755, share: '71.18%', color: ACCENT},
    {key: 'erc20', label: 'ERC20 Transfers', count: 48_311, share: '28.71%', color: GREEN},
    {key: 'erc721', label: 'ERC721 Transfers', count: 128, share: '0.07%', color: SUPPORT},
    {key: 'erc1155', label: 'ERC1155 Transfers', count: 42, share: '0.02%', color: WARN},
]

export const States: Story = {
    args: {
        title: 'Transfer Type Distribution',
        typeLabel: 'Transfer Type',
        countLabel: 'Transfers',
        unit: 'Transfers',
        total: 168_236,
        items: ITEMS,
    },
    render: () => (
        <div className="grid max-w-2xl gap-4">
            <DistributionCard
                title="Transfer Type Distribution"
                typeLabel="Transfer Type"
                countLabel="Transfers"
                unit="Transfers"
                total={168_236}
                items={ITEMS}
                slot="transfer-distribution"
            />
            <DistributionCard
                title="Transaction Distribution (Yesterday)"
                typeLabel="Transaction Type"
                countLabel="Txns"
                unit="Txns"
                total={38}
                items={ITEMS.slice(0, 2)}
                moreHref="/charts/evm-transactions"
                slot="tx-distribution"
            />
            <DistributionCard
                title="Empty Distribution"
                typeLabel="Transfer Type"
                countLabel="Transfers"
                unit="Transfers"
                total={0}
                items={[]}
                slot="empty-distribution"
            />
        </div>
    ),
    play: async ({canvasElement, userEvent}) => {
        const first = canvasElement.querySelector<HTMLElement>('[data-slot="transfer-distribution"]')!
        const second = canvasElement.querySelector<HTMLElement>('[data-slot="tx-distribution"]')!
        const empty = canvasElement.querySelector<HTMLElement>('[data-slot="empty-distribution"]')!
        expectFits(first, second, empty)

        const rows = within(within(first).getByRole('list', {name: 'Transfer Type Distribution'})).getAllByRole('listitem')
        expect(rows).toHaveLength(4)
        await userEvent.hover(rows[0])
        expect(rows[0].dataset.active).toBe('true')
        await userEvent.unhover(rows[0])

        expect(within(second).getByRole('link', {name: 'More'})).toHaveAttribute('href', '/charts/evm-transactions')
        expect(within(empty).getByText('No Data')).toBeVisible()
    },
}
