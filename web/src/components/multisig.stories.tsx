import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect, screen} from 'storybook/test'
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card'
import {cardsFit} from '../../.storybook/fit'
import {ApprovalProgress, MAX_APPROVAL_SEGMENTS, MultisigStatusBadge} from './multisig'

const meta = {title: 'Components/Multisig'} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

export const StatusBadges: Story = {
    render: () => (
        <div className="flex flex-wrap items-center gap-3">
            <MultisigStatusBadge state="pending" />
            <MultisigStatusBadge state="executed" />
            <MultisigStatusBadge state="failed" errorName="ConvictionVoting.NotVoter" errorDoc="The given account did not vote on the poll." />
            <MultisigStatusBadge state="cancelled" />
        </div>
    ),
    play: async ({canvas, userEvent}) => {
        const failed = canvas.getByText('Exec failed')
        await expect(failed).toBeVisible()
        await userEvent.hover(failed)
        const tip = await screen.findByRole('tooltip')
        await expect(tip).toHaveTextContent('ConvictionVoting.NotVoter')
        await expect(tip).toHaveTextContent('The given account did not vote on the poll.')
        await userEvent.unhover(failed)
    },
}

const CASES = [
    {label: 'Pending 0/3', approved: 0, threshold: 3, state: 'pending' as const},
    {label: 'Pending 2/3', approved: 2, threshold: 3, state: 'pending' as const},
    {label: 'Threshold reached 2/2', approved: 2, threshold: 2, state: 'pending' as const},
    {label: 'Executed 3/3', approved: 3, threshold: 3, state: 'executed' as const},
    {label: 'Exec failed 3/3', approved: 3, threshold: 3, state: 'failed' as const},
    {label: 'Cancelled 1/3', approved: 1, threshold: 3, state: 'cancelled' as const},
    {label: 'Many segments 12/15', approved: 12, threshold: 15, state: 'pending' as const},
    {label: 'Continuous fallback 30/50', approved: 30, threshold: 50, state: 'pending' as const},
]

export const ApprovalProgressStates: Story = {
    render: () => (
        <div className="grid max-w-sm gap-3">
            {CASES.map(c => (
                <Card key={c.label} className="gap-2 py-3 [--card-spacing:--spacing(4)]">
                    <CardHeader>
                        <CardTitle className="text-xs font-medium text-muted-foreground">{c.label}</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <ApprovalProgress approved={c.approved} threshold={c.threshold} state={c.state} />
                    </CardContent>
                </Card>
            ))}
        </div>
    ),
    play: async ctx => {
        const cards = [...ctx.canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')]
        const pending2of3 = cards[1]
        const segs = [...pending2of3.querySelectorAll('[data-slot=approval-segment]')]
        expect(segs).toHaveLength(3)
        expect(segs.filter(s => s.getAttribute('data-filled') === 'true')).toHaveLength(2)

        const fallback = cards.at(-1)!
        expect(fallback.querySelector('[data-slot=approval-bar]')).not.toBeNull()
        expect(fallback.querySelectorAll('[data-slot=approval-segment]')).toHaveLength(0)
        expect(50).toBeGreaterThan(MAX_APPROVAL_SEGMENTS)

        await cardsFit(ctx)
    },
}
