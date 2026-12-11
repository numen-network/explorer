import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect, screen} from 'storybook/test'
import {all, cardsFit, expectFits} from '../../.storybook/fit'
import Approx from './Approx'
import KpiValueView from './KpiValueView'
import StatList, {type StatItem} from './StatList'

const meta = {
    title: 'Components/StatList',
    component: StatList,
    decorators: [
        Story => (
            <div className="max-w-sm">
                <Story />
            </div>
        ),
    ],
} satisfies Meta<typeof StatList>
export default meta
type Story = StoryObj<typeof meta>

const TIP = 'UTC day 2026-12-02. Percentage change compared to the previous day.'

const ITEMS: StatItem[] = [
    {label: 'Referenda', value: '12'},
    {
        label: 'Transfers',
        value: '30,411',
        href: '/charts/transfers-total',
        chips: [
            {text: '+401', note: '24h', tone: 'pos'},
            {text: '+11.4K', note: '30d', tone: 'pos'},
        ],
    },
    {
        label: 'Yesterday',
        value: '8,740',
        tip: TIP,
        foot: <span className="text-good">+1.18%</span>,
    },
    {
        label: '30d',
        value: '258,420',
        tip: 'Sum from 2026-11-03 to 2026-12-02 (UTC). Percentage change compared to the previous 30 days.',
        foot: <span className="text-dim">—</span>,
    },
]

export const States: Story = {
    args: {items: ITEMS},
    play: all(cardsFit, async ({canvas, userEvent}) => {
        expect(canvas.getByRole('link', {name: 'Transfers'})).toHaveAttribute('href', '/charts/transfers-total')
        await userEvent.hover(canvas.getByLabelText(TIP))
        await expect(await screen.findByRole('tooltip')).toHaveTextContent(TIP)
    }),
}

const UINT256_MAX = (1n << 256n) - 1n

export const LongValues: Story = {
    args: {
        items: [
            {
                label: 'All-time high cumulative supply',
                value: <Approx planck={UINT256_MAX} decimals={18} symbol="NUMN" breakable />,
                foot: <span className="text-good">+100.00%</span>,
            },
            {
                label: 'Peak network difficulty',
                value: <KpiValueView value={{kind: 'text', text: '340,282,366,920,938,463,463'}} decimals={18} symbol="NUMN" />,
            },
            {
                label: 'Total signed extrinsics',
                value: <KpiValueView value={{kind: 'amount', planck: UINT256_MAX, move: false}} decimals={18} symbol="NUMN" />,
            },
        ],
    },
    play: all(cardsFit, async ({canvasElement}) => {
        expectFits(...canvasElement.querySelectorAll('[data-slot=stat-row]'), ...canvasElement.querySelectorAll('[data-slot=stat-value]'))
    }),
}
