import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect} from 'storybook/test'
import {cardsFit} from '../../.storybook/fit'
import EmptyList from './EmptyList'
import {Card} from './ui/card'

const meta = {
    title: 'Components/EmptyList',
    component: EmptyList,
    args: {what: 'transfers'},
} satisfies Meta<typeof EmptyList>
export default meta
type Story = StoryObj<typeof meta>

export const States: Story = {
    render: args => (
        <div className="space-y-4">
            <div className="space-y-1.5">
                <div className="text-xs text-muted-foreground">Unfiltered</div>
                <Card size="flush">
                    <EmptyList {...args} />
                </Card>
            </div>
            <div className="space-y-1.5">
                <div className="text-xs text-muted-foreground">Filtered</div>
                <Card size="flush">
                    <EmptyList {...args} filtered />
                </Card>
            </div>
        </div>
    ),
    play: async ctx => {
        await cardsFit(ctx)
        await expect(ctx.canvas.getByText('No transfers yet.')).toBeVisible()
        await expect(ctx.canvas.getByText('No matching transfers.')).toBeVisible()
    },
}
