import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect} from 'storybook/test'
import {MAX_U128} from '../../../mock/fixtures/accounts.js'
import {expectFits, progressIn} from '../../.storybook/fit'
import ShareBar from './ShareBar'

const meta = {title: 'Components/ShareBar'} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

const CASES: [label: string, part: string, whole: string | null, text: string, pct: number][] = [
    ['zero part', '0', '1000', '0.00%', 0],
    ['tiny sliver', '1', '1000000', '<0.01%', 0.0001],
    ['half', '500', '1000', '50.00%', 50],
    ['full', '1000', '1000', '100.00%', 100],
    ['clamped past 100%', '1500', '1000', '150.00%', 100],
    ['zero whole', '100', '0', '—', 0],
    ['null whole', '100', null, '—', 0],
    ['MAX_U128 full', MAX_U128, MAX_U128, '100.00%', 100],
]

export const States: Story = {
    render: () => (
        <div className="divide-y rounded-lg border bg-card px-4 py-1">
            {CASES.map(([label, part, whole]) => (
                <div key={label} data-case={label} className="grid grid-cols-1 items-center gap-x-4 gap-y-1 py-2.5 text-sm sm:grid-cols-[200px_minmax(0,1fr)]">
                    <span className="text-xs text-muted-foreground">{label}</span>
                    <div className="min-w-0">
                        <ShareBar part={part} whole={whole} />
                    </div>
                </div>
            ))}
        </div>
    ),
    play: async ({canvasElement}) => {
        const boxes = [...canvasElement.querySelectorAll<HTMLElement>('[data-case] > .min-w-0')]
        expectFits(...boxes)
        expect(boxes.map(box => box.textContent)).toEqual(CASES.map(([, , , text]) => text))
        const bars = progressIn(canvasElement)
        expect(bars).toHaveLength(CASES.length)
        CASES.forEach(([, , , , pct], i) => expect(bars[i]).toBeCloseTo(pct, 4))
    },
}
