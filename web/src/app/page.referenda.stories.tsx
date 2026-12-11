import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, screen, waitFor, within} from 'storybook/test'
import {referenda} from '../../../mock/data.js'
import {HEAD} from '../../../mock/fixtures.js'
import {step} from '../../../mock/fixtures/governance.js'
import {expectFits, expectTimesFit} from '../../.storybook/fit'
import {pageMeta, pageStory} from '../../.storybook/page'
import Home from './page'
import {NEAREST, UPCOMING, UPCOMING_SPENDS, expectLevel, expectReferendaFit, far, firstBlock, genesisOnly, home, listCard, listRows, many, strips, viewAll} from './page.stories.helpers'

export default {title: 'Pages/Home/Referenda', ...pageMeta(Home)}

const statusLabelOf = (row: Element) => {
    const split = row.querySelector('[data-slot=status-split]')
    if (split) return `${split.firstElementChild!.textContent} · ${split.lastElementChild!.textContent}`
    return row.querySelector('[data-variant]')!.textContent!
}

export const Empty: StoryObj = {
    ...pageStory(home(genesisOnly)),
    play: async ({canvasElement}) => expect(within(listCard(canvasElement, 'Governance')).getByText('No referenda yet.')).toBeVisible(),
}

export const One: StoryObj = {
    ...pageStory(home(firstBlock)),
    play: async ({canvasElement}) => expect(listRows(canvasElement, 'Governance').map(row => within(row).getByRole('link', {name: /^#\d+/}).getAttribute('href'))).toEqual(['/referendum/0']),
}

export const Many: StoryObj = {
    ...pageStory(home(many)),
    play: async ({canvasElement}) => {
        const rows = listRows(canvasElement, 'Governance')
        expect(rows).toHaveLength(5)
        expect(viewAll(canvasElement, 'Governance')).toHaveAttribute('href', '/governance')
        expect(within(rows[0]).getByText('8,000 NUMN')).toBeVisible()
        expect(within(rows[4]).getByText('remark')).toBeVisible()
        expectReferendaFit(canvasElement)
        expectTimesFit(listCard(canvasElement, 'Governance'))
    },
}

export const TitleHovered: StoryObj = {
    ...pageStory(home(many)),
    play: async ({canvas, userEvent}) => {
        const title = canvas.getByText(/deliberately long title/).closest<HTMLElement>('.truncate')!
        expect(title.scrollWidth).toBeGreaterThan(title.clientWidth)
        await userEvent.hover(title)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent(/deliberately long title/)
    },
}

// every way a referendum can end, in the order the list shows them
export const Ended: StoryObj = {
    ...pageStory(home({...many, referendums: [referenda[0], referenda[1], referenda[7], referenda[9], referenda[10]]})),
    play: async ({canvasElement}) =>
        expect(listRows(canvasElement, 'Governance').map(statusLabelOf)).toEqual(['Timed out', 'Executed', 'Killed', 'Cancelled', 'Rejected']),
}

const withoutDispatch = (steps: {name: string}[]) => steps.filter(s => !s.name.startsWith('Scheduler.'))
const queued = {...referenda[2], id: '40', index: 40, inQueue: true}
const awaitingEnactment = {...referenda[1], id: '41', index: 41, timeline: withoutDispatch(referenda[1].timeline), enactmentStatus: null, enactmentResult: null}
const failedEnactment = {
    ...referenda[1],
    id: '42',
    index: 42,
    timeline: referenda[1].timeline.map((s: {name: string}) => (s.name === 'Scheduler.Dispatched' ? {...s, error: 'Treasury.InsufficientPermission'} : s)),
    enactmentResult: {__kind: 'Err', value: 'Treasury.InsufficientPermission'},
}
const callUnavailable = {
    ...referenda[1],
    id: '43',
    index: 43,
    timeline: referenda[1].timeline.map((s: {name: string}) => (s.name === 'Scheduler.Dispatched' ? step('Scheduler.CallUnavailable', 707_280, 0) : s)),
    enactmentStatus: 'CallUnavailable',
    enactmentResult: null,
}
const overweight = {
    ...referenda[1],
    id: '44',
    index: 44,
    timeline: referenda[1].timeline.map((s: {name: string}) => (s.name === 'Scheduler.Dispatched' ? step('Scheduler.PermanentlyOverweight', 707_280, 0) : s)),
    enactmentStatus: 'PermanentlyOverweight',
    enactmentResult: null,
}

// queued, approved awaiting enactment, and every enactment failure split badge inside the compact home row
export const RemainingPhases: StoryObj = {
    ...pageStory(home({...many, referendums: [queued, awaitingEnactment, failedEnactment, callUnavailable, overweight]})),
    play: async ({canvasElement}) => {
        const rows = listRows(canvasElement, 'Governance')
        expect(rows.map(statusLabelOf)).toEqual([
            'Queueing',
            'Approved',
            'Approved · Exec failed',
            'Approved · Call unavailable',
            'Approved · Permanently overweight',
        ])
        expect(within(rows[0]).getByText('remark')).toBeVisible()
        expectReferendaFit(canvasElement)
    },
}

// a proposal the index could not decode has no title and no amount, so the row
// goes by its number and shows a dash for the amount
const undecoded = {...referenda[3], id: '12', index: 12, title: null, proposalPallet: null, proposalMethod: null, proposalPayouts: null, proposalAmount: null, proposalBeneficiary: null}

export const UndecodedProposal: StoryObj = {
    ...pageStory(home({...many, referendums: [undecoded]})),
    play: async ({canvasElement}) => {
        const [row] = listRows(canvasElement, 'Governance')
        expect(within(row).getByRole('link', {name: '#12'})).toHaveAttribute('href', '/referendum/12')
        expect(within(row).getByText('—')).toBeInTheDocument()
    },
}

// an amount a hair under ten billion coins reads cut at the coin, never rounded up
export const AmountTruncated: StoryObj = {
    ...pageStory(home({...many, referendums: [{...referenda[4], id: '30', index: 30, proposalAmount: '9999999999999999999999999999'}]})),
    play: async ({canvasElement}) => expect(within(listRows(canvasElement, 'Governance')[0]).getByText('9,999,999,999 NUMN')).toBeInTheDocument(),
}

// the widest number and amount a row holds
export const Extremes: StoryObj = {...pageStory(home(far)), play: async ({canvasElement}) => expectReferendaFit(canvasElement)}

const deadlineScene = (upcoming: object) => pageStory(home({...many, spends: UPCOMING_SPENDS, upcoming}))

export const DeadlinesOne: StoryObj = {
    ...deadlineScene({ongoing: [UPCOMING.ongoing[1]]}),
    play: async ({canvasElement}) => {
        expect(strips(canvasElement)).toEqual([NEAREST[1]])
        expect(within(listCard(canvasElement, 'Governance')).queryByRole('button', {name: /^Show/})).toBeNull()
        expectLevel(canvasElement, 4)
    },
}

export const DeadlinesThree: StoryObj = {
    ...deadlineScene({ongoing: UPCOMING.ongoing.slice(0, 3)}),
    play: async ({canvasElement}) => {
        expect(strips(canvasElement)).toEqual([NEAREST[0], NEAREST[1], NEAREST[3]])
        expect(within(listCard(canvasElement, 'Governance')).queryByRole('button', {name: /^Show/})).toBeNull()
        expectLevel(canvasElement, 2)
    },
}

export const DeadlinesMany: StoryObj = {
    ...deadlineScene(UPCOMING),
    play: async ({canvasElement}) => {
        const card = listCard(canvasElement, 'Governance')
        expect(strips(canvasElement)).toEqual(NEAREST.slice(0, 3))
        expect(within(card).getByRole('button', {name: 'Show 4 more'})).toBeVisible()
        expectFits(card, ...card.querySelectorAll('.bg-muted'))
        expectLevel(canvasElement, 2)
    },
}

export const DeadlinesExpanded: StoryObj = {
    ...deadlineScene(UPCOMING),
    play: async ({canvasElement, userEvent}) => {
        const cardEl = listCard(canvasElement, 'Governance')
        const card = within(cardEl)
        await userEvent.click(card.getByRole('button', {name: 'Show 4 more'}))
        await waitFor(() => expect(strips(canvasElement)).toEqual(NEAREST))
        expect(card.getByRole('button', {name: 'Show less'})).toBeVisible()
        expectFits(cardEl, ...cardEl.querySelectorAll('.bg-muted'))
        expectLevel(canvasElement, 1)
        await userEvent.click(card.getByRole('button', {name: 'Show less'}))
        await waitFor(() => expect(strips(canvasElement)).toEqual(NEAREST.slice(0, 3)))
        expect(card.getByRole('button', {name: 'Show 4 more'})).toBeVisible()
        expectFits(cardEl, ...cardEl.querySelectorAll('.bg-muted'))
        expectLevel(canvasElement, 2)
        await userEvent.click(card.getByRole('button', {name: 'Show 4 more'}))
        await waitFor(() => expect(strips(canvasElement)).toEqual(NEAREST))
        expectFits(cardEl, ...cardEl.querySelectorAll('.bg-muted'))
    },
}

const tooltipDeadlines = {
    ongoing: [UPCOMING.ongoing[2]],
    spendsValid: [
        UPCOMING.spendsValid[0],
        {id: 'spend-12', validFrom: HEAD + 12_000, expireAt: HEAD + 270_000, referendum: null},
    ],
    bountiesDue: [{index: 8, description: null, updateDue: HEAD + 18_000}],
}

// titled spend, spend without referendum, bounty without description, and untitled referendum
export const DeadlinesTooltips: StoryObj = {
    ...deadlineScene(tooltipDeadlines),
    play: async ({canvasElement, userEvent}) => {
        const card = within(listCard(canvasElement, 'Governance'))
        await userEvent.click(card.getByRole('button', {name: 'Show 1 more'}))
        const cases = [
            ['Treasury spend #4', '/referendum/6', 'Wallet audit, second stage'],
            ['Treasury spend #12', '/treasury', 'Treasury spend #12'],
            ['Bounty #8', '/bounty/8', 'Bounty #8'],
            ['Referendum #9', '/referendum/9', 'Referendum #9'],
        ] as const
        for (const [label, href, tip] of cases) {
            const link = await card.findByRole('link', {name: label})
            expect(link).toHaveAttribute('href', href)
            await userEvent.hover(link)
            await waitFor(() => expect(screen.getByRole('tooltip')).toHaveTextContent(tip))
            await userEvent.unhover(link)
            await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())
        }
    },
}

const pairs = (root: HTMLElement) => [...listCard(root, 'Governance').querySelectorAll('[data-slot=threshold-pair]')]
const deciding = referenda.find(r => r.status === 'Ongoing' && r.decidingSince != null && r.confirmingSince == null)!

// only deciding and confirming referenda carry threshold pairs, zero votes stay grey, and hovering reveals both curves
export const Thresholds: StoryObj = {
    ...pageStory(home({...many, referendums: [referenda[4], referenda[5], deciding, {...deciding, id: '50', index: 50, ayes: '0', nays: '0', support: '0'}, referenda[7]]})),
    play: async ({canvasElement, userEvent}) => {
        const marked = listRows(canvasElement, 'Governance').filter(row => row.querySelector('[data-slot=threshold-pair]'))
        expect(marked.map(statusLabelOf)).toEqual(['Confirming', 'Deciding', 'Deciding'])
        const [approval] = pairs(canvasElement)[2].children
        expect(approval.querySelector('.bg-good')).toBeNull()
        expect(approval.querySelector('.bg-border')).not.toBeNull()
        expectReferendaFit(canvasElement)
        await userEvent.hover(pairs(canvasElement)[1])
        const tip = await screen.findByRole('tooltip')
        expect(tip).toHaveTextContent(/^Approval \S+% need \S+%Support \S+% need \S+%$/)
    },
}
