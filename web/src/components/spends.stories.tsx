import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect, screen} from 'storybook/test'
import {SPEND_STATE_TIP, SPEND_STATES} from '@/lib/spends'
import {SpendTag} from './spends'

const meta = {title: 'Components/Spends'} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

export const States: Story = {
    render: () => (
        <div className="flex flex-wrap gap-2 py-2">
            {SPEND_STATES.map(s => (
                <SpendTag key={s} state={s} />
            ))}
        </div>
    ),
    play: async ({canvas, userEvent}) => {
        for (const s of SPEND_STATES) {
            await userEvent.hover(canvas.getByText(s))
            await expect(await screen.findByRole('tooltip')).toHaveTextContent(SPEND_STATE_TIP[s])
        }
        await userEvent.unhover(canvas.getByText(SPEND_STATES[SPEND_STATES.length - 1]))
    },
}
