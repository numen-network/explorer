import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {expectFits} from '../../.storybook/fit'
import SortHead from './SortHead'

const meta = {title: 'Components/SortHead'} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

const CASES: [label: string, href: string, dir: 'asc' | 'desc' | undefined][] = [
    ['unsorted', '/accounts?sort=balance', undefined],
    ['ascending', '/accounts?sort=balance&dir=desc', 'asc'],
    ['descending', '/accounts?sort=balance&dir=asc', 'desc'],
]

export const States: Story = {
    render: () => (
        <div className="divide-y rounded-lg border bg-card px-4 py-1 text-xs font-medium text-muted-foreground">
            {CASES.map(([label, href, dir]) => (
                <div key={label} data-case={label} className="grid grid-cols-1 items-center gap-x-4 gap-y-1 py-2.5 sm:grid-cols-[160px_minmax(0,1fr)]">
                    <span>{label}</span>
                    <div className="min-w-0">
                        <SortHead label="Balance" href={href} dir={dir} />
                    </div>
                </div>
            ))}
        </div>
    ),
    play: async ({canvasElement}) => {
        const boxes = [...canvasElement.querySelectorAll<HTMLElement>('[data-case] > .min-w-0')]
        expectFits(...boxes)

        const links = boxes.map(box => within(box).getByRole('link', {name: 'Balance'}))
        expect(links.map(link => link.getAttribute('href'))).toEqual(CASES.map(([, href]) => href))
        expect(links.map(link => link.classList.contains('text-foreground'))).toEqual([false, true, true])

        const icons = links.map(link => link.querySelector('svg')!)
        for (const icon of icons) expect(icon).toHaveAttribute('aria-hidden', 'true')
        expect(icons.map(icon => icon.classList.contains('text-primary'))).toEqual([false, true, true])
        expect(icons.map(icon => icon.classList.contains('text-dim'))).toEqual([true, false, false])
        expect(new Set(icons.map(icon => icon.innerHTML)).size).toBe(3)
    },
}
