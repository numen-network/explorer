import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {acct, HEAD, identity, numn, paged} from '../../../../mock/fixtures.js'
import {all, cardsFit, columnTexts, expectAddressForm, expectFits, expectPagersFit, filterOptions} from '../../../.storybook/fit'
import {lastPage, pageMeta, pageStory} from '../../../.storybook/page'
import {fmtInt} from '@/lib/format'
import ValidatorsPage from './page'
import {DAY, exempt, filteredValidators, genesis, INT_MAX, kicked, inactive, many, offences, released, staking, U128_MAX, validator, validatorCounts, validators} from './page.stories.helpers'

export default {title: 'Pages/Validators/Validators', ...pageMeta(ValidatorsPage)}

const activePage = (root: HTMLElement) => root.querySelector('[data-slot=pagination] a[aria-current="page"]')?.textContent

export const Empty: StoryObj = {
    ...validators([]),
    play: all(cardsFit, async ({canvas}) => expect(canvas.getByText('None')).toBeVisible()),
}

export const One: StoryObj = {
    ...validators([validator(1)]),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(columnTexts(canvasElement, 'Status')).toEqual(['Active'])
        expectPagersFit(canvasElement)
    }),
}

// the pending one locked thirty blocks ago and has yet to sit in an active set,
// the equivocator's cooldown is over though its lock still runs. the longest
// display a chain can hold can make the table scroll even at xl
export const EveryStatus: StoryObj = {
    ...validators([
        validator(1),
        validator(2, exempt),
        validator(5, {...kicked('Offline', 1), ...offences(1)}),
        validator(6, {...kicked('Equivocation', 3, HEAD - 1), ...offences(0, 1)}),
        validator(3, inactive('ExitRequested', 40)),
        validator(4, released(9_000)),
        validator(7, {active: false, lastActiveSession: null, firstSeenBlock: HEAD - 30}),
    ]),
    play: async ({canvasElement}) => {
        await expect(columnTexts(canvasElement, 'Status')).toEqual([
            'Active',
            'Active',
            'Kicked · Offline',
            'Kicked · Equivocation',
            'Exit requested',
            'Released',
            'Pending',
        ])
        await expect(columnTexts(canvasElement, 'Lock expiry')).toEqual(['Auto-renews', 'Auto-renews', `#${fmtInt(HEAD + 175 * DAY)}`, `#${fmtInt(HEAD + 174 * DAY)}`, `#${fmtInt(HEAD + 177 * DAY)}`, '—', 'Auto-renews'])
        await expect(columnTexts(canvasElement, 'Rejoin after')).toEqual(['—', '—', `#${fmtInt(HEAD + DAY)}`, '—', '—', '—', '—'])
        await expect(columnTexts(canvasElement, 'Last session').at(-1)).toBe('—')
        expectAddressForm(canvasElement)
    },
}

const OFFENCE_COUNTS: [number, number][] = [
    [0, 0],
    [2, 0],
    [1, 1],
    [0, 1],
]

// from xl up a full address breaks onto a second line so every column stays in
// view, narrower screens scroll the table
export const OffenceCounts: StoryObj = {
    ...validators(genesis((_, i) => offences(...OFFENCE_COUNTS[i]))),
    play: async ({canvasElement}) => {
        if (matchMedia('(width >= 80rem)').matches) expectFits(canvasElement.querySelector('[data-slot=table-container]')!)
        await expect(columnTexts(canvasElement, 'Offline (30d)')).toEqual(['0', '2', '1', '0'])
        await expect(columnTexts(canvasElement, 'Equivocations (30d)')).toEqual(['0', '0', '1', '1'])
    },
}

// exact rejoinCooldown === HEAD vs HEAD + 1 boundary and a Kicked validator with null reason
export const RejoinCooldownBoundary: StoryObj = {
    ...validators([
        validator(5, {...kicked('Offline', 1, HEAD), ...offences(1)}),
        validator(6, {...kicked('Equivocation', 2, HEAD + 1), ...offences(0, 1)}),
        validator(7, {...inactive('Kicked', 3), kicked: null, rejoinCooldown: null}),
    ]),
    play: all(cardsFit, async ({canvasElement}) => {
        await expect(columnTexts(canvasElement, 'Status')).toEqual(['Kicked · Offline', 'Kicked · Equivocation', 'Kicked'])
        await expect(columnTexts(canvasElement, 'Rejoin after')).toEqual(['—', `#${fmtInt(HEAD + 1)}`, '—'])
    }),
}

// the second sat in the genesis set, so session 0 is a session it was active in
export const ExtremeNumbers: StoryObj = {
    ...validators([
        validator(1, {
            account: acct(1, identity('W'.repeat(32), {judgements: ['KnownGood']})),
            lockedAmount: U128_MAX,
            lockExpiry: INT_MAX,
            ...offences(4_000, 4_000),
            firstSeenBlock: INT_MAX,
            lastActiveSession: INT_MAX,
        }),
        validator(10, {...exempt, active: false, lastActiveSession: 0}),
    ]),
    play: all(cardsFit, async ({canvasElement}) => {
        await expect(columnTexts(canvasElement, 'Last session')).toEqual(['#2,147,483,647', '#0'])
        await expect(columnTexts(canvasElement, 'Offline (30d)')).toEqual(['4,000', '0'])
    }),
}

const expectValidatorPage =
    (pageNum: string, rowCount: number): StoryObj['play'] =>
    all(cardsFit, async ({canvasElement}) => {
        expect(activePage(canvasElement)).toBe(pageNum)
        expect(columnTexts(canvasElement, 'Status')).toHaveLength(rowCount)
        expectPagersFit(canvasElement)
    })

export const Many: StoryObj = {
    ...validators(many),
    play: expectValidatorPage('1', 20),
}

export const Page2: StoryObj = {
    ...validators(many, {page: '2'}),
    play: expectValidatorPage('2', 20),
}

export const LastPage: StoryObj = {
    ...validators(many, {page: lastPage(many.length)}),
    play: expectValidatorPage('3', 6),
}

export const EmptyPastLastPage: StoryObj = {
    ...validators(many, {page: '99'}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('None')).toBeVisible()
        expectPagersFit(canvasElement)
    }),
}

const everyStatus = [
    validator(1),
    validator(2, exempt),
    validator(5, kicked('Offline', 1)),
    validator(6, kicked('Equivocation', 3)),
    validator(3, inactive('ExitRequested', 40)),
    validator(4, released(9_000)),
    validator(7, {active: false, lastActiveSession: null}),
]

const statusCounts = everyStatus.filter(v => v.status !== 'ExitRequested')

// every option stays listed with its count even at zero, Pending being an Active lock
// outside the session set
export const StatusFilter: StoryObj = {
    ...validators(statusCounts.filter(v => v.status === 'Kicked'), {status: 'Kicked'}, statusCounts),
    play: async ({canvasElement}) => {
        await expect(within(canvasElement).getByRole('combobox', {name: 'Status'})).toHaveTextContent('Kicked')
        await expect(await filterOptions(canvasElement, 'Status')).toEqual(['All 6', 'Active 2', 'Pending 1', 'Exit requested 0', '[Kicked 2]', 'Released 1'])
        await expect(columnTexts(canvasElement, 'Status')).toEqual(['Kicked · Offline', 'Kicked · Equivocation'])
    },
}

export const Search: StoryObj = {
    ...validators([validator(1)], {q: 'Orbit'}),
    play: async ({canvas}) => expect(canvas.getByPlaceholderText('Search identity, address')).toHaveValue('Orbit'),
}

// combining Released with a search matching only an Active validator narrows counts to zero while keeping Released selected
export const NoMatch: StoryObj = {
    ...filteredValidators(everyStatus, {status: 'Released', q: 'Orbit'}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(within(canvasElement).getByRole('combobox', {name: 'Status'})).toHaveTextContent('Released')
        await expect(await filterOptions(canvasElement, 'Status')).toEqual(['All 1', 'Active 1', 'Pending 0', 'Exit requested 0', 'Kicked 0', '[Released 0]'])
        expect(canvas.getByPlaceholderText('Search identity, address')).toHaveValue('Orbit')
        await expect(canvas.getByText('No matching validators.')).toBeInTheDocument()
    }),
}

// unrecognised status, sort, and order query parameters fall back to the unfiltered default view
export const InvalidFiltersFallback: StoryObj = {
    ...filteredValidators(everyStatus, {status: 'Bogus', sort: 'bogus', order: 'bogus'}),
    play: all(cardsFit, async ({canvasElement}) => {
        await expect(within(canvasElement).getByRole('combobox', {name: 'Status'})).toHaveTextContent('All')
        await expect(columnTexts(canvasElement, 'Status')).toHaveLength(everyStatus.length)
        await expect(lockedHead(canvasElement)).toEqual([null, null, 'locked', 'desc', null])
    }),
}

// where the Locked heading leads, keeping the status and search, and which way
// its arrow points
const lockedHead = (root: HTMLElement) => {
    const a = within(within(root).getAllByRole('row')[0]).getByRole('link', {name: 'Locked'})
    const q = new URL(a.getAttribute('href')!, 'http://x').searchParams
    return [q.get('status'), q.get('q'), q.get('sort'), q.get('order'), a.querySelector('.lucide-arrow-down') ? 'down' : a.querySelector('.lucide-arrow-up') ? 'up' : null]
}

// the list runs by last session until the heading is picked, which starts it
// biggest first
export const DefaultOrder: StoryObj = {
    ...validators(everyStatus, {status: 'Active', q: 'nu'}),
    play: async ({canvasElement}) => expect(lockedHead(canvasElement)).toEqual(['Active', 'nu', 'locked', 'desc', null]),
}

// the mock ignores the order, so the rows are laid out the way it runs
export const SortedByLocked: StoryObj = {
    ...validators([validator(1), validator(5, kicked('Offline', 1)), validator(2, exempt), validator(4, released(9_000))], {sort: 'locked', order: 'desc'}),
    play: async ({canvasElement}) => {
        await expect(lockedHead(canvasElement)).toEqual([null, null, 'locked', 'asc', 'down'])
        await expect(columnTexts(canvasElement, 'Locked')).toEqual(['100,000,000 NUMN', '100,000,000 NUMN', '0 NUMN', '0 NUMN'])
    },
}

export const SortedByLockedAscending: StoryObj = {
    ...validators([validator(2, exempt), validator(4, released(9_000)), validator(1)], {sort: 'locked', order: 'asc'}),
    play: async ({canvasElement}) => {
        await expect(lockedHead(canvasElement)).toEqual([null, null, 'locked', 'desc', 'up'])
        await expect(columnTexts(canvasElement, 'Locked')).toEqual(['0 NUMN', '0 NUMN', '100,000,000 NUMN'])
    },
}

// pager links preserve active status, search query and sort order across pages
export const FilteredSortedPager: StoryObj = {
    ...validators(many.filter(v => v.active), {status: 'Active', q: 'nu', sort: 'locked', order: 'desc'}, many),
    play: async ({canvasElement}) => {
        await expect(lockedHead(canvasElement)).toEqual(['Active', 'nu', 'locked', 'asc', 'down'])
        const page2 = canvasElement.querySelector<HTMLAnchorElement>('[data-slot=pagination] a[href*="page=2"]')!
        expect(page2).not.toBeNull()
        const q = new URL(page2.getAttribute('href')!, 'http://x').searchParams
        expect([q.get('status'), q.get('q'), q.get('sort'), q.get('order'), q.get('page')]).toEqual(['Active', 'nu', 'locked', 'desc', '2'])
        expectPagersFit(canvasElement)
    },
}

const seats = [
    validator(1, {...exempt, votingWeight: '200000', paidWeight: '0', days: [{day: '2026-12-01', assessed: 10, qualified: 9}], offences: [{kind: 'StateProofFraud'}], bondedAmount: '0', offlineSessionCount: 0, rewards: '0'}),
    validator(2, {...exempt, votingWeight: '320000', paidWeight: '320000', bondedAmount: numn(320_001), offlineSessionCount: 1, rewards: numn(451.2)}),
    validator(3, {...inactive('ExitRequested', 4), bondedAmount: numn(200_000), unlockBlock: HEAD + 241_920, rejoinCooldown: HEAD + DAY, rewards: '1200020614041256000000'}),
    validator(4, released(8)),
]

export const BondedSeats: StoryObj = {
    ...pageStory({
        ...staking,
        chainInfos: [{...staking.chainInfos[0], totalBondedEscrow: numn(520_001)}],
        validators: ({where, ...args}: {where?: {bondedAmount_gt?: string}; limit: number}) =>
            where?.bondedAmount_gt ? [seats[2]] : paged(seats)(args),
        validatorsConnection: validatorCounts(seats),
    }),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(canvasElement.querySelector('thead')!.textContent).not.toContain('Checks')
        expect(canvasElement.querySelector('th a[href*="sort=rewards"]')).not.toBeNull()
        expect(columnTexts(canvasElement, /^Weight/)[0]).toContain('Voting38.46%Reward0.00%')
        expect(columnTexts(canvasElement, /^Qualified/)[0]).toBe('90.00%')
        expect(columnTexts(canvasElement, /^Offences/)[0]).toBe('1')
        expect(columnTexts(canvasElement, /^Bonded/)).toEqual(['0 NUMN', '≈320K NUMN', '200K NUMN', '—'])
        expect(columnTexts(canvasElement, /^Offline score/)).toEqual(['0 / 6', '1 / 6', '—', '—'])
        expect(columnTexts(canvasElement, /^Rewards/)).toEqual(['0 NUMN', '451.2 NUMN', '≈1,200.02 NUMN', '0 NUMN'])
        expect(columnTexts(canvasElement, 'Unlock block')[2]).toContain('#1,241,920')
        expect(columnTexts(canvasElement, 'Rejoin after')[2]).toContain('in 1d')
        expect(canvasElement.querySelector('a[href="/block/1241920"]')).not.toBeNull()
        expect(canvasElement.textContent).toContain('0.65%')
        expect(canvasElement.textContent).toContain('≈520K NUMN')
        const bars = canvasElement.querySelectorAll('td [role=progressbar]')
        expect(bars).toHaveLength(4)
        const center = (rect: DOMRect) => rect.top + rect.height / 2
        for (const bar of bars) {
            const label = bar.parentElement!.firstElementChild!
            expect(Math.abs(center(label.getBoundingClientRect()) - center(bar.getBoundingClientRect()))).toBeLessThan(1)
        }
        expect(canvasElement.querySelector('th a[href*="sort=bonded"]')).not.toBeNull()
    }),
}

export const Stalled: StoryObj = {
    ...pageStory({
        ...staking,
        sessions: [{...staking.sessions[0], stalledSessions: 2, anchorBlock: HEAD - 142, grandpaSetId: '6', totalPaidWeight: '0'}],
        validators: ({where}: {where?: {bondedAmount_gt?: string}}) => where?.bondedAmount_gt ? [] : seats.slice(0, 2),
        validatorsConnection: validatorCounts(seats.slice(0, 2)),
        stallPrevotes: [
            {account: seats[0].account, setId: '6', round: '812', targetNumber: HEAD - 130, isCanonical: true, recordedAt: HEAD - 5},
            {account: seats[0].account, setId: '6', round: '811', targetNumber: HEAD - 131, isCanonical: false, recordedAt: HEAD - 15},
        ],
    }),
    play: all(cardsFit, async ({canvas}) => {
        expect(canvas.getByRole('alert')).toHaveTextContent('No finality advance for 2 sessions')
        expect(canvas.getByText('38.46% canonical')).toBeVisible()
        expect(canvas.getByText('61.53% not recorded')).toBeVisible()
        expect(canvas.getByText('Canonical')).toBeVisible()
        expect(canvas.queryByText('811')).toBeNull()
    }),
}
