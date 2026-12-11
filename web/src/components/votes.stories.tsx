import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect, waitFor, within} from 'storybook/test'
import type {IdentityRef} from '@/lib/identity'
import type {Paging} from '@/lib/paging'
import {ss58Encode} from '@/lib/ss58'
import {numn, person} from '../../../mock/fixtures.js'
import {MAX_U128} from '../../../mock/fixtures/accounts.js'
import {anon, CHAIN} from '../../../mock/fixtures/governance.js'
import {all, cardsFit, columnTexts, expectFits, expectPagersFit, progressIn} from '../../.storybook/fit'
import {urlUpdates} from '../../.storybook/url'
import VoteLists, {type Delegator, type SplitEntry, type VoteEntry, type VoteGroup, type VoteRows} from './votes'

const meta = {title: 'Pages/Referendum/Votes'} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

const weigh = (capital: string, conviction: string) => String(conviction === '0.1x' ? BigInt(capital) / 10n : BigInt(capital) * BigInt(conviction.replace('x', '')))
const addr = (id: string) => ss58Encode(id, CHAIN.ss58)

const delegator = (acc: IdentityRef & {id: string}, conviction: string, capital: number): Delegator => ({addr: addr(acc.id), acc, conviction, capital: numn(capital), votes: weigh(numn(capital), conviction)})

const vote = (i: number, conviction: string, capital: number, delegators: Delegator[] = [], delegatorCount = delegators.length): VoteEntry => {
    const acc = person(i)
    return {
        id: `vote-${i}`,
        addr: addr(acc.id),
        acc,
        conviction,
        capital: numn(capital),
        selfVotes: weigh(numn(capital), conviction),
        delegatorCount,
        delegatedCapital: String(delegators.reduce((n, d) => n + BigInt(d.capital), 0n)),
        delegatedVotes: String(delegators.reduce((n, d) => n + BigInt(d.votes), 0n)),
        delegators,
        block: 962_000 + i,
    }
}

const splitVote = (i: number, ...amounts: number[]): SplitEntry => {
    const acc = person(i)
    return {id: `split-${i}`, addr: addr(acc.id), acc, amounts: amounts.map(numn), block: 962_000 + i}
}

const FIRST: Paging = {page: 1, size: 20, offset: 0}

// totals for Aye, Nay, Abstain and Split, a list without a total has no chip
const groups = (at: string, ...totals: number[]): VoteGroup[] =>
    ['Aye', 'Nay', 'Abstain', 'Split'].slice(0, totals.length).map((label, i) => ({label, total: totals[i], href: `/referendum/12?tab=votes&group=${label.toLowerCase()}`, active: label === at}))

const lists = (chips: VoteGroup[], list: VoteRows, paging = FIRST): Story => ({render: () => <VoteLists groups={chips} list={list} pivotal={null} searched={false} paging={paging} decimals={CHAIN.decimals} symbol={CHAIN.symbol} />})

// the side's tally is every row on the list, so the shares add up to 100%
const standard = (rows: VoteEntry[]): VoteRows => ({kind: 'standard', whole: String(rows.reduce((n, v) => n + BigInt(v.selfVotes) + BigInt(v.delegatedVotes), 0n)), rows})
const splits = (labels: string[], rows: SplitEntry[]): VoteRows => ({kind: 'split', labels, rows})

export const ExtremeNumbers: Story = {
    ...lists(
        groups('Aye', 3, 0, 0),
        standard([vote(0, '6x', 1_000_000_000_000, [delegator(anon(1), '6x', 999_999_999_999)]), vote(1, '1x', 0.000_001), vote(2, '0.1x', 0)])
    ),
    play: async context => {
        const {canvas, canvasElement, userEvent} = context
        await expect(columnTexts(canvasElement, 'Capital')).toEqual(['1T NUMN 6x', '≈0 NUMN 1x', '0 NUMN 0.1x'])
        await expect(columnTexts(canvasElement, 'Votes')).toEqual(['6T NUMN', '≈0 NUMN', '0 NUMN'])
        await expect(columnTexts(canvasElement, 'Received')).toEqual(['≈5.99T NUMN (1)', '—', '—'])
        await expect(columnTexts(canvasElement, 'Share')).toEqual(['99.99%', '<0.01%', '0.00%'])
        await userEvent.click(canvas.getAllByRole('button', {name: 'expand'})[0])
        const delegationList = (await canvas.findByRole('heading', {name: 'Delegation list'})).parentElement!
        await expect(columnTexts(delegationList, 'Capital')).toEqual(['≈999.99B NUMN 6x'])
        await expect(columnTexts(delegationList, 'Votes')).toEqual(['≈5.99T NUMN'])
        await cardsFit(context)
    },
}

// split amount formatting and Approx truncation edges from zero and dust up to MAX_U128
export const SplitAmountEdges: Story = {
    ...lists(
        groups('Split', 0, 0, 0, 7),
        splits(
            ['Aye', 'Nay'],
            [
                splitVote(0, 1.15, 4.35),
                splitVote(1, 8_200_000, 5_100_000),
                splitVote(2, 99.999, 9_999.99),
                splitVote(3, 0.000_001, 0.019),
                splitVote(4, 0, 0.000_001),
                splitVote(5, 1_000_000_000_000, 999_999_999_999),
                {...splitVote(6), amounts: [MAX_U128, numn(2.01)]},
            ]
        )
    ),
    play: all(cardsFit, async ({canvas}) => {
        const parts = canvas.getAllByRole('row').slice(1).map(row => [...row.querySelectorAll('td')].slice(1, 3).map(cell => cell.textContent))
        await expect(parts).toEqual([
            ['1.15 NUMN', '4.35 NUMN'],
            ['8.2M NUMN', '5.1M NUMN'],
            ['≈99.99 NUMN', '9,999.99 NUMN'],
            ['≈0 NUMN', '≈0.01 NUMN'],
            ['0 NUMN', '≈0 NUMN'],
            ['1T NUMN', '≈999.99B NUMN'],
            ['≈340.28E NUMN', '2.01 NUMN'],
        ])
    }),
}

// when every standard vote carries zero balance (whole === '0'), ShareBar renders — at 0%
export const ZeroTallyStandard: Story = {
    ...lists(groups('Aye', 2, 0, 0), standard([vote(0, '1x', 0), vote(1, '0.1x', 0)])),
    play: all(cardsFit, async ({canvasElement}) => {
        await expect(columnTexts(canvasElement, 'Share')).toEqual(['—', '—'])
        await expect(progressIn(canvasElement)).toEqual([0, 0])
    }),
}

// typing and clearing SearchBox clears group, page and size from the url
export const SearchResetsUrl: Story = {
    ...lists(groups('Nay', 5, 2, 0), standard([vote(0, '1x', 1_000)])),
    parameters: {searchParams: {tab: 'votes', group: 'nay', page: '2', size: '50'}},
    play: async ({canvas, userEvent}) => {
        const input = canvas.getByPlaceholderText('Search for address/identity')
        await userEvent.type(input, 'Redshift')
        await waitFor(() => expect(urlUpdates).toHaveBeenCalledTimes(1))
        await expect(urlUpdates.mock.lastCall![0].queryString).toBe('?tab=votes&q=Redshift')
        await expect(urlUpdates.mock.lastCall![0].options).toMatchObject({history: 'push', shallow: false, scroll: false})
        await userEvent.clear(input)
        await waitFor(() => expect(urlUpdates).toHaveBeenCalledTimes(2), {timeout: 200})
        await expect(urlUpdates.mock.lastCall![0].queryString).toBe('?tab=votes')
    },
}

// MAX_LIST_ROWS cap boundary on Votes Pager: 10,000 stays uncapped, 10,001 shows Latest 10,000
export const VotesCappedAtMaxRows: Story = {
    render: () => (
        <div className="space-y-6">
            <VoteLists groups={groups('Aye', 10_000, 0, 0)} list={standard([vote(0, '1x', 1_000)])} pivotal={null} searched={false} paging={FIRST} decimals={CHAIN.decimals} symbol={CHAIN.symbol} />
            <VoteLists groups={groups('Aye', 10_001, 0, 0)} list={standard([vote(0, '1x', 1_000)])} pivotal={null} searched={false} paging={FIRST} decimals={CHAIN.decimals} symbol={CHAIN.symbol} />
        </div>
    ),
    play: all(cardsFit, async ({canvasElement}) => {
        const pagers = [...canvasElement.querySelectorAll<HTMLElement>('[data-slot=pagination]')]
        await expect(pagers).toHaveLength(2)
        await expect(within(pagers[0]).queryByText('Latest 10,000')).toBeNull()
        await expect(within(pagers[1]).getByText('Latest 10,000')).toBeVisible()
        expectPagersFit(canvasElement)
    }),
}

// expanded Stat rows wrap extreme MAX_U128 amounts without overflowing narrow cards
export const ExtremeVoteDetail: Story = {
    ...lists(
        groups('Aye', 1, 0, 0),
        standard([
            {
                ...vote(0, '6x', 1),
                capital: MAX_U128,
                selfVotes: MAX_U128,
                delegatorCount: 1,
                delegatedCapital: MAX_U128,
                delegatedVotes: MAX_U128,
                delegators: [{...delegator(anon(1), '6x', 1), capital: MAX_U128, votes: MAX_U128}],
            },
        ])
    ),
    play: async context => {
        const {canvas, canvasElement, userEvent} = context
        await userEvent.click(canvas.getByRole('button', {name: 'expand'}))
        const directHeading = await canvas.findByRole('heading', {name: 'Direct votes'})
        const receivedHeading = canvas.getByRole('heading', {name: 'Received votes'})
        expectFits(...directHeading.nextElementSibling!.children, ...receivedHeading.nextElementSibling!.children)
        await cardsFit(context)
    },
}
