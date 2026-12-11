import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {useState} from 'react'
import {expect, waitFor, within} from 'storybook/test'
import {Button} from '@/components/ui/button'
import {expectArrowsOnLabelLine} from '../../.storybook/fit'
import TabScroller from './TabScroller'

const meta = {title: 'Components/TabScroller'} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

const LABELS = ['Extrinsics', 'Transfers', 'Tokens', 'Identity', 'Judgements', 'Subs', 'Votes', 'Delegations', 'Proxies', 'Multisig', 'Locks', 'Vesting', 'Mining', 'Validator', 'Bounties', 'Treasury spends']
const TRANSFERS = LABELS.indexOf('Transfers')
const TOKENS = LABELS.indexOf('Tokens')
const MINING = LABELS.indexOf('Mining')
const BOUNTIES = LABELS.indexOf('Bounties')

function Strip({count, selected, label = 'Tabs'}: {count: number; selected?: number; label?: string}) {
    return (
        <nav aria-label={label} className="border-b">
            <TabScroller>
                {LABELS.slice(0, count).map((name, i) => (
                    <a key={name} href={`#${name}`} aria-current={i === selected ? 'page' : undefined} className="shrink-0 pb-3 text-sm whitespace-nowrap text-muted-foreground hover:text-foreground aria-[current=page]:font-semibold aria-[current=page]:text-foreground">
                        {name}
                    </a>
                ))}
            </TabScroller>
        </nav>
    )
}

function Section({title, children}: {title: string; children: React.ReactNode}) {
    return (
        <div className="space-y-1.5">
            <div className="text-xs text-muted-foreground">{title}</div>
            {children}
        </div>
    )
}

const scroller = (root: HTMLElement) => root.querySelector<HTMLElement>('.overflow-x-auto')!

// the selected item lies inside the strip and clear of whichever arrows are up
function activeInView(list: HTMLElement, active: HTMLElement) {
    const tab = active.getBoundingClientRect()
    const strip = scroller(list).getBoundingClientRect()
    const arrows = within(list).queryAllByRole('button', {name: /^Scroll /}).map(b => b.getBoundingClientRect())
    return tab.left >= strip.left && tab.right <= strip.right && arrows.every(a => tab.right <= a.left || tab.left >= a.right)
}

const selectedInView = (list: HTMLElement) => activeInView(list, within(list).getByRole('link', {current: 'page'}))

export const ArrowStates: Story = {
    render: () => (
        <div className="space-y-6">
            <Section title="Fits">
                <Strip label="Fits" count={3} />
            </Section>
            <Section title="Overflow at start">
                <Strip label="Start" count={LABELS.length} />
            </Section>
            <Section title="Overflow scrolled right">
                <Strip label="Middle" count={LABELS.length} />
            </Section>
            <Section title="Overflow at end">
                <Strip label="End" count={LABELS.length} />
            </Section>
        </div>
    ),
    play: async ({canvas, userEvent}) => {
        const fits = canvas.getByRole('navigation', {name: 'Fits'})
        const start = canvas.getByRole('navigation', {name: 'Start'})
        const middle = canvas.getByRole('navigation', {name: 'Middle'})
        const end = canvas.getByRole('navigation', {name: 'End'})

        await within(start).findByRole('button', {name: 'Scroll right'})
        await expect(within(start).queryByRole('button', {name: 'Scroll left'})).toBeNull()
        expectArrowsOnLabelLine(start)

        await expect(within(fits).queryAllByRole('button')).toHaveLength(0)

        await userEvent.click(await within(middle).findByRole('button', {name: 'Scroll right'}))
        await waitFor(() => expect(scroller(middle).scrollLeft).toBeGreaterThan(0))
        await within(middle).findByRole('button', {name: 'Scroll left'})
        expectArrowsOnLabelLine(middle)

        const endEl = scroller(end)
        endEl.scrollLeft = endEl.scrollWidth
        await within(end).findByRole('button', {name: 'Scroll left'})
        await waitFor(() => expect(within(end).queryByRole('button', {name: 'Scroll right'})).toBeNull())
        expectArrowsOnLabelLine(end)
    },
}

// whether the strip took a wheel turn, rather than leaving it to the page
function wheel(strip: HTMLElement, deltaX: number, deltaY: number, deltaMode: number = WheelEvent.DOM_DELTA_PIXEL) {
    const event = new WheelEvent('wheel', {deltaX, deltaY, deltaMode, bubbles: true, cancelable: true})
    strip.dispatchEvent(event)
    return event.defaultPrevented
}

// a mouse wheel scrolls a strip as narrow as a phone's sideways in pixel, line
// and page modes until the strip runs out of room, while sideways or diagonal
// tie gestures stay the browser's
export const WheelScrollsSideways: Story = {
    render: () => (
        <div className="max-w-80">
            <Strip count={LABELS.length} />
        </div>
    ),
    play: async ({canvasElement}) => {
        const strip = scroller(canvasElement)
        await expect(wheel(strip, 0, 120)).toBe(true)
        await expect(strip.scrollLeft).toBe(120)
        await expect(wheel(strip, 0, -120)).toBe(true)
        await expect(strip.scrollLeft).toBe(0)
        await expect(wheel(strip, 0, -120)).toBe(false)

        await expect(wheel(strip, 0, 3, WheelEvent.DOM_DELTA_LINE)).toBe(true)
        await expect(strip.scrollLeft).toBe(120)
        await expect(wheel(strip, 0, -3, WheelEvent.DOM_DELTA_LINE)).toBe(true)
        await expect(strip.scrollLeft).toBe(0)

        await expect(wheel(strip, 0, 1, WheelEvent.DOM_DELTA_PAGE)).toBe(true)
        await expect(strip.scrollLeft).toBeCloseTo(strip.clientWidth, 0)
        await expect(wheel(strip, 0, -1, WheelEvent.DOM_DELTA_PAGE)).toBe(true)
        await expect(strip.scrollLeft).toBeCloseTo(0, 0)

        strip.scrollLeft = strip.scrollWidth
        await expect(wheel(strip, 0, 120)).toBe(false)
        strip.scrollLeft = 0
        await expect(wheel(strip, 120, 10)).toBe(false)
        await expect(wheel(strip, 100, 100)).toBe(false)
        await expect(wheel(strip, -100, 100)).toBe(false)
        await expect(strip.scrollLeft).toBe(0)
    },
}

// mount-time reveal keeps an active tab inside the strip and clear of the
// scroll arrows whether marked by aria-current or data-active
export const RevealActiveTab: Story = {
    render: () => (
        <div className="space-y-6">
            <Section title="Selected in view">
                <div className="max-w-80">
                    <Strip label="Selected in view" count={LABELS.length} selected={TRANSFERS} />
                </div>
            </Section>
            <Section title="Selected under right arrow">
                <div className="max-w-63">
                    <Strip label="Selected under arrow" count={6} selected={TOKENS} />
                </div>
            </Section>
            <Section title="Selected offscreen">
                <div className="flex max-w-80 flex-col gap-4">
                    <Strip label="Offscreen mining" count={LABELS.length} selected={MINING} />
                    <Strip label="Offscreen bounties" count={LABELS.length} selected={BOUNTIES} />
                </div>
            </Section>
            <Section title="Button active via data-active">
                <div className="max-w-80">
                    <nav aria-label="Groups" className="border-b">
                        <TabScroller>
                            {LABELS.map((label, i) => (
                                <button key={label} type="button" data-active={i === BOUNTIES} className="shrink-0 pb-3 text-sm whitespace-nowrap text-muted-foreground data-active:font-semibold data-active:text-foreground">
                                    {label}
                                </button>
                            ))}
                        </TabScroller>
                    </nav>
                </div>
            </Section>
        </div>
    ),
    play: async ({canvas}) => {
        const inView = canvas.getByRole('navigation', {name: 'Selected in view'})
        await within(inView).findByRole('button', {name: 'Scroll right'})
        expect(selectedInView(inView)).toBe(true)
        expect(scroller(inView).scrollLeft).toBe(0)
        expectArrowsOnLabelLine(inView)

        const underArrow = canvas.getByRole('navigation', {name: 'Selected under arrow'})
        await within(underArrow).findByRole('button', {name: 'Scroll left'})
        expect(selectedInView(underArrow)).toBe(true)
        expectArrowsOnLabelLine(underArrow)

        for (const name of ['Offscreen mining', 'Offscreen bounties']) {
            const list = canvas.getByRole('navigation', {name})
            await within(list).findByRole('button', {name: 'Scroll left'})
            expect(selectedInView(list)).toBe(true)
            expectArrowsOnLabelLine(list)
        }

        const groups = canvas.getByRole('navigation', {name: 'Groups'})
        await within(groups).findByRole('button', {name: 'Scroll left'})
        expect(activeInView(groups, groups.querySelector<HTMLElement>('[data-active="true"]')!)).toBe(true)
    },
}

// the strip stays mounted while the selection moves, as it does on back and forward
function Moving() {
    const [selected, setSelected] = useState(0)
    return (
        <div className="flex max-w-80 flex-col gap-4">
            <Strip count={LABELS.length} selected={selected} />
            <div className="flex gap-2">
                {[0, MINING].map(i => (
                    <Button key={i} variant="outline" size="sm" onClick={() => setSelected(i)}>
                        Select {LABELS[i]}
                    </Button>
                ))}
            </div>
        </div>
    )
}

export const SelectionMoves: Story = {
    render: () => <Moving />,
    play: async ({canvas, canvasElement, userEvent}) => {
        const list = canvas.getByRole('navigation')
        await userEvent.click(canvas.getByRole('button', {name: 'Select Mining'}))
        await within(list).findByRole('button', {name: 'Scroll left'})
        expect(selectedInView(list)).toBe(true)
        expectArrowsOnLabelLine(canvasElement)
        await userEvent.click(canvas.getByRole('button', {name: 'Select Extrinsics'}))
        await waitFor(() => expect(scroller(canvasElement).scrollLeft).toBe(0))
    },
}
