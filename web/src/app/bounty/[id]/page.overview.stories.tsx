import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {bounty} from '../../../../../mock/fixtures/governance.js'
import {cardsFit, expectFits} from '../../../../.storybook/fit'
import {pageMeta} from '../../../../.storybook/page'
import BountyPage from './page'
import {detail} from './page.stories.helpers'

export default {title: 'Pages/Bounty/Overview', ...pageMeta(BountyPage)}

export const Proposed = detail(bounty(9, 'Proposed'))

export const Approved = detail(bounty(8, 'Approved'))

export const ApprovedWithCurator = detail(bounty(7, 'ApprovedWithCurator'))

export const Funded = detail(bounty(6, 'Funded'))

export const CuratorProposed = detail(bounty(5, 'CuratorProposed'))

export const Active = detail(bounty(4, 'Active'))

export const PendingPayout = detail(bounty(3, 'PendingPayout'))

export const Claimed = detail(bounty(2, 'BountyClaimed'))

export const Rejected = detail(bounty(1, 'BountyRejected'))

// the chain calls it BountyCanceled, the badge reads cancelled
export const Canceled: StoryObj = {
    ...detail(bounty(0, 'BountyCanceled')),
    play: async ({canvas}) => expect(canvas.getByRole('heading', {level: 1}).nextElementSibling).toHaveTextContent(/^Bounty cancelled$/),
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
