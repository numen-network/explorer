import type {StoryObj} from '@storybook/nextjs-vite'
import {expect} from 'storybook/test'
import data from '../../../../mock/data.js'
import {acct, chainInfo, HEAD, identity, numn, PEOPLE} from '../../../../mock/fixtures.js'
import {listed} from '../../../../mock/fixtures/governance.js'
import {all, cardsFit, columnTexts, expectPagersFit} from '../../../.storybook/fit'
import {pageMeta, pageStory} from '../../../.storybook/page'
import {fmtApprox} from '@/lib/format'
import GovernancePage from './page'

export default {title: 'Pages/Governance/Voters', ...pageMeta(GovernancePage)}

const U128_MAX = (2n ** 128n - 1n).toString()
const byBigDesc = (a: string, b: string) => (BigInt(b) > BigInt(a) ? 1 : BigInt(b) < BigInt(a) ? -1 : 0)

interface VoterFixture {
    id: string
    maxVoted: string
    directVotes: string
    aye: number
    nay: number
    split: number
    abstain: number
    lastVote: {index: number; status: string}
    account: {
        id: string
        firstSeenBlock: number
        delegate: {maxTrackVotes: string} | null
        delegator: {maxTrackVotes: string} | null
    }
    directVoted: number
    delegatedVoted: number
}

interface VoterTraits {
    firstSeenBlock?: number
    maxVoted?: string
    directVotes?: string
    receivedVotes?: string
    delegatedVotes?: string
    aye?: number
    nay?: number
    split?: number
    abstain?: number
    lastVote?: {index: number; status: string}
    directVoted?: number
    delegatedVoted?: number
}

function voter(person: {id: string}, traits: VoterTraits = {}): VoterFixture {
    const {
        firstSeenBlock = 0,
        directVotes = numn(100),
        maxVoted = directVotes,
        receivedVotes,
        delegatedVotes,
        aye = 1,
        nay = 0,
        split = 0,
        abstain = 0,
        lastVote = {index: 1, status: 'Ongoing'},
        directVoted = 1,
        delegatedVoted = 0,
    } = traits
    return {
        id: person.id,
        maxVoted,
        directVotes,
        aye,
        nay,
        split,
        abstain,
        lastVote,
        account: {
            ...person,
            firstSeenBlock,
            delegate: receivedVotes ? {maxTrackVotes: receivedVotes} : null,
            delegator: delegatedVotes ? {maxTrackVotes: delegatedVotes} : null,
        },
        directVoted,
        delegatedVoted,
    }
}

// an account first seen at the head opens its window there, where no referendum is open
const OPEN = 6

function votersTab(rows: VoterFixture[]): StoryObj {
    const sorted = [...rows].sort((a, b) => byBigDesc(a.maxVoted, b.maxVoted) || (a.id < b.id ? -1 : 1))
    return pageStory(
        {
            ...data,
            voterStats: listed(sorted),
            voterStatsConnection: {totalCount: rows.length},
            // the participation window opens at genesis
            blocks: (args: {where?: {timestamp_gte?: string}}) => (args.where?.timestamp_gte != null ? [{height: 0}] : data.blocks(args)),
            votesConnection: ({where}: {where: {voter: {id_eq: string}}}) => ({totalCount: rows.find(v => v.id === where.voter.id_eq)!.directVoted}),
            delegatedVotesConnection: ({where}: {where: {delegator: {id_eq: string}}}) => ({totalCount: rows.find(v => v.id === where.delegator.id_eq)!.delegatedVoted}),
            referendumsConnection: ({where}: {where?: {OR?: [unknown, {endedAt_gte: number}]}}) => ({totalCount: where?.OR?.[1].endedAt_gte === HEAD ? 0 : OPEN}),
        },
        {searchParams: {tab: 'voters'}}
    )
}

export const Empty: StoryObj = {
    ...votersTab([]),
    play: async ({canvas}) => expect(canvas.getByText('No voters yet.')).toBeInTheDocument(),
}

export const One: StoryObj = {
    ...votersTab([voter(PEOPLE[0], {directVotes: numn(12_500.75), aye: 2, nay: 1, directVoted: 3, lastVote: {index: 5, status: 'Ongoing'}})]),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(columnTexts(canvasElement, 'Last Vote')).toEqual(['#5'])
        expect(columnTexts(canvasElement, 'Vote Counts')).toEqual(['Total 3·Aye 2·Nay 1·Abstain 0'])
        expect(columnTexts(canvasElement, 'Participation (180d)')).toEqual(['50.00%'])
        expect(columnTexts(canvasElement, 'Direct Votes')).toEqual([fmtApprox(numn(12_500.75), chainInfo.decimals, chainInfo.symbol)])
        expect(columnTexts(canvasElement, 'Received Votes')).toEqual(['0 NUMN'])
        expect(columnTexts(canvasElement, 'Delegated Votes')).toEqual(['0 NUMN'])
    }),
}

const EVERY_CASE = [
    voter(PEOPLE[0], {
        maxVoted: U128_MAX,
        directVotes: U128_MAX,
        receivedVotes: numn(1_420_000),
        delegatedVotes: numn(7_500.5),
        aye: 34,
        nay: 10,
        split: 2,
        abstain: 1,
        directVoted: 4,
        delegatedVoted: 1,
        lastVote: {index: 41, status: 'Ongoing'},
    }),
    voter(PEOPLE[1], {
        maxVoted: numn(2_000_000),
        directVotes: '0',
        aye: 12,
        nay: 3,
        directVoted: 6,
        lastVote: {index: 7, status: 'Approved'},
    }),
    voter(PEOPLE[7], {
        maxVoted: numn(200_000),
        directVotes: '0',
        delegatedVotes: numn(200_000),
        aye: 2,
        directVoted: 0,
        delegatedVoted: 2,
        lastVote: {index: 7, status: 'Approved'},
    }),
    voter(PEOPLE[3], {
        firstSeenBlock: 0,
        maxVoted: numn(50_000),
        directVotes: numn(50_000),
        aye: 1,
        directVoted: 0,
        delegatedVoted: 0,
        lastVote: {index: 3, status: 'TimedOut'},
    }),
    voter(PEOPLE[2], {
        firstSeenBlock: HEAD,
        maxVoted: numn(0.001),
        directVotes: numn(0.001),
        aye: 0,
        abstain: 1,
        lastVote: {index: 9, status: 'Ongoing'},
    }),
]

export const EveryCase: StoryObj = {
    ...votersTab(EVERY_CASE),
    play: all(cardsFit, async ({canvasElement}) => {
        const approx = (v: string) => fmtApprox(v, chainInfo.decimals, chainInfo.symbol)
        expect(columnTexts(canvasElement, 'Last Vote')).toEqual(['#41', '#7', '#7', '#3', '#9'])
        expect(columnTexts(canvasElement, 'Vote Counts')).toEqual([
            'Total 47·Aye 34·Nay 10·Split 2·Abstain 1',
            'Total 15·Aye 12·Nay 3·Abstain 0',
            'Total 2·Aye 2·Nay 0·Abstain 0',
            'Total 1·Aye 1·Nay 0·Abstain 0',
            'Total 1·Aye 0·Nay 0·Abstain 1',
        ])
        expect(columnTexts(canvasElement, 'Participation (180d)')).toEqual(['83.33%', '100.00%', '33.33%', '0.00%', '—'])
        expect(columnTexts(canvasElement, 'Direct Votes')).toEqual(EVERY_CASE.map(v => approx(v.directVotes)))
        expect(columnTexts(canvasElement, 'Received Votes')).toEqual(EVERY_CASE.map(v => approx(v.account.delegate?.maxTrackVotes ?? '0')))
        expect(columnTexts(canvasElement, 'Delegated Votes')).toEqual(EVERY_CASE.map(v => approx(v.account.delegator?.maxTrackVotes ?? '0')))
    }),
}

export const Many: StoryObj = {
    ...votersTab(Array.from({length: 40}, (_, i) => voter(acct(100 + i, identity(`Voter ${i}`)), {directVotes: numn((40 - i) * 1000)}))),
    play: all(cardsFit, async ({canvasElement}) => {
        expectPagersFit(canvasElement)
        expect(canvasElement.querySelectorAll('[data-slot=table-body] tr')).toHaveLength(20)
        expect(canvasElement.querySelector('[data-slot=pagination] a[aria-label$="page 2"]')).toHaveAttribute('href', '/governance?tab=voters&page=2&size=20')
    }),
}
