import type {StoryObj} from '@storybook/nextjs-vite'
import {getRouter} from '@storybook/nextjs-vite/navigation.mock'
import * as echarts from 'echarts'
import {expect, within} from 'storybook/test'
import data, {referenda} from '../../../../mock/data.js'
import {acct, HEAD, identity, numn, PEOPLE, squidId} from '../../../../mock/fixtures.js'
import {counted, listed, split, splitAbstain, standard} from '../../../../mock/fixtures/governance.js'
import {all, axesLegible, cardsFit, columnTexts, expectArrowsWalkToEnd, expectFits, expectPagersFit, filterOptions, progressIn, tileText, tooltipsInView} from '../../../.storybook/fit'
import {lastPage, pageMeta, pageStory} from '../../../.storybook/page'
import {trackLabel} from '@/lib/format'
import {DELEGATE_MATRIX_LIMIT} from '@/lib/gql'
import DelegationPage from './page'

export default {title: 'Pages/Delegation/Delegates', ...pageMeta(DelegationPage)}

const FROM_7D = HEAD - 7 * 8_640
const U128_MAX = (2n ** 128n - 1n).toString()

interface TrackTotal {
    track: {id: string}
    delegators: number
    capital: string
    votes: string
}

interface DelegateFixture {
    id: string
    account: {id: string; firstSeenBlock: number}
    delegators: number
    tracks: number
    delegated: string
    maxTrackVotes: string
    trackTotals: TrackTotal[]
}

const trackTotal = (id: string, delegators: number, capital: string, votes: string): TrackTotal => ({track: {id}, delegators, capital, votes})

function delegate(account: {id: string}, trackTotals: TrackTotal[], traits: Partial<Omit<DelegateFixture, 'id' | 'account' | 'trackTotals'>> & {firstSeenBlock?: number} = {}): DelegateFixture {
    const {firstSeenBlock = 0, ...rest} = traits
    const maxTrackVotes = trackTotals.reduce((m, t) => (BigInt(t.votes) > m ? BigInt(t.votes) : m), 0n).toString()
    const delegated = trackTotals.reduce((m, t) => (BigInt(t.capital) > m ? BigInt(t.capital) : m), 0n).toString()
    const delegators = trackTotals.reduce((n, t) => n + t.delegators, 0)
    return {id: account.id, account: {firstSeenBlock, ...account}, delegators, tracks: trackTotals.length, delegated, maxTrackVotes, trackTotals, ...rest}
}

const byBigDesc = (a: string, b: string) => (BigInt(b) > BigInt(a) ? 1 : BigInt(b) < BigInt(a) ? -1 : 0)

const action = (block: number, index: number, target: {id: string}, track: string, method: 'Delegated' | 'Undelegated', conviction: string | null, balance: string | null) => ({
    id: squidId(block, index),
    block,
    indexInBlock: index,
    method,
    conviction,
    balance,
    target: {id: target.id},
    track: {id: track},
})

const castOn = (r: {index: number; status: string; track: {id: string}}, v: {voter: {id: string}; kind: string; aye: boolean | null; votes: string}, block = HEAD - 1_000, removed = false) => ({
    id: `${r.index}-${v.voter.id}`,
    block,
    removed,
    ...v,
    referendum: r,
})

interface SummaryFixture {
    delegates: number
    delegators: number
    capital: string
    maxTrackVotes: string
}

interface TabInput {
    refs?: typeof referenda
    actions?: ReturnType<typeof action>[]
    votes?: ReturnType<typeof castOn>[]
    filters?: Record<string, string>
    from7d?: number
    from180d?: number
    summary?: SummaryFixture
}

function trackDelegationsOf(rows: DelegateFixture[]) {
    const byTrack = new Map<string, {id: string; delegators: number; delegates: number; capital: bigint; votes: bigint}>()
    for (const d of rows) {
        for (const t of d.trackTotals) {
            const cur = byTrack.get(t.track.id) ?? {id: t.track.id, delegators: 0, delegates: 0, capital: 0n, votes: 0n}
            cur.delegators += t.delegators
            cur.delegates += 1
            cur.capital += BigInt(t.capital)
            cur.votes += BigInt(t.votes)
            byTrack.set(t.track.id, cur)
        }
    }
    return [...byTrack.values()].map(t => ({...t, capital: t.capital.toString(), votes: t.votes.toString()}))
}

function delegatesTab(rows: DelegateFixture[], {refs = referenda, actions = [], votes = [], filters = {}, from7d = FROM_7D, from180d = 0, summary}: TabInput = {}): StoryObj {
    const sortedDelegates = [...rows].sort((a, b) => byBigDesc(a.maxTrackVotes, b.maxTrackVotes) || byBigDesc(a.delegated, b.delegated) || b.delegators - a.delegators || (a.id < b.id ? -1 : 1))
    const sortedTracks = rows
        .flatMap(d => d.trackTotals.map(t => ({...t, id: `${d.id}-${t.track.id}`, delegate: d})))
        .sort((a, b) => byBigDesc(a.votes, b.votes) || byBigDesc(a.capital, b.capital) || b.delegators - a.delegators || (a.id < b.id ? -1 : 1))
    const trackDelegations = trackDelegationsOf(rows)
    const defaultSummary: SummaryFixture | null =
        rows.length === 0
            ? null
            : {
                  delegates: rows.length,
                  delegators: rows.reduce((n, d) => n + d.delegators, 0),
                  capital: rows.reduce((sum, d) => sum + BigInt(d.delegated), 0n).toString(),
                  maxTrackVotes: trackDelegations.reduce((m, t) => (BigInt(t.votes) > m ? BigInt(t.votes) : m), 0n).toString(),
              }
    const cutoff = Date.now() - 30 * 86_400_000
    return pageStory(
        {
            ...data,
            blocks: (args: {where?: {timestamp_gte?: string}}) => (args.where?.timestamp_gte != null ? [{height: Date.parse(args.where.timestamp_gte) > cutoff ? from7d : from180d}] : data.blocks(args)),
            referendums: listed(refs),
            referendumsConnection: counted(refs),
            delegates: listed(sortedDelegates),
            delegatesConnection: {totalCount: rows.length},
            delegationsConnection: {totalCount: Math.min(2_147_483_647, rows.reduce((n, d) => n + d.delegators, 0))},
            delegateTracks: listed(sortedTracks),
            delegateTracksConnection: counted(sortedTracks),
            delegationSummaryById: summary ?? defaultSummary,
            trackDelegations: listed(trackDelegations),
            delegationActions: listed(actions),
            votes: listed(votes),
        },
        {searchParams: {...filters}}
    )
}

export const Empty: StoryObj = {
    ...delegatesTab([]),
    play: async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('No delegates yet.')).toBeInTheDocument()
        expect(await filterOptions(canvasElement, 'Track')).toBeNull()
        expect(within(canvasElement).queryByText('Track Delegation')).toBeNull()
        expect(within(canvasElement).queryByText('Votes')).toBeNull()
        expect(canvasElement.querySelectorAll('[_echarts_instance_]')).toHaveLength(0)
    },
}

export const One: StoryObj = {
    ...delegatesTab([delegate(PEOPLE[0], [trackTotal('30', 4, numn(12_500.75), numn(25_001.5))])]),
    play: all(cardsFit, axesLegible, tooltipsInView, async ({canvasElement}) => {
        expectPagersFit(canvasElement)
        expect(columnTexts(canvasElement, 'Delegators')).toEqual(['4'])
        expect(columnTexts(canvasElement, 'Tracks')).toEqual(['1'])
    }),
}

const byIndex = (index: number) => referenda.find(r => r.index === index)!
const approved30 = (index: number) => ({...byIndex(0), id: String(index), index})
const EVERY_REFS = [approved30(14), approved30(13), approved30(12), ...referenda]
const ref = (index: number) => EVERY_REFS.find(r => r.index === index)!

const EVERY_ROWS = [
    delegate(PEOPLE[0], [trackTotal('30', 60, numn(400_000.5), numn(1_200_000)), trackTotal('31', 32, numn(500_000.25), numn(2_000_000))], {delegators: 92}),
    delegate(PEOPLE[1], [trackTotal('30', 19, numn(800_000.75), numn(1_600_000))]),
    delegate(PEOPLE[7], [trackTotal('31', 8, numn(640_000), numn(400_000))]),
    delegate(PEOPLE[2], [trackTotal('30', 2, numn(100), numn(100))]),
]

const EVERY_ACTIONS = [
    action(FROM_7D + 100, 1, PEOPLE[0], '31', 'Delegated', 'Locked2x', numn(100_000.25)),
    action(FROM_7D + 200, 1, PEOPLE[1], '0', 'Undelegated', 'Locked1x', numn(2_050_000.75)),
    action(FROM_7D + 300, 1, PEOPLE[1], '30', 'Undelegated', 'Locked1x', numn(120_000.5)),
    action(FROM_7D + 400, 1, PEOPLE[2], '30', 'Delegated', 'Locked1x', numn(25)),
]

const aye = (voter: {id: string}) => standard(voter, true, 'Locked1x', numn(1_000))
const nay = (voter: {id: string}) => standard(voter, false, 'Locked1x', numn(1_000))
const sp = (voter: {id: string}) => split(voter, numn(500), numn(500))
const ab = (voter: {id: string}) => splitAbstain(voter, '0', '0', numn(1_000))

const EVERY_VOTES = [
    ...[0, 10, 12, 13, 1, 7].map(i => castOn(ref(i), aye(PEOPLE[0]))),
    ...[2, 3, 4, 14].map(i => castOn(ref(i), nay(PEOPLE[0]))),
    ...[11, 8].map(i => castOn(ref(i), ab(PEOPLE[0]))),
    ...[0, 10, 1, 2, 7].map(i => castOn(ref(i), aye(PEOPLE[1]))),
    ...[3, 4, 11, 12, 13].map(i => castOn(ref(i), nay(PEOPLE[1]))),
    castOn(ref(14), sp(PEOPLE[1])),
    castOn(ref(8), ab(PEOPLE[1])),
    castOn(ref(6), aye(PEOPLE[1]), HEAD - 500, true),
    ...[0, 1, 2].map(i => castOn(ref(i), aye(PEOPLE[7]))),
    ...[3, 4, 11, 10, 12].map(i => castOn(ref(i), nay(PEOPLE[7]))),
    castOn(ref(13), ab(PEOPLE[7])),
]

export const EveryCase: StoryObj = {
    ...delegatesTab(EVERY_ROWS, {refs: EVERY_REFS, actions: EVERY_ACTIONS, votes: EVERY_VOTES}),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(columnTexts(canvasElement, 'Delegators')).toEqual(['92', '19', '8', '2'])
        expect(columnTexts(canvasElement, 'Tracks')).toEqual(['2', '1', '1', '1'])
        expect(columnTexts(canvasElement, 'Capital')).toEqual(['≈500K NUMN', '≈800K NUMN', '640K NUMN', '100 NUMN'])
        expect(columnTexts(canvasElement, 'Max Delegated (7d)')).toEqual(['2M NUMN≈+200K', '1.6M NUMN≈−450K', '400K NUMN0', '100 NUMN+25'])
        expect(columnTexts(canvasElement, 'Vote Share')).toEqual(['49.99%', '39.99%', '9.99%', '<0.01%'])
        expect(progressIn(canvasElement).map(v => Math.round(v))).toEqual([50, 40, 10, 0])
        expect(columnTexts(canvasElement, 'Vote Counts')).toEqual([
            'Total 12·Aye 6·Nay 4·Abstain 2',
            'Total 12·Aye 5·Nay 5·Split 1·Abstain 1',
            'Total 9·Aye 3·Nay 5·Abstain 1',
            '—',
        ])
        expect(columnTexts(canvasElement, 'Participation (180d)')).toEqual(['80.00%', '80.00%', '60.00%', '0.00%'])
        expect(columnTexts(canvasElement, 'Win Rate')).toEqual(['70.00%', '50.00%', '44.44%', '—'])
        const winTones = [...canvasElement.querySelectorAll('[data-slot=table-body] tr')].map(tr => tr.lastElementChild!.firstElementChild!.className)
        expect(winTones).toEqual(['text-good', 'text-warn', 'text-destructive', 'text-dim'])
    }),
}

export const WinRateTip: StoryObj = {
    ...One,
    play: async ({canvas, userEvent}) => {
        const trigger = canvas.getByLabelText(/A win counts a finished referendum/)
        await userEvent.hover(trigger)
        await expect(await within(document.body).findByRole('tooltip')).toHaveTextContent(
            'A win counts a finished referendum where an aye vote was approved or a nay vote was not approved'
        )
        await userEvent.unhover(trigger)
    },
}

const FROM_180D = 500_000
const ENDED_REFS = referenda.filter(r => r.status !== 'Ongoing')

// actions before FROM_7D and same-block undone pairs leave 7d change untouched,
// votes before FROM_180D count in Vote Counts without counting in 180d participation,
// and an account first seen after every referendum ended shows no participation denominator
export const WindowBoundaries: StoryObj = {
    ...delegatesTab(
        [
            delegate(PEOPLE[0], [trackTotal('30', 3, numn(1_000), numn(1_000))]),
            delegate(PEOPLE[1], [trackTotal('30', 1, numn(500), numn(500))], {firstSeenBlock: HEAD}),
        ],
        {
            refs: ENDED_REFS,
            from180d: FROM_180D,
            actions: [
                action(FROM_7D - 1, 1, PEOPLE[0], '30', 'Delegated', 'Locked1x', numn(600)),
                action(FROM_7D, 1, PEOPLE[0], '30', 'Delegated', 'Locked1x', numn(400)),
                action(FROM_7D + 10, 2, PEOPLE[0], '30', 'Delegated', null, null),
            ],
            votes: [
                castOn(byIndex(1), nay(PEOPLE[0]), FROM_180D - 1),
                castOn(byIndex(0), aye(PEOPLE[0]), FROM_180D),
                castOn(byIndex(2), aye(PEOPLE[0]), FROM_180D + 1),
            ],
        }
    ),
    play: async ({canvasElement}) => {
        expect(columnTexts(canvasElement, 'Max Delegated (7d)')).toEqual(['1,000 NUMN+400', '500 NUMN0'])
        expect(columnTexts(canvasElement, 'Vote Counts')).toEqual(['Total 3·Aye 2·Nay 1·Abstain 0', '—'])
        // ENDED_REFS has 7 referenda, all ended at or after 520,960 >= FROM_180D, none open at HEAD
        expect(columnTexts(canvasElement, 'Participation (180d)')).toEqual(['28.57%', '—'])
        expect(columnTexts(canvasElement, 'Win Rate')).toEqual(['66.66%', '—'])
        const winTones = [...canvasElement.querySelectorAll('[data-slot=table-body] tr')].map(tr => tr.lastElementChild!.firstElementChild!.className)
        expect(winTones).toEqual(['text-warn', 'text-dim'])
    },
}

export const ExtremeAmounts: StoryObj = {
    ...delegatesTab(
        [
            delegate(PEOPLE[0], [trackTotal('30', 2_147_483_647, U128_MAX, U128_MAX)], {tracks: 9}),
            delegate(PEOPLE[2], [trackTotal('31', 1, '0', '0')]),
        ],
        {summary: {delegates: 2, delegators: 2_147_483_647, capital: U128_MAX, maxTrackVotes: U128_MAX}}
    ),
    play: all(cardsFit, axesLegible, tooltipsInView, async ({canvasElement}) => {
        expect(tileText(canvasElement, 'Delegates')).toEqual([
            'Delegates',
            '2',
            'Delegators',
            '2,147,483,647',
            'Capital',
            '≈340.28E NUMN',
            'Max delegations',
            '≈340.28E NUMN',
        ])
        expect(columnTexts(canvasElement, 'Delegators')).toEqual(['2,147,483,647', '1'])
        expect(columnTexts(canvasElement, 'Capital')).toEqual(['≈340.28E NUMN', '0 NUMN'])
        expect(columnTexts(canvasElement, 'Max Delegated (7d)')).toEqual(['≈340.28E NUMN0', '0 NUMN0'])
    }),
}

export const ZeroVotes: StoryObj = {
    ...delegatesTab([delegate(PEOPLE[2], [trackTotal('30', 1, '5', '0')])]),
    play: all(cardsFit, axesLegible, tooltipsInView, async ({canvasElement}) => {
        expect(columnTexts(canvasElement, 'Capital')).toEqual(['≈0 NUMN'])
        expect(columnTexts(canvasElement, 'Max Delegated (7d)')).toEqual(['0 NUMN0'])
        expect(columnTexts(canvasElement, 'Vote Share')).toEqual(['—'])
        expect(progressIn(canvasElement)).toEqual([0])
    }),
}

// delegators overlapping across delegates count once in the chain summary, and
// Max delegations takes Small Spender's 2,800,100 over Medium Spender's 2,400,000
export const Summary: StoryObj = {
    ...delegatesTab(EVERY_ROWS, {
        refs: EVERY_REFS,
        summary: {delegates: 4, delegators: 75, capital: numn(1_420_100.75), maxTrackVotes: numn(2_800_100)},
    }),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(tileText(canvasElement, 'Delegates')).toEqual([
            'Delegates',
            '4',
            'Delegators',
            '75',
            'Capital',
            '≈1.42M NUMN',
            'Max delegations',
            '≈2.8M NUMN',
        ])
    }),
}

const matrixOf = (root: HTMLElement) => root.querySelector<HTMLElement>('[data-slot=delegate-votes-matrix]')!
const matrixHeaders = (matrix: HTMLElement) => [...matrix.querySelectorAll('[data-slot=matrix-column] a')].map(a => a.textContent)
const matrixRowStances = (matrix: HTMLElement, rowIndex: number) =>
    [...matrix.querySelectorAll('[data-slot=matrix-column]')].map(col => col.querySelectorAll('[role=img]')[rowIndex].getAttribute('aria-label'))
const matrixLegend = (matrix: HTMLElement) => [...within(matrix).getByRole('group', {name: 'Votes legend'}).children].map(el => el.textContent)

export const TrackCharts: StoryObj = {
    ...delegatesTab(EVERY_ROWS, {refs: EVERY_REFS}),
    play: all(
        cardsFit,
        axesLegible,
        async ({canvasElement}) => {
            await expect(within(canvasElement).getByText('Track Delegation')).toBeInTheDocument()
            await expect(within(canvasElement).getByText('Delegation Accounts')).toBeInTheDocument()
            const [delegationChart, accountsChart] = [...canvasElement.querySelectorAll<HTMLElement>('[_echarts_instance_]')].map(el => echarts.getInstanceByDom(el)!)
            const expectedLabels = data.tracks.map(t => trackLabel(t.name))
            const opt1 = delegationChart.getOption() as {yAxis: {data: string[]; inverse: boolean}[]; series: {name: string; data: number[]}[]}
            const opt2 = accountsChart.getOption() as {yAxis: {data: string[]; inverse: boolean}[]; series: {name: string; data: number[]}[]}
            expect(opt1.yAxis[0].data).toEqual(expectedLabels)
            expect(opt1.yAxis[0].inverse).toBe(true)
            expect(opt2.yAxis[0].data).toEqual(expectedLabels)
            // Small Spender is index 6, Medium Spender is index 7, the rest hold zero
            const zeros = (v6: number, v7: number) => [0, 0, 0, 0, 0, 0, v6, v7, 0]
            expect(opt1.series.map(s => ({name: s.name, data: s.data}))).toEqual([
                {name: 'Capital', data: zeros(1_200_101.25, 1_140_000.25)},
                {name: 'Votes', data: zeros(2_800_100, 2_400_000)},
            ])
            expect(opt2.series.map(s => ({name: s.name, data: s.data}))).toEqual([
                {name: 'Delegator', data: zeros(81, 40)},
                {name: 'Delegate', data: zeros(3, 2)},
            ])
        },
        tooltipsInView,
        async ({canvasElement}) => {
            const [delegationChart, accountsChart] = [...canvasElement.querySelectorAll<HTMLElement>('[_echarts_instance_]')].map(el => echarts.getInstanceByDom(el)!)
            const tipLinesAt = (chart: echarts.ECharts, dataIndex: number) => {
                chart.setOption({tooltip: {transitionDuration: 0}})
                chart.dispatchAction({type: 'showTip', seriesIndex: 0, dataIndex})
                const tip = chart.getDom().querySelector('[data-chart-tip]')!
                return [...tip.children].map(el => el.textContent)
            }
            // Small Spender is index 6 in data.tracks
            expect(tipLinesAt(delegationChart, 6)).toEqual(['Small Spender', ' Capital≈1.2M NUMN', ' Votes≈2.8M NUMN'])
            expect(tipLinesAt(accountsChart, 6)).toEqual(['Small Spender', ' Delegator81', ' Delegate3'])
        }
    ),
}

const MANY_DELEGATES = Array.from({length: 40}, (_, i) => delegate(acct(100 + i, identity(`Delegate ${i}`)), [trackTotal('30', 40 - i, numn((40 - i) * 1_000), numn((40 - i) * 2_000))]))

export const Many: StoryObj = {
    ...delegatesTab(MANY_DELEGATES),
    play: all(cardsFit, async ({canvasElement}) => {
        expectPagersFit(canvasElement)
        expect(canvasElement.querySelectorAll('[data-slot=table-body] tr')).toHaveLength(20)
        expect(matrixOf(canvasElement).querySelectorAll('a[href^="/account/"]')).toHaveLength(20)
        expect(canvasElement.querySelector('[data-slot=pagination] a[aria-label$="page 2"]')).toHaveAttribute('href', '/delegation?page=2&size=20')
    }),
}

export const LastPage: StoryObj = {
    ...delegatesTab(MANY_DELEGATES, {filters: {page: lastPage(MANY_DELEGATES.length)}}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        expectPagersFit(canvasElement)
        expect(canvasElement.querySelectorAll('[data-slot=table-body] tr')).toHaveLength(20)
        const pager = within(canvas.getByRole('navigation', {name: 'pagination'}))
        await expect(pager.getByRole('link', {current: 'page'})).toHaveTextContent(/^2$/)
        await expect(pager.getByRole('link', {name: 'next page'})).toHaveAttribute('aria-disabled', 'true')
    }),
}

export const EmptyPastLastPage: StoryObj = {
    ...delegatesTab(MANY_DELEGATES, {filters: {page: '99'}}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('No delegates yet.')).toBeInTheDocument()
        expectPagersFit(canvasElement)
    }),
}

export const FilterCounts: StoryObj = {
    ...delegatesTab(EVERY_ROWS, {refs: EVERY_REFS}),
    play: async ({canvasElement}) => {
        expect(await filterOptions(canvasElement, 'Track')).toEqual([
            '[All 4]',
            'Root 0',
            'Runtime Upgrade 0',
            'Wish For Change 0',
            'Identity Admin 0',
            'Referendum Canceller 0',
            'Referendum Killer 0',
            'Small Spender 3',
            'Medium Spender 2',
            'Big Spender 0',
        ])
    },
}

export const SelectedTrack: StoryObj = {
    ...delegatesTab(EVERY_ROWS, {refs: EVERY_REFS, actions: EVERY_ACTIONS, votes: EVERY_VOTES, filters: {track: '30'}}),
    play: all(cardsFit, async ({canvasElement}) => {
        const [head] = within(canvasElement).getAllByRole('row')
        expect(within(head).queryByText('Tracks')).toBeNull()
        // Orbit leads Small Spender (1.6M > Polaris's 1.2M on track 30) and PEOPLE[7] (track 31 only) drops out
        expect(columnTexts(canvasElement, 'Delegators')).toEqual(['19', '60', '2'])
        expect(columnTexts(canvasElement, 'Capital')).toEqual(['≈800K NUMN', '≈400K NUMN', '100 NUMN'])
        expect(columnTexts(canvasElement, 'Votes (7d)')).toEqual(['1.6M NUMN≈−120K', '1.2M NUMN0', '100 NUMN+25'])
        expect(columnTexts(canvasElement, 'Vote Share')).toEqual(['57.14%', '42.85%', '<0.01%'])
        expect(columnTexts(canvasElement, 'Vote Counts')).toEqual(['Total 6·Aye 3·Nay 2·Split 1·Abstain 0', 'Total 6·Aye 5·Nay 1·Abstain 0', '—'])
        expect(columnTexts(canvasElement, 'Participation (180d)')).toEqual(['100.00%', '100.00%', '0.00%'])
        // Orbit has 2 wins out of 5 decided on track 30 (40.00%), Polaris has 4 wins out of 5 decided (80.00%)
        expect(columnTexts(canvasElement, 'Win Rate')).toEqual(['40.00%', '80.00%', '—'])
        expect(canvasElement.querySelector('[data-slot=pagination] a[aria-label$="page 1"]')).toHaveAttribute('href', '/delegation?track=30&page=1&size=20')

        const matrix = matrixOf(canvasElement)
        expect([...matrix.querySelectorAll('a[href^="/account/"]')].map(a => a.textContent)).toEqual([
            'Orbit Labs',
            'Polaris Guild',
            expect.stringMatching(/^nu\w{5}…\w{4}$/),
        ])
        expect(matrixHeaders(matrix)).toEqual(['#14', '#13', '#12', '#10', '#7', '#0'])
        expect(matrixRowStances(matrix, 0)).toEqual(['Split', 'Nay', 'Nay', 'Aye', 'Aye', 'Aye'])
        expect(matrixRowStances(matrix, 1)).toEqual(['Nay', 'Aye', 'Aye', 'Aye', 'Aye', 'Aye'])
        expect(matrixRowStances(matrix, 2)).toEqual(Array(6).fill('No Vote'))
    }),
}

export const FilteredEmpty: StoryObj = {
    ...delegatesTab(EVERY_ROWS, {refs: EVERY_REFS, filters: {track: '0'}}),
    play: async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('No matching delegates.')).toBeInTheDocument()
        expect(tileText(canvasElement, 'Delegates')[1]).toBe('4')
        expect(within(canvasElement).queryByText('Votes', {selector: '[data-slot=card-title]'})).toBeNull()
        expect(canvasElement.querySelector('[data-slot=delegate-votes-matrix]')).toBeNull()
        expect(await filterOptions(canvasElement, 'Track')).toEqual([
            'All 4',
            '[Root 0]',
            'Runtime Upgrade 0',
            'Wish For Change 0',
            'Identity Admin 0',
            'Referendum Canceller 0',
            'Referendum Killer 0',
            'Small Spender 3',
            'Medium Spender 2',
            'Big Spender 0',
        ])
    },
}

export const ResetPageOnFilter: StoryObj = {
    ...delegatesTab(
        Array.from({length: 25}, (_, i) => delegate(acct(100 + i, identity(`Delegate ${i}`)), [trackTotal('30', 25 - i, numn(1_000), numn((25 - i) * 1_000))])),
        {filters: {page: '2'}}
    ),
    play: async ({canvas, userEvent}) => {
        await userEvent.click(canvas.getByRole('combobox', {name: 'Track'}))
        const listbox = await within(document.body).findByRole('listbox')
        await userEvent.click(within(listbox).getByRole('option', {name: /Small Spender/}))
        await expect(getRouter().push).toHaveBeenCalledWith('/delegation?track=30', {scroll: false})
    },
}

export const VotesMatrix: StoryObj = {
    ...delegatesTab(EVERY_ROWS, {refs: EVERY_REFS, actions: EVERY_ACTIONS, votes: EVERY_VOTES}),
    play: all(cardsFit, async ({canvasElement}) => {
        const matrix = matrixOf(canvasElement)
        const accountLinks = [...matrix.querySelectorAll<HTMLElement>('a[href^="/account/"]')]
        expectFits(...accountLinks)
        expect(accountLinks.map(a => a.textContent)).toEqual(['Polaris Guild', 'Orbit Labs', 'Longest display a chain can hold', expect.stringMatching(/^nu\w{5}…\w{4}$/)])
        const cols = [...matrix.querySelectorAll('[data-slot=matrix-column] a')]
        expect(cols.map(a => a.textContent)).toEqual(['#14', '#13', '#12', '#11', '#10', '#9', '#8', '#7', '#6', '#5', '#4', '#3', '#2', '#1', '#0'])
        expect(cols.map(a => a.getAttribute('href'))).toEqual(EVERY_REFS.map(r => `/referendum/${r.index}`))
        expect(matrixRowStances(matrix, 0)).toEqual(['Nay', 'Aye', 'Aye', 'Abstain', 'Aye', 'No Vote', 'Abstain', 'Aye', 'No Vote', 'No Vote', 'Nay', 'Nay', 'Nay', 'Aye', 'Aye'])
        // #14 is Split and #6 was removed so it reads back as No Vote
        expect(matrixRowStances(matrix, 1)).toEqual(['Split', 'Nay', 'Nay', 'Nay', 'Aye', 'No Vote', 'Abstain', 'Aye', 'No Vote', 'No Vote', 'Nay', 'Nay', 'Aye', 'Aye', 'Aye'])
        expect(matrixRowStances(matrix, 2)).toEqual(['No Vote', 'Abstain', 'Nay', 'Nay', 'Nay', 'No Vote', 'No Vote', 'No Vote', 'No Vote', 'No Vote', 'Nay', 'Nay', 'Aye', 'Aye', 'Aye'])
        expect(matrixRowStances(matrix, 3)).toEqual(Array(15).fill('No Vote'))
        expect(matrixLegend(matrix)).toEqual(['Aye', 'Nay', 'Split', 'Abstain', 'No Vote'])
    }),
}

export const VotesMatrixWithoutSplit: StoryObj = {
    ...delegatesTab(EVERY_ROWS, {refs: EVERY_REFS, votes: EVERY_VOTES.filter(v => v.kind !== 'Split')}),
    play: async ({canvasElement}) => {
        expect(matrixLegend(matrixOf(canvasElement))).toEqual(['Aye', 'Nay', 'Abstain', 'No Vote'])
    },
}

export const VotesMatrixHeaderTip: StoryObj = {
    ...One,
    play: async ({canvasElement, userEvent}) => {
        const matrix = matrixOf(canvasElement)
        const checkTip = async (label: string, expected: string) => {
            const link = within(matrix).getByRole('link', {name: label})
            link.scrollIntoView({block: 'nearest', inline: 'center'})
            await userEvent.hover(link)
            await expect(await within(document.body).findByRole('tooltip')).toHaveTextContent(expected)
            await userEvent.unhover(link)
        }
        await checkTip('#10', 'Approved early after eight days waiting for its decision deposit')
        // #3 in mock/data.js has title: null on Wish For Change
        await checkTip('#3', '[Wish For Change] Referendum #3')
    },
}

export const VotesMatrixNoReferenda: StoryObj = {
    ...delegatesTab([delegate(PEOPLE[0], [trackTotal('30', 4, numn(1_000), numn(1_000))])], {refs: []}),
    play: async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('No referenda yet.')).toBeInTheDocument()
        expect(canvasElement.querySelector('[data-slot=delegate-votes-matrix]')).toBeNull()
    },
}

export const VotesMatrixFilteredNoReferenda: StoryObj = {
    ...delegatesTab([delegate(PEOPLE[0], [trackTotal('2', 4, numn(1_000), numn(1_000))])], {
        refs: [approved30(0)],
        filters: {track: '2'},
    }),
    play: async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('No matching referenda.')).toBeInTheDocument()
        expect(canvasElement.querySelector('[data-slot=delegate-votes-matrix]')).toBeNull()
    },
}

// caps at DELEGATE_MATRIX_LIMIT (dropping #0) and excludes referenda submitted past HEAD (#51)
export const VotesMatrixLimit: StoryObj = {
    ...delegatesTab([delegate(PEOPLE[0], [trackTotal('30', 4, numn(1_000), numn(1_000))])], {
        refs: [
            {...approved30(DELEGATE_MATRIX_LIMIT + 1), submittedAt: HEAD + 1},
            ...Array.from({length: DELEGATE_MATRIX_LIMIT + 1}, (_, i) => approved30(DELEGATE_MATRIX_LIMIT - i)),
        ],
    }),
    play: async ({canvasElement}) => {
        const headers = matrixHeaders(matrixOf(canvasElement))
        expect(headers).toHaveLength(DELEGATE_MATRIX_LIMIT)
        expect(headers[0]).toBe(`#${DELEGATE_MATRIX_LIMIT}`)
        expect(headers.at(-1)).toBe('#1')
    },
}

export const VotesMatrixScroll: StoryObj = {
    ...delegatesTab(EVERY_ROWS, {
        refs: Array.from({length: 18}, (_, i) => approved30(18 - i)),
        votes: EVERY_VOTES,
    }),
    play: all(cardsFit, async ({canvasElement}) => {
        const matrix = matrixOf(canvasElement)
        const strip = matrix.querySelector<HTMLElement>('.overflow-x-auto')!
        await expectArrowsWalkToEnd(matrix, strip, 22)
    }),
}
