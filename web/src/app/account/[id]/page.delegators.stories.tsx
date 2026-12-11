import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import type {DelegationRow} from '@/lib/gql'
import {ss58Encode} from '@/lib/ss58'
import {CONVICTIONS, delegatedAt, delegatedFrom, delegatedOnTracks, delegationAction, delegationActionRows, delegationActionsOf, MAX_U128, ME, SUBJECT, TRACKS} from '../../../../../mock/fixtures/accounts.js'
import {chainInfo, HEAD, numn, paged, PEOPLE, person, weigh} from '../../../../../mock/fixtures.js'
import {all, cardsFit, columnTexts, expectPagersFit, filterOptions} from '../../../../.storybook/fit'
import {lastPage, pageMeta, pageStory} from '../../../../.storybook/page'
import AccountPage from './page'
import {wellKnown, build, story, voting, summaries, viewOptions, activePage, pagerHrefs} from './page.stories.helpers'

export default {title: 'Pages/Account/Governance | Delegators', ...pageMeta(AccountPage), decorators: [wellKnown]}

const rootAndUpgrade = [...delegatedOnTracks(PEOPLE[1], TRACKS.slice(0, 2), numn(1_000)), ...delegatedOnTracks(PEOPLE[2], TRACKS.slice(0, 1), numn(500))]

const delegatorsTable = (root: HTMLElement) => within(root).getByRole('columnheader', {name: 'Delegated from'}).closest('table')!
const delegatorsShown = (root: HTMLElement) => columnTexts(delegatorsTable(root), 'Delegated from')

// where each sortable heading of the delegator list leads, and which one shows an arrow pointing a way
const sortHeads = (root: HTMLElement) => {
    const head = within(root).getByRole('columnheader', {name: 'Delegated from'}).closest('tr')!
    return Object.fromEntries(
        within(head)
            .getAllByRole('link')
            .map(a => {
                const q = new URL(a.getAttribute('href')!, 'http://x').searchParams
                return [a.textContent, [q.get('sort'), q.get('order'), a.querySelector('.lucide-arrow-down') ? 'down' : a.querySelector('.lucide-arrow-up') ? 'up' : null]]
            })
    )
}

export const One: StoryObj = {
    ...story({delegationsIn: delegatedOnTracks(PEOPLE[1], TRACKS.slice(0, 1), numn(1_000))}, {tab: 'delegators'}),
    play: async ({canvasElement}) => expect(delegatorsShown(canvasElement)).toEqual(['Orbit Labs']),
}

// the summary above the list, capital biggest first by default, numeric track-ID
// options with mixed non-zero/zero counts, and the 2-option view switcher
export const Delegators: StoryObj = {
    ...story({delegationsIn: rootAndUpgrade}, {tab: 'delegators'}),
    play: async ({canvasElement}) => {
        expect(within(canvasElement).getByRole('columnheader', {name: 'Delegated from'})).toBeInTheDocument()
        expect(summaries(canvasElement)).toHaveLength(1)
        expect(viewOptions(canvasElement, 'Delegators view')).toEqual([
            ['Delegators', {tab: 'delegators'}, 'page'],
            ['Tracks', {tab: 'delegators', view: 'tracks'}, null],
        ])
        expect(await filterOptions(canvasElement, 'Track')).toEqual([
            '[All 3]',
            'Root 2',
            'Runtime Upgrade 1',
            'Wish For Change 0',
            'Identity Admin 0',
            'Referendum Canceller 0',
            'Referendum Killer 0',
            'Small Spender 0',
            'Medium Spender 0',
            'Big Spender 0',
        ])
        expect(sortHeads(canvasElement)).toEqual({
            Conviction: ['conviction', 'desc', null],
            Capital: ['capital', 'asc', 'down'],
            Votes: ['votes', 'desc', null],
            Since: ['since', 'desc', null],
        })
    },
}

const SPENDERS = TRACKS.filter(t => t.name.endsWith('_spender'))
const manyDelegators = delegatedFrom(20, SPENDERS)
const manyCounts = {tracks: {30: 18, 31: 15, 32: 12}}

export const DelegatorsMany: StoryObj = {
    ...story({delegationsIn: manyDelegators, counts: manyCounts}, {tab: 'delegators'}),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(activePage(canvasElement)).toBe('1')
        expect(pagerHrefs(canvasElement).length).toBeGreaterThan(0)
        expectPagersFit(canvasElement)
    }),
}

export const Page2: StoryObj = {
    ...story({delegationsIn: manyDelegators, counts: manyCounts}, {tab: 'delegators', page: '2'}),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(activePage(canvasElement)).toBe('2')
        expectPagersFit(canvasElement)
    }),
}

export const LastPage: StoryObj = {
    ...story({delegationsIn: manyDelegators, counts: manyCounts}, {tab: 'delegators', page: lastPage(45)}),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(activePage(canvasElement)).toBe('3')
        expectPagersFit(canvasElement)
    }),
}

export const EmptyPastLastPage: StoryObj = {
    ...pageStory(
        {
            ...build({delegationsIn: manyDelegators, counts: manyCounts}),
            delegations: paged(manyDelegators),
        },
        {params: {id: SUBJECT}, searchParams: {tab: 'delegators', page: '99'}}
    ),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('No delegations yet.')).toBeVisible()
        expectPagersFit(canvasElement)
    }),
}

// unrecognised sort and order query values fall back to default Capital descending
export const InvalidSortFallback: StoryObj = {
    ...story({delegationsIn: rootAndUpgrade}, {tab: 'delegators', sort: 'bogus', order: 'bogus'}),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(sortHeads(canvasElement)).toEqual({
            Conviction: ['conviction', 'desc', null],
            Capital: ['capital', 'asc', 'down'],
            Votes: ['votes', 'desc', null],
            Since: ['since', 'desc', null],
        })
    }),
}

// u128 max capital and votes stay inside DelegateTile across every viewport width
export const ExtremeDelegateTile: StoryObj = {
    ...story({delegationsIn: delegatedOnTracks(PEOPLE[7], TRACKS.slice(0, 2), MAX_U128)}, {tab: 'delegators'}),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(summaries(canvasElement)).toHaveLength(1)
        expect(delegatorsShown(canvasElement)).toHaveLength(2)
    }),
}

interface WhoClause {
    id_eq?: string
    OR?: {identityDisplay_containsInsensitive?: string}[]
}

interface DelegInWhere {
    track?: {id_eq?: string}
    who?: WhoClause
}

const matchDelegIn = (list: DelegationRow[], where?: DelegInWhere) =>
    list.filter(d => {
        if (where?.track?.id_eq != null && d.track.id !== where.track.id_eq) return false
        const who = where?.who
        if (who == null) return true
        if (who.id_eq != null) return d.who!.id === who.id_eq
        return (d.who!.identityDisplay ?? '').toLowerCase().includes(who.OR![0].identityDisplay_containsInsensitive!.toLowerCase())
    })

// the delegator list answering track and search clauses across both rows and per-track counts
const filtered = (searchParams: Record<string, string>) =>
    pageStory(
        {
            ...build({delegationsIn: rootAndUpgrade}),
            delegations: ({where}: {where?: DelegInWhere}) => matchDelegIn(rootAndUpgrade, where),
            delegationsConnection: ({where}: {where?: DelegInWhere}) => ({totalCount: matchDelegIn(rootAndUpgrade, where).length}),
        },
        {params: {id: SUBJECT}, searchParams: {tab: 'delegators', ...searchParams}}
    )

// a whole SS58 address finds the one delegator, its single Root delegation
export const SearchAddress: StoryObj = {
    ...filtered({q: ss58Encode(PEOPLE[2].id, chainInfo.ss58)}),
    play: async ({canvasElement}) => {
        expect(within(canvasElement).getByPlaceholderText('Search address or identity')).toHaveValue(ss58Encode(PEOPLE[2].id, chainInfo.ss58))
        expect(delegatorsShown(canvasElement)).toHaveLength(1)
        expect(columnTexts(delegatorsTable(canvasElement), 'Capital')).toEqual(['500 NUMN'])
    },
}

// a 32-byte 0x hex account id matches case-insensitively through accountSearch
const HEX_UPPER = PEOPLE[2].id.slice(0, 2) + PEOPLE[2].id.slice(2).toUpperCase()

export const SearchHex: StoryObj = {
    ...filtered({q: HEX_UPPER}),
    play: async ({canvasElement}) => {
        expect(within(canvasElement).getByPlaceholderText('Search address or identity')).toHaveValue(HEX_UPPER)
        expect(delegatorsShown(canvasElement)).toHaveLength(1)
        expect(columnTexts(delegatorsTable(canvasElement), 'Capital')).toEqual(['500 NUMN'])
    },
}

// any other text matches identity names, Orbit Labs on both its tracks
export const SearchName: StoryObj = {
    ...filtered({q: 'orbit'}),
    play: async ({canvasElement}) => expect(delegatorsShown(canvasElement)).toEqual(['Orbit Labs', 'Orbit Labs']),
}

// a search nobody answers says so rather than showing an empty table
export const SearchNoMatch: StoryObj = {
    ...filtered({q: 'nobody'}),
    play: async ({canvas}) => expect(canvas.getByText('No matching delegations.')).toBeInTheDocument(),
}

// votes smallest first reaches the query as votes_ASC, its heading turns it back and capital goes home to the default
export const SortVotesAscending: StoryObj = {
    ...pageStory(
        {
            ...build({delegationsIn: rootAndUpgrade}),
            delegations: ({orderBy}: {orderBy: string[]}) => (orderBy?.[0] === 'votes_ASC' ? [...rootAndUpgrade].reverse() : rootAndUpgrade),
        },
        {params: {id: SUBJECT}, searchParams: {tab: 'delegators', sort: 'votes', order: 'asc'}}
    ),
    play: async ({canvasElement}) => {
        expect(sortHeads(canvasElement)).toEqual({
            Conviction: ['conviction', 'desc', null],
            Capital: [null, null, null],
            Votes: ['votes', 'desc', 'up'],
            Since: ['since', 'desc', null],
        })
        expect(columnTexts(delegatorsTable(canvasElement), 'Capital')).toEqual(['500 NUMN', '1,000 NUMN', '1,000 NUMN'])
    },
}

// a delegator each at None, Locked1x and Locked6x, and the order a strongest-first query hands them back in
const AT_LEVELS = delegatedAt(['None', 'Locked1x', 'Locked6x'])
const strongestFirst = [...AT_LEVELS].sort((a, b) => CONVICTIONS.indexOf(b.conviction) - CONVICTIONS.indexOf(a.conviction))

// conviction strongest first reaches the query as the numeric level, so None sits below Locked1x
export const SortConviction: StoryObj = {
    ...pageStory(
        {
            ...build({delegationsIn: AT_LEVELS}),
            delegations: ({orderBy}: {orderBy: string[]}) => (orderBy?.[0] === 'convictionLevel_DESC' ? strongestFirst : AT_LEVELS),
        },
        {params: {id: SUBJECT}, searchParams: {tab: 'delegators', sort: 'conviction'}}
    ),
    play: async ({canvasElement}) => {
        expect(sortHeads(canvasElement)).toEqual({
            Conviction: ['conviction', 'asc', 'down'],
            Capital: [null, null, null],
            Votes: ['votes', 'desc', null],
            Since: ['since', 'desc', null],
        })
        expect(columnTexts(delegatorsTable(canvasElement), 'Conviction')).toEqual(['6x', '1x', '0.1x'])
    },
}

// since newest first reaches the query as block_DESC
const AT_BLOCKS = delegatedAt(['Locked1x', 'Locked2x', 'Locked3x']).map((d: DelegationRow, i: number) => ({...d, block: HEAD - (3 - i) * 1_000}))
const newestFirst = [...AT_BLOCKS].sort((a, b) => b.block - a.block)

export const SortSince: StoryObj = {
    ...pageStory(
        {
            ...build({delegationsIn: AT_BLOCKS}),
            delegations: ({orderBy}: {orderBy: string[]}) => (orderBy?.[0] === 'block_DESC' ? newestFirst : AT_BLOCKS),
        },
        {params: {id: SUBJECT}, searchParams: {tab: 'delegators', sort: 'since'}}
    ),
    play: async ({canvasElement}) => {
        expect(sortHeads(canvasElement)).toEqual({
            Conviction: ['conviction', 'desc', null],
            Capital: [null, null, null],
            Votes: ['votes', 'desc', null],
            Since: ['since', 'asc', 'down'],
        })
        expect(columnTexts(delegatorsTable(canvasElement), 'Since')).toEqual(['#999,000', '#998,000', '#997,000'])
    },
}

// a Track filter narrows the table to that track while keeping every track's count
export const TrackFilter: StoryObj = {
    ...story({delegationsIn: manyDelegators, counts: {tracks: {30: 26, 31: 15, 32: 12}}}, {tab: 'delegators', dtrack: '30'}),
    play: async ({canvasElement}) => {
        expect((await filterOptions(canvasElement, 'Track'))!.filter(o => o.startsWith('['))).toEqual(['[Small Spender 26]'])
        const tracks = columnTexts(delegatorsTable(canvasElement), 'Track')
        expect(tracks).toHaveLength(7)
        expect(tracks.every(t => t === 'Small Spender')).toBe(true)
    },
}

// a link to a track nobody delegates on any more picks that track at 0
export const TrackFilterEmpty: StoryObj = {
    ...story({delegationsIn: manyDelegators, counts: manyCounts}, {tab: 'delegators', dtrack: '0'}),
    play: async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('No matching delegations.')).toBeInTheDocument()
        expect(await filterOptions(canvasElement, 'Track')).toEqual(['All 45', '[Root 0]', 'Runtime Upgrade 0', 'Wish For Change 0', 'Identity Admin 0', 'Referendum Canceller 0', 'Referendum Killer 0', 'Small Spender 18', 'Medium Spender 15', 'Big Spender 12'])
    },
}

// an unknown dtrack falls back to All and leaves the list unfiltered
export const TrackFilterInvalid: StoryObj = {
    ...story({delegationsIn: rootAndUpgrade}, {tab: 'delegators', dtrack: '999'}),
    play: async ({canvasElement}) => {
        expect((await filterOptions(canvasElement, 'Track'))!.filter(o => o.startsWith('['))).toEqual(['[All 3]'])
        expect(delegatorsShown(canvasElement)).toHaveLength(3)
    },
}

// combining dtrack, search, and non-default sort narrows per-track counts by q and preserves params across sort and pager links
export const CombinedTrackAndSearch: StoryObj = {
    ...filtered({dtrack: '0', q: 'orbit', sort: 'votes', order: 'asc'}),
    play: async ({canvasElement}) => {
        expect(await filterOptions(canvasElement, 'Track')).toEqual([
            'All 2',
            '[Root 1]',
            'Runtime Upgrade 1',
            'Wish For Change 0',
            'Identity Admin 0',
            'Referendum Canceller 0',
            'Referendum Killer 0',
            'Small Spender 0',
            'Medium Spender 0',
            'Big Spender 0',
        ])
        expect(delegatorsShown(canvasElement)).toEqual(['Orbit Labs'])
        expect(columnTexts(delegatorsTable(canvasElement), 'Track')).toEqual(['Root'])
        const headLinks = within(within(canvasElement).getByRole('columnheader', {name: 'Delegated from'}).closest('tr')!).getAllByRole('link')
        for (const a of headLinks) {
            const q = new URL(a.getAttribute('href')!, 'http://x').searchParams
            expect(q.get('dtrack')).toBe('0')
            expect(q.get('q')).toBe('orbit')
        }
        const urls = pagerHrefs(canvasElement).map(h => new URL(h, 'http://x').searchParams)
        expect(urls.length).toBeGreaterThan(0)
        expect(urls.every(q => q.get('tab') === 'delegators' && q.get('dtrack') === '0' && q.get('q') === 'orbit' && q.get('sort') === 'votes' && q.get('order') === 'asc')).toBe(true)
    },
}

// all 9 tracks in numeric ID order cycling through every conviction multiplier
const everyTrackAndConviction = TRACKS.map((track, i) => {
    const conviction = CONVICTIONS[i % CONVICTIONS.length]
    const balance = numn(1_000 * (i + 1) + 0.5)
    return {
        ...delegatedOnTracks(person(1), [track], balance)[0],
        id: `track-conviction-${i}`,
        conviction,
        votes: String(weigh(balance, conviction)),
    }
})

export const EveryTrackAndConviction: StoryObj = {
    ...story({delegationsIn: everyTrackAndConviction}, {tab: 'delegators'}),
    play: async ({canvasElement}) => {
        const table = delegatorsTable(canvasElement)
        expect(columnTexts(table, 'Track')).toEqual([
            'Root',
            'Runtime Upgrade',
            'Wish For Change',
            'Identity Admin',
            'Referendum Canceller',
            'Referendum Killer',
            'Small Spender',
            'Medium Spender',
            'Big Spender',
        ])
        expect(columnTexts(table, 'Conviction')).toEqual(['0.1x', '1x', '2x', '3x', '4x', '5x', '6x', '0.1x', '1x'])
        expect(columnTexts(table, 'Votes')).toEqual(['100.05 NUMN', '2,000.5 NUMN', '6,001 NUMN', '12,001.5 NUMN', '20,002 NUMN', '30,002.5 NUMN', '42,003 NUMN', '800.05 NUMN', '9,000.5 NUMN'])
    },
}

// --- Tracks view ---

const tracksTable = (root: HTMLElement) => within(root).getByRole('columnheader', {name: 'Delegators'}).closest('table')!

// one delegator on one track with no incoming history, so the view switcher lists Delegators and Tracks only
export const TracksOne: StoryObj = {
    ...story({delegationsIn: delegatedOnTracks(PEOPLE[1], TRACKS.slice(0, 1), numn(5_000))}, {tab: 'delegators', view: 'tracks'}),
    play: async ({canvasElement}) => {
        expect(viewOptions(canvasElement, 'Delegators view')).toEqual([
            ['Delegators', {tab: 'delegators'}, null],
            ['Tracks', {tab: 'delegators', view: 'tracks'}, 'page'],
        ])
        const table = tracksTable(canvasElement)
        expect(columnTexts(table, 'Track')).toEqual(['Root'])
        expect([columnTexts(table, 'Delegators'), columnTexts(table, 'Capital'), columnTexts(table, 'Votes')]).toEqual([['1'], ['5,000 NUMN'], ['15,000 NUMN']])
    },
}

const EVERY_TRACK = ['Root', 'Runtime Upgrade', 'Wish For Change', 'Identity Admin', 'Referendum Canceller', 'Referendum Killer', 'Small Spender', 'Medium Spender', 'Big Spender']
const allTracksWithTwoOnRoot = [...delegatedOnTracks(PEOPLE[1], TRACKS, numn(5_000)), ...delegatedOnTracks(PEOPLE[2], TRACKS.slice(0, 1), numn(1_500))]

// two delegators aggregated on Root beside all 9 tracks in numeric ID order,
// deduplicated DelegateTile capital, dtrack drill-down links, and the 3-option view switcher
export const TracksEveryTrack: StoryObj = {
    ...story(
        {delegationsIn: allTracksWithTwoOnRoot, delegationActions: [delegationAction(0, {who: PEOPLE[1], target: ME})]},
        {tab: 'delegators', view: 'tracks'}
    ),
    play: async ({canvasElement}) => {
        expect(within(canvasElement).queryByRole('columnheader', {name: 'Delegated from'})).toBeNull()
        expect(summaries(canvasElement)).toEqual([{Tracks: '9', Delegators: '2', Capital: '6,500 NUMN', 'Max delegations': '19.5K NUMN'}])
        expect(viewOptions(canvasElement, 'Delegators view')).toEqual([
            ['Delegators', {tab: 'delegators'}, null],
            ['Tracks', {tab: 'delegators', view: 'tracks'}, 'page'],
            ['History', {tab: 'delegators', view: 'history'}, null],
        ])
        const table = tracksTable(canvasElement)
        expect(columnTexts(table, 'Track')).toEqual(EVERY_TRACK)
        expect(columnTexts(table, 'Delegators')).toEqual(['2', '1', '1', '1', '1', '1', '1', '1', '1'])
        expect(columnTexts(table, 'Capital')).toEqual(['6,500 NUMN', ...Array(8).fill('5,000 NUMN')])
        expect(columnTexts(table, 'Votes')).toEqual(['19,500 NUMN', ...Array(8).fill('15,000 NUMN')])
        const params = within(table)
            .getAllByRole('link')
            .map(a => new URL(a.getAttribute('href')!, 'http://x').searchParams)
        expect(params.map(q => [q.get('tab'), q.get('dtrack')])).toEqual(TRACKS.map(t => ['delegators', t.id]))
    },
}

// --- History view ---

// thirty delegations into the account beside twelve out of it
const bothSidesHistory = [...delegationActionsOf(12, 'out'), ...delegationActionsOf(30, 'in')]

export const HistoryOne: StoryObj = {
    ...story({account: voting(numn(1_000.5)), delegationActions: [delegationAction(0, {who: person(1), target: ME})]}, {tab: 'delegators', view: 'history'}),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(columnTexts(canvasElement, 'Action')).toHaveLength(1)
    }),
}

// both methods into the account and a same-block undone delegation, with no standing
// delegators so DelegateTile and the Delegators view switcher stay hidden
export const HistoryEveryCase: StoryObj = {
    ...story({account: voting(numn(3_000.5)), delegationActions: delegationActionRows()}, {tab: 'delegators', view: 'history'}),
    play: async ({canvasElement}) => {
        expect(summaries(canvasElement)).toEqual([])
        expect(within(canvasElement).queryByRole('navigation', {name: 'Delegators view'})).toBeNull()
        const verbs = columnTexts(canvasElement, 'Action').map(t => t!.match(/^(Delegated|Undelegated) (to|from|by)/)![0])
        expect(verbs).toEqual(['Delegated by', 'Undelegated by', 'Delegated by'])
        expect(columnTexts(canvasElement, 'Amount').at(-1)).toBe('—')
        expect(columnTexts(canvasElement, 'Conviction').at(-1)).toBe('—')
    },
}

// standing delegators keep DelegateTile and the 3-option Delegators view switcher above History
export const HistoryWithStandingDelegators: StoryObj = {
    ...story({account: voting(numn(3_000.5)), delegationsIn: delegatedFrom(2), delegationActions: delegationActionRows()}, {tab: 'delegators', view: 'history'}),
    play: async ({canvasElement}) => {
        expect(summaries(canvasElement)).toHaveLength(1)
        expect(viewOptions(canvasElement, 'Delegators view')).toEqual([
            ['Delegators', {tab: 'delegators'}, null],
            ['Tracks', {tab: 'delegators', view: 'tracks'}, null],
            ['History', {tab: 'delegators', view: 'history'}, 'page'],
        ])
        const verbs = columnTexts(canvasElement, 'Action').map(t => t!.match(/^(Delegated|Undelegated) (to|from|by)/)![0])
        expect(verbs).toEqual(['Delegated by', 'Undelegated by', 'Delegated by'])
        const urls = pagerHrefs(canvasElement).map(h => new URL(h, 'http://x').searchParams)
        expect(urls.length).toBeGreaterThan(0)
        expect(urls.every(q => q.get('tab') === 'delegators' && q.get('view') === 'history')).toBe(true)
    },
}

export const HistoryMany: StoryObj = {
    ...story({account: voting(numn(3_000.5)), delegationActions: bothSidesHistory}, {tab: 'delegators', view: 'history'}),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(activePage(canvasElement)).toBe('1')
        expect(columnTexts(canvasElement, 'Action')).toHaveLength(20)
        expectPagersFit(canvasElement)
    }),
}

export const HistoryPage2: StoryObj = {
    ...story({account: voting(numn(3_000.5)), delegationActions: bothSidesHistory}, {tab: 'delegators', view: 'history', page: '2'}),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(activePage(canvasElement)).toBe('2')
        expect(columnTexts(canvasElement, 'Action')).toHaveLength(10)
        expectPagersFit(canvasElement)
    }),
}
