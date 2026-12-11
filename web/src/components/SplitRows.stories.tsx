import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect} from 'storybook/test'
import {all, cardsFit, expectFits} from '../../.storybook/fit'
import {SplitRow, SplitRows} from './SplitRows'

const meta = {title: 'Components/SplitRows'} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

const row = (n: number, value = `Value ${n}`) => (
    <SplitRow
        key={n}
        lead={
            <>
                <span>Lead {n}</span>
                <span className="text-muted-foreground">detail</span>
            </>
        }
    >
        <span className="font-mono">{value}</span>
    </SplitRow>
)

export const Empty: Story = {
    render: () => (
        <div className="space-y-4">
            <div data-case="default">
                <SplitRows>{[]}</SplitRows>
            </div>
            <div data-case="custom">
                <SplitRows empty="No rows yet.">{[]}</SplitRows>
            </div>
        </div>
    ),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('None')).toBeVisible()
        await expect(canvas.getByText('No rows yet.')).toBeVisible()
        for (const card of canvasElement.querySelectorAll('[data-slot=card]')) {
            expect(card.getBoundingClientRect().height).toBeGreaterThan(0)
        }
    }),
}

export const RowCounts: Story = {
    render: () => (
        <div className="space-y-4">
            <div data-case="one">
                <SplitRows>{row(1)}</SplitRows>
            </div>
            <div data-case="many">
                <SplitRows>{Array.from({length: 8}, (_, i) => row(i + 1))}</SplitRows>
            </div>
        </div>
    ),
    play: all(cardsFit, async ({canvasElement}) => {
        const oneRows = [...canvasElement.querySelectorAll('[data-case=one] .divide-y > div')]
        const manyRows = [...canvasElement.querySelectorAll('[data-case=many] .divide-y > div')]
        expect(oneRows).toHaveLength(1)
        expect(manyRows).toHaveLength(8)
        expect(parseFloat(getComputedStyle(oneRows[0]).borderBottomWidth)).toBe(0)
        expect(parseFloat(getComputedStyle(manyRows[0]).borderBottomWidth)).toBeGreaterThan(0)
        expect(parseFloat(getComputedStyle(manyRows.at(-1)!).borderBottomWidth)).toBe(0)
        for (const strip of canvasElement.querySelectorAll<HTMLElement>('.overflow-x-auto')) {
            expect(strip.scrollWidth).toBeLessThanOrEqual(strip.clientWidth)
        }
    }),
}

// when both sides fit alone but exceed the card together, the value wraps below the lead without scrolling
export const WrapsBeforeScrolling: Story = {
    render: () => (
        <div className="max-w-xs">
            <SplitRows>
                <SplitRow
                    lead={
                        <>
                            <span>Treasury payout</span>
                            <span className="text-muted-foreground">#950,000</span>
                        </>
                    }
                >
                    <span className="font-mono">12,345.6789 NUMN</span>
                </SplitRow>
            </SplitRows>
        </div>
    ),
    play: async ({canvasElement}) => {
        const card = canvasElement.querySelector('[data-slot=card]')!
        const strip = canvasElement.querySelector<HTMLElement>('.overflow-x-auto')!
        const [lead, value] = [...canvasElement.querySelectorAll<HTMLElement>('.divide-y > div > div')]
        expect(value.getBoundingClientRect().top).toBeGreaterThan(lead.getBoundingClientRect().top)
        expect(strip.scrollWidth).toBeLessThanOrEqual(strip.clientWidth)
        expectFits(card)
    },
}

// a value longer than the card keeps its line, and the card scrolls it sideways instead of spilling over the page
export const WiderThanCard: Story = {
    render: () => (
        <div className="max-w-sm">
            <SplitRows>{[row(1, ((1n << 256n) - 1n).toString()), row(2)]}</SplitRows>
        </div>
    ),
    play: async ({canvasElement}) => {
        const strip = canvasElement.querySelector<HTMLElement>('.overflow-x-auto')!
        await expect(strip.scrollWidth).toBeGreaterThan(strip.clientWidth)
        expectFits(canvasElement.querySelector('[data-slot=card]')!)
    },
}
