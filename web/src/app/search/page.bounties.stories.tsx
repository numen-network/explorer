import type {StoryObj} from '@storybook/nextjs-vite'
import {expect} from 'storybook/test'
import {PEOPLE, numn} from '../../../../mock/fixtures.js'
import {all, expectFits, expectPagersFit} from '../../../.storybook/fit'
import {lastPage, pageMeta} from '../../../.storybook/page'
import SearchPage from './page'
import {AUDIT_BOUNTY, NOVA, SCANNERS, SCAN_BOUNTIES, SCAN_REFERENDA, SCAN_TOKENS, bountyAt, pagesTab, results} from './page.stories.helpers'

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

export const Many = results('scan', SCANNERS, SCAN_TOKENS, {tab: 'bounties'}, [], SCAN_REFERENDA, SCAN_BOUNTIES)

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
    play: async ({canvasElement}) => expect(bountyRows(canvasElement).map(r => r.getAttribute('href'))).toEqual(hrefs(SCAN_BOUNTIES.slice(40))),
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
