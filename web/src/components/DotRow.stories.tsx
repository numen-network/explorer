import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect} from 'storybook/test'
import {Badge} from '@/components/ui/badge'
import {Card} from '@/components/ui/card'
import {ss58Encode} from '@/lib/ss58'
import {chainInfo, PEOPLE} from '../../../mock/fixtures.js'
import {expectDotsBetweenFacts, expectFits, expectInContentBox, expectNoHangingDots, expectTimesFit} from '../../.storybook/fit'
import AccountLink from './AccountLink'
import DotRow from './DotRow'
import {TimeCell} from './TimeCell'

const meta = {
    title: 'Components/DotRow',
    // the card the referendum header sits on
    decorators: [
        Story => (
            <Card size="flush" className="w-fit max-w-full px-7 py-5">
                <Story />
            </Card>
        ),
    ],
} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

const [polaris] = PEOPLE
const longName = PEOPLE[7]
const ISO = '2026-09-30T12:00:00.000Z'

const who = <AccountLink addr={ss58Encode(polaris.id, chainInfo.ss58)} acc={polaris} />
const track = (
    <Badge variant="secondary" className="rounded-full px-3 py-1 text-xs text-muted-foreground">
        Medium Spender
    </Badge>
)
const when = (
    <span className="text-muted-foreground">
        <TimeCell iso={ISO} cycle />
    </span>
)

export const FactCounts: Story = {
    render: () => (
        <div className="divide-y">
            <div className="grid grid-cols-1 items-center gap-x-4 gap-y-1 py-2 sm:grid-cols-[120px_minmax(0,1fr)]" data-case="three">
                <span className="text-xs text-muted-foreground">three facts</span>
                <div className="min-w-0">
                    <DotRow className="text-xs">
                        {who}
                        {track}
                        {when}
                    </DotRow>
                </div>
            </div>
            <div className="grid grid-cols-1 items-center gap-x-4 gap-y-1 py-2 sm:grid-cols-[120px_minmax(0,1fr)]" data-case="one">
                <span className="text-xs text-muted-foreground">one fact</span>
                <div className="min-w-0">
                    <DotRow className="text-xs">{who}</DotRow>
                </div>
            </div>
            <div className="grid grid-cols-1 items-center gap-x-4 gap-y-1 py-2 sm:grid-cols-[120px_minmax(0,1fr)]" data-case="missing">
                <span className="text-xs text-muted-foreground">falsy skipped</span>
                <div className="min-w-0">
                    <DotRow className="text-xs">
                        {who}
                        {null}
                        {false}
                        {when}
                    </DotRow>
                </div>
            </div>
            <div className="grid grid-cols-1 items-center gap-x-4 gap-y-1 py-2 sm:grid-cols-[120px_minmax(0,1fr)]" data-case="zero">
                <span className="text-xs text-muted-foreground">zero facts</span>
                <div className="min-w-0">
                    <DotRow className="text-xs">
                        {null}
                        {false}
                    </DotRow>
                </div>
            </div>
        </div>
    ),
    play: async ({canvasElement}) => {
        const rows = [...canvasElement.querySelectorAll('[data-slot=dot-row]')]
        expect(rows.map(r => r.children.length)).toEqual([3, 1, 2, 0])
        expectDotsBetweenFacts(canvasElement)
        expectFits(canvasElement.querySelector('[data-slot=card]')!)
    },
}

// a dot that would end a line moves down with the fact after it and stays
// hidden at the start of the new line
export const WrapsInNarrowColumn: Story = {
    render: () => (
        <div className="max-w-64">
            <DotRow className="text-xs">
                {who}
                {track}
                {when}
            </DotRow>
        </div>
    ),
    play: async ({canvasElement}) => {
        expectNoHangingDots(canvasElement)
        expectDotsBetweenFacts(canvasElement)
        expectFits(canvasElement.querySelector('.max-w-64')!, canvasElement.querySelector('[data-slot=card]')!)
    },
}

// a fact longer than the line breaks under its own dot, which keeps to the
// fact's first line
export const LongFactWrapsUnderItsDot: Story = {
    render: () => (
        <div className="max-w-56">
            <DotRow className="text-xs">
                {who}
                {track}
                {when}
            </DotRow>
        </div>
    ),
    play: async ({canvas, canvasElement}) => {
        const age = canvas.getByText(/ ago$/)
        await expect(age.nextElementSibling!.getBoundingClientRect().top).toBeGreaterThanOrEqual(age.getBoundingClientRect().bottom)
        expectNoHangingDots(canvasElement)
        expectDotsBetweenFacts(canvasElement)
        expectTimesFit(canvasElement)
        expectFits(canvasElement.querySelector('.max-w-56')!)
    },
}

// a long account label truncates inside a narrow dot row without overflowing the card
export const LongAccountTruncates: Story = {
    render: () => (
        <div className="max-w-56">
            <DotRow className="text-xs">
                <AccountLink addr={ss58Encode(longName.id, chainInfo.ss58)} acc={longName} />
                {track}
                {when}
            </DotRow>
        </div>
    ),
    play: async ({canvas, canvasElement}) => {
        const link = canvas.getByRole('link')
        const label = link.lastElementChild!
        expect(label.scrollWidth).toBeGreaterThan(label.clientWidth)
        expectNoHangingDots(canvasElement)
        expectDotsBetweenFacts(canvasElement)
        expectFits(canvasElement.querySelector('.max-w-56')!, canvasElement.querySelector('[data-slot=card]')!)
    },
}

// end-aligned facts on one line show the separator dot between them and clip the rightmost trailing dot
export const EndAlignedSingleLine: Story = {
    render: () => (
        <div className="text-right text-xs">
            <DotRow align="end">
                <span>#12,500,000</span>
                <span>in 3y 7mo</span>
            </DotRow>
        </div>
    ),
    play: async ({canvas, canvasElement}) => {
        const row = canvasElement.querySelector('[data-slot=dot-row]')!
        const [first, second] = [...row.children]
        expect(Math.abs(second.getBoundingClientRect().top - first.getBoundingClientRect().top)).toBeLessThan(2)
        const box = row.getBoundingClientRect()
        const shown = (dot: Element) => {
            const r = dot.getBoundingClientRect()
            return r.left >= box.left && r.right <= box.right
        }
        expect(shown(first.firstElementChild!)).toBe(true)
        expect(shown(second.firstElementChild!)).toBe(false)
        expect(canvas.getByText('#12,500,000')).toBeVisible()
        expectNoHangingDots(canvasElement)
        expectFits(canvasElement.querySelector('[data-slot=card]')!)
    },
}

// end-aligned facts carry their dot after them, so a line never starts on one
export const EndAlignedWraps: Story = {
    render: () => (
        <div className="max-w-28 text-right text-xs">
            <DotRow align="end">
                <span>#12,500,000</span>
                <span>in 3y 7mo</span>
            </DotRow>
        </div>
    ),
    play: async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('in 3y 7mo').getBoundingClientRect().top).toBeGreaterThanOrEqual(canvas.getByText('#12,500,000').getBoundingClientRect().bottom)
        expectDotsBetweenFacts(canvasElement)
        expectInContentBox(canvasElement.querySelector('.max-w-28')!, canvas.getByText('#12,500,000'), canvas.getByText('in 3y 7mo'))
        expectFits(canvasElement.querySelector('[data-slot=card]')!)
    },
}

// three end-aligned facts keep two on the first line and wrap the third cleanly without hanging dots
export const EndAlignedThreeItems: Story = {
    render: () => (
        <div className="max-w-44 text-right text-xs">
            <DotRow align="end">
                <span>#12,500,000</span>
                <span>14d</span>
                <span>in 3y 7mo</span>
            </DotRow>
        </div>
    ),
    play: async ({canvas, canvasElement}) => {
        const first = canvas.getByText('#12,500,000')
        const second = canvas.getByText('14d')
        const third = canvas.getByText('in 3y 7mo')
        expect(Math.abs(second.getBoundingClientRect().top - first.getBoundingClientRect().top)).toBeLessThan(2)
        expect(third.getBoundingClientRect().top).toBeGreaterThanOrEqual(first.getBoundingClientRect().bottom)
        const row = canvasElement.querySelector('[data-slot=dot-row]')!
        const [f0, f1, f2] = [...row.children]
        const box = row.getBoundingClientRect()
        const shown = (dot: Element) => {
            const r = dot.getBoundingClientRect()
            return r.left >= box.left && r.right <= box.right
        }
        expect(shown(f0.firstElementChild!)).toBe(true)
        expect(shown(f1.firstElementChild!)).toBe(false)
        expect(shown(f2.firstElementChild!)).toBe(false)
        expectNoHangingDots(canvasElement)
        expectInContentBox(canvasElement.querySelector('.max-w-44')!, first, second, third)
        expectFits(canvasElement.querySelector('[data-slot=card]')!)
    },
}
