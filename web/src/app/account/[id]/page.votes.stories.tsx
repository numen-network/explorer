import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {shortAddr} from '@/components/AddressText'
import type {DelegatedVoteRow} from '@/lib/gql'
import {ss58Encode} from '@/lib/ss58'
import {
    delegatedVote,
    delegatedVoteAction,
    delegatedVoteActionRows,
    delegatedVoteOut,
    MAX_U128,
    poll,
    SUBJECT,
    TRACKS,
    vote,
    voteAction,
    voteActionRows,
    voteRows,
} from '../../../../../mock/fixtures/accounts.js'
import {chainInfo, HEAD, numn, paged, PEOPLE, person} from '../../../../../mock/fixtures.js'
import {all, cardsFit, columnTexts, expectFits, expectPagersFit, filterChips, filterOptions, tooltipsInView} from '../../../../.storybook/fit'
import {lastPage, pageMeta, pageStory} from '../../../../.storybook/page'
import AccountPage from './page'
import {wellKnown, build, story, voting, votingTile, recordLegend, recordTip, RECORD_LEGEND, viewOptions, activePage, pagerHrefs, type Spec} from './page.stories.helpers'

export default {title: 'Pages/Account/Governance | Votes', ...pageMeta(AccountPage), decorators: [wellKnown]}

// --- Direct votes ---

// a direct-only account has a single vote view and hides the view switcher
export const DirectOne: StoryObj = {
    ...story({account: voting(numn(1_000)), votes: [vote(0)]}, {tab: 'votes'}),
    play: async ({canvasElement}) => {
        expect(columnTexts(canvasElement, 'Referendum')).toHaveLength(1)
        expect(within(canvasElement).queryByRole('navigation', {name: 'Votes view'})).toBeNull()
    },
}

const manyVotes = [...voteRows(), ...Array.from({length: 35}, (_, i) => vote(i + 10, {referendum: poll(47 - i, 'Ongoing', null)}))]

const expectPagedView = (page: string, expectedRows: number) =>
    all(cardsFit, async ({canvasElement}) => {
        expect(activePage(canvasElement)).toBe(page)
        expect(columnTexts(canvasElement, 'Referendum')).toHaveLength(expectedRows)
        expect(pagerHrefs(canvasElement).length).toBeGreaterThan(0)
        expectPagersFit(canvasElement)
    })

export const DirectMany: StoryObj = {
    ...story({account: voting(numn(250_000)), votes: manyVotes}, {tab: 'votes'}),
    play: expectPagedView('1', 20),
}

export const DirectPage2: StoryObj = {
    ...story({account: voting(numn(250_000)), votes: manyVotes}, {tab: 'votes', page: '2'}),
    play: expectPagedView('2', 20),
}

export const DirectLastPage: StoryObj = {
    ...story({account: voting(numn(250_000)), votes: manyVotes}, {tab: 'votes', page: lastPage(manyVotes.length)}),
    play: expectPagedView('3', 5),
}

export const DirectEmptyPastLastPage: StoryObj = {
    ...story({account: voting(numn(250_000)), votes: manyVotes}, {tab: 'votes', page: '99'}),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(within(canvasElement).getByRole('table').querySelector('tbody td')!.textContent).toBe('None')
        expectPagersFit(canvasElement)
    }),
}

// votes cast in one block list the newest referendum first, #10 between #11 and #9
export const DirectInOneBlock: StoryObj = {
    ...story({account: voting(numn(3_000)), votes: [11, 10, 9].map((index, i) => vote(i, {block: HEAD - 500, referendum: poll(index, 'Ongoing', null)}))}, {tab: 'votes'}),
    play: async ({canvasElement}) => expect(columnTexts(canvasElement, 'Referendum').map(t => t!.split(' · ')[0])).toEqual(['#11', '#10', '#9']),
}

// nine standing votes over 14 referenda open in the window, the removed #8 left out
export const Summary: StoryObj = {
    ...story({account: voting(numn(250_000)), votes: voteRows(), counts: {referenda: 14}}, {tab: 'votes'}),
    play: all(cardsFit, async ({canvasElement}) => {
        const tile = votingTile(canvasElement)
        expect(Object.keys(tile)).toEqual(['Referenda', 'Participation (180d)', 'Votes'])
        expect(tile).toEqual({
            Referenda: {total: '9', Direct: ['9', '100.00%'], Delegated: ['0', '0.00%']},
            'Participation (180d)': {total: '64.28%', Direct: ['64.28%'], Delegated: ['0.00%']},
            Votes: {total: '≈1.53M NUMN', Direct: ['≈1.53M NUMN', '100.00%'], Received: ['0 NUMN', '0.00%'], Delegated: ['0 NUMN', '0.00%']},
        })
    }),
}

// the account votes itself, carries delegations and delegates on other tracks
export const SummaryEveryRole: StoryObj = {
    ...story(
        {
            account: voting(numn(1_000)),
            votes: [vote(0)],
            delegatedVotes: [delegatedVote(6, 'Locked3x', 1_500, PEOPLE[1])],
            delegatedVotesOut: [delegatedVoteOut(1, 'Ongoing'), delegatedVoteOut(2, 'Ongoing')],
            refs: [PEOPLE[1]],
            counts: {referenda: 4},
        },
        {tab: 'votes'}
    ),
    play: async ({canvasElement}) =>
        expect(votingTile(canvasElement)).toEqual({
            Votes: {total: '35.5K NUMN', Direct: ['1,000 NUMN', '2.81%'], Received: ['4,500 NUMN', '12.67%'], Delegated: ['30K NUMN', '84.50%']},
            Referenda: {total: '3', Direct: ['1', '33.33%'], Delegated: ['2', '66.66%']},
            'Participation (180d)': {total: '75.00%', Direct: ['25.00%'], Delegated: ['50.00%']},
        }),
}

// a window opening past the first seen block keeps direct and delegated votes
// cast before it in Referenda and out of the 180d rate
export const SummaryWindowFromHead: StoryObj = {
    ...pageStory(
        build({
            account: voting(numn(1_000)),
            votes: [vote(0), vote(1, {block: 700_000, referendum: poll(1, 'Approved', 720_000)})],
            delegatedVotesOut: [delegatedVoteOut(2, 'Ongoing'), delegatedVoteOut(3, 'Approved', {block: 700_000, referendum: poll(3, 'Approved', 720_000)})],
            counts: {referenda: 8},
            windowBlock: 740_800,
        }),
        {params: {id: SUBJECT}, searchParams: {tab: 'votes'}}
    ),
    play: async ({canvasElement}) =>
        expect(votingTile(canvasElement)).toMatchObject({
            Referenda: {total: '4', Direct: ['2', '50.00%'], Delegated: ['2', '50.00%']},
            'Participation (180d)': {total: '25.00%', Direct: ['12.50%'], Delegated: ['12.50%']},
        }),
}

// the account's first seen block opens the window when it is the later one
export const SummaryWindowFromFirstSeen: StoryObj = {
    ...story({account: voting(numn(1_000)), votes: [vote(0), vote(1, {block: 400_000, referendum: poll(1, 'Approved', 450_000)})], counts: {referenda: 2}}, {tab: 'votes'}),
    play: async ({canvasElement}) => expect(votingTile(canvasElement)).toMatchObject({Referenda: {total: '2'}, 'Participation (180d)': {total: '50.00%'}}),
}

// standing votes predating the 180d window leave 0.00% participation and a full rest bar when referenda are open
export const SummaryZeroRecentParticipation: StoryObj = {
    ...pageStory(
        build({account: voting(numn(1_000)), votes: [vote(0, {block: 700_000, referendum: poll(0, 'Approved', 720_000)})], counts: {referenda: 4}, windowBlock: 740_800}),
        {params: {id: SUBJECT}, searchParams: {tab: 'votes'}}
    ),
    play: async ({canvasElement}) => {
        expect(votingTile(canvasElement)).toMatchObject({
            Referenda: {total: '1', Direct: ['1', '100.00%'], Delegated: ['0', '0.00%']},
            'Participation (180d)': {total: '0.00%', Direct: ['0.00%'], Delegated: ['0.00%']},
        })
        const bars = within(canvasElement).getByRole('region', {name: 'Participation (180d)'}).querySelectorAll('i')
        expect(bars).toHaveLength(1)
        expect(bars[0]).toHaveClass('bg-border')
    },
}

// every direct and delegated vote taken off and no referendum open since, so there is no rate to give
export const SummaryNoOpenReferenda: StoryObj = {
    ...story(
        {
            account: voting('0'),
            votes: [vote(0, {removed: true, referendum: poll(6, 'Rejected', HEAD - 100)})],
            delegatedVotesOut: [delegatedVoteOut(0, 'Rejected', {removed: true, referendum: poll(0, 'Rejected', HEAD - 100)})],
            counts: {referenda: 0},
        },
        {tab: 'votes'}
    ),
    play: async ({canvasElement}) =>
        expect(votingTile(canvasElement)).toEqual({
            Votes: {total: '0 NUMN', Direct: ['0 NUMN', '—'], Received: ['0 NUMN', '—'], Delegated: ['0 NUMN', '—']},
            Referenda: {total: '0', Direct: ['0', '—'], Delegated: ['0', '—']},
            'Participation (180d)': {total: '—', Direct: ['—'], Delegated: ['—']},
        }),
}

// direct votes, received delegations, delegated votes (named and address-only),
// exact unlock boundaries at HEAD vs HEAD + 1, no-vote cells, and the two-line legend
const recordVotes = voteRows().map(v =>
    v.referendum.index === 0 ? {...v, lockedUntil: HEAD} : v.referendum.index === 3 ? {...v, lockedUntil: HEAD + 1} : v.referendum.index === 4 ? {...v, unlockedAt: 800_000} : v
)

export const Record: StoryObj = {
    ...story(
        {
            account: voting(numn(250_000)),
            votes: recordVotes,
            delegatedVotes: [delegatedVote(6, 'Locked3x', 1_500, PEOPLE[1]), delegatedVote(6, 'None', 2_000, PEOPLE[2])],
            delegatedVotesOut: [12, 13, 14, 15, 16, 17].map(i => delegatedVoteOut(i, 'Ongoing', {aye: i % 3 !== 0, voter: i === 14 ? PEOPLE[2] : PEOPLE[1]})),
            refs: [PEOPLE[1], PEOPLE[2]],
            referenda: Array.from({length: 20}, (_, index) => recordVotes.find(v => v.referendum.index === index)?.referendum ?? {index, title: `Referendum ${index} title`}),
            counts: {referenda: 20},
        },
        {tab: 'votes'}
    ),
    play: all(cardsFit, tooltipsInView, async ({canvasElement}) => {
        expect(recordLegend(canvasElement)).toEqual(RECORD_LEGEND)
        const tip = await recordTip(canvasElement)
        expect([6, 9, 11].map(tip)).toEqual([
            {
                head: '#6 · Fund the Q4 explorer roadmap',
                Track: 'Small Spender',
                Status: 'Deciding',
                Vote: 'Aye',
                Conviction: '1x',
                Capital: '1,000 NUMN',
                Votes: '1,000 NUMN',
                Block: '#999,500',
                'Received votes': {Votes: '4,700 NUMN', Delegators: '2', Capital: '3,500 NUMN'},
            },
            {head: '#9 · Referendum 9 title', Track: 'Root', Status: 'Confirming', Vote: 'Split', Conviction: '0.1x', Aye: '4,000 NUMN', Nay: '1,500 NUMN', Votes: '550 NUMN', Block: '#999,000'},
            {
                head: '#11 · Referendum 11 title',
                Track: 'Wish For Change',
                Status: 'Timed out',
                Vote: 'Abstain',
                Conviction: '0.1x',
                Aye: '100 NUMN',
                Nay: '100 NUMN',
                Abstain: '9,800 NUMN',
                Votes: '1,000 NUMN',
                Block: '#997,000',
                Unlocks: '#520,960 · Unlockable',
            },
        ])
        expect([0, 3, 1, 4].map(i => tip(i).Unlocks)).toEqual(['#1,000,000 · Unlockable', '#1,000,001 · in 10s', '#2,478,720 · in 5mo 21d', '#800,000 · Unlocked'])
        expect(tip(10)['Received votes']).toBeUndefined()
        expect(tip(5)).toEqual({head: '#5 · Referendum 5 title', Track: 'Referendum Killer', Status: 'Deciding', Vote: 'No vote'})
        expect(tip(12)).toEqual({
            head: '#12 · Referendum 12 title',
            Track: 'Identity Admin',
            Status: 'Deciding',
            Vote: 'Nay',
            Delegate: 'Orbit Labs',
            Conviction: '3x',
            Capital: '5,000 NUMN',
            Votes: '15K NUMN',
            Block: '#993,500',
        })
        expect([13, 14, 19].map(i => tip(i).Vote)).toEqual(['Aye', 'Aye', 'No vote'])
        expect(tip(13).Delegate).toBe('Orbit Labs')
        expect(tip(14).Delegate).toBe(shortAddr(ss58Encode(PEOPLE[2].id, chainInfo.ss58)))
    }),
}

// the delegated votes a referendum counts reach the account's standard vote
// there, and its panel names who delegated
export const DirectWithReceivedDelegations: StoryObj = {
    ...story({account: voting(numn(250_000)), votes: voteRows(), delegatedVotes: [delegatedVote(6, 'Locked3x', 1_500, PEOPLE[1])], refs: [PEOPLE[1]]}, {tab: 'votes'}),
    play: async ({canvasElement, userEvent}) => {
        expect(columnTexts(canvasElement, 'Votes')[0]).toBe('5,500 NUMN1,000 + 4,500 received')
        const row = within(canvasElement).getByRole('link', {name: /^#6\b/}).closest('tr')!
        await userEvent.click(within(row).getByRole('button', {name: 'expand'}))
        const list = within(canvasElement).getByText('Delegation list').parentElement!
        expect(columnTexts(list, 'Delegator')).toEqual(['Orbit Labs'])
    },
}

// the type chips count every vote the account cast, removed ones too
export const DirectEveryType: StoryObj = {
    ...story({account: voting(numn(250_000)), votes: voteRows()}, {tab: 'votes'}),
    play: async ({canvasElement}) => expect(filterChips(canvasElement, 'Type')).toEqual(['[All 10]', 'Aye 4', 'Nay 4', 'Split 1', 'Abstain 1']),
}

// picking Split asks for split votes only and keeps every chip's count
export const DirectTypeSplit: StoryObj = {
    ...pageStory(
        {...build({account: voting(numn(250_000)), votes: voteRows()}), votes: ({where}: {where: {kind_eq?: string}}) => (where.kind_eq ? voteRows().filter(v => v.kind === where.kind_eq) : voteRows())},
        {params: {id: SUBJECT}, searchParams: {tab: 'votes', type: 'split'}}
    ),
    play: async ({canvasElement}) => {
        expect(filterChips(canvasElement, 'Type')).toEqual(['All 10', 'Aye 4', 'Nay 4', '[Split 1]', 'Abstain 1'])
        expect(columnTexts(canvasElement, 'Vote')).toEqual(['AyeNay'])
    },
}

// an active zero-count type chip stays visible while inactive zero-count chips drop
const ayeNayVotes = [vote(0, {aye: true}), vote(1, {aye: false, referendum: poll(7, 'Ongoing', null)})]

export const DirectTypeFilteredEmpty: StoryObj = {
    ...pageStory(
        {
            ...build({account: voting(numn(5_000)), votes: ayeNayVotes}),
            votes: ({where}: {where: {kind_eq?: string; aye_eq?: boolean}}) => (where.kind_eq ? ayeNayVotes.filter(v => v.kind === where.kind_eq && (where.aye_eq == null || v.aye === where.aye_eq)) : ayeNayVotes),
        },
        {params: {id: SUBJECT}, searchParams: {tab: 'votes', type: 'abstain'}}
    ),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(filterChips(canvasElement, 'Type')).toEqual(['All 2', 'Aye 1', 'Nay 1', '[Abstain 0]'])
        expect(within(canvasElement).getByRole('table').querySelector('tbody td')!.textContent).toBe('None')
    }),
}

// an unrecognised type query parameter falls back to All on direct votes
export const DirectInvalidTypeFallback: StoryObj = {
    ...story({account: voting(numn(250_000)), votes: voteRows()}, {tab: 'votes', type: 'bogus'}),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(filterChips(canvasElement, 'Type')).toEqual(['[All 10]', 'Aye 4', 'Nay 4', 'Split 1', 'Abstain 1'])
        expect(columnTexts(canvasElement, 'Referendum')).toHaveLength(10)
    }),
}

// an unavailable view falls back to the first populated view, omits zero-count
// views, and keeps canonical tab=votes params in pager links
const delegatedOnlyMany = Array.from({length: 25}, (_, i) => delegatedVoteOut(i, 'Ongoing', {aye: i % 2 === 0}))

export const ViewFallbackAndLinks: StoryObj = {
    ...story({account: voting(numn(5_000)), delegatedVotesOut: delegatedOnlyMany, delegatedVoteActions: [delegatedVoteAction(0)]}, {tab: 'votes', view: 'direct'}),
    play: async ({canvasElement}) => {
        expect(viewOptions(canvasElement, 'Votes view')).toEqual([
            ['Delegated', {tab: 'votes'}, 'page'],
            ['Delegated history', {tab: 'votes', view: 'delegated-history'}, null],
        ])
        const urls = pagerHrefs(canvasElement).map(h => new URL(h, 'http://x').searchParams)
        expect(urls.length).toBeGreaterThan(0)
        expect(urls.every(q => q.get('tab') === 'votes' && q.get('view') === null)).toBe(true)
    },
}

// --- Direct vote history ---

export const DirectHistoryOne: StoryObj = {
    ...story({account: voting(numn(1_000)), votes: [vote(0)], voteActions: [voteAction(0)]}, {tab: 'votes', view: 'direct-history'}),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(columnTexts(canvasElement, 'Action')).toEqual(['Voted Aye'])
    }),
}

// each decision and conviction label, a removal, and a vote carrying 4,500 NUMN of delegated votes
export const DirectHistoryEveryCase: StoryObj = {
    ...story({account: voting(numn(250_000)), votes: voteRows(), voteActions: voteActionRows()}, {tab: 'votes', view: 'direct-history'}),
    play: async ({canvasElement}) => {
        expect(columnTexts(canvasElement, 'Action')).toEqual(['Voted Aye', 'Removed Nay', 'Voted Nay', 'Voted Split', 'Voted Abstain', 'Voted Aye', 'Voted Aye', 'Voted Nay', 'Voted Aye', 'Voted Aye'])
        expect(columnTexts(canvasElement, 'Conviction')).toEqual(['1x', '3x', '3x', '0.1x', '0.1x', '0.1x', '2x', '4x', '5x', '6x'])
        expect(columnTexts(canvasElement, 'Votes').map(t => t!.includes('received'))).toEqual([true, false, false, false, false, false, false, false, false, false])
    },
}

// a vote replaced twice across sides then down in weight, a vote cast again
// after removal, a split replacing a standard vote, an unchanged revote, and
// a same-side weight increase carrying received delegated votes
const REVOTES = [
    voteAction(0, {conviction: 'Locked4x', balance: numn(25_000), referendum: {index: 2}}),
    voteAction(1, {conviction: 'Locked3x', balance: numn(50_000), referendum: {index: 2}}),
    voteAction(2, {aye: false, conviction: 'Locked1x', balance: numn(70_000), referendum: {index: 2}}),
    voteAction(3, {conviction: 'Locked1x', balance: numn(500), referendum: {index: 1}}),
    voteAction(4, {method: 'VoteRemoved', conviction: 'Locked1x', balance: numn(400), referendum: {index: 1}}),
    voteAction(5, {conviction: 'Locked1x', balance: numn(400), referendum: {index: 1}}),
    voteAction(6, {kind: 'Split', aye: null, conviction: null, balance: null, ayeAmount: numn(4_000), nayAmount: numn(1_000), referendum: {index: 0}}),
    voteAction(7, {conviction: 'Locked1x', balance: numn(900), referendum: {index: 0}}),
    voteAction(8, {conviction: 'Locked1x', balance: numn(300), referendum: {index: 3}}),
    voteAction(9, {conviction: 'Locked1x', balance: numn(300), referendum: {index: 3}}),
    voteAction(10, {conviction: 'Locked3x', balance: numn(50_000), delegatedVotes: numn(20_000), referendum: {index: 4}}),
    voteAction(11, {conviction: 'Locked1x', balance: numn(50_000), delegatedVotes: numn(10_000), referendum: {index: 4}}),
]

export const DirectHistoryReplacedVotes: StoryObj = {
    ...story({account: voting(numn(250_000)), votes: [vote(0)], voteActions: REVOTES}, {tab: 'votes', view: 'direct-history'}),
    play: async ({canvasElement}) => {
        expect(columnTexts(canvasElement, 'Action')).toEqual([
            'Voted Aye',
            'Voted Aye',
            'Voted Nay',
            'Voted Aye',
            'Removed Aye',
            'Voted Aye',
            'Voted Split',
            'Voted Aye',
            'Voted Aye',
            'Voted Aye',
            'Voted Aye',
            'Voted Aye',
        ])
        expect(columnTexts(canvasElement, 'Votes')).toEqual([
            '100K NUMN−50K',
            '150K NUMNfrom Nay 70K',
            '70K NUMN',
            '500 NUMN',
            '400 NUMN',
            '400 NUMN',
            '500 NUMNfrom Aye 900',
            '900 NUMN',
            '300 NUMN±0',
            '300 NUMN',
            '170K NUMN150K + 20K received+110K',
            '60K NUMN50K + 10K received',
        ])
        expect(within(canvasElement).getByText('+110K')).toHaveClass('text-good')
        expect(within(canvasElement).getByText('−50K')).toHaveClass('text-destructive')
        expect(within(canvasElement).getByText('±0')).toHaveClass('text-dim')
    },
}

const manyVoteActions = Array.from({length: 45}, (_, i) => voteAction(i, {referendum: {index: 47 - i}}))

export const DirectHistoryMany: StoryObj = {
    ...story({account: voting(numn(250_000)), votes: [vote(0)], voteActions: manyVoteActions}, {tab: 'votes', view: 'direct-history'}),
    play: async ({canvasElement}) => {
        expect(viewOptions(canvasElement, 'Votes view')).toEqual([
            ['Direct', {tab: 'votes'}, null],
            ['Direct history', {tab: 'votes', view: 'direct-history'}, 'page'],
        ])
        const urls = pagerHrefs(canvasElement).map(h => new URL(h, 'http://x').searchParams)
        expect(urls.length).toBeGreaterThan(0)
        expect(urls.every(q => q.get('tab') === 'votes' && q.get('view') === 'direct-history')).toBe(true)
    },
}

export const DirectHistoryPage2: StoryObj = {
    ...story({account: voting(numn(250_000)), votes: [vote(0)], voteActions: manyVoteActions}, {tab: 'votes', view: 'direct-history', page: '2'}),
    play: expectPagedView('2', 20),
}

export const DirectHistoryLastPage: StoryObj = {
    ...story({account: voting(numn(250_000)), votes: [vote(0)], voteActions: manyVoteActions}, {tab: 'votes', view: 'direct-history', page: lastPage(manyVoteActions.length)}),
    play: expectPagedView('3', 5),
}

// --- Delegated votes ---

const STATUSES = ['Ongoing', 'Approved', 'Rejected', 'TimedOut', 'Cancelled', 'Killed']
const delegatedStatusRows = () => STATUSES.map((status, i) => delegatedVoteOut(i, status, {aye: i % 2 === 0, conviction: i === 0 ? 'Locked1x' : 'Locked3x'}))
const manyDelegated = Array.from({length: 45}, (_, i) => delegatedVoteOut(i, 'Approved'))
const PLAIN_NAME = shortAddr(ss58Encode(person(2).id, chainInfo.ss58))

type DelegatedWhere = {
    delegator?: {id_eq?: string}
    voter?: {id_eq?: string}
    aye_eq?: boolean
    removed_eq?: boolean
    block_gte?: number
}

const matchDelegated = (list: DelegatedVoteRow[], where?: DelegatedWhere) =>
    list.filter(
        d =>
            (where?.voter?.id_eq == null || d.voter.id === where.voter.id_eq) &&
            (where?.aye_eq == null || d.aye === where.aye_eq) &&
            (where?.removed_eq !== false || (!d.removed && d.block >= (where.block_gte ?? 0)))
    )

const delegatedPage = (list: DelegatedVoteRow[], searchParams: Record<string, string> = {}, extra: Spec = {}) =>
    pageStory(
        {
            ...build({account: voting(numn(5_000)), delegatedVotesOut: list, ...extra}),
            delegatedVotes: (args: {where?: DelegatedWhere; limit: number; offset?: number}) => {
                if (!args.where?.delegator) return []
                const matched = matchDelegated(list, args.where)
                return args.where.removed_eq === false ? matched : paged(matched)(args)
            },
            delegatedVotesConnection: ({where}: {where?: DelegatedWhere}) => ({totalCount: matchDelegated(list, where).length}),
        },
        {params: {id: SUBJECT}, searchParams: {tab: 'votes', view: 'delegated', ...searchParams}}
    )

export const DelegatedOne: StoryObj = {
    ...delegatedPage([delegatedVoteOut(0, 'Ongoing')]),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(columnTexts(canvasElement, 'Referendum')).toHaveLength(1)
    }),
}

export const DelegatedMany: StoryObj = {
    ...delegatedPage(manyDelegated),
    play: expectPagedView('1', 20),
}

export const DelegatedPage2: StoryObj = {
    ...delegatedPage(manyDelegated, {page: '2'}),
    play: expectPagedView('2', 20),
}

export const DelegatedLastPage: StoryObj = {
    ...delegatedPage(manyDelegated, {page: lastPage(manyDelegated.length)}),
    play: expectPagedView('3', 5),
}

export const DelegatedEmptyPastLastPage: StoryObj = {
    ...delegatedPage(manyDelegated, {page: '99'}),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(within(canvasElement).getByRole('table').querySelector('tbody td')!.textContent).toBe('None')
        expectPagersFit(canvasElement)
    }),
}

// delegated-only totals: every outcome counts, the row taken off the tally stays listed and leaves the figures
export const SummaryDelegatedOnly: StoryObj = {
    ...story({account: voting(numn(5_000)), delegatedVotesOut: [...delegatedStatusRows(), delegatedVoteOut(6, 'Ongoing', {removed: true})], counts: {referenda: 10}}, {tab: 'votes', view: 'delegated'}),
    play: all(cardsFit, async ({canvasElement}) =>
        expect(votingTile(canvasElement)).toEqual({
            Votes: {total: '80K NUMN', Direct: ['0 NUMN', '0.00%'], Received: ['0 NUMN', '0.00%'], Delegated: ['80K NUMN', '100.00%']},
            Referenda: {total: '6', Direct: ['0', '0.00%'], Delegated: ['6', '100.00%']},
            'Participation (180d)': {total: '60.00%', Direct: ['0.00%'], Delegated: ['60.00%']},
        })
    ),
}

// all 6 referendum statuses, both sides, named and address-only delegates, an untitled referendum, and a removed row
const everyDelegatedCaseRows = () => [
    delegatedVoteOut(0, 'Ongoing', {aye: true, conviction: 'Locked1x', voter: person(1)}),
    delegatedVoteOut(1, 'Approved', {aye: false, conviction: 'Locked3x', voter: person(1)}),
    delegatedVoteOut(2, 'Rejected', {aye: true, conviction: 'Locked3x', voter: person(2), referendum: poll(2, 'Rejected', HEAD - 1_000, {title: null, track: TRACKS[2]})}),
    delegatedVoteOut(3, 'TimedOut', {aye: false, conviction: 'Locked3x', voter: person(1)}),
    delegatedVoteOut(4, 'Cancelled', {aye: true, conviction: 'Locked3x', voter: person(2)}),
    delegatedVoteOut(5, 'Killed', {aye: false, conviction: 'Locked3x', voter: person(2)}),
    delegatedVoteOut(6, 'Ongoing', {aye: true, conviction: 'Locked3x', voter: person(1), removed: true}),
]

export const DelegatedEveryCase: StoryObj = {
    ...delegatedPage(everyDelegatedCaseRows()),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(await filterOptions(canvasElement, 'Type')).toEqual(['[All 7]', 'Aye 4', 'Nay 3'])
        expect(await filterOptions(canvasElement, 'Delegate')).toEqual(['[All 7]', 'Orbit Labs 4', `${PLAIN_NAME} 3`])
        expect(columnTexts(canvasElement, 'Referendum')).toEqual([
            '#0 · Referendum 0 title',
            '#1 · Referendum 1 title',
            '#2',
            '#3 · Referendum 3 title',
            '#4 · Referendum 4 title',
            '#5 · Referendum 5 title',
            '#6 · Referendum 6 titleremoved',
        ])
        expect(columnTexts(canvasElement, 'Status')).toEqual(['Deciding', 'Approved', 'Rejected', 'Timed out', 'Cancelled', 'Killed', 'Deciding'])
        expect(columnTexts(canvasElement, 'Delegate')).toEqual(['Orbit Labs', 'Orbit Labs', PLAIN_NAME, 'Orbit Labs', PLAIN_NAME, PLAIN_NAME, 'Orbit Labs'])
        expect(columnTexts(canvasElement, 'Vote')).toEqual(['Aye', 'Nay', 'Aye', 'Nay', 'Aye', 'Nay', 'Aye'])
        const removedCell = within(canvasElement).getByText('removed').parentElement!
        expect(removedCell).toHaveClass('opacity-50')
    }),
}

// filtering by Nay keeps unfiltered Type counts, narrows Delegate counts, and shows only Nay rows
export const DelegatedTypeNay: StoryObj = {
    ...delegatedPage(everyDelegatedCaseRows(), {type: 'nay'}),
    play: async ({canvasElement}) => {
        expect(await filterOptions(canvasElement, 'Type')).toEqual(['All 7', 'Aye 4', '[Nay 3]'])
        expect(await filterOptions(canvasElement, 'Delegate')).toEqual(['[All 3]', 'Orbit Labs 2', `${PLAIN_NAME} 1`])
        expect(columnTexts(canvasElement, 'Vote')).toEqual(['Nay', 'Nay', 'Nay'])
        expect(columnTexts(canvasElement, 'Delegate')).toEqual(['Orbit Labs', 'Orbit Labs', PLAIN_NAME])
        expect(columnTexts(canvasElement, 'Referendum')).toEqual(['#1 · Referendum 1 title', '#3 · Referendum 3 title', '#5 · Referendum 5 title'])
    },
}

// Orbit Labs cast two of the votes (1 Aye, 1 Nay) and the address-only delegate one (Aye)
const byDelegate = () => [delegatedVoteOut(0, 'Ongoing', {voter: person(1)}), delegatedVoteOut(1, 'Approved', {voter: person(1), aye: false}), delegatedVoteOut(2, 'Ongoing')]

export const DelegatedDelegatePicked: StoryObj = {
    ...delegatedPage(byDelegate(), {delegate: ss58Encode(person(1).id, chainInfo.ss58)}, {votes: [vote(0)], counts: {referenda: 4}}),
    play: async ({canvasElement}) => {
        const orbitAddr = ss58Encode(person(1).id, chainInfo.ss58)
        expect(viewOptions(canvasElement, 'Votes view')).toEqual([
            ['Direct', {tab: 'votes'}, null],
            ['Delegated', {tab: 'votes', view: 'delegated'}, 'page'],
        ])
        expect(await filterOptions(canvasElement, 'Delegate')).toEqual(['All 3', '[Orbit Labs 2]', `${PLAIN_NAME} 1`])
        expect(await filterOptions(canvasElement, 'Type')).toEqual(['[All 2]', 'Aye 1', 'Nay 1'])
        expect(columnTexts(canvasElement, 'Delegate')).toEqual(['Orbit Labs', 'Orbit Labs'])
        expect(columnTexts(canvasElement, 'Referendum')).toEqual(['#0 · Referendum 0 title', '#1 · Referendum 1 title'])
        const urls = pagerHrefs(canvasElement).map(h => new URL(h, 'http://x').searchParams)
        expect(urls.length).toBeGreaterThan(0)
        expect(urls.every(q => q.get('tab') === 'votes' && q.get('view') === 'delegated' && q.get('delegate') === orbitAddr)).toBe(true)
    },
}

// a foreign-prefix delegate query parameter filters by account id and selects the canonical option
export const DelegatedDelegatePickedForeignSs58: StoryObj = {
    ...delegatedPage(byDelegate(), {delegate: ss58Encode(person(1).id, 42)}),
    play: async ({canvasElement}) => {
        expect(await filterOptions(canvasElement, 'Delegate')).toEqual(['All 3', '[Orbit Labs 2]', `${PLAIN_NAME} 1`])
        expect(columnTexts(canvasElement, 'Delegate')).toEqual(['Orbit Labs', 'Orbit Labs'])
    },
}

// an unrecognized delegate query parameter falls back to All
export const DelegatedDelegateInvalidFallback: StoryObj = {
    ...delegatedPage(byDelegate(), {delegate: 'not-an-ss58-address'}),
    play: async ({canvasElement}) => {
        expect(await filterOptions(canvasElement, 'Delegate')).toEqual(['[All 3]', 'Orbit Labs 2', `${PLAIN_NAME} 1`])
        expect(columnTexts(canvasElement, 'Delegate')).toEqual(['Orbit Labs', 'Orbit Labs', PLAIN_NAME])
    },
}

// combining Nay with a delegate who only voted Aye cross-narrows counts, keeps the 0-count delegate selected, and renders the empty table row
export const DelegatedFilteredEmpty: StoryObj = {
    ...delegatedPage(byDelegate(), {type: 'nay', delegate: ss58Encode(person(2).id, chainInfo.ss58)}),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(await filterOptions(canvasElement, 'Type')).toEqual(['All 1', 'Aye 1', '[Nay 0]'])
        expect(await filterOptions(canvasElement, 'Delegate')).toEqual(['All 1', 'Orbit Labs 1', `[${PLAIN_NAME} 0]`])
        expect(within(canvasElement).getByRole('combobox', {name: 'Delegate'})).toHaveTextContent(PLAIN_NAME)
        expect(within(canvasElement).getByRole('table').querySelector('tbody td')!.textContent).toBe('None')
    }),
}

// a valid SS58 delegate address with zero votes stays selected at count 0 and renders the empty table row
const UNSEEN_DELEGATE_ADDR = ss58Encode(person(5).id, chainInfo.ss58)
const UNSEEN_DELEGATE_SHORT = shortAddr(UNSEEN_DELEGATE_ADDR)

export const DelegatedUnseenValidDelegate: StoryObj = {
    ...delegatedPage(byDelegate(), {delegate: UNSEEN_DELEGATE_ADDR}),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(await filterOptions(canvasElement, 'Delegate')).toEqual(['All 3', 'Orbit Labs 2', `${PLAIN_NAME} 1`, `[${UNSEEN_DELEGATE_SHORT} 0]`])
        expect(within(canvasElement).getByRole('combobox', {name: 'Delegate'})).toHaveTextContent(UNSEEN_DELEGATE_SHORT)
        expect(within(canvasElement).getByRole('table').querySelector('tbody td')!.textContent).toBe('None')
    }),
}

// an unrecognised type query parameter falls back to All on delegated votes
export const DelegatedInvalidTypeFallback: StoryObj = {
    ...delegatedPage(everyDelegatedCaseRows(), {type: 'bogus'}),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(await filterOptions(canvasElement, 'Type')).toEqual(['[All 7]', 'Aye 4', 'Nay 3'])
        expect(columnTexts(canvasElement, 'Referendum')).toHaveLength(7)
    }),
}

// --- Delegated vote history ---

const manyDelegatedHistory = Array.from({length: 45}, (_, i) => delegatedVoteAction(i))

export const DelegatedHistoryOne: StoryObj = {
    ...story({account: voting(numn(5_000)), delegatedVoteActions: [delegatedVoteAction(0)]}, {tab: 'votes', view: 'delegated-history'}),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(columnTexts(canvasElement, 'Referendum')).toHaveLength(1)
    }),
}

// each event that can change a delegated vote, named and address-only delegates,
// an untitled referendum, and removed markers
const everyDelegatedActionRows = () =>
    delegatedVoteActionRows().map((row, i) =>
        i === 0 ? {...row, voter: person(1)} : i === 1 ? {...row, referendum: {index: row.referendum.index, title: null}} : row
    )

export const DelegatedHistoryEveryAction: StoryObj = {
    ...story({account: voting(numn(5_000)), delegatedVoteActions: everyDelegatedActionRows()}, {tab: 'votes', view: 'delegated-history'}),
    play: async ({canvasElement}) => {
        expect(columnTexts(canvasElement, 'Action')).toEqual(['Voted', 'Voted', 'Voted', 'Vote removed', 'Delegated', 'Undelegated'])
        expect(columnTexts(canvasElement, 'Delegate')).toEqual(['Orbit Labs', PLAIN_NAME, PLAIN_NAME, PLAIN_NAME, PLAIN_NAME, PLAIN_NAME])
        expect(columnTexts(canvasElement, 'Vote')).toEqual(['Aye', 'Nay', 'Aye', 'Aye', 'Aye', 'Aye'])
        expect(columnTexts(canvasElement, 'Conviction')[4]).toBe('0.1x')
        expect(columnTexts(canvasElement, 'Referendum')).toEqual([
            '#0 · Referendum 0 title',
            '#1',
            '#2 · Referendum 2 titleremoved',
            '#3 · Referendum 3 titleremoved',
            '#4 · Referendum 4 title',
            '#5 · Referendum 5 titleremoved',
        ])
    },
}

export const DelegatedHistoryMany: StoryObj = {
    ...story({account: voting(numn(5_000)), delegatedVoteActions: manyDelegatedHistory}, {tab: 'votes', view: 'delegated-history'}),
    play: expectPagedView('1', 20),
}

export const DelegatedHistoryPage2: StoryObj = {
    ...story({account: voting(numn(5_000)), delegatedVoteActions: manyDelegatedHistory}, {tab: 'votes', view: 'delegated-history', page: '2'}),
    play: expectPagedView('2', 20),
}

export const DelegatedHistoryLastPage: StoryObj = {
    ...story({account: voting(numn(5_000)), delegatedVoteActions: manyDelegatedHistory}, {tab: 'votes', view: 'delegated-history', page: lastPage(manyDelegatedHistory.length)}),
    play: expectPagedView('3', 5),
}

// u128 max voting power across all three roles fits VotingTile columns at every width and keeps proportional bar segments past 32-bit float max
const SIX_U128 = String(6n * BigInt(MAX_U128))
export const ExtremeVotingPower: StoryObj = {
    ...story(
        {
            account: voting(MAX_U128),
            votes: [vote(0, {balance: MAX_U128, conviction: 'Locked6x'})],
            delegatedVotes: [{...delegatedVote(6, 'Locked6x', 1, PEOPLE[1]), balance: MAX_U128, votes: SIX_U128}],
            delegatedVotesOut: [delegatedVoteOut(1, 'Ongoing', {balance: MAX_U128, conviction: 'Locked6x'})],
            refs: [PEOPLE[1]],
            counts: {referenda: 4},
        },
        {tab: 'votes'}
    ),
    play: all(cardsFit, async ({canvasElement}) => {
        const cols = [...within(canvasElement).getByRole('region', {name: 'Votes'}).parentElement!.children] as HTMLElement[]
        expect(cols).toHaveLength(3)
        expectFits(...cols)
        const byRow = cols.map(c => c.getBoundingClientRect()).sort((a, b) => a.top - b.top || a.left - b.left)
        for (let i = 1; i < byRow.length; i++) {
            if (Math.abs(byRow[i].top - byRow[i - 1].top) < 8) {
                expect(byRow[i - 1].right).toBeLessThanOrEqual(byRow[i].left + 0.5)
            }
        }
        const barSegments = [...cols[2].children[2].children]
        expect(barSegments).toHaveLength(3)
        for (const seg of barSegments) expect(seg.getBoundingClientRect().width).toBeGreaterThanOrEqual(20)
    }),
}
