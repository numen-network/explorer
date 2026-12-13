import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {useState} from 'react'
import {expect, waitFor, within} from 'storybook/test'
import {expectArrowsWalkToEnd, expectFits} from '../../.storybook/fit'
import ScrollStrip from './ScrollStrip'

const meta = {title: 'Components/ScrollStrip'} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

function Strip({count, look = 'disc', compact = false}: {count: number; look?: 'line' | 'bar' | 'disc'; compact?: boolean}) {
    return (
        <div className="max-w-80">
            <ScrollStrip look={look} stripClassName={compact ? 'gap-2' : 'gap-4'}>
                {Array.from({length: count}, (_, i) => (
                    <div
                        key={i}
                        className={
                            compact
                                ? 'grid h-10 w-24 shrink-0 place-items-center rounded-md border bg-card text-sm'
                                : 'grid h-40 w-24 shrink-0 place-items-center rounded-lg border bg-card'
                        }
                    >
                        Item {i + 1}
                    </div>
                ))}
            </ScrollStrip>
        </div>
    )
}

const scroller = (root: HTMLElement) => root.querySelector<HTMLElement>('.overflow-x-auto')!

export const Fits: Story = {
    render: () => <Strip count={2} />,
    play: async ({canvas}) => expect(canvas.queryAllByRole('button')).toHaveLength(0),
}

export const Looks: Story = {
    render: () => (
        <div className="space-y-4">
            {(['line', 'bar', 'disc'] as const).map(look => (
                <div key={look} data-look={look} className="space-y-1">
                    <div className="text-xs text-muted-foreground">{look}</div>
                    <Strip count={6} look={look} compact={look !== 'disc'} />
                </div>
            ))}
        </div>
    ),
    play: async ({canvasElement}) => {
        const boxes = (['line', 'bar', 'disc'] as const).map(look => ({
            look,
            box: canvasElement.querySelector<HTMLElement>(`[data-look=${look}]`)!,
        }))
        expectFits(...boxes.map(({box}) => box))
        for (const {look, box} of boxes) {
            const right = await within(box).findByRole('button', {name: 'Scroll right'})
            const face = right.firstElementChild!
            const icon = right.querySelector('svg')!
            if (look === 'line') {
                expect(right).toHaveClass('pb-3', 'pl-6')
                expect(face).not.toHaveClass('rounded-full')
                expect(icon).toHaveClass('size-4')
            } else if (look === 'bar') {
                expect(right).not.toHaveClass('pb-3')
                expect(right).toHaveClass('pl-6')
                expect(face).not.toHaveClass('rounded-full')
                expect(icon).toHaveClass('size-4')
            } else {
                expect(right).toHaveClass('w-10.5', 'justify-end')
                expect(face).toHaveClass('rounded-full')
                expect(icon).toHaveClass('size-5')
            }
        }
    },
}

export const WalksBothWays: Story = {
    render: () => <Strip count={6} />,
    play: async ({canvasElement, userEvent}) => {
        const strip = scroller(canvasElement)
        await expectArrowsWalkToEnd(canvasElement, strip, 3)
        const arrows = within(canvasElement)
        for (let n = 0; arrows.queryByRole('button', {name: 'Scroll left'}); n++) {
            await expect(n).toBeLessThan(4)
            const settled = new Promise(resolve => strip.addEventListener('scrollend', resolve, {once: true}))
            await userEvent.click(arrows.getByRole('button', {name: 'Scroll left'}))
            await settled
            await arrows.findByRole('button', {name: 'Scroll right'})
            if (strip.scrollLeft <= 1) await waitFor(() => expect(arrows.queryByRole('button', {name: 'Scroll left'})).toBeNull())
        }
        await expect(strip.scrollLeft).toBeCloseTo(0, 0)
        await expect(arrows.queryByRole('button', {name: 'Scroll left'})).toBeNull()
        await expect(arrows.getByRole('button', {name: 'Scroll right'})).toBeVisible()
    },
}

function DynamicFixture() {
    const [count, setCount] = useState(2)
    return (
        <div className="space-y-3">
            <button type="button" onClick={() => setCount(n => (n === 2 ? 6 : 2))} className="rounded-md border px-3 py-1 text-xs">
                Toggle items ({count})
            </button>
            <Strip count={count} look="bar" compact />
        </div>
    )
}

export const DynamicItems: Story = {
    render: () => <DynamicFixture />,
    play: async ({canvas, canvasElement, userEvent}) => {
        const strip = scroller(canvasElement)
        await expect(canvas.queryByRole('button', {name: 'Scroll left'})).toBeNull()
        await expect(canvas.queryByRole('button', {name: 'Scroll right'})).toBeNull()

        await userEvent.click(canvas.getByRole('button', {name: /Toggle items/}))
        const right = await canvas.findByRole('button', {name: 'Scroll right'})
        const settled = new Promise(resolve => strip.addEventListener('scrollend', resolve, {once: true}))
        await userEvent.click(right)
        await settled
        await canvas.findByRole('button', {name: 'Scroll left'})

        await userEvent.click(canvas.getByRole('button', {name: /Toggle items/}))
        await waitFor(() => {
            expect(canvas.queryByRole('button', {name: 'Scroll left'})).toBeNull()
            expect(canvas.queryByRole('button', {name: 'Scroll right'})).toBeNull()
        })
    },
}

export const VerticalWalksBothWays: Story = {
    render: () => (
        <div className="max-w-56 rounded-xl border bg-card p-3">
            <ScrollStrip look="bar" axis="y" className="[--background:var(--card)]" stripClassName="max-h-36 gap-1.5">
                {Array.from({length: 6}, (_, i) => (
                    <div key={i} className="shrink-0 rounded-lg border bg-muted px-3 py-2 text-xs">
                        Pool {i + 1}
                    </div>
                ))}
            </ScrollStrip>
        </div>
    ),
    play: async ({canvas, canvasElement, userEvent}) => {
        const strip = canvasElement.querySelector<HTMLElement>('.overflow-y-auto')!
        await canvas.findByRole('button', {name: 'Scroll down'})
        await expect(canvas.queryByRole('button', {name: 'Scroll up'})).toBeNull()
        for (let n = 0; canvas.queryByRole('button', {name: 'Scroll down'}); n++) {
            await expect(n).toBeLessThan(5)
            const settled = new Promise(resolve => strip.addEventListener('scrollend', resolve, {once: true}))
            await userEvent.click(canvas.getByRole('button', {name: 'Scroll down'}))
            await settled
            await canvas.findByRole('button', {name: 'Scroll up'})
        }
        await expect(strip.scrollTop).toBeCloseTo(strip.scrollHeight - strip.clientHeight, 0)
        for (let n = 0; canvas.queryByRole('button', {name: 'Scroll up'}); n++) {
            await expect(n).toBeLessThan(5)
            const settled = new Promise(resolve => strip.addEventListener('scrollend', resolve, {once: true}))
            await userEvent.click(canvas.getByRole('button', {name: 'Scroll up'}))
            await settled
            await canvas.findByRole('button', {name: 'Scroll down'})
        }
        await expect(strip.scrollTop).toBeCloseTo(0, 0)
        await expect(canvas.queryByRole('button', {name: 'Scroll up'})).toBeNull()
    },
}
