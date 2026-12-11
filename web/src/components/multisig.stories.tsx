import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect, screen, waitFor, within} from 'storybook/test'
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card'
import {cardsFit, expectFits} from '../../.storybook/fit'
import {ApprovalProgress, MAX_APPROVAL_SEGMENTS, MultisigStatusBadge} from './multisig'

const meta = {title: 'Components/Multisig'} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

export const StatusBadges: Story = {
    render: () => (
        <div className="divide-y text-sm">
            <div data-testid="pending" className="grid grid-cols-1 items-center gap-x-4 gap-y-1 py-2 sm:grid-cols-[180px_minmax(0,1fr)]">
                <span className="text-xs text-muted-foreground">Pending</span>
                <div>
                    <MultisigStatusBadge state="pending" />
                </div>
            </div>
            <div data-testid="executed" className="grid grid-cols-1 items-center gap-x-4 gap-y-1 py-2 sm:grid-cols-[180px_minmax(0,1fr)]">
                <span className="text-xs text-muted-foreground">Executed</span>
                <div>
                    <MultisigStatusBadge state="executed" />
                </div>
            </div>
            <div data-testid="failed-full" className="grid grid-cols-1 items-center gap-x-4 gap-y-1 py-2 sm:grid-cols-[180px_minmax(0,1fr)]">
                <span className="text-xs text-muted-foreground">Failed (name and doc)</span>
                <div>
                    <MultisigStatusBadge state="failed" errorName="ConvictionVoting.NotVoter" errorDoc="The given account did not vote on the poll." />
                </div>
            </div>
            <div data-testid="failed-name-only" className="grid grid-cols-1 items-center gap-x-4 gap-y-1 py-2 sm:grid-cols-[180px_minmax(0,1fr)]">
                <span className="text-xs text-muted-foreground">Failed (name only)</span>
                <div>
                    <MultisigStatusBadge state="failed" errorName="System.CallFiltered" errorDoc={null} />
                </div>
            </div>
            <div data-testid="failed-bare" className="grid grid-cols-1 items-center gap-x-4 gap-y-1 py-2 sm:grid-cols-[180px_minmax(0,1fr)]">
                <span className="text-xs text-muted-foreground">Failed (no details)</span>
                <div>
                    <MultisigStatusBadge state="failed" errorName={null} errorDoc={null} />
                </div>
            </div>
            <div data-testid="cancelled" className="grid grid-cols-1 items-center gap-x-4 gap-y-1 py-2 sm:grid-cols-[180px_minmax(0,1fr)]">
                <span className="text-xs text-muted-foreground">Cancelled</span>
                <div>
                    <MultisigStatusBadge state="cancelled" />
                </div>
            </div>
        </div>
    ),
    play: async ({canvas, canvasElement, userEvent}) => {
        await expect(canvas.getByTestId('pending').querySelector('[data-slot=badge]')).toHaveTextContent('Pending')
        await expect(canvas.getByTestId('executed').querySelector('[data-slot=badge]')).toHaveTextContent('Executed')
        await expect(canvas.getByTestId('cancelled').querySelector('[data-slot=badge]')).toHaveTextContent('Cancelled')

        const failedFull = within(canvas.getByTestId('failed-full')).getByText('Exec failed')
        await expect(failedFull).toBeVisible()
        await userEvent.hover(failedFull)
        const fullTip = await screen.findByRole('tooltip')
        await expect(fullTip).toHaveTextContent('ConvictionVoting.NotVoter')
        await expect(fullTip).toHaveTextContent('The given account did not vote on the poll.')
        await userEvent.unhover(failedFull)
        await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())

        const failedName = within(canvas.getByTestId('failed-name-only')).getByText('Exec failed')
        await userEvent.hover(failedName)
        expect((await screen.findByRole('tooltip')).textContent).toBe('System.CallFiltered')
        await userEvent.unhover(failedName)
        await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())

        const failedBare = within(canvas.getByTestId('failed-bare')).getByText('Exec failed')
        await userEvent.hover(failedBare)
        expect(screen.queryByRole('tooltip')).toBeNull()
        await userEvent.unhover(failedBare)

        expectFits(canvasElement.firstElementChild!, canvasElement.firstElementChild!.firstElementChild!)
    },
}

const CASES = [
    {label: 'Pending 0/3', approved: 0, threshold: 3, state: 'pending' as const},
    {label: 'Pending 2/3', approved: 2, threshold: 3, state: 'pending' as const},
    {label: 'Threshold reached 2/2', approved: 2, threshold: 2, state: 'pending' as const},
    {label: 'Executed 3/3', approved: 3, threshold: 3, state: 'executed' as const},
    {label: 'Exec failed 3/3', approved: 3, threshold: 3, state: 'failed' as const},
    {label: 'Cancelled 1/3', approved: 1, threshold: 3, state: 'cancelled' as const},
    {label: 'Wide gap 12/12', approved: 12, threshold: 12, state: 'pending' as const},
    {label: 'Tight gap 12/13', approved: 12, threshold: 13, state: 'pending' as const},
    {label: 'Max segments 24/24', approved: 24, threshold: 24, state: 'executed' as const},
    {label: 'Empty continuous bar 0/25', approved: 0, threshold: 25, state: 'pending' as const},
    {label: 'Continuous bar 12/25', approved: 12, threshold: 25, state: 'pending' as const},
]

export const ApprovalProgressStates: Story = {
    render: () => (
        <div className="grid max-w-sm gap-3">
            {CASES.map(c => (
                <Card key={c.label} data-case={c.label} className="gap-2 py-3 [--card-spacing:--spacing(4)]">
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
        const card = (label: string) => ctx.canvasElement.querySelector<HTMLElement>(`[data-case="${label}"]`)!

        const pending2of3 = card('Pending 2/3')
        const segs2of3 = [...pending2of3.querySelectorAll('[data-slot=approval-segment]')]
        expect(segs2of3).toHaveLength(3)
        expect(segs2of3.filter(s => s.getAttribute('data-filled') === 'true')).toHaveLength(2)

        const wideGap = card('Wide gap 12/12')
        expect(wideGap.querySelector('[data-slot=approval-segments]')).toHaveClass('gap-1')
        expect(wideGap.querySelector('[data-slot=approval-segments]')).not.toHaveClass('gap-0.5')
        expect(wideGap.querySelectorAll('[data-slot=approval-segment]')).toHaveLength(12)

        const tightGap = card('Tight gap 12/13')
        expect(tightGap.querySelector('[data-slot=approval-segments]')).toHaveClass('gap-0.5')
        expect(tightGap.querySelector('[data-slot=approval-segments]')).not.toHaveClass('gap-1')
        const segs12of13 = [...tightGap.querySelectorAll('[data-slot=approval-segment]')]
        expect(segs12of13).toHaveLength(13)
        expect(segs12of13.filter(s => s.getAttribute('data-filled') === 'true')).toHaveLength(12)

        const maxSegs = card('Max segments 24/24')
        expect(24).toBe(MAX_APPROVAL_SEGMENTS)
        expect(maxSegs.querySelector('[data-slot=approval-bar]')).toBeNull()
        const segs24 = [...maxSegs.querySelectorAll('[data-slot=approval-segment]')]
        expect(segs24).toHaveLength(24)
        expect(segs24.filter(s => s.getAttribute('data-filled') === 'true')).toHaveLength(24)

        const emptyBar = card('Empty continuous bar 0/25')
        expect(25).toBe(MAX_APPROVAL_SEGMENTS + 1)
        const emptyBarEl = emptyBar.querySelector<HTMLElement>('[data-slot=approval-bar]')!
        expect(emptyBarEl).not.toBeNull()
        expect(emptyBar.querySelectorAll('[data-slot=approval-segment]')).toHaveLength(0)
        expect(emptyBarEl.childElementCount).toBe(0)

        const filledBar = card('Continuous bar 12/25')
        const filledBarEl = filledBar.querySelector<HTMLElement>('[data-slot=approval-bar]')!
        expect(filledBarEl).not.toBeNull()
        expect(filledBar.querySelectorAll('[data-slot=approval-segment]')).toHaveLength(0)
        expect(filledBarEl.childElementCount).toBe(1)
        expect((filledBarEl.firstElementChild as HTMLElement).style.width).toBe('48%')

        await cardsFit(ctx)
    },
}
