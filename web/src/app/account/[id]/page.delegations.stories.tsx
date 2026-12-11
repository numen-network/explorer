import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, userEvent, within} from 'storybook/test'
import {shortAddr} from '@/components/AddressText'
import {ss58Encode} from '@/lib/ss58'
import {delegatedVoteOut, delegationAction, delegationActionRows, delegationActionsOf, delegationStep, MAX_U128, poll, TRACKS} from '../../../../../mock/fixtures/accounts.js'
import {chainInfo, HEAD, numn, person, squidId} from '../../../../../mock/fixtures.js'
import {all, cardsFit, columnTexts, expectPagersFit} from '../../../../.storybook/fit'
import {pageMeta} from '../../../../.storybook/page'
import AccountPage from './page'
import {wellKnown, story, voting, summaries, viewOptions, activePage, pagerHrefs} from './page.stories.helpers'

export default {title: 'Pages/Account/Governance | Delegations', ...pageMeta(AccountPage), decorators: [wellKnown]}

const track = (name: string) => TRACKS.find(t => t.name === name)!
const [ROOT, UPGRADE, WISH, IDENTITY, SMALL, BIG] = ['root', 'runtime_upgrade', 'wish_for_change', 'identity_admin', 'small_spender', 'big_spender'].map(track)
const [POLARIS, ORBIT, PLAIN, NOVA] = [person(0), person(1), person(2), person(5)]

const step = (block: number, target: typeof POLARIS, on: typeof ROOT, conviction: string, units: number, method = 'Delegated') => delegationStep(block, target, on, {method, conviction, balance: numn(units)})

// newest first the way the history lists them. Nova Fund held Big Spender
// and let it go, Polaris Guild held Root twice before its standing Root
const STEPS = [
    step(998_000, POLARIS, UPGRADE, 'Locked1x', 2_000.25),
    step(997_000, PLAIN, IDENTITY, 'Locked1x', 500),
    step(995_000, ORBIT, WISH, 'Locked3x', 3_000.5),
    step(994_000, POLARIS, SMALL, 'Locked1x', 2_000.25),
    step(990_000, POLARIS, ROOT, 'None', 1_000),
    step(975_000, POLARIS, ROOT, 'None', 1_000, 'Undelegated'),
    step(970_000, POLARIS, ROOT, 'None', 1_000),
    step(965_000, POLARIS, ROOT, 'None', 600, 'Undelegated'),
    step(960_000, POLARIS, ROOT, 'None', 600),
    step(950_000, NOVA, BIG, 'Locked2x', 800, 'Undelegated'),
    step(900_000, NOVA, BIG, 'Locked2x', 800),
]

// each vote casts 15K at block HEAD - 500 * (i + 1) unless given
const cast = (i: number, voter: typeof POLARIS, on: typeof ROOT, aye: boolean, endedAt: number | null = null, submittedAt = 985_000, block?: number) =>
    delegatedVoteOut(i, endedAt == null ? 'Ongoing' : 'Approved', {voter, aye, ...(block != null && {block}), referendum: poll(i, endedAt == null ? 'Ongoing' : 'Approved', endedAt, {track: on, submittedAt})})

// Polaris's Root vote #2 lands in its second ended Root delegation, Orbit's Wish votes are all-Nay,
// Orbit's Root vote counts nowhere, and Nova's Big Spender votes probe exact endedAt >= block and submittedAt < end bounds
const VOTES = [
    cast(0, POLARIS, ROOT, true),
    cast(1, POLARIS, ROOT, false, HEAD - 1_000),
    cast(2, POLARIS, ROOT, true, 980_000, 968_000, 972_000),
    cast(3, POLARIS, UPGRADE, true),
    cast(4, POLARIS, SMALL, true),
    cast(5, POLARIS, SMALL, true),
    cast(6, ORBIT, WISH, false),
    cast(7, ORBIT, WISH, false),
    cast(9, ORBIT, ROOT, true),
    cast(10, NOVA, BIG, true, 900_000, 895_000, 900_000),
    cast(11, NOVA, BIG, true, 899_999, 890_000, 899_000),
    cast(12, NOVA, BIG, true, 960_000, 949_999, 949_999),
    cast(13, NOVA, BIG, true, 970_000, 950_000, 951_000),
]

// referenda open while each delegation lasted, by the block it began
const OPEN: Record<number, number> = {900_000: 3, 960_000: 1, 970_000: 2, 990_000: 3, 994_000: 4, 995_000: 4, 997_000: 2, 998_000: 1}

const delegations = (open = OPEN) =>
    story({account: voting(numn(3_000.5)), delegationActions: STEPS, delegatedVotesOut: VOTES, counts: {open: (w: {OR: [unknown, {endedAt_gte: number}]}) => open[w.OR[1].endedAt_gte]}}, {tab: 'delegations'})

// a delegate's standing row comes before its ended one
const delegateRow = (root: HTMLElement, name: string, at = 0) => within(root).getAllByRole('link', {name})[at].closest('tr')!

const expand = async (root: HTMLElement, name: string, at = 0) => {
    await userEvent.click(within(delegateRow(root, name, at)).getByRole('button', {name: 'expand'}))
    return within(delegateRow(root, name, at).nextElementSibling as HTMLElement).getByRole('table')
}

const PLAIN_NAME = shortAddr(ss58Encode(PLAIN.id, chainInfo.ss58))

// a single standing delegation to one delegate on one track
export const One: StoryObj = {
    ...story(
        {
            account: voting(numn(1_000)),
            delegationActions: [step(990_000, POLARIS, ROOT, 'Locked2x', 1_000)],
            delegatedVotesOut: [cast(0, POLARIS, ROOT, true)],
            counts: {open: () => 2},
        },
        {tab: 'delegations'}
    ),
    play: async ({canvasElement}) => {
        expect(summaries(canvasElement)).toEqual([{Delegates: '1', Tracks: '1', Delegated: '1,000 NUMN', Participation: '50.00%'}])
        expect(columnTexts(canvasElement, 'Delegate')).toEqual(['Polaris Guild'])
        expect(columnTexts(canvasElement, 'Referenda')).toEqual(['1 of 21 aye'])
    },
}

// standing rows first then ended ones, summary tile, all-Nay breakdown,
// repeated ended track deduplication, overlap bounds, zero-cast fallbacks, and drill-down link
export const ByDelegate: StoryObj = {
    ...delegations(),
    play: async ({canvasElement}) => {
        expect(summaries(canvasElement)).toEqual([{Delegates: '3', Tracks: '5', Delegated: '3,000.5 NUMN', Participation: '50.00%'}])
        expect(columnTexts(canvasElement, 'Delegate')).toEqual(['Polaris Guild', 'Orbit Labs', PLAIN_NAME, 'Nova Fundended', 'Polaris Guildended'])
        expect(columnTexts(canvasElement, 'Tracks')).toEqual(['3', '1', '1', '1', '1'])
        expect(columnTexts(canvasElement, 'Capital')).toEqual(['2,000.25 NUMN', '3,000.5 NUMN', '500 NUMN', '800 NUMN', '1,000 NUMN'])
        expect(columnTexts(canvasElement, 'Referenda')).toEqual(['5 of 84 aye · 1 nay', '2 of 40 aye · 2 nay', '0 of 2', '2 of 32 aye', '1 of 31 aye'])
        expect(columnTexts(canvasElement, 'Participation')).toEqual(['62.50%', '50.00%', '0.00%', '66.66%', '33.33%'])
        expect(columnTexts(canvasElement, 'Votes cast')).toEqual(['75K NUMN', '30K NUMN', '—', '30K NUMN', '15K NUMN'])
        expect(columnTexts(canvasElement, 'Last vote')).toEqual(['#999,500', '#996,500', '—', '#949,999', '#972,000'])
        expect(columnTexts(canvasElement, 'Since')).toEqual(['#990,000', '#995,000', '#997,000', '#900,000', '#960,000'])
        expect(within(delegateRow(canvasElement, PLAIN_NAME)).queryByRole('link', {name: '0'})).toBeNull()
        const link = within(delegateRow(canvasElement, 'Polaris Guild')).getByRole('link', {name: '5'})
        const url = new URL(link.getAttribute('href')!, 'http://x')
        expect(Object.fromEntries(url.searchParams)).toEqual({tab: 'votes', view: 'delegated', delegate: ss58Encode(POLARIS.id, chainInfo.ss58)})
    },
}

// expanding both standing and ended Polaris Guild rows side by side, with two faded ended Root rows under Tracks: 1
export const Expanded: StoryObj = {
    ...delegations(),
    play: async ({canvasElement}) => {
        expect([0, 1].map(at => delegateRow(canvasElement, 'Polaris Guild', at).classList.contains('opacity-50'))).toEqual([false, true])

        const standingPanel = await expand(canvasElement, 'Polaris Guild', 0)
        expect(columnTexts(standingPanel, 'Track')).toEqual(['Root', 'Small Spender', 'Runtime Upgrade'])
        expect(columnTexts(standingPanel, 'Conviction')).toEqual(['0.1x', '1x', '1x'])
        expect(columnTexts(standingPanel, 'Capital')).toEqual(['1,000 NUMN', '2,000.25 NUMN', '2,000.25 NUMN'])
        expect(columnTexts(standingPanel, 'Votes')).toEqual(['100 NUMN', '2,000.25 NUMN', '2,000.25 NUMN'])
        expect(columnTexts(standingPanel, 'Referenda')).toEqual(['2 of 31 aye · 1 nay', '2 of 42 aye', '1 of 11 aye'])
        expect(columnTexts(standingPanel, 'Participation')).toEqual(['66.66%', '50.00%', '100.00%'])
        expect(columnTexts(standingPanel, 'Votes cast')).toEqual(['30K NUMN', '30K NUMN', '15K NUMN'])
        expect(columnTexts(standingPanel, 'Since')).toEqual(['#990,000', '#994,000', '#998,000'])
        expect(columnTexts(standingPanel, 'Until')).toEqual(['—', '—', '—'])
        expect(within(standingPanel).queryAllByRole('link', {name: /^\d+$/})).toEqual([])
        expect([...standingPanel.querySelectorAll(':scope > tbody > tr')].map(tr => tr.classList.contains('opacity-50'))).toEqual([false, false, false])

        const endedPanel = await expand(canvasElement, 'Polaris Guild', 1)
        expect(columnTexts(endedPanel, 'Track')).toEqual(['Root', 'Root'])
        expect(columnTexts(endedPanel, 'Referenda')).toEqual(['0 of 1', '1 of 21 aye'])
        expect(columnTexts(endedPanel, 'Since')).toEqual(['#960,000', '#970,000'])
        expect(columnTexts(endedPanel, 'Until')).toEqual(['#965,000', '#975,000'])
        expect([...endedPanel.querySelectorAll(':scope > tbody > tr')].map(tr => tr.classList.contains('opacity-50'))).toEqual([true, true])
    },
}

// no referendum opened on Identity Admin since the account delegated it, so there is no rate to give
export const NothingOpen: StoryObj = {
    ...delegations({...OPEN, 997_000: 0}),
    play: async ({canvasElement}) => {
        expect(columnTexts(canvasElement, 'Participation')[2]).toBe('—')
        expect(summaries(canvasElement)).toEqual([{Delegates: '3', Tracks: '5', Delegated: '3,000.5 NUMN', Participation: '55.55%'}])
    },
}

// only ended delegations plus a same-block conviction:null pair that drops out, with no open referenda
const ALL_ENDED_STEPS = [
    delegationStep(960_000, ORBIT, SMALL, {id: squidId(960_000, 3), indexInBlock: 3, method: 'Undelegated', conviction: null, balance: null}),
    delegationStep(960_000, ORBIT, SMALL, {id: squidId(960_000, 2), indexInBlock: 2, method: 'Delegated', conviction: null, balance: null}),
    step(950_000, NOVA, BIG, 'Locked2x', 800, 'Undelegated'),
    step(900_000, NOVA, BIG, 'Locked2x', 800),
]

export const AllEnded: StoryObj = {
    ...story({account: voting('0'), delegationActions: ALL_ENDED_STEPS, delegatedVotesOut: [], counts: {open: () => 0}}, {tab: 'delegations'}),
    play: async ({canvasElement}) => {
        expect(summaries(canvasElement)).toEqual([{Delegates: '0', Tracks: '0', Delegated: '0 NUMN', Participation: '—'}])
        expect(columnTexts(canvasElement, 'Delegate')).toEqual(['Nova Fundended'])
        expect(columnTexts(canvasElement, 'Referenda')).toEqual(['0 of 0'])
        expect(columnTexts(canvasElement, 'Participation')).toEqual(['—'])
        expect(columnTexts(canvasElement, 'Votes cast')).toEqual(['—'])
        expect(columnTexts(canvasElement, 'Last vote')).toEqual(['—'])
    },
}

// --- History view ---

// thirty delegations out of the account beside twelve into it
const outSideHistory = [...delegationActionsOf(30, 'out'), ...delegationActionsOf(12, 'in')]

export const HistoryOne: StoryObj = {
    ...story({account: voting(numn(1_000.5)), delegationActions: [delegationAction(0)]}, {tab: 'delegations', view: 'history'}),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(columnTexts(canvasElement, 'Action')).toHaveLength(1)
    }),
}

// both methods out of the account, a delegation its own block undid, and nothing that came in
export const HistoryEveryCase: StoryObj = {
    ...story({account: voting(numn(3_000.5)), delegationActions: delegationActionRows()}, {tab: 'delegations', view: 'history'}),
    play: async ({canvasElement}) => {
        expect(viewOptions(canvasElement, 'Delegations view')).toEqual([
            ['Active', {tab: 'delegations'}, null],
            ['History', {tab: 'delegations', view: 'history'}, 'page'],
        ])
        const verbs = columnTexts(canvasElement, 'Action').map(t => t!.match(/^(Delegated|Undelegated) (to|from|by)/)![0])
        expect(verbs).toEqual(['Undelegated from', 'Delegated to', 'Delegated to'])
        expect(columnTexts(canvasElement, 'Amount').at(-1)).toBe('—')
        expect(columnTexts(canvasElement, 'Conviction').at(-1)).toBe('—')
    },
}

// only same-block conviction:null steps leave zero delegations, hiding the view switcher and opening History directly
const sameBlockOnly = [
    delegationStep(960_000, person(5), TRACKS[0], {id: squidId(960_000, 3), indexInBlock: 3, method: 'Undelegated', conviction: null, balance: null}),
    delegationStep(960_000, person(5), TRACKS[0], {id: squidId(960_000, 2), indexInBlock: 2, method: 'Delegated', conviction: null, balance: null}),
]

export const HistoryOnly: StoryObj = {
    ...story({account: voting('0'), delegationActions: sameBlockOnly}, {tab: 'delegations'}),
    play: async ({canvasElement}) => {
        expect(within(canvasElement).queryByRole('navigation', {name: 'Delegations view'})).toBeNull()
        const verbs = columnTexts(canvasElement, 'Action').map(t => t!.match(/^(Delegated|Undelegated) (to|from|by)/)![0])
        expect(verbs).toEqual(['Undelegated from', 'Delegated to'])
        expect(columnTexts(canvasElement, 'Amount')).toEqual(['—', '—'])
        expect(columnTexts(canvasElement, 'Conviction')).toEqual(['—', '—'])
    },
}

export const HistoryMany: StoryObj = {
    ...story({account: voting(numn(3_000.5)), delegationActions: outSideHistory}, {tab: 'delegations', view: 'history'}),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(activePage(canvasElement)).toBe('1')
        const urls = pagerHrefs(canvasElement).map(h => new URL(h, 'http://x').searchParams)
        expect(urls.length).toBeGreaterThan(0)
        expect(urls.every(q => q.get('tab') === 'delegations' && q.get('view') === 'history')).toBe(true)
        expectPagersFit(canvasElement)
    }),
}

export const HistoryPage2: StoryObj = {
    ...story({account: voting(numn(3_000.5)), delegationActions: outSideHistory}, {tab: 'delegations', view: 'history', page: '2'}),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(activePage(canvasElement)).toBe('2')
        expect(columnTexts(canvasElement, 'Action')).toHaveLength(10)
        expectPagersFit(canvasElement)
    }),
}

export const HistoryEmptyPastLastPage: StoryObj = {
    ...story({account: voting(numn(3_000.5)), delegationActions: outSideHistory}, {tab: 'delegations', view: 'history', page: '99'}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('No delegation actions yet.')).toBeVisible()
        expectPagersFit(canvasElement)
    }),
}

// u128 max delegated balance stays inside DelegationsTile across every viewport width
export const ExtremeDelegationsTile: StoryObj = {
    ...story(
        {
            account: voting(MAX_U128),
            delegationActions: [delegationStep(990_000, POLARIS, ROOT, {method: 'Delegated', conviction: 'Locked6x', balance: MAX_U128})],
            delegatedVotesOut: [cast(0, POLARIS, ROOT, true)],
            counts: {open: () => 1},
        },
        {tab: 'delegations'}
    ),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(summaries(canvasElement)).toEqual([{Delegates: '1', Tracks: '1', Delegated: '≈340.28E NUMN', Participation: '100.00%'}])
    }),
}
