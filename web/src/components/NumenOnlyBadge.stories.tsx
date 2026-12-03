import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect, screen} from 'storybook/test'
import NumenOnlyBadge, {NUMEN_ONLY_TIP} from './NumenOnlyBadge'

const meta = {title: 'Components/NumenOnlyBadge'} satisfies Meta
export default meta

export const Hovered: StoryObj = {
    render: () => (
        <div className="pt-16">
            <NumenOnlyBadge />
        </div>
    ),
    play: async ({canvas, userEvent}) => {
        const badge = canvas.getByText('Numen only')
        expect(badge.dataset.variant).toBe('neg')
        await userEvent.hover(badge)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent(NUMEN_ONLY_TIP)
        await userEvent.unhover(badge)
        await userEvent.hover(canvas.getByLabelText(NUMEN_ONLY_TIP))
        await expect(await screen.findByRole('tooltip')).toHaveTextContent(NUMEN_ONLY_TIP)
    },
}
