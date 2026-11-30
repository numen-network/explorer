import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import data from '../../../../mock/data.js'
import {counted, listed, SPEND_STATUSES, spend} from '../../../../mock/fixtures/governance.js'
import {all, expectNamedNavs, tabCount} from '../../../.storybook/fit'
import {pageMeta, pageStory} from '../../../.storybook/page'
import GovernancePage from './page'
import {keyChangeEvent, OLD_PRIME, PRIME_KEY, primeCall, scheduledTask, SINCE_BLOCK, SINCE_ISO} from './page.stories.helpers'

export default {title: 'Pages/Governance/Tabs', ...pageMeta(GovernancePage)}

const spends = SPEND_STATUSES.map((status, i) => spend(i, status))

const primeChanges = [
    keyChangeEvent(SINCE_BLOCK, 4, OLD_PRIME, PRIME_KEY, 1, SINCE_ISO),
    keyChangeEvent(200_000, 2, PRIME_KEY, OLD_PRIME, 1),
]

const primeCalls = Array.from({length: 6}, (_, i) =>
    primeCall({height: SINCE_BLOCK + 1_000 + i * 100, pallet: 'Referenda', method: 'cancel', args: {index: i}})
)

const NUDGE = {__kind: 'Referenda', value: {__kind: 'nudge_referendum', index: 5}}
const schedulerRows = [
    ...Array.from({length: 3}, (_, i) => scheduledTask({n: i, call: NUDGE})),
    ...Array.from({length: 4}, (_, i) => scheduledTask({n: 10 + i, status: 'Dispatched', call: NUDGE})),
]

const tabData = {
    ...data,
    treasurySpends: listed(spends),
    treasurySpendsConnection: counted(spends),
    voterStatsConnection: {totalCount: 4},
    delegatesConnection: {totalCount: 3},
    delegationsConnection: {totalCount: 8},
    primeStates: [{since: SINCE_BLOCK, account: PRIME_KEY}],
    calls: listed(primeCalls),
    callsConnection: counted(primeCalls),
    events: ({where, orderBy}: {where?: {id_in?: string[]; pallet_eq?: string; method_eq?: string}; orderBy?: string[]} = {}) => {
        if (where?.id_in) return where.id_in.map(id => ({id, indexInBlock: Number(/-(\d+)$/.exec(id)?.[1] ?? 0)}))
        const matched = primeChanges.filter(e => (!where?.pallet_eq || e.pallet === where.pallet_eq) && (!where?.method_eq || e.method === where.method_eq))
        return orderBy?.includes('block_height_ASC') ? matched.toReversed() : matched
    },
    eventsConnection: counted(primeChanges),
    preimagesConnection: {totalCount: 5},
    scheduledTasks: listed(schedulerRows),
    scheduledTasksConnection: counted(schedulerRows),
}

// opened without a tab the page lands on Referenda, and every tab counts its list
export const EveryTab: StoryObj = {
    ...pageStory(tabData),
    play: all(
        async ({canvasElement}) => expectNamedNavs(canvasElement),
        async ({canvas}) => {
            const nav = canvas.getByRole('navigation', {name: 'Governance'})
            const slugs = within(nav).getAllByRole('link').map(a => new URL(a.getAttribute('href')!, 'http://x').searchParams.get('tab')!)
            expect(slugs).toEqual(['referenda', 'treasury', 'tracks', 'voters', 'delegates', 'statistics', 'prime', 'preimages', 'scheduler'])
            expect(within(nav).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Referenda/)
            expect(['referenda', 'treasury', 'tracks', 'voters', 'delegates', 'preimages', 'scheduler'].map(slug => tabCount(nav, slug))).toEqual(['12', '7', '9', '4', '3', '5', '3'])
            expect(nav.querySelector('a[href$="?tab=statistics"] [data-slot=badge]')).toBeNull()
            expect(nav.querySelector('a[href$="?tab=prime"] [data-slot=badge]')).toBeNull()
        }
    ),
}

// the Delegates tab opens its sub-strip on Delegates and counts delegates and delegations apart
export const EveryDelegatesTab: StoryObj = {
    ...pageStory(tabData, {searchParams: {tab: 'delegates'}}),
    play: all(
        async ({canvasElement}) => expectNamedNavs(canvasElement),
        async ({canvas}) => {
            expect(within(canvas.getByRole('navigation', {name: 'Governance'})).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Delegates/)
            const nav = canvas.getByRole('navigation', {name: 'Delegates'})
            const slugs = within(nav).getAllByRole('link').map(a => new URL(a.getAttribute('href')!, 'http://x').searchParams.get('tab')!)
            expect(slugs).toEqual(['delegates', 'delegators'])
            expect(within(nav).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Delegates/)
            expect(slugs.map(slug => tabCount(nav, slug))).toEqual(['3', '8'])
        }
    ),
}

// the Prime tab opens its sub-strip on Calls and counts calls and key changes apart
export const EveryPrimeTab: StoryObj = {
    ...pageStory(tabData, {searchParams: {tab: 'prime'}}),
    play: all(
        async ({canvasElement}) => expectNamedNavs(canvasElement),
        async ({canvas}) => {
            expect(within(canvas.getByRole('navigation', {name: 'Governance'})).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Prime$/)
            const nav = canvas.getByRole('navigation', {name: 'Prime'})
            const slugs = within(nav).getAllByRole('link').map(a => new URL(a.getAttribute('href')!, 'http://x').searchParams.get('tab')!)
            expect(slugs).toEqual(['prime', 'prime-keys'])
            expect(within(nav).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Calls/)
            expect(slugs.map(slug => tabCount(nav, slug))).toEqual(['6', '2'])
        }
    ),
}

// the Scheduler tab opens its sub strip on Scheduled and counts scheduled and executed tasks apart
export const EverySchedulerTab: StoryObj = {
    ...pageStory(tabData, {searchParams: {tab: 'scheduler'}}),
    play: all(
        async ({canvasElement}) => expectNamedNavs(canvasElement),
        async ({canvas}) => {
            expect(within(canvas.getByRole('navigation', {name: 'Governance'})).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Scheduler/)
            const nav = canvas.getByRole('navigation', {name: 'Scheduler'})
            const slugs = within(nav).getAllByRole('link').map(a => new URL(a.getAttribute('href')!, 'http://x').searchParams.get('tab')!)
            expect(slugs).toEqual(['scheduler', 'scheduler-executed'])
            expect(within(nav).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Scheduled/)
            expect(slugs.map(slug => tabCount(nav, slug))).toEqual(['3', '4'])
        }
    ),
}

// opening Delegators keeps Delegates active in the Governance strip
export const DelegatorsKeepsGroupActive: StoryObj = {
    ...pageStory(tabData, {searchParams: {tab: 'delegators'}}),
    play: async ({canvas}) => {
        expect(within(canvas.getByRole('navigation', {name: 'Governance'})).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Delegates/)
        expect(within(canvas.getByRole('navigation', {name: 'Delegates'})).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Delegators/)
    },
}

// opening Key changes keeps Prime active in the Governance strip
export const PrimeKeysKeepsGroupActive: StoryObj = {
    ...pageStory(tabData, {searchParams: {tab: 'prime-keys'}}),
    play: async ({canvas}) => {
        expect(within(canvas.getByRole('navigation', {name: 'Governance'})).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Prime$/)
        expect(within(canvas.getByRole('navigation', {name: 'Prime'})).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Key changes/)
    },
}

// opening Executed keeps Scheduler active in the Governance strip
export const SchedulerExecutedKeepsGroupActive: StoryObj = {
    ...pageStory(tabData, {searchParams: {tab: 'scheduler-executed'}}),
    play: async ({canvas}) => {
        expect(within(canvas.getByRole('navigation', {name: 'Governance'})).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Scheduler/)
        expect(within(canvas.getByRole('navigation', {name: 'Scheduler'})).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Executed/)
    },
}
