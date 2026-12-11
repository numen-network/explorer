import type {StoryObj} from '@storybook/nextjs-vite'
import {getRouter} from '@storybook/nextjs-vite/navigation.mock'
import {expect, within} from 'storybook/test'
import {shortAddr} from '@/components/AddressText'
import {ss58Encode} from '@/lib/ss58'
import data from '../../../../mock/data.js'
import {acct, chainInfo, HEAD, identity, numn, PEOPLE, weigh} from '../../../../mock/fixtures.js'
import {counted, listed} from '../../../../mock/fixtures/governance.js'
import {all, axesLegible, cardsFit, columnTexts, expectNamedNavs, expectPagersFit, filterOptions, tileText, tooltipsInView} from '../../../.storybook/fit'
import {lastPage, pageMeta, pageStory} from '../../../.storybook/page'
import DelegationPage from './page'

export default {title: 'Pages/Delegation/Delegators', ...pageMeta(DelegationPage)}

const U128_MAX = (2n ** 128n - 1n).toString()

const trackById = new Map(data.tracks.map(t => [t.id, {id: t.id, name: t.name}]))

interface DelegationFixture {
    id: string
    who: {id: string; identityDisplay?: string}
    target: {id: string; identityDisplay?: string}
    track: {id: string; name: string}
    conviction: string
    balance: string
    votes: string
    block: number
}

interface SummaryFixture {
    delegates: number
    delegators: number
    capital: string
    maxTrackVotes: string
}

const byBigDesc = (a: string, b: string) => (BigInt(b) > BigInt(a) ? 1 : BigInt(b) < BigInt(a) ? -1 : 0)

function delegationRow(who: {id: string}, target: {id: string}, trackId: string, conviction: string, balance: string): DelegationFixture {
    return {
        id: `${who.id}-${trackId}`,
        who,
        target,
        track: trackById.get(trackId)!,
        conviction,
        balance,
        votes: weigh(balance, conviction).toString(),
        block: HEAD - 10_000,
    }
}

function trackDelegationsOf(rows: DelegationFixture[]) {
    const byTrack = new Map<string, {id: string; delegators: number; delegates: Set<string>; capital: bigint; votes: bigint}>()
    for (const d of rows) {
        const cur = byTrack.get(d.track.id) ?? {id: d.track.id, delegators: 0, delegates: new Set<string>(), capital: 0n, votes: 0n}
        cur.delegators += 1
        cur.delegates.add(d.target.id)
        cur.capital += BigInt(d.balance)
        cur.votes += BigInt(d.votes)
        byTrack.set(d.track.id, cur)
    }
    return [...byTrack.values()].map(t => ({id: t.id, delegators: t.delegators, delegates: t.delegates.size, capital: t.capital.toString(), votes: t.votes.toString()}))
}

function defaultSummaryOf(rows: DelegationFixture[], trackDelegations: ReturnType<typeof trackDelegationsOf>): SummaryFixture | null {
    if (rows.length === 0) return null
    const maxByDelegator = new Map<string, bigint>()
    for (const d of rows) {
        const cur = maxByDelegator.get(d.who.id) ?? 0n
        if (BigInt(d.balance) > cur) maxByDelegator.set(d.who.id, BigInt(d.balance))
    }
    return {
        delegates: new Set(rows.map(d => d.target.id)).size,
        delegators: maxByDelegator.size,
        capital: [...maxByDelegator.values()].reduce((s, b) => s + b, 0n).toString(),
        maxTrackVotes: trackDelegations.reduce((m, t) => (BigInt(t.votes) > m ? BigInt(t.votes) : m), 0n).toString(),
    }
}

function delegatorsTab(rows: DelegationFixture[], {filters = {}, summary}: {filters?: Record<string, string>; summary?: SummaryFixture} = {}): StoryObj {
    const sorted = [...rows].sort(
        (a, b) =>
            byBigDesc(a.votes, b.votes) ||
            byBigDesc(a.balance, b.balance) ||
            Number(a.track.id) - Number(b.track.id) ||
            (a.who.id < b.who.id ? -1 : a.who.id > b.who.id ? 1 : 0) ||
            (a.id < b.id ? -1 : 1)
    )
    const trackDelegations = trackDelegationsOf(rows)
    const delegateCount = new Set(rows.map(d => d.target.id)).size
    return pageStory(
        {
            ...data,
            delegatesConnection: {totalCount: delegateCount},
            delegations: listed(sorted),
            delegationsConnection: counted(sorted),
            delegationSummaryById: summary ?? defaultSummaryOf(rows, trackDelegations),
            trackDelegations: listed(trackDelegations),
        },
        {searchParams: {tab: 'delegators', ...filters}}
    )
}

export const Empty: StoryObj = {
    ...delegatorsTab([]),
    play: async ({canvas, canvasElement}) => {
        expectNamedNavs(canvasElement)
        await expect(canvas.getByText('No delegators yet.')).toBeInTheDocument()
        expect(await filterOptions(canvasElement, 'Track')).toBeNull()
        expect(within(canvasElement).queryByText('Track Delegation')).toBeNull()
        expect(canvasElement.querySelectorAll('[_echarts_instance_]')).toHaveLength(0)
    },
}

export const One: StoryObj = {
    ...delegatorsTab([delegationRow(PEOPLE[0], PEOPLE[1], '30', 'Locked2x', numn(12_500.75))]),
    play: all(cardsFit, axesLegible, tooltipsInView, async ({canvasElement}) => {
        expectPagersFit(canvasElement)
        expect(columnTexts(canvasElement, 'Delegator')).toEqual(['Polaris Guild'])
        expect(columnTexts(canvasElement, 'Conviction')).toEqual(['2x'])
    }),
}

// every conviction from 6x down to 0.1x, plus a votes tie settled by capital (95K at 0.1x ahead of 9,500 at 1x)
const EVERY_ROWS = [
    delegationRow(PEOPLE[0], PEOPLE[1], '30', 'Locked6x', numn(400_000)),
    delegationRow(PEOPLE[8], PEOPLE[1], '31', 'Locked5x', numn(250_000.25)),
    delegationRow(PEOPLE[2], PEOPLE[0], '0', 'Locked4x', numn(150_000)),
    delegationRow(PEOPLE[3], PEOPLE[7], '30', 'Locked3x', numn(80_000)),
    delegationRow(PEOPLE[4], PEOPLE[9], '2', 'Locked2x', numn(60_000)),
    delegationRow(PEOPLE[6], PEOPLE[1], '10', 'Locked1x', numn(9_500)),
    delegationRow(PEOPLE[9], PEOPLE[3], '30', 'None', numn(95_000)),
]

const short = (p: {id: string}) => shortAddr(ss58Encode(p.id, chainInfo.ss58))

export const EveryConviction: StoryObj = {
    ...delegatorsTab(EVERY_ROWS),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(columnTexts(canvasElement, 'Delegator')).toEqual([
            'Polaris Guild',
            'Polaris Guild/payouts',
            short(PEOPLE[2]),
            'Redshift',
            'Spamlord',
            short(PEOPLE[9]),
            'Muddy Waters',
        ])
        expect(columnTexts(canvasElement, 'Target')).toEqual([
            'Orbit Labs',
            'Orbit Labs',
            'Polaris Guild',
            'Longest display a chain can hold',
            short(PEOPLE[9]),
            'Redshift',
            'Orbit Labs',
        ])
        expect(columnTexts(canvasElement, 'Track')).toEqual([
            'Small Spender',
            'Medium Spender',
            'Root',
            'Small Spender',
            'Wish For Change',
            'Small Spender',
            'Identity Admin',
        ])
        expect(columnTexts(canvasElement, 'Conviction')).toEqual(['6x', '5x', '4x', '3x', '2x', '0.1x', '1x'])
        expect(columnTexts(canvasElement, 'Capital')).toEqual(['400K NUMN', '≈250K NUMN', '150K NUMN', '80K NUMN', '60K NUMN', '95K NUMN', '9,500 NUMN'])
        expect(columnTexts(canvasElement, 'Votes')).toEqual(['2.4M NUMN', '≈1.25M NUMN', '600K NUMN', '240K NUMN', '120K NUMN', '9,500 NUMN', '9,500 NUMN'])
    }),
}

export const ExtremeAmounts: StoryObj = {
    ...delegatorsTab(
        [
            {...delegationRow(PEOPLE[0], PEOPLE[1], '30', 'Locked6x', U128_MAX), votes: U128_MAX},
            delegationRow(PEOPLE[2], PEOPLE[0], '31', 'None', '0'),
        ],
        {summary: {delegates: 2, delegators: 2, capital: U128_MAX, maxTrackVotes: U128_MAX}}
    ),
    play: all(cardsFit, axesLegible, tooltipsInView, async ({canvasElement}) => {
        expect(tileText(canvasElement, 'Delegates')).toEqual([
            'Delegates',
            '2',
            'Delegators',
            '2',
            'Capital',
            '≈340.28E NUMN',
            'Max delegations',
            '≈340.28E NUMN',
        ])
        expect(columnTexts(canvasElement, 'Capital')).toEqual(['≈340.28E NUMN', '0 NUMN'])
        expect(columnTexts(canvasElement, 'Votes')).toEqual(['≈340.28E NUMN', '0 NUMN'])
    }),
}

const MANY_DELEGATORS = Array.from({length: 40}, (_, i) => delegationRow(acct(200 + i, identity(`Delegator ${i}`)), PEOPLE[i % 2], '30', 'Locked2x', numn((40 - i) * 1_000)))

export const Many: StoryObj = {
    ...delegatorsTab(MANY_DELEGATORS),
    play: all(cardsFit, async ({canvasElement}) => {
        expectPagersFit(canvasElement)
        expect(canvasElement.querySelectorAll('[data-slot=table-body] tr')).toHaveLength(20)
        expect(canvasElement.querySelector('[data-slot=pagination] a[aria-label$="page 2"]')).toHaveAttribute('href', '/delegation?tab=delegators&page=2&size=20')
    }),
}

export const LastPage: StoryObj = {
    ...delegatorsTab(MANY_DELEGATORS, {filters: {page: lastPage(MANY_DELEGATORS.length)}}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        expectPagersFit(canvasElement)
        expect(canvasElement.querySelectorAll('[data-slot=table-body] tr')).toHaveLength(20)
        const pager = within(canvas.getByRole('navigation', {name: 'pagination'}))
        await expect(pager.getByRole('link', {current: 'page'})).toHaveTextContent(/^2$/)
        await expect(pager.getByRole('link', {name: 'next page'})).toHaveAttribute('aria-disabled', 'true')
    }),
}

export const EmptyPastLastPage: StoryObj = {
    ...delegatorsTab(MANY_DELEGATORS, {filters: {page: '99'}}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('No delegators yet.')).toBeInTheDocument()
        expectPagersFit(canvasElement)
    }),
}

export const FilterCounts: StoryObj = {
    ...delegatorsTab(EVERY_ROWS),
    play: async ({canvasElement}) => {
        expect(await filterOptions(canvasElement, 'Track')).toEqual([
            '[All 7]',
            'Root 1',
            'Runtime Upgrade 0',
            'Wish For Change 1',
            'Identity Admin 1',
            'Referendum Canceller 0',
            'Referendum Killer 0',
            'Small Spender 3',
            'Medium Spender 1',
            'Big Spender 0',
        ])
    },
}

export const SelectedTrack: StoryObj = {
    ...delegatorsTab(EVERY_ROWS, {filters: {track: '30'}}),
    play: all(cardsFit, async ({canvasElement}) => {
        const [head] = within(canvasElement).getAllByRole('row')
        expect(within(head).queryByText('Track')).toBeNull()
        expect(columnTexts(canvasElement, 'Delegator')).toEqual(['Polaris Guild', 'Redshift', short(PEOPLE[9])])
        expect(columnTexts(canvasElement, 'Target')).toEqual(['Orbit Labs', 'Longest display a chain can hold', 'Redshift'])
        expect(columnTexts(canvasElement, 'Conviction')).toEqual(['6x', '3x', '0.1x'])
        expect(columnTexts(canvasElement, 'Capital')).toEqual(['400K NUMN', '80K NUMN', '95K NUMN'])
        expect(columnTexts(canvasElement, 'Votes')).toEqual(['2.4M NUMN', '240K NUMN', '9,500 NUMN'])
        expect(canvasElement.querySelector('[data-slot=pagination] a[aria-label$="page 1"]')).toHaveAttribute('href', '/delegation?tab=delegators&track=30&page=1&size=20')
    }),
}

export const FilteredEmpty: StoryObj = {
    ...delegatorsTab(EVERY_ROWS, {filters: {track: '32'}}),
    play: async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('No matching delegators.')).toBeInTheDocument()
        expect(tileText(canvasElement, 'Delegates')[1]).toBe('5')
        expect(await filterOptions(canvasElement, 'Track')).toEqual([
            'All 7',
            'Root 1',
            'Runtime Upgrade 0',
            'Wish For Change 1',
            'Identity Admin 1',
            'Referendum Canceller 0',
            'Referendum Killer 0',
            'Small Spender 3',
            'Medium Spender 1',
            '[Big Spender 0]',
        ])
    },
}

export const ResetPageOnFilter: StoryObj = {
    ...delegatorsTab(
        Array.from({length: 25}, (_, i) => delegationRow(acct(200 + i, identity(`Delegator ${i}`)), PEOPLE[0], '30', 'Locked1x', numn((25 - i) * 1_000))),
        {filters: {page: '2'}}
    ),
    play: async ({canvas, userEvent}) => {
        await userEvent.click(canvas.getByRole('combobox', {name: 'Track'}))
        const listbox = await within(document.body).findByRole('listbox')
        await userEvent.click(within(listbox).getByRole('option', {name: /Small Spender/}))
        await expect(getRouter().push).toHaveBeenCalledWith('/delegation?tab=delegators&track=30', {scroll: false})
    },
}
