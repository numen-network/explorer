import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect, screen, waitFor} from 'storybook/test'
import {BlockStatus, FinalityBadge, FinalityDot, HeadsProvider} from './blockStatus'

const HEIGHT = 1_000

function Marks() {
    return (
        <HeadsProvider heads={{best: HEIGHT + 5, finalized: HEIGHT - 2, indexed: HEIGHT, indexedAt: null}}>
            <div className="space-y-2.5 text-sm">
                {[HEIGHT - 2, HEIGHT - 1, HEIGHT, HEIGHT + 1].map(height => (
                    <div key={height} data-height={height} className="flex flex-wrap items-center gap-x-4 gap-y-1">
                        <span className="w-16 font-mono text-muted-foreground">#{height}</span>
                        <span data-part="status" className="inline-flex w-5 items-center">
                            <BlockStatus height={height} />
                        </span>
                        <span data-part="dot" className="inline-flex items-center gap-1.5">
                            <FinalityDot height={height} />
                        </span>
                        <span data-part="badge">
                            <FinalityBadge height={height} />
                        </span>
                    </div>
                ))}
            </div>
        </HeadsProvider>
    )
}

export default {title: 'Components/BlockStatus', component: Marks} satisfies Meta<typeof Marks>

// finalized up to the finalized head, confirming from finalized + 1 onward, BlockStatus omitted past the indexed head
export const EveryMark: StoryObj<typeof Marks> = {
    play: async ({canvasElement, userEvent}) => {
        const row = (height: number) => canvasElement.querySelector<HTMLElement>(`[data-height="${height}"]`)!
        const expected: [height: number, status: string | undefined, label: string, tone: 'pos' | 'warn', dotClass: string][] = [
            [HEIGHT - 2, 'Finalized', 'Finalized', 'pos', 'bg-good'],
            [HEIGHT - 1, 'Confirming', 'Confirming', 'warn', 'bg-warn'],
            [HEIGHT, 'Confirming', 'Confirming', 'warn', 'bg-warn'],
            [HEIGHT + 1, undefined, 'Confirming', 'warn', 'bg-warn'],
        ]
        for (const [height, status, label, tone, dotClass] of expected) {
            const el = row(height)
            expect(el.querySelector('[data-part=status] [role=img]')?.getAttribute('aria-label')).toBe(status)
            const dot = el.querySelector('[data-part=dot]')!
            expect(dot.textContent).toBe(label)
            expect(dot.firstElementChild).toHaveClass(dotClass)
            const badge = el.querySelector<HTMLElement>('[data-part=badge] [data-slot=badge]')!
            expect([badge.textContent, badge.dataset.variant]).toEqual([label, tone])
        }

        const finalizedIcon = row(HEIGHT - 2).querySelector('[data-part=status] [role=img]')!
        await userEvent.hover(finalizedIcon)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent('Finalized')
        await userEvent.unhover(finalizedIcon)
        await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())

        const confirmingIcon = row(HEIGHT - 1).querySelector('[data-part=status] [role=img]')!
        await userEvent.hover(confirmingIcon)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent('Confirming')
        await userEvent.unhover(confirmingIcon)
        await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())
    },
}
