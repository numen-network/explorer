import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect, screen, spyOn, waitFor, within} from 'storybook/test'
import FeedButton, {type FeedItem} from './FeedButton'

const GOV_FEEDS: FeedItem[] = [
    {href: '/governance/atom.xml', title: 'Governance', description: 'Referenda lifecycle events'},
    {href: '/treasury/atom.xml', title: 'Treasury & Bounties', description: 'Treasury spends, bounties, and child bounties'},
]

const REF_FEED: FeedItem[] = [
    {href: '/referendum/6/atom.xml', title: 'Referendum #6', description: 'Timeline, text updates, and votes'},
]

const ACC_FEED: FeedItem[] = [
    {
        href: '/account/nu57jR3GB3XHGGDYiG5Hx7f8NBK5yMvgPNedmiFFoBA6fbxKX/atom.xml',
        title: 'Account activity',
        description: 'Transfers, token transfers, votes, delegations, referenda, treasury payouts, and multisig',
    },
]

const meta = {
    title: 'Components/FeedButton',
    component: FeedButton,
    args: {feeds: REF_FEED},
} satisfies Meta<typeof FeedButton>
export default meta
type Story = StoryObj<typeof meta>

export const Variants: Story = {
    render: () => (
        <div className="flex flex-wrap items-center gap-6">
            <FeedButton feeds={GOV_FEEDS} />
            <span className="font-mono text-sm">
                nu57j…fbxKX
                <FeedButton feeds={ACC_FEED} variant="inline" ariaLabel="Account Atom feed" />
            </span>
        </div>
    ),
}

export const SingleFeedPopover: Story = {
    args: {feeds: REF_FEED},
    beforeEach: () => {
        const write = spyOn(navigator.clipboard, 'writeText').mockResolvedValue()
        return () => write.mockRestore()
    },
    play: async ({canvas, userEvent}) => {
        await userEvent.click(canvas.getByRole('button', {name: 'Atom feed'}))
        const popover = await screen.findByText('Referendum #6').then(el => el.closest('[data-slot="popover-content"]') as HTMLElement)
        await expect(within(popover).getByRole('link', {name: /Open XML/})).toHaveAttribute('href', '/referendum/6/atom.xml')
        await userEvent.click(within(popover).getByRole('button', {name: 'Copy Referendum #6 feed URL'}))
        await expect(navigator.clipboard.writeText).toHaveBeenCalledWith(new URL('/referendum/6/atom.xml', window.location.origin).href)
        await waitFor(() => expect(within(popover).getByText('Copied')).toBeVisible())
    },
}

export const MultipleFeedsPopover: Story = {
    args: {feeds: GOV_FEEDS},
    beforeEach: () => {
        const write = spyOn(navigator.clipboard, 'writeText').mockResolvedValue()
        return () => write.mockRestore()
    },
    play: async ({canvas, userEvent}) => {
        await userEvent.click(canvas.getByRole('button', {name: 'Atom feed'}))
        const popover = await screen.findByText('Treasury & Bounties').then(el => el.closest('[data-slot="popover-content"]') as HTMLElement)
        expect(within(popover).getAllByRole('link', {name: /Open XML/}).map(a => a.getAttribute('href'))).toEqual([
            '/governance/atom.xml',
            '/treasury/atom.xml',
        ])
        await userEvent.click(within(popover).getByRole('button', {name: 'Copy Treasury & Bounties feed URL'}))
        await expect(navigator.clipboard.writeText).toHaveBeenCalledWith(new URL('/treasury/atom.xml', window.location.origin).href)
    },
}

export const InlineAccountFeed: Story = {
    args: {feeds: ACC_FEED, variant: 'inline', ariaLabel: 'Account Atom feed'},
    play: async ({canvas, userEvent}) => {
        await userEvent.click(canvas.getByRole('button', {name: 'Account Atom feed'}))
        const popover = await screen.findByText('Account activity').then(el => el.closest('[data-slot="popover-content"]') as HTMLElement)
        const rect = popover.getBoundingClientRect()
        expect(rect.left).toBeGreaterThanOrEqual(0)
        expect(rect.right).toBeLessThanOrEqual(window.innerWidth)
    },
}
