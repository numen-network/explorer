import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {bounty} from '../../../../../mock/fixtures/governance.js'
import {cardsFit, expectFits, expectTimesFit, expectWholeWords, tabPanel} from '../../../../.storybook/fit'
import {pageMeta} from '../../../../.storybook/page'
import BountyPage from './page'
import {detail} from './page.stories.helpers'

export default {title: 'Pages/Bounty/Timeline', ...pageMeta(BountyPage)}

const timeline = (root: HTMLElement) => root.querySelector('ol')!.closest<HTMLElement>('[data-slot=card]')!
const stepItem = (card: HTMLElement, title: string) => within(card).getByText(title).closest<HTMLElement>('li')!

// every step's title and time stay whole and inside the card
export const StepsFit: StoryObj = {
    ...detail(bounty(4, 'Active')),
    play: async ({canvasElement}) => {
        const card = timeline(canvasElement)
        const titles = [...card.querySelectorAll('li .font-medium')]
        await expect(titles.length).toBeGreaterThan(0)
        expectWholeWords(...titles)
        expectTimesFit(card)
        expectFits(card)
    },
}

export const Claimed: StoryObj = {
    ...detail(bounty(2, 'BountyClaimed')),
    play: async ({canvasElement}) => {
        const card = timeline(canvasElement)
        const claimed = stepItem(card, 'Claimed')
        await expect(claimed.querySelector('.lucide-check')).not.toBeNull()
        await expect(claimed.querySelector('.bg-good-soft')).not.toBeNull()
        const awarded = stepItem(card, 'Awarded')
        await expect(awarded.querySelector('.lucide-circle')).not.toBeNull()
        await expect(awarded.querySelector('.bg-primary-soft')).not.toBeNull()
    },
}

export const Rejected: StoryObj = {
    ...detail(bounty(1, 'BountyRejected')),
    play: async ({canvasElement}) => {
        const card = timeline(canvasElement)
        const rejected = stepItem(card, 'Rejected')
        await expect(rejected.querySelector('.lucide-x')).not.toBeNull()
        await expect(rejected.querySelector('.bg-destructive-soft')).not.toBeNull()
        await expect(within(card).getByText('Proposed')).toBeVisible()
    },
}

// the chain calls the event BountyCanceled, the step reads cancelled
export const Canceled: StoryObj = {
    ...detail(bounty(0, 'BountyCanceled')),
    play: async ({canvasElement}) => {
        const card = timeline(canvasElement)
        for (const label of ['Cancelled', 'Curator unassigned']) {
            const item = stepItem(card, label)
            await expect(item.querySelector('.lucide-x')).not.toBeNull()
            await expect(item.querySelector('.bg-destructive-soft')).not.toBeNull()
        }
        await expect(card.textContent).not.toMatch(/canceled/i)
    },
}

export const Empty: StoryObj = {
    ...detail({...bounty(5, 'Proposed'), timeline: []}),
    play: async context => {
        await cardsFit(context)
        const panel = tabPanel(context.canvasElement, 'Bounty')
        await expect(within(panel).getByText('None')).toBeVisible()
        await expect(panel.querySelectorAll('ol > li')).toHaveLength(0)
    },
}
