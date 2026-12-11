import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {PEOPLE, numn, paged} from '../../../../mock/fixtures.js'
import {all, cardsFit, expectFits, expectPagersFit} from '../../../.storybook/fit'
import {lastPage, pageMeta} from '../../../.storybook/page'
import SearchPage from './page'
import {AUDIT_BOUNTY, NOVA, SCANNERS, SCAN_BOUNTIES, SCAN_REFERENDA, SCAN_TOKENS, bountyAt, childBountyAt, pagesTab, results} from './page.stories.helpers'

export default {title: 'Pages/Search/Bounties', ...pageMeta(SearchPage)}

const bountyRows = (root: Element) => [...root.querySelectorAll<HTMLElement>('a[href^="/bounty/"]')]

const hrefs = (bounties: {index: number}[]) => bounties.map(b => `/bounty/${b.index}`)

export const One: StoryObj = {
    ...results('nova', [PEOPLE[5]], [NOVA], {tab: 'bounties'}, [], [], [AUDIT_BOUNTY]),
    play: async ({canvasElement}) => expect(bountyRows(canvasElement).map(r => r.getAttribute('href'))).toEqual(hrefs([AUDIT_BOUNTY])),
}

export const Empty: StoryObj = {
    ...results('nova', [PEOPLE[5]], [NOVA], {tab: 'bounties'}),
    play: async ({canvas}) => expect(canvas.getByText('None')).toBeVisible(),
}

export const Many: StoryObj = {
    ...results('scan', SCANNERS, SCAN_TOKENS, {tab: 'bounties'}, [], SCAN_REFERENDA, SCAN_BOUNTIES),
    play: all(cardsFit, pagesTab('bounties', 3), async ({canvasElement}) => {
        const rows = bountyRows(canvasElement)
        expect(rows.map(r => r.getAttribute('href'))).toEqual(hrefs(SCAN_BOUNTIES.slice(0, 20)))
        expectPagersFit(canvasElement)
        expectFits(...rows)
    }),
}

export const PageTwo: StoryObj = {
    ...results('scan', SCANNERS, SCAN_TOKENS, {tab: 'bounties', page: '2'}, [], SCAN_REFERENDA, SCAN_BOUNTIES),
    play: all(pagesTab('bounties', 3), async ({canvasElement}) => {
        expect(bountyRows(canvasElement).map(r => r.getAttribute('href'))).toEqual(hrefs(SCAN_BOUNTIES.slice(20, 40)))
        expectPagersFit(canvasElement)
        expectFits(...bountyRows(canvasElement))
    }),
}

export const LastPage: StoryObj = {
    ...results('scan', SCANNERS, SCAN_TOKENS, {tab: 'bounties', page: lastPage(SCAN_BOUNTIES.length)}, [], SCAN_REFERENDA, SCAN_BOUNTIES),
    play: all(cardsFit, async ({canvasElement}) => {
        const rows = bountyRows(canvasElement)
        expect(rows.map(r => r.getAttribute('href'))).toEqual(hrefs(SCAN_BOUNTIES.slice(40)))
        expectPagersFit(canvasElement)
        expectFits(...rows)
    }),
}

export const EmptyPastLastPage: StoryObj = {
    ...results('scan', SCANNERS, SCAN_TOKENS, {tab: 'bounties', page: '99'}, [], SCAN_REFERENDA, SCAN_BOUNTIES),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('None')).toBeVisible()
        await expect(canvas.getByRole('link', {name: 'last page, page 3'})).toBeVisible()
        expect(within(canvas.getByRole('navigation', {name: 'pagination'})).queryByRole('link', {current: 'page'})).toBeNull()
        expectPagersFit(canvasElement)
    }),
}

export const LongAndMissingDescriptions: StoryObj = {
    ...results(
        'treasury',
        [],
        [],
        {tab: 'bounties'},
        [],
        [],
        [
            bountyAt(9, 'Maintain the community archive node, daily snapshot mirror, public RPC cluster, and open treasury analytics dashboard for twelve consecutive months', {
                value: numn(25_500),
                status: 'PendingPayout',
            }),
            bountyAt(8, null, {
                value: numn(20_000),
                status: 'Proposed',
            }),
            bountyAt(7, 'superlongcontinuousbountydescriptionwithoutanyspacestotesthownarrowscreensclipthetreasurykeyword', {
                value: '987654321098765432109876543210',
                status: 'BountyClaimed',
            }),
        ]
    ),
    play: async ({canvas, canvasElement}) => {
        expect(canvas.getByText('Bounty #8')).toBeVisible()
        const marks = [...canvasElement.querySelectorAll('mark')]
        expect(marks.map(m => m.textContent?.toLowerCase())).toEqual(['treasury', 'treasury'])
        expectFits(...bountyRows(canvasElement))
    },
}

export const WithChildBounties: StoryObj = {
    ...results('audit', [], [], {tab: 'bounties'}, [], [], [AUDIT_BOUNTY], {
        childBounties: [
            childBountyAt(5, 1, 'Runtime pallet audit milestone', {value: numn(30_000), status: 'Active', parent: {index: 5, description: AUDIT_BOUNTY.description}}),
            childBountyAt(5, 2, null, {value: numn(12_000), status: 'PendingPayout', parent: {index: 5, description: AUDIT_BOUNTY.description}}),
            childBountyAt(5, 3, 'superlongcontinuouschildbountydescriptionwithoutanyspacestotesthowchildauditbadgeswrap', {
                value: numn(8_000),
                status: 'Claimed',
                parent: {index: 5, description: AUDIT_BOUNTY.description},
            }),
        ],
        childBountiesConnection: {totalCount: 3},
    }),
    play: async ({canvas, canvasElement}) => {
        expect(canvas.getAllByText('Child')).toHaveLength(3)
        expect(canvas.getByText('Child bounty #5-2')).toBeVisible()
        const links = bountyRows(canvasElement)
        expect(links.map(a => a.getAttribute('href'))).toEqual(['/bounty/5', '/bounty/5?tab=children', '/bounty/5?tab=children', '/bounty/5?tab=children'])
        const marks = [...canvasElement.querySelectorAll('mark')]
        expect(marks.map(m => m.textContent?.toLowerCase())).toEqual(['audit', 'audit', 'audit'])
        expectFits(...links)
    },
}

const SCAN_CHILD_BOUNTIES = Array.from({length: 20}, (_, i) => childBountyAt(60 - i, 1, `Scan Child Bounty ${String(i + 1).padStart(2, '0')}`))

export const ChildBountySplicePageTwo: StoryObj = {
    ...results('scan', [], [], {tab: 'bounties', page: '2'}, [], [], SCAN_BOUNTIES.slice(0, 25), {
        childBounties: paged(SCAN_CHILD_BOUNTIES),
        childBountiesConnection: {totalCount: SCAN_CHILD_BOUNTIES.length},
    }),
    play: all(pagesTab('bounties', 3), async ({canvasElement}) => {
        const links = bountyRows(canvasElement)
        expect(links.map(a => a.getAttribute('href'))).toEqual([
            ...hrefs(SCAN_BOUNTIES.slice(20, 25)),
            ...SCAN_CHILD_BOUNTIES.slice(0, 15).map(c => `/bounty/${c.parent.index}?tab=children`),
        ])
        expect(canvasElement.querySelector('nav[aria-label="Search"] a[href*="tab=bounties"] [data-slot=badge]')!.textContent).toBe('45')
        expectPagersFit(canvasElement)
        expectFits(...links)
    }),
}

export const ChildBountySpliceLastPage: StoryObj = {
    ...results('scan', [], [], {tab: 'bounties', page: '3'}, [], [], SCAN_BOUNTIES.slice(0, 25), {
        childBounties: paged(SCAN_CHILD_BOUNTIES),
        childBountiesConnection: {totalCount: SCAN_CHILD_BOUNTIES.length},
    }),
    play: async ({canvasElement}) => {
        const links = bountyRows(canvasElement)
        expect(links.map(a => a.getAttribute('href'))).toEqual(SCAN_CHILD_BOUNTIES.slice(15).map(c => `/bounty/${c.parent.index}?tab=children`))
        expectFits(...links)
    },
}
