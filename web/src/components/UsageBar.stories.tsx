import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect} from 'storybook/test'
import {Card} from '@/components/ui/card'
import {expectFits} from '../../.storybook/fit'
import {UsageBar} from './UsageBar'

const CASES: [label: string, used: bigint, limit: bigint][] = [
    ['Empty', 0n, 1_000n],
    ['Zero limit', 500n, 0n],
    ['Zero limit empty', 0n, 0n],
    ['Negative used', -10n, 1_000n],
    ['Tiny planck sliver', 1n, 10n ** 13n],
    ['Sliver', 1n, 10_000_000n],
    ['Quarter', 250n, 1_000n],
    ['Full', 1_000n, 1_000n],
    ['Over limit', 1_500n, 1_000n],
]

function Bars() {
    return (
        <Card size="flush" className="max-w-60 space-y-3 px-4 py-3">
            {CASES.map(([label, used, limit]) => (
                <div key={label}>
                    <div className="text-xs text-muted-foreground">{label}</div>
                    <UsageBar label={label} used={used} limit={limit} />
                </div>
            ))}
        </Card>
    )
}

export default {title: 'Components/UsageBar', component: Bars} satisfies Meta<typeof Bars>

export const EveryFill: StoryObj<typeof Bars> = {
    play: async ({canvas, canvasElement}) => {
        const bar = (name: string) => canvas.getByRole('progressbar', {name})
        const empty = bar('Empty')
        const zeroLimit = bar('Zero limit')
        const zeroLimitEmpty = bar('Zero limit empty')
        const negative = bar('Negative used')
        const tinySliver = bar('Tiny planck sliver')
        const sliver = bar('Sliver')
        const quarter = bar('Quarter')
        const full = bar('Full')
        const over = bar('Over limit')

        for (const none of [empty, zeroLimit, zeroLimitEmpty, negative]) {
            await expect(none).toHaveAttribute('aria-valuenow', '0')
            await expect(none.children).toHaveLength(0)
        }

        // a sub-1e-12 ratio rounds pct to 0 yet still renders the 4px minimum sliver
        await expect(tinySliver).toHaveAttribute('aria-valuenow', '0')
        await expect(tinySliver.firstElementChild!.getBoundingClientRect().width).toBe(4)

        await expect(Number(sliver.getAttribute('aria-valuenow'))).toBeGreaterThan(0)
        await expect(sliver.firstElementChild!.getBoundingClientRect().width).toBe(4)

        const trackWidth = quarter.getBoundingClientRect().width
        await expect(quarter).toHaveAttribute('aria-valuenow', '25')
        await expect(quarter.firstElementChild!.getBoundingClientRect().width).toBeCloseTo(trackWidth * 0.25, 0)

        await expect(full).toHaveAttribute('aria-valuenow', '100')
        await expect(full.firstElementChild!.getBoundingClientRect().width).toBeCloseTo(trackWidth, 0)

        await expect(over).toHaveAttribute('aria-valuenow', '100')
        await expect(over.firstElementChild!.getBoundingClientRect().width).toBeCloseTo(trackWidth, 0)

        expectFits(canvasElement.querySelector('[data-slot=card]')!, empty, zeroLimit, zeroLimitEmpty, negative, tinySliver, sliver, quarter, full, over)
    },
}
