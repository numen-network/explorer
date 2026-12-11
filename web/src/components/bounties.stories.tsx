import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect} from 'storybook/test'
import {camelLabel} from '@/lib/format'
import {BOUNTY_STATUSES, CHILD_STATUSES} from '../../../mock/fixtures/governance.js'
import {bountyStatusTone, RefCell} from './bounties'
import {Badge} from './ui/badge'

const meta = {title: 'Components/Bounties'} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

function Tones({label, statuses}: {label: string; statuses: string[]}) {
    return (
        <div className="py-2">
            <div className="mb-2 text-xs text-muted-foreground">{label}</div>
            <div className="flex flex-wrap gap-2">
                {statuses.map(s => (
                    <Badge key={s} variant={bountyStatusTone(s)}>
                        {camelLabel(s)}
                    </Badge>
                ))}
            </div>
        </div>
    )
}

export const StatusTones: Story = {
    render: () => (
        <>
            <Tones label="Bounty" statuses={BOUNTY_STATUSES} />
            <Tones label="Child bounty" statuses={CHILD_STATUSES} />
            <Tones label="A status the runtime adds later" statuses={['SomethingNew']} />
        </>
    ),
    play: async ({canvasElement}) => {
        const badges = [...canvasElement.querySelectorAll<HTMLElement>('[data-slot=badge]')].map(el => [el.textContent, el.dataset.variant])
        expect(badges).toEqual([
            ['Proposed', 'idle'],
            ['Approved', 'primary'],
            ['Approved with curator', 'primary'],
            ['Funded', 'primary'],
            ['Curator proposed', 'warn'],
            ['Active', 'pos'],
            ['Pending payout', 'warn'],
            ['Bounty claimed', 'pos'],
            ['Bounty rejected', 'neg'],
            ['Bounty cancelled', 'idle'],
            ['Added', 'idle'],
            ['Curator proposed', 'warn'],
            ['Active', 'pos'],
            ['Pending payout', 'warn'],
            ['Claimed', 'pos'],
            ['Cancelled', 'idle'],
            ['Something new', 'idle'],
        ])
    },
}

export const ReferendumCell: Story = {
    render: () => (
        <div className="flex gap-6 text-sm">
            <RefCell r={{index: 42, status: 'Approved'}} />
            <RefCell r={null} />
        </div>
    ),
    play: async ({canvas}) => {
        const links = canvas.getAllByRole('link')
        expect(links).toHaveLength(1)
        expect(links[0]).toHaveTextContent('#42')
        expect(links[0]).toHaveAttribute('href', '/referendum/42')
        const none = canvas.getByText('—')
        expect(none).toBeVisible()
        expect(none.closest('a')).toBeNull()
    },
}
