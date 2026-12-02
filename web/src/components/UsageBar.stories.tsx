import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect} from 'storybook/test'
import {Card} from '@/components/ui/card'
import {expectFits} from '../../.storybook/fit'
import {UsageBar} from './UsageBar'

function Bars() {
    return (
        <Card size="flush" className="w-60 space-y-3 px-4 py-3">
            <UsageBar label="Empty" used={0n} limit={1_000n} />
            <UsageBar label="Sliver" used={1n} limit={10_000_000n} />
            <UsageBar label="Quarter" used={250n} limit={1_000n} />
            <UsageBar label="Full" used={1_000n} limit={1_000n} />
            <UsageBar label="Over limit" used={1_500n} limit={1_000n} />
        </Card>
    )
}

export default {title: 'Components/UsageBar', component: Bars} satisfies Meta<typeof Bars>

export const EveryFill: StoryObj<typeof Bars> = {
    play: async ({canvas, canvasElement}) => {
        const bar = (name: string) => canvas.getByRole('progressbar', {name})
        const empty = bar('Empty')
        const sliver = bar('Sliver')
        const quarter = bar('Quarter')
        const full = bar('Full')
        const over = bar('Over limit')

        await expect(empty).toHaveAttribute('aria-valuenow', '0')
        await expect(empty.children).toHaveLength(0)

        await expect(Number(sliver.getAttribute('aria-valuenow'))).toBeGreaterThan(0)
        await expect(sliver.firstElementChild!.getBoundingClientRect().width).toBe(4)

        const trackWidth = quarter.getBoundingClientRect().width
        await expect(quarter).toHaveAttribute('aria-valuenow', '25')
        await expect(quarter.firstElementChild!.getBoundingClientRect().width).toBeCloseTo(trackWidth * 0.25, 0)

        await expect(full).toHaveAttribute('aria-valuenow', '100')
        await expect(full.firstElementChild!.getBoundingClientRect().width).toBeCloseTo(trackWidth, 0)

        await expect(over).toHaveAttribute('aria-valuenow', '100')
        await expect(over.firstElementChild!.getBoundingClientRect().width).toBeCloseTo(trackWidth, 0)

        expectFits(canvasElement.querySelector('[data-slot=card]')!, empty, sliver, quarter, full, over)
    },
}
