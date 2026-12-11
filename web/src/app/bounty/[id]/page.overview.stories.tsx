import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {PEOPLE} from '../../../../../mock/fixtures.js'
import {bounty} from '../../../../../mock/fixtures/governance.js'
import {all, cardsFit, expectFits} from '../../../../.storybook/fit'
import {pageMeta} from '../../../../.storybook/page'
import BountyPage from './page'
import {detail} from './page.stories.helpers'

export default {title: 'Pages/Bounty/Overview', ...pageMeta(BountyPage)}

const overviewRowLabels = (root: HTMLElement) =>
    [...root.querySelector<HTMLElement>('[data-slot=card]')!.children].map(row => row.firstElementChild!.textContent)

const statusCase = (b: ReturnType<typeof bounty>, badge: string, labels: string[]): StoryObj => ({
    ...detail(b),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByRole('heading', {level: 1}).nextElementSibling).toHaveTextContent(new RegExp(`^${badge}$`))
        await expect(overviewRowLabels(canvasElement)).toEqual(labels)
    }),
})

export const Proposed = statusCase(bounty(9, 'Proposed'), 'Proposed', ['Value', 'Curator fee', 'Proposer', 'Proposed at'])

export const Approved = statusCase(bounty(8, 'Approved'), 'Approved', ['Value', 'Curator fee', 'Proposer', 'Proposed at'])

export const ApprovedWithCurator = statusCase(bounty(7, 'ApprovedWithCurator'), 'Approved with curator', ['Value', 'Curator fee', 'Proposer', 'Curator', 'Proposed at'])

export const Funded = statusCase(bounty(6, 'Funded'), 'Funded', ['Value', 'Curator fee', 'Proposer', 'Proposed at'])

export const CuratorProposed = statusCase(bounty(5, 'CuratorProposed'), 'Curator proposed', ['Value', 'Curator fee', 'Proposer', 'Curator', 'Proposed at'])

export const Active = statusCase(bounty(4, 'Active'), 'Active', ['Value', 'Curator fee', 'Proposer', 'Curator', 'Curator update due', 'Proposed at'])

export const PendingPayout = statusCase(bounty(3, 'PendingPayout'), 'Pending payout', ['Value', 'Curator fee', 'Proposer', 'Curator', 'Beneficiary', 'Payout unlocks at', 'Proposed at'])

export const Claimed = statusCase(bounty(2, 'BountyClaimed'), 'Bounty claimed', ['Value', 'Curator fee', 'Payout', 'Proposer', 'Curator', 'Beneficiary', 'Proposed at'])

export const Rejected = statusCase(bounty(1, 'BountyRejected'), 'Bounty rejected', ['Value', 'Curator fee', 'Proposer', 'Proposed at'])

// the chain calls it BountyCanceled, the badge reads cancelled
export const Canceled: StoryObj = {
    ...detail(bounty(0, 'BountyCanceled')),
    play: all(cardsFit, async ({canvas}) => expect(canvas.getByRole('heading', {level: 1}).nextElementSibling).toHaveTextContent(/^Bounty cancelled$/)),
}

export const NullableFieldsEmpty: StoryObj = {
    ...detail(bounty(10, 'BountyRejected', {description: null, proposer: null, fee: null, value: '0'})),
    play: async ({canvas, canvasElement}) => {
        const header = canvas.getByRole('heading', {level: 1}).parentElement!
        await expect(header.nextElementSibling!.tagName).not.toBe('P')
        const card = canvasElement.querySelector<HTMLElement>('[data-slot=card]')!
        const rows = [...card.children].map(row => [row.firstElementChild!.textContent, row.lastElementChild!.textContent])
        await expect(rows).toEqual([
            ['Value', '0 NUMN'],
            ['Proposer', '—'],
            ['Proposed at', '#860,000'],
        ])
    },
}

const longDescription =
    'Keep the community archive node, the snapshot mirror and the public RPC endpoint running for twelve months, publish monthly uptime reports with the raw probe data, rotate the TLS certificates before they expire, and hand the whole setup over with written runbooks at the end of the term so the next curator can pick it up without a single call'

export const ExtremeFields: StoryObj = {
    ...detail(bounty(11, 'Active', {description: longDescription, value: '987654321098765432109876543210'})),
    play: async context => {
        const description = context.canvas.getByText(longDescription)
        await expect(description).toBeVisible()
        expectFits(description)
        const card = context.canvasElement.querySelector<HTMLElement>('[data-slot=card]')!
        await expect(within(card).getByText('Value').nextElementSibling).toHaveTextContent(/^987,654,321,098\.76543210987654321 NUMN$/)
        await cardsFit(context)
    },
}

const unbrokenUrl = 'https://github.com/numen-network/grants/blob/master/proposals/2026-archive-node-spec-with-very-long-unbroken-segment.md'

export const UnbrokenDescription: StoryObj = {
    ...detail(bounty(12, 'Active', {description: unbrokenUrl})),
    play: async context => {
        const description = context.canvas.getByText(unbrokenUrl)
        await expect(description).toBeVisible()
        expectFits(description)
        await cardsFit(context)
    },
}

export const PendingPayoutExtreme: StoryObj = {
    ...detail(bounty(13, 'PendingPayout', {proposer: PEOPLE[7], curator: PEOPLE[7], beneficiary: PEOPLE[7], value: '340282366920938463463374607431768211455', fee: '999999999999999999999999'})),
    play: all(cardsFit, async ({canvasElement}) => {
        await expect(overviewRowLabels(canvasElement)).toEqual(['Value', 'Curator fee', 'Proposer', 'Curator', 'Beneficiary', 'Payout unlocks at', 'Proposed at'])
    }),
}
