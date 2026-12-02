import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect, screen, within} from 'storybook/test'
import {Card} from '@/components/ui/card'
import {expectFits, expectNamedNavs} from '../../.storybook/fit'
import {PrevNextNav} from './PrevNextNav'

function States() {
    return (
        <Card size="flush" className="divide-y">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
                <span className="text-sm font-medium">Both available</span>
                <PrevNextNav
                    label="Both available"
                    prevHref="/extrinsic/10-1"
                    nextHref="/extrinsic/12-1"
                    prevTip="View previous extrinsic by signer"
                    nextTip="View next extrinsic by signer"
                />
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
                <span className="text-sm font-medium">Earliest</span>
                <PrevNextNav
                    label="Earliest"
                    prevHref={null}
                    nextHref="/extrinsic/12-1"
                    prevTip="No previous extrinsic found by signer"
                    nextTip="View next extrinsic by signer"
                />
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
                <span className="text-sm font-medium">Latest</span>
                <PrevNextNav
                    label="Latest"
                    prevHref="/extrinsic/10-1"
                    nextHref={null}
                    prevTip="View previous extrinsic by signer"
                    nextTip="No new extrinsic found by signer"
                />
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
                <span className="text-sm font-medium">Single</span>
                <PrevNextNav
                    label="Single"
                    prevHref={null}
                    nextHref={null}
                    prevTip="No previous txn found by sender"
                    nextTip="No new txn found by sender"
                />
            </div>
        </Card>
    )
}

export default {title: 'Components/PrevNextNav', component: States} satisfies Meta<typeof States>

export const EveryState: StoryObj<typeof States> = {
    play: async ({canvas, canvasElement, userEvent}) => {
        expectNamedNavs(canvasElement)
        expectFits(canvasElement.querySelector('[data-slot=card]')!)

        const both = within(canvas.getByRole('navigation', {name: 'Both available'}))
        const prev = both.getByRole('link', {name: 'View previous extrinsic by signer'})
        const next = both.getByRole('link', {name: 'View next extrinsic by signer'})
        await expect(prev).toHaveAttribute('href', '/extrinsic/10-1')
        await expect(next).toHaveAttribute('href', '/extrinsic/12-1')
        await expect(prev).not.toHaveAttribute('aria-disabled')
        await expect(next).not.toHaveAttribute('aria-disabled')

        const wide = matchMedia('(width >= 40rem)').matches
        if (wide) await expect(both.getByText('Previous')).toBeVisible()
        else await expect(both.getByText('Previous')).not.toBeVisible()

        await userEvent.hover(prev)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent('View previous extrinsic by signer')

        const earliest = within(canvas.getByRole('navigation', {name: 'Earliest'}))
        const noPrev = earliest.getByRole('link', {name: 'No previous extrinsic found by signer'})
        await expect(noPrev).toHaveAttribute('aria-disabled', 'true')
        await expect(noPrev).not.toHaveAttribute('href')
        await userEvent.hover(noPrev)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent('No previous extrinsic found by signer')

        const latest = within(canvas.getByRole('navigation', {name: 'Latest'}))
        const noNext = latest.getByRole('link', {name: 'No new extrinsic found by signer'})
        await expect(noNext).toHaveAttribute('aria-disabled', 'true')
        await expect(noNext).not.toHaveAttribute('href')
        await userEvent.hover(noNext)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent('No new extrinsic found by signer')

        const single = within(canvas.getByRole('navigation', {name: 'Single'}))
        await expect(single.getByRole('link', {name: 'No previous txn found by sender'})).toHaveAttribute('aria-disabled', 'true')
        await expect(single.getByRole('link', {name: 'No new txn found by sender'})).toHaveAttribute('aria-disabled', 'true')
    },
}
