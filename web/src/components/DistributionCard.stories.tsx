import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import * as echarts from 'echarts'
import {expect, waitFor, within} from 'storybook/test'
import {ACCENT, GREEN, SUPPORT, WARN} from '@/lib/chartColors'
import {expectFits, expectTooltipsInView} from '../../.storybook/fit'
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

const SINGLE = [{key: 'native', label: 'NUMN Transfers', count: 1_250, share: '100.00%', color: ACCENT}]

const LONG_LABELS = [
    {key: 'long', label: 'Very Long Custom Cross-Chain Multi-Asset Transfer Category Label For Truncation Check', count: 1_234_567, share: '99.99%', color: ACCENT},
    {key: 'short', label: 'ERC20', count: 5, share: '0.01%', color: GREEN},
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
                title="Single Category"
                typeLabel="Transfer Type"
                countLabel="Transfers"
                unit="Transfers"
                total={1_250}
                items={SINGLE}
                slot="single-distribution"
            />
            <DistributionCard
                title="Long Labels"
                typeLabel="Transfer Type"
                countLabel="Transfers"
                unit="Transfers"
                total={1_234_572}
                items={LONG_LABELS}
                slot="long-label-distribution"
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
        const single = canvasElement.querySelector<HTMLElement>('[data-slot="single-distribution"]')!
        const longLabel = canvasElement.querySelector<HTMLElement>('[data-slot="long-label-distribution"]')!
        const empty = canvasElement.querySelector<HTMLElement>('[data-slot="empty-distribution"]')!
        expectFits(first, second, single, longLabel, empty)

        const expectAlignedColumns = (card: HTMLElement, listName: string) => {
            const list = within(card).getByRole('list', {name: listName})
            const header = list.previousElementSibling as HTMLElement
            const countRight = header.children[1].getBoundingClientRect().right
            const shareRight = header.children[2].getBoundingClientRect().right
            for (const row of within(list).getAllByRole('listitem')) {
                expect(Math.abs(row.children[1].getBoundingClientRect().right - countRight)).toBeLessThanOrEqual(1)
                expect(Math.abs(row.children[2].getBoundingClientRect().right - shareRight)).toBeLessThanOrEqual(1)
            }
        }
        expectAlignedColumns(first, 'Transfer Type Distribution')
        expectAlignedColumns(second, 'Transaction Distribution (Yesterday)')
        expectAlignedColumns(single, 'Single Category')
        expectAlignedColumns(longLabel, 'Long Labels')

        const truncated = within(longLabel).getByText(LONG_LABELS[0].label)
        expect(truncated.scrollWidth).toBeGreaterThan(truncated.clientWidth)

        expect(within(first).getByText('168K')).toBeVisible()
        expect(within(second).getByText('38')).toBeVisible()
        expect(within(single).getByText('1,250', {selector: 'span.font-semibold'})).toBeVisible()
        expect(within(within(single).getByRole('list', {name: 'Single Category'})).getAllByRole('listitem')).toHaveLength(1)

        const rows = within(within(first).getByRole('list', {name: 'Transfer Type Distribution'})).getAllByRole('listitem')
        expect(rows).toHaveLength(4)
        await userEvent.hover(rows[0])
        expect(rows[0].dataset.active).toBe('true')
        await userEvent.unhover(rows[0])
        expect(rows[0].dataset.active).toBeUndefined()

        const host = first.querySelector<HTMLElement>('[_echarts_instance_]')!
        const chart = await waitFor(() => {
            const instance = echarts.getInstanceByDom(host)
            expect(instance).toBeDefined()
            return instance!
        })
        const targetSector = await waitFor(() => {
            const list = chart
                .getZr()
                .storage.getDisplayList(true)
                .filter(el => el instanceof echarts.graphic.Sector)
            expect(list).toHaveLength(4)
            const green = echarts.color.toHex(ITEMS[1].color)
            const match = list.find(el => echarts.color.toHex(String(el.style?.fill ?? '')) === green)
            expect(match).toBeDefined()
            return match!
        })
        chart.getZr().trigger('mouseover', {target: targetSector})
        await waitFor(() => expect(rows[1].dataset.active).toBe('true'))
        chart.getZr().trigger('globalout', {})
        await waitFor(() => expect(rows[1].dataset.active).toBeUndefined())
        expectTooltipsInView(first)

        expect(within(second).getByRole('link', {name: 'More'})).toHaveAttribute('href', '/charts/evm-transactions')
        expect(within(empty).getByText('No Data')).toBeVisible()
        expect(empty.querySelector('[_echarts_instance_]')).toBeNull()
    },
}
