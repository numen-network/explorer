import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {bounty, CHILD_STATUSES, childBounty} from '../../../../../mock/fixtures/governance.js'
import {all, cardsFit, columnTexts, expectFits, expectPagersFit, tabPanel} from '../../../../.storybook/fit'
import {lastPage, pageMeta} from '../../../../.storybook/page'
import BountyPage from './page'
import {detail} from './page.stories.helpers'

export default {title: 'Pages/Bounty/Child bounties', ...pageMeta(BountyPage)}

const parent = bounty(12, 'Active')

export const One: StoryObj = {
    ...detail(parent, [childBounty(12, 0, 'Active')], 'children'),
    play: async ({canvasElement}) => {
        const panel = tabPanel(canvasElement, 'Bounty')
        await expect(within(panel).getAllByRole('row').slice(1)).toHaveLength(1)
        expectPagersFit(panel)
    },
}

export const EveryStatus: StoryObj = {
    ...detail(
        parent,
        CHILD_STATUSES.map((status, i) => childBounty(12, i, status)),
        'children'
    ),
    play: async ({canvas}) => {
        const statuses = canvas.getAllByRole('row').slice(1).map(row => row.lastElementChild!.textContent)
        await expect(statuses).toEqual(['Added', 'Curator proposed', 'Active', 'Pending payout', 'Claimed', 'Cancelled'])
    },
}

const longDescription = 'A child bounty description long enough that the table has to cut it short before the value column'

// a child with no description goes by its number, a long one is cut short before the value column
export const DescriptionEdges: StoryObj = {
    ...detail(parent, [childBounty(12, 0, 'Added', {description: null}), childBounty(12, 1, 'Active', {description: longDescription})], 'children'),
    play: async ({canvasElement}) => {
        const panel = tabPanel(canvasElement, 'Bounty')
        await expect(columnTexts(panel, 'Child bounty')).toEqual(['Child #0', longDescription])
        const spans = panel.querySelectorAll<HTMLElement>('tbody tr td:nth-child(2) span')
        await expect(spans[0].dataset.slot).toBeUndefined()
        await expect(spans[1].dataset.slot).toBe('tooltip-trigger')
        await expect(spans[1].scrollWidth).toBeGreaterThan(spans[1].clientWidth)
        expectFits(...panel.querySelectorAll('[data-slot=card]'))
    },
}

// a value of nothing, and a value thirty digits long
export const ValueEdges: StoryObj = {
    ...detail(parent, [childBounty(12, 2, 'Claimed', {value: '0'}), childBounty(12, 3, 'PendingPayout', {value: '123456789012345678901234567890'})], 'children'),
    play: async ({canvasElement}) => {
        const panel = tabPanel(canvasElement, 'Bounty')
        await expect(columnTexts(panel, 'Value')).toEqual(['0 NUMN', '123,456,789,012.34567890123456789 NUMN'])
        expectFits(...panel.querySelectorAll('[data-slot=card]'))
    },
}

const children = Array.from({length: 45}, (_, i) => childBounty(12, i, CHILD_STATUSES[i % CHILD_STATUSES.length]))

const pagedChildren = (page: string, isLast = false): StoryObj => ({
    ...detail(parent, children, 'children', page),
    play: all(cardsFit, async ({canvasElement}) => {
        const panel = tabPanel(canvasElement, 'Bounty')
        const expected = Math.min(20, children.length - (Number(page) - 1) * 20)
        await expect(within(panel).getAllByRole('row').slice(1)).toHaveLength(expected)
        expectPagersFit(panel)
        const pager = within(within(panel).getByRole('navigation', {name: 'pagination'}))
        await expect(pager.getByRole('link', {current: 'page'})).toHaveTextContent(new RegExp(`^${page}$`))
        if (isLast) await expect(pager.getByRole('link', {name: 'next page'})).toHaveAttribute('aria-disabled', 'true')
    }),
})

export const Many = pagedChildren('1')

export const Page2 = pagedChildren('2')

export const LastPage = pagedChildren(lastPage(children.length), true)

export const EmptyPastLastPage: StoryObj = {
    ...detail(parent, [childBounty(12, 0, 'Active')], 'children', '99'),
    play: async ({canvasElement}) => {
        const panel = tabPanel(canvasElement, 'Bounty')
        const rows = within(panel).getAllByRole('row').slice(1)
        await expect(rows).toHaveLength(1)
        await expect(rows[0]).toHaveTextContent(/^None$/)
        await expect(within(panel).queryByRole('link', {current: 'page'})).toBeNull()
        expectPagersFit(panel)
    },
}
