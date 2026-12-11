import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, userEvent, within} from 'storybook/test'
import {shortAddr} from '@/components/AddressText'
import {ss58Encode} from '@/lib/ss58'
import {MAX_U128, PLANCK} from '../../../../mock/fixtures/accounts.js'
import {acct, chainInfo, HEAD, identity, numn, paged, PEOPLE, person} from '../../../../mock/fixtures.js'
import {all, cardsFit, columnTexts, expectFits, expectPagersFit} from '../../../.storybook/fit'
import {lastPage, pageMeta, pageStory} from '../../../.storybook/page'
import VestingPage from './page'

export default {title: 'Pages/Vesting/List', ...pageMeta(VestingPage)}

interface MockSchedule {
    locked: string
    perBlock: string
    startingBlock: number
}

interface MockVestingAccount {
    id: string
    identityDisplay?: string | null
    identityJson?: unknown
    identitySubName?: string | null
    username?: string | null
    vestingLocked: string
    vestingJson: MockSchedule[]
}

const sched = (locked: number, perBlock: number, startingBlock: number): MockSchedule => ({
    locked: numn(locked),
    perBlock: numn(perBlock),
    startingBlock,
})

const vestingAccount = (
    acc: {id: string; identityDisplay?: string | null; identityJson?: unknown},
    vestingLocked: number | string,
    schedules: MockSchedule[]
): MockVestingAccount => ({
    ...acc,
    vestingLocked: typeof vestingLocked === 'string' ? vestingLocked : numn(vestingLocked),
    vestingJson: schedules,
})

const bare = (n: number) => acct(n, {identityDisplay: null, identityJson: null})

// partial schedule: 1,000,000 total at 1/block from HEAD - 600,000 -> 600,000 vested, 400,000 still vesting
const PARTIAL = sched(1_000_000, 1, HEAD - 600_000)

const ANON_MULTI = bare(230)

const EVERY_STATE: MockVestingAccount[] = [
    // never unlocked: 1,000,000 in lock, 400,000 still vesting -> 600,000 unlockable
    vestingAccount(person(0), 1_000_000, [PARTIAL]),
    // multiple schedules (future + partial + fully vested): 700,000 in lock, 520,000 still vesting -> 180,000 unlockable
    vestingAccount(ANON_MULTI, 700_000, [sched(120_000, 0.5, HEAD + 10_000), PARTIAL, sched(50_000, 0.25, HEAD - 200_000)]),
    // already caught up with vest(): 400,000 in lock, 400,000 still vesting -> 0 unlockable
    vestingAccount(person(1), 400_000, [PARTIAL]),
]

const EXTREME_AND_EDGE: MockVestingAccount[] = [
    // u128 max with non-divisible perBlock (1,000 full blocks + 455 planck remainder -> 1,001 blocks)
    vestingAccount(PEOPLE[7], MAX_U128, [{locked: MAX_U128, perBlock: String(BigInt(MAX_U128) / 1_000n), startingBlock: HEAD - 500}]),
    // inexact truncated amount + ceiling division (12,345.678 / 3 = 4,115.226 -> 4,116 blocks)
    vestingAccount(person(0), 12_345.678, [sched(12_345.678, 3, HEAD - 100)]),
    // 100% vested schedule still in lock (stillVesting = 0)
    vestingAccount(person(1), 5_000, [sched(5_000, 1, HEAD - 10_000)]),
    // future-only schedule (start > HEAD -> unlockable = 0)
    vestingAccount(bare(231), 2_000, [sched(2_000, 1, HEAD + 5_000)]),
    // single planck in lock
    vestingAccount(bare(232), PLANCK, [{locked: PLANCK, perBlock: PLANCK, startingBlock: HEAD + 10}]),
]

const matchAccount = (row: MockVestingAccount, where?: Record<string, unknown>): boolean => {
    if (!where) return true
    if (where.id_eq != null && row.id !== where.id_eq) return false
    const ands = Array.isArray(where.AND) ? (where.AND as Record<string, unknown>[]) : where.AND ? [where.AND as Record<string, unknown>] : []
    for (const clause of ands) {
        if (!matchAccount(row, clause)) return false
    }
    if (Array.isArray(where.OR)) {
        const ok = (where.OR as Record<string, string>[]).some(c => {
            if (c.identityDisplay_containsInsensitive != null) {
                return (row.identityDisplay ?? '').toLowerCase().includes(c.identityDisplay_containsInsensitive.toLowerCase())
            }
            if (c.identitySubName_containsInsensitive != null) {
                return (row.identitySubName ?? '').toLowerCase().includes(c.identitySubName_containsInsensitive.toLowerCase())
            }
            if (c.username_containsInsensitive != null) {
                return (row.username ?? '').toLowerCase().includes(c.username_containsInsensitive.toLowerCase())
            }
            return false
        })
        if (!ok) return false
    }
    return true
}

const sortAccounts = (rows: MockVestingAccount[], orderBy?: string[]) => {
    const asc = orderBy?.includes('vestingLocked_ASC')
    return [...rows].sort((a, b) => {
        const diff = BigInt(a.vestingLocked) - BigInt(b.vestingLocked)
        if (diff !== 0n) return (asc ? 1 : -1) * (diff > 0n ? 1 : -1)
        return a.id.localeCompare(b.id)
    })
}

const vestingStory = (rows: MockVestingAccount[], searchParams: Record<string, string> = {}): StoryObj =>
    pageStory(
        {
            accounts: ({where, orderBy, limit, offset}: {where?: Record<string, unknown>; orderBy?: string[]; limit?: number; offset?: number}) =>
                paged(sortAccounts(rows.filter(r => matchAccount(r, where)), orderBy))({limit, offset}),
            accountsConnection: ({where}: {where?: Record<string, unknown>}) => ({
                totalCount: rows.filter(r => matchAccount(r, where)).length,
            }),
        },
        {searchParams}
    )

const MANY_VESTING: MockVestingAccount[] = Array.from({length: 45}, (_, i) =>
    vestingAccount(bare(300 + i), (50 - i) * 10_000, [sched((50 - i) * 10_000, 0.5, HEAD - 10_000)])
)

const AURORA_VESTING: MockVestingAccount[] = [
    ...Array.from({length: 22}, (_, i) =>
        vestingAccount(acct(400 + i, identity(`Aurora ${String(i + 1).padStart(2, '0')}`)), (25 - i) * 10_000, [sched((25 - i) * 10_000, 0.5, HEAD - 10_000)])
    ),
    EVERY_STATE[0],
    EVERY_STATE[2],
]

export const Empty: StoryObj = {
    ...vestingStory([]),
    play: async ({canvas}) => {
        expect(canvas.getByText('No vesting accounts yet.')).toBeInTheDocument()
        expect(canvas.getByText('0 total')).toBeInTheDocument()
        expect(canvas.queryByPlaceholderText('Search by identity name or address')).not.toBeInTheDocument()
        expect(canvas.queryByText('* computed from on-chain data, not raw on-chain data')).not.toBeInTheDocument()
    },
}

export const One: StoryObj = {
    ...vestingStory([EVERY_STATE[0]]),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        expectPagersFit(canvasElement)
        expect(canvas.getByText('1 total')).toBeInTheDocument()
        expect(columnTexts(canvasElement, 'In lock')).toEqual(['1M NUMN'])
        expect(columnTexts(canvasElement, 'Unlockable *')).toEqual(['600K NUMN'])
        expect(columnTexts(canvasElement, 'Still vesting *')).toEqual(['400K NUMN'])
    }),
}

export const EveryState: StoryObj = {
    ...vestingStory(EVERY_STATE),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        expectPagersFit(canvasElement)
        expect(columnTexts(canvasElement, 'Account')).toEqual([
            person(0).identityDisplay,
            shortAddr(ss58Encode(ANON_MULTI.id, chainInfo.ss58)),
            person(1).identityDisplay,
        ])
        expect(columnTexts(canvasElement, 'In lock')).toEqual(['1M NUMN', '700K NUMN', '400K NUMN'])
        expect(columnTexts(canvasElement, 'Total')).toEqual(['1M NUMN', '1.17M NUMN', '1M NUMN'])
        expect(columnTexts(canvasElement, 'Schedules')).toEqual(['1', '3', '1'])
        expect(columnTexts(canvasElement, 'Unlockable *')).toEqual(['600K NUMN', '180K NUMN', '0 NUMN'])
        expect(columnTexts(canvasElement, 'Still vesting *')).toEqual(['400K NUMN', '520K NUMN', '400K NUMN'])
        expect(canvas.getByText('* computed from on-chain data, not raw on-chain data')).toBeInTheDocument()
        expect(canvas.getByRole('link', {name: 'In lock'})).toHaveAttribute('href', '/vesting?order=asc')
        expect(canvas.getByLabelText('Current balance in vesting lock')).toBeInTheDocument()
        expect(canvas.getByLabelText('Total balance across all vesting schedules')).toBeInTheDocument()
        expect(canvas.getByLabelText('Vested balance still in lock that can be unlocked by calling vest')).toBeInTheDocument()
    }),
}

export const ExtremeAndEdgeStates: StoryObj = {
    ...vestingStory(EXTREME_AND_EDGE),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        expectPagersFit(canvasElement)
        expect(columnTexts(canvasElement, 'In lock')).toEqual(['≈340.28E NUMN', '≈12.34K NUMN', '5,000 NUMN', '2,000 NUMN', '≈0 NUMN'])
        expect(columnTexts(canvasElement, 'Total')).toEqual(['≈340.28E NUMN', '≈12.34K NUMN', '5,000 NUMN', '2,000 NUMN', '≈0 NUMN'])
        expect(columnTexts(canvasElement, 'Unlockable *')).toEqual(['≈170.14E NUMN', '300 NUMN', '5,000 NUMN', '0 NUMN', '0 NUMN'])
        expect(columnTexts(canvasElement, 'Still vesting *')).toEqual(['≈170.14E NUMN', '≈12.04K NUMN', '0 NUMN', '2,000 NUMN', '≈0 NUMN'])

        await userEvent.click((await canvas.findAllByRole('button', {name: 'expand'}))[1])
        const nested = canvasElement.querySelector('tbody table') as HTMLElement
        expect(columnTexts(nested, 'Starting block')).toEqual(['#999,900'])
        expect(columnTexts(nested, 'Fully vested at')).toEqual(['#1,004,016'])
        expectFits(...canvasElement.querySelectorAll('[data-slot=card]'))
    }),
}

export const SortedAscending: StoryObj = {
    ...vestingStory(MANY_VESTING, {order: 'asc'}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        expectPagersFit(canvasElement)
        expect(columnTexts(canvasElement, 'In lock').slice(0, 3)).toEqual(['60K NUMN', '70K NUMN', '80K NUMN'])
        expect(canvas.getByRole('link', {name: 'In lock'})).toHaveAttribute('href', '/vesting')
        expect(within(canvasElement).getByRole('link', {name: /page 2$/})).toHaveAttribute('href', '/vesting?order=asc&page=2&size=20')
    }),
}

export const ExpandedSchedules: StoryObj = {
    ...vestingStory([EVERY_STATE[1]]),
    play: async ({canvas, canvasElement}) => {
        await userEvent.click(await canvas.findByRole('button', {name: 'expand'}))
        expect(canvas.getByRole('heading', {name: /Schedules\s*3/})).toBeVisible()
        const addr = ss58Encode(ANON_MULTI.id, chainInfo.ss58)
        expect(canvas.getByRole('link', {name: /View vesting tab/})).toHaveAttribute('href', `/account/${addr}?tab=vesting`)
        const nested = canvasElement.querySelector('tbody table') as HTMLElement
        expect(columnTexts(nested, 'Total')).toEqual(['120K NUMN', '1M NUMN', '50K NUMN'])
        expect(columnTexts(nested, 'Per block')).toEqual(['0.5 NUMN', '1 NUMN', '0.25 NUMN'])
        expect(columnTexts(nested, 'Starting block')).toEqual(['#1,010,000', '#400,000', '#800,000'])
        expect(columnTexts(nested, 'Fully vested at')).toEqual(['#1,250,000', '#1,400,000', '#1,000,000'])
        expect(columnTexts(nested, 'Still vesting *')).toEqual(['120K NUMN', '400K NUMN', '0 NUMN'])
        expect(columnTexts(nested, 'Unlockable *')).toEqual(['0 NUMN', '144K NUMN', '36K NUMN'])
        expectFits(...canvasElement.querySelectorAll('[data-slot=card]'))
    },
}

export const SearchAccount: StoryObj = {
    ...vestingStory(AURORA_VESTING, {q: 'Aurora'}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        expectPagersFit(canvasElement)
        expect(canvas.getByPlaceholderText('Search by identity name or address')).toHaveValue('Aurora')
        expect(columnTexts(canvasElement, 'Account')).toHaveLength(20)
        expect(canvas.queryByText(person(0).identityDisplay!)).toBeNull()
        expect(canvas.getByRole('link', {name: 'In lock'})).toHaveAttribute('href', '/vesting?q=Aurora&order=asc')
        expect(within(canvasElement).getByRole('link', {name: /page 2$/})).toHaveAttribute('href', '/vesting?q=Aurora&page=2&size=20')
    }),
}

export const SearchSortedAscending: StoryObj = {
    ...vestingStory(AURORA_VESTING, {q: 'Aurora', order: 'asc'}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        expectPagersFit(canvasElement)
        expect(canvas.getByPlaceholderText('Search by identity name or address')).toHaveValue('Aurora')
        expect(columnTexts(canvasElement, 'In lock').slice(0, 2)).toEqual(['40K NUMN', '50K NUMN'])
        expect(canvas.getByRole('link', {name: 'In lock'})).toHaveAttribute('href', '/vesting?q=Aurora')
        expect(within(canvasElement).getByRole('link', {name: /page 2$/})).toHaveAttribute('href', '/vesting?q=Aurora&order=asc&page=2&size=20')
    }),
}

export const SearchAddress: StoryObj = {
    ...vestingStory(EVERY_STATE, {q: ss58Encode(ANON_MULTI.id, chainInfo.ss58)}),
    play: async ({canvasElement}) => {
        expect(columnTexts(canvasElement, 'Account')).toEqual([shortAddr(ss58Encode(ANON_MULTI.id, chainInfo.ss58))])
    },
}

export const NoMatch: StoryObj = {
    ...vestingStory(EVERY_STATE, {q: 'nobody-matches-this'}),
    play: async ({canvas}) => {
        expect(canvas.getByText('No matching vesting accounts.')).toBeInTheDocument()
        await expect(canvas.getByPlaceholderText('Search by identity name or address')).toBeVisible()
        expect(canvas.getByPlaceholderText('Search by identity name or address')).toHaveValue('nobody-matches-this')
        expect(canvas.queryByText('* computed from on-chain data, not raw on-chain data')).not.toBeInTheDocument()
    },
}

export const Many: StoryObj = {
    ...vestingStory(MANY_VESTING),
    play: all(cardsFit, async ({canvasElement}) => {
        expectPagersFit(canvasElement)
        expect(within(canvasElement).getByRole('link', {name: /page 2$/})).toHaveAttribute('href', '/vesting?page=2&size=20')
    }),
}

export const LastPage: StoryObj = {
    ...vestingStory(MANY_VESTING, {page: lastPage(MANY_VESTING.length)}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        expectPagersFit(canvasElement)
        await expect(canvas.getByRole('link', {name: /page 3$/})).toHaveAttribute('aria-current', 'page')
    }),
}

export const EmptyPastLastPage: StoryObj = {
    ...vestingStory(MANY_VESTING, {page: '99'}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        expect(canvas.getByText('No vesting accounts yet.')).toBeInTheDocument()
        expectPagersFit(canvasElement)
    }),
}

// empty schedule list disables row expansion, zero perBlock avoids division by zero, and inLock below stillVesting clamps unlockable at zero
const EDGE_SCHEDULES: MockVestingAccount[] = [
    vestingAccount(bare(240), 1_000, [{locked: numn(1_000), perBlock: '0', startingBlock: HEAD - 500}]),
    vestingAccount(bare(241), 500, []),
    vestingAccount(bare(242), 100, [sched(1_000, 1, HEAD - 200)]),
]

export const EdgeScheduleStates: StoryObj = {
    ...vestingStory(EDGE_SCHEDULES),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        expect(columnTexts(canvasElement, 'In lock')).toEqual(['1,000 NUMN', '500 NUMN', '100 NUMN'])
        expect(columnTexts(canvasElement, 'Total')).toEqual(['1,000 NUMN', '0 NUMN', '1,000 NUMN'])
        expect(columnTexts(canvasElement, 'Schedules')).toEqual(['1', '0', '1'])
        expect(columnTexts(canvasElement, 'Unlockable *')).toEqual(['0 NUMN', '500 NUMN', '0 NUMN'])
        expect(columnTexts(canvasElement, 'Still vesting *')).toEqual(['1,000 NUMN', '0 NUMN', '800 NUMN'])
        // only rows with schedules expose an expand button
        const bodyRows = [...canvasElement.querySelectorAll('tbody tr')] as HTMLElement[]
        expect(within(bodyRows[0]).getByRole('button', {name: 'expand'})).toBeVisible()
        expect(within(bodyRows[1]).queryByRole('button', {name: 'expand'})).toBeNull()
        expect(within(bodyRows[2]).getByRole('button', {name: 'expand'})).toBeVisible()
        await userEvent.click(within(bodyRows[0]).getByRole('button', {name: 'expand'}))
        const nested = canvasElement.querySelector('tbody table') as HTMLElement
        expect(columnTexts(nested, 'Per block')).toEqual(['0 NUMN'])
        expect(columnTexts(nested, 'Fully vested at')).toEqual([`#${(HEAD - 500).toLocaleString('en-US')}`])
        expect(canvas.getByText('* computed from on-chain data, not raw on-chain data')).toBeInTheDocument()
    }),
}

// an unrecognised order falls back to descending
export const InvalidOrderFallback: StoryObj = {
    ...vestingStory(MANY_VESTING, {order: 'bogus'}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        expect(columnTexts(canvasElement, 'In lock').slice(0, 2)).toEqual(['500K NUMN', '490K NUMN'])
        expect(canvas.getByRole('link', {name: 'In lock'})).toHaveAttribute('href', '/vesting?order=asc')
    }),
}

// search matches sub-identity names, usernames, and raw 0x hex account ids
const NAMED_SEARCH_ROWS: MockVestingAccount[] = [
    {...vestingAccount(bare(250), 900, [PARTIAL]), identitySubName: 'treasury-ops'},
    {...vestingAccount(bare(251), 800, [PARTIAL]), username: 'vested.numen'},
    vestingAccount(bare(252), 700, [PARTIAL]),
]

export const SearchBySubName: StoryObj = {
    ...vestingStory(NAMED_SEARCH_ROWS, {q: 'treasury-ops'}),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(columnTexts(canvasElement, 'In lock')).toEqual(['900 NUMN'])
    }),
}

export const SearchByUsername: StoryObj = {
    ...vestingStory(NAMED_SEARCH_ROWS, {q: 'vested.numen'}),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(columnTexts(canvasElement, 'In lock')).toEqual(['800 NUMN'])
    }),
}

export const SearchByHex: StoryObj = {
    ...vestingStory(NAMED_SEARCH_ROWS, {q: NAMED_SEARCH_ROWS[2].id.toUpperCase().replace('0X', '0x')}),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(columnTexts(canvasElement, 'In lock')).toEqual(['700 NUMN'])
    }),
}
