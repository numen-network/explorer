import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {Card} from '@/components/ui/card'
import type {AccountVoteRow} from '@/lib/gql'
import {voteEntry, type CountedDelegation} from '@/lib/voteEntry'
import {account, HEAD, numn, PEOPLE, person, weigh} from '../../../../mock/fixtures.js'
import {CHAIN, poll, SUBJECT, vote, voteRows} from '../../../../mock/fixtures/accounts.js'
import {columnTexts} from '../../../.storybook/fit'
import {VotesTable} from './VotesTable'

const meta = {title: 'Pages/Account/Governance | Votes'} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

const MORE = `/account/${SUBJECT}?tab=delegators`

const counted = (i: number, conviction: string, units: number): CountedDelegation => ({conviction, balance: numn(units), votes: String(weigh(numn(units), conviction)), delegator: {id: person(i).id}})

// the delegators past the named few carry no identity
const unnamed = (i: number, units: number): CountedDelegation => ({conviction: 'Locked1x', balance: numn(units), votes: numn(units), delegator: {id: account(200 + i)}})

const REFS = new Map(PEOPLE.map(p => [p.id, p]))

// each standard vote's panel, from the delegations its referendum counts through it
const table = (rows: AccountVoteRow[], delegations: Record<number, CountedDelegation[]> = {}) => {
    const details = new Map(rows.filter(v => v.kind === 'Standard').map(v => [v.id, voteEntry(v, {id: SUBJECT}, delegations[v.referendum.index] ?? [], new Set(), REFS, CHAIN.ss58)]))
    return (
        <Card size="flush">
            <VotesTable rows={rows} details={details} moreHref={MORE} head={HEAD} chain={CHAIN} />
        </Card>
    )
}

const rowOf = (root: HTMLElement, index: number) => within(root).getByRole('link', {name: new RegExp(`^#${index}\\b`)}).closest('tr')!

const expand = async (root: HTMLElement, userEvent: {click: (el: Element) => Promise<void>}, index: number) => {
    await userEvent.click(within(rowOf(root, index)).getByRole('button', {name: 'expand'}))
    return rowOf(root, index).nextElementSibling as HTMLElement
}

const EVERY_KIND_DELEGATIONS = {6: [counted(1, 'Locked3x', 1_500)], 10: [counted(2, 'Locked2x', 3_000), counted(3, 'Locked4x', 1_500)]}

const EVERY_KIND_ROWS = voteRows().map(v => (v.referendum.index === 0 ? {...v, lockedUntil: HEAD} : v.referendum.index === 3 ? {...v, lockedUntil: HEAD + 1} : v))

export const VotesTableEmpty: Story = {
    render: () => table([]),
    play: async ({canvasElement}) => expect(canvasElement.querySelector('tbody td')!.textContent).toBe('None'),
}

// aye, nay, split and abstain, every conviction, each phase a referendum ends in,
// #6 and #10 counting delegations, exact unlock boundaries at HEAD and HEAD + 1,
// one untitled and one removed
export const VotesTableEveryKind: Story = {
    render: () => table(EVERY_KIND_ROWS, EVERY_KIND_DELEGATIONS),
    play: async ({canvasElement}) => {
        expect(columnTexts(canvasElement, 'Referendum')).toEqual([
            '#6 · Fund the Q4 explorer roadmap',
            '#9 · Referendum 9 title',
            '#10 · Referendum 10 title',
            '#1 · Treasury spend for community events across Asia, Europe and the Americas',
            '#0 · Referendum 0 title',
            '#11 · Referendum 11 title',
            '#2',
            '#3 · Referendum 3 title',
            '#4 · Referendum 4 title',
            '#8 · Referendum 8 titleremoved',
        ])
        expect(columnTexts(canvasElement, 'Status')).toEqual(['Deciding', 'Confirming', 'Approved', 'Rejected', 'Approved', 'Timed out', 'Cancelled', 'Timed out', 'Killed', 'Awaiting deposit'])
        expect(columnTexts(canvasElement, 'Vote')).toEqual(['Aye', 'AyeNay', 'Aye', 'Nay', 'Nay', 'AyeNayAbstain', 'Nay', 'Aye', 'Nay', 'Aye'])
        expect(columnTexts(canvasElement, 'Conviction')).toEqual(['1x', '0.1x', '3x', '6x', '0.1x', '0.1x', '2x', '4x', '5x', '1x'])
        expect(columnTexts(canvasElement, 'Capital')).toEqual([
            '1,000 NUMN',
            '4,000 NUMN1,500 NUMN',
            '1,500 NUMN',
            '250,000 NUMN',
            '2,000 NUMN',
            '100 NUMN100 NUMN9,800 NUMN',
            '2,500 NUMN',
            '2,750 NUMN',
            '3,000 NUMN',
            '3,250 NUMN',
        ])
        expect(columnTexts(canvasElement, 'Votes')).toEqual([
            '5,500 NUMN1,000 + 4,500 received',
            '400 NUMN150 NUMN',
            '16.5K NUMN4,500 + 12K received',
            '1.5M NUMN',
            '200 NUMN',
            '10 NUMN10 NUMN980 NUMN',
            '5,000 NUMN',
            '11K NUMN',
            '15K NUMN',
            '3,250 NUMN',
        ])
        // ongoing rows show —, #0 at lockedUntil === HEAD is Unlockable while #3 at HEAD + 1 counts down in 10s,
        // #1 runs months past the head and #8 was unlocked
        expect(columnTexts(canvasElement, 'Unlocks')).toEqual([
            '—',
            '—',
            '#940,560 · Unlockable',
            '#2,478,720 · in 5mo 21d',
            '#1,000,000 · Unlockable',
            '#520,960 · Unlockable',
            '#652,000 · Unlockable',
            '#1,000,001 · in 10s',
            '#790,000 · Unlockable',
            '#996,000 · Unlocked',
        ])
        // only a standard vote opens, a split has no conviction to show and carries no delegations
        const rows = within(canvasElement).getAllByRole('row').slice(1)
        expect(rows.map(r => within(r).queryByRole('button', {name: 'expand'}) != null)).toEqual([true, false, true, true, true, false, true, true, true, true])
    },
}

// VoteDetail across every delegator-count regime: 0, 2, exact inline cap (10), cap + 1 (11 singular), and 12 (plural)
const EXPANDED_ROWS = [
    vote(0, {referendum: poll(3, 'TimedOut', 820_960)}),
    vote(1, {conviction: 'Locked3x', referendum: poll(10, 'Approved', 698_640)}),
    vote(2, {referendum: poll(6, 'Ongoing', null)}),
    vote(3, {referendum: poll(0, 'Approved', 588_640)}),
    vote(4, {referendum: poll(1, 'Rejected', 543_360)}),
]

const EXPANDED_DELEGATIONS: Record<number, CountedDelegation[]> = {
    10: [counted(2, 'Locked2x', 3_000), counted(3, 'Locked4x', 1_500)],
    6: Array.from({length: 10}, (_, i) => unnamed(i, 10_000 - i * 500)),
    0: Array.from({length: 11}, (_, i) => unnamed(20 + i, 11_000 - i * 500)),
    1: Array.from({length: 12}, (_, i) => unnamed(40 + i, 12_000 - i * 500)),
}

export const VotesTableExpanded: Story = {
    render: () => table(EXPANDED_ROWS, EXPANDED_DELEGATIONS),
    play: async ({canvasElement, userEvent}) => {
        const nonePanel = await expand(canvasElement, userEvent, 3)
        expect(within(nonePanel).getByText('Direct votes')).toBeInTheDocument()
        expect(within(nonePanel).queryByText('Delegation list')).toBeNull()

        const twoPanel = await expand(canvasElement, userEvent, 10)
        const twoList = within(twoPanel).getByText('Delegation list').parentElement!
        expect(columnTexts(twoList, 'Capital')).toEqual(['3,000 NUMN 2x', '1,500 NUMN 4x'])
        expect(columnTexts(twoList, 'Votes')).toEqual(['6,000 NUMN', '6,000 NUMN'])
        expect(within(twoPanel).queryByRole('link', {name: /more delegator/})).toBeNull()

        const capPanel = await expand(canvasElement, userEvent, 6)
        const capList = within(capPanel).getByText('Delegation list').parentElement!
        expect(columnTexts(capList, 'Delegator')).toHaveLength(10)
        expect(within(capPanel).queryByRole('link', {name: /more delegator/})).toBeNull()

        const singularPanel = await expand(canvasElement, userEvent, 0)
        const singularList = within(singularPanel).getByText('Delegation list').parentElement!
        expect(columnTexts(singularList, 'Delegator')).toHaveLength(10)
        const singularMore = within(singularPanel).getByRole('link', {name: /^1 more delegator on the account page/})
        expect(singularMore.getAttribute('href')).toBe(MORE)

        const pluralPanel = await expand(canvasElement, userEvent, 1)
        const pluralList = within(pluralPanel).getByText('Delegation list').parentElement!
        expect(columnTexts(pluralList, 'Delegator')).toHaveLength(10)
        const pluralMore = within(pluralPanel).getByRole('link', {name: /^2 more delegators on the account page/})
        expect(pluralMore.getAttribute('href')).toBe(MORE)
    },
}
