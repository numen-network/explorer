import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {PEOPLE} from '../../../../mock/fixtures.js'
import {all, cardsFit, expectFits, expectPagersFit} from '../../../.storybook/fit'
import {lastPage, pageMeta} from '../../../.storybook/page'
import SearchPage from './page'
import {GRANT_REF, NOVA, SCANNERS, SCAN_BOUNTIES, SCAN_REFERENDA, SCAN_TOKENS, pagesTab, referendumAt, results} from './page.stories.helpers'

export default {title: 'Pages/Search/Referenda', ...pageMeta(SearchPage)}

const refRows = (root: Element) => [...root.querySelectorAll<HTMLElement>('a[href^="/referendum/"]')]

const hrefs = (refs: {index: number}[]) => refs.map(r => `/referendum/${r.index}`)

export const One: StoryObj = {
    ...results('nova', [PEOPLE[5]], [NOVA], {tab: 'referenda'}, [], [GRANT_REF]),
    play: async ({canvasElement}) => expect(refRows(canvasElement).map(r => r.getAttribute('href'))).toEqual(hrefs([GRANT_REF])),
}

export const Empty: StoryObj = {
    ...results('nova', [PEOPLE[5]], [NOVA], {tab: 'referenda'}),
    play: async ({canvas}) => expect(canvas.getByText('None')).toBeVisible(),
}

export const Many: StoryObj = {
    ...results('scan', SCANNERS, SCAN_TOKENS, {tab: 'referenda'}, [], SCAN_REFERENDA, SCAN_BOUNTIES),
    play: all(cardsFit, pagesTab('referenda', 3), async ({canvasElement}) => {
        const rows = refRows(canvasElement)
        expect(rows.map(r => r.getAttribute('href'))).toEqual(hrefs(SCAN_REFERENDA.slice(0, 20)))
        expectPagersFit(canvasElement)
        expectFits(...rows)
    }),
}

export const PageTwo: StoryObj = {
    ...results('scan', SCANNERS, SCAN_TOKENS, {tab: 'referenda', page: '2'}, [], SCAN_REFERENDA, SCAN_BOUNTIES),
    play: all(pagesTab('referenda', 3), async ({canvasElement}) => {
        expect(refRows(canvasElement).map(r => r.getAttribute('href'))).toEqual(hrefs(SCAN_REFERENDA.slice(20, 40)))
        expectPagersFit(canvasElement)
        expectFits(...refRows(canvasElement))
    }),
}

export const LastPage: StoryObj = {
    ...results('scan', SCANNERS, SCAN_TOKENS, {tab: 'referenda', page: lastPage(SCAN_REFERENDA.length)}, [], SCAN_REFERENDA, SCAN_BOUNTIES),
    play: all(cardsFit, async ({canvasElement}) => {
        const rows = refRows(canvasElement)
        expect(rows.map(r => r.getAttribute('href'))).toEqual(hrefs(SCAN_REFERENDA.slice(40)))
        expectPagersFit(canvasElement)
        expectFits(...rows)
    }),
}

export const EmptyPastLastPage: StoryObj = {
    ...results('scan', SCANNERS, SCAN_TOKENS, {tab: 'referenda', page: '99'}, [], SCAN_REFERENDA, SCAN_BOUNTIES),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('None')).toBeVisible()
        await expect(canvas.getByRole('link', {name: 'last page, page 3'})).toBeVisible()
        expect(within(canvas.getByRole('navigation', {name: 'pagination'})).queryByRole('link', {current: 'page'})).toBeNull()
        expectPagersFit(canvasElement)
    }),
}

// a query that only appears deep inside the description still surfaces a highlighted snippet
export const DescriptionMatch: StoryObj = {
    ...results(
        'revive',
        [],
        [],
        {tab: 'referenda'},
        [],
        [
            referendumAt(21, 'Upgrade runtime to v10200', {
                description:
                    'This proposal schedules the next mainnet upgrade across all validator nodes with updated benchmarks, weight calibration, and full pallet-revive compatibility for existing EVM accounts.',
                track: {id: '1', name: 'runtime_upgrade'},
                status: 'Approved',
                timeline: [{name: 'Scheduler.Dispatched', error: null}],
            }),
            referendumAt(19, 'Audit pallet-revive gas metering', {
                description: 'Scope covers revive precompiles and call weights.',
                track: {id: '30', name: 'small_spender'},
            }),
        ]
    ),
    play: async ({canvasElement}) => {
        const rows = refRows(canvasElement)
        const marks = [...canvasElement.querySelectorAll('mark')]
        expect(marks.map(m => m.textContent?.toLowerCase())).toEqual(['revive', 'revive', 'revive'])
        const excerpts = rows.map(r => r.querySelector('p')?.textContent ?? '')
        expect(excerpts[0].startsWith('…')).toBe(true)
        expect(excerpts[1].startsWith('…')).toBe(false)
        expectFits(...rows)
    },
}

// missing title falls back to the track label and index; missing description renders no excerpt
export const MissingMetadata: StoryObj = {
    ...results(
        'treasury',
        [],
        [],
        {tab: 'referenda'},
        [],
        [
            referendumAt(7, null, {
                description: 'Adjust treasury spend period on mainnet.',
                track: {id: '0', name: 'root'},
                status: 'Rejected',
            }),
            referendumAt(6, 'Treasury spending cap update', {
                description: null,
                track: {id: '32', name: 'big_spender'},
                decidingSince: null,
            }),
        ]
    ),
    play: async ({canvas, canvasElement}) => {
        expect(canvas.getByText('[Root] Referendum #7')).toBeVisible()
        const rows = refRows(canvasElement)
        expect(rows[0].querySelector('p')).not.toBeNull()
        expect(rows[1].querySelector('p')).toBeNull()
        expectFits(...rows)
    },
}

export const EnactmentFailureStatus: StoryObj = {
    ...results(
        'upgrade',
        [],
        [],
        {tab: 'referenda'},
        [],
        [
            referendumAt(22, 'Enactment upgrade failed', {
                track: {id: '0', name: 'root'},
                status: 'Approved',
                timeline: [{name: 'Scheduler.Dispatched', error: 'Module(0, 2)'}],
            }),
            referendumAt(21, 'Upgrade call unavailable', {
                track: {id: '0', name: 'root'},
                status: 'Approved',
                timeline: [{name: 'Scheduler.CallUnavailable'}],
            }),
            referendumAt(20, 'Upgrade permanently overweight', {
                track: {id: '20', name: 'referendum_canceller'},
                status: 'Approved',
                timeline: [{name: 'Scheduler.PermanentlyOverweight'}],
            }),
        ]
    ),
    play: async ({canvasElement}) => {
        const rows = refRows(canvasElement)
        expect(rows).toHaveLength(3)
        const splits = [...canvasElement.querySelectorAll('[data-slot="status-tag-split"]')]
        expect(splits).toHaveLength(3)
        expect(splits.map(s => s.textContent)).toEqual(['ApprovedExec failed', 'ApprovedCall unavailable', 'ApprovedPermanently overweight'])
        expectFits(...rows)
    },
}

export const LongTitles: StoryObj = {
    ...results(
        'treasury',
        [],
        [],
        {tab: 'referenda'},
        [],
        [
            referendumAt(25, 'Comprehensive multi-quarter treasury allocation framework covering developer grants, security audits, infrastructure maintenance, and regional community events', {
                description: 'Detailed budget breakdown with milestone verification and public treasury reporting requirements across every spending track.',
                track: {id: '32', name: 'big_spender'},
            }),
            referendumAt(24, 'superlongcontinuousreferendumtitlewithoutanyspacestotesthownarrowscreensclipthetreasurykeyword', {
                description: 'Another proposal mentioning treasury parameters without breaking out of its card container.',
                track: {id: '2', name: 'wish_for_change'},
                status: 'TimedOut',
            }),
        ]
    ),
    play: async ({canvasElement}) => expectFits(...refRows(canvasElement)),
}
