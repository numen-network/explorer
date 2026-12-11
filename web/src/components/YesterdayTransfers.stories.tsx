import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect} from 'storybook/test'
import {expectFits} from '../../.storybook/fit'
import YesterdayTransfers from './YesterdayTransfers'

const meta = {title: 'Components/YesterdayTransfers'} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

type Tone = 'text-dim' | 'text-good' | 'text-destructive' | 'text-muted-foreground' | null
type Case = [label: string, count: number | null, prev: number | null, expected: string, tone: Tone]

const CASES: Case[] = [
    ['missing count', null, null, '—', 'text-dim'],
    ['missing count with prev', null, 10, '—', 'text-dim'],
    ['zero count, no prev', 0, null, '0', null],
    ['positive count, prev zero', 5, 0, '5', null],
    ['positive count, negative prev', 5, -2, '5', null],
    ['rise', 12, 10, '12 (+20.00%)', 'text-good'],
    ['fall', 8, 10, '8 (−20.00%)', 'text-destructive'],
    ['drop to zero', 0, 10, '0 (−100.00%)', 'text-destructive'],
    ['flat', 10, 10, '10 (0.00%)', 'text-muted-foreground'],
    ['tiny positive sliver', 100_001, 100_000, '100,001 (<+0.01%)', 'text-good'],
    ['tiny negative sliver', 99_999, 100_000, '99,999 (<−0.01%)', 'text-destructive'],
    ['exact 0.01% step', 10_001, 10_000, '10,001 (+0.01%)', 'text-good'],
    ['large count grouping', 1_234_567, 1_000_000, '1,234,567 (+23.45%)', 'text-good'],
]

export const States: Story = {
    render: () => (
        <div className="divide-y rounded-lg border bg-card px-4 py-1 text-sm">
            {CASES.map(([label, count, prev]) => (
                <div key={label} className="grid grid-cols-1 items-center gap-x-6 gap-y-1 py-2 sm:grid-cols-[200px_minmax(0,1fr)]">
                    <span className="text-xs text-muted-foreground">{label}</span>
                    <div data-case={label} className="min-w-0 font-mono">
                        <YesterdayTransfers count={count} prev={prev} />
                    </div>
                </div>
            ))}
        </div>
    ),
    play: async ({canvasElement}) => {
        for (const [label, , , expected, tone] of CASES) {
            const cell = canvasElement.querySelector(`[data-case="${label}"]`)!
            await expect({label, text: cell.textContent}).toEqual({label, text: expected})
            if (tone === null) {
                expect(cell.querySelector('span')).toBeNull()
            } else if (tone === 'text-dim') {
                await expect(cell.querySelector('span')).toHaveClass('text-dim')
            } else {
                await expect(cell.querySelector('span > span')).toHaveClass(tone)
            }
        }
        expectFits(canvasElement.firstElementChild!)
    },
}
