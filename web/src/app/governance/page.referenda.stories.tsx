import type {StoryObj} from '@storybook/nextjs-vite'
import {getRouter} from '@storybook/nextjs-vite/navigation.mock'
import {expect, waitFor, within} from 'storybook/test'
import data, {referenda} from '../../../../mock/data.js'
import {chainInfo, HEAD, numn, PEOPLE} from '../../../../mock/fixtures.js'
import {counted, listed, proposal, step} from '../../../../mock/fixtures/governance.js'
import {all, axesLegible, cardsFit, expectFits, expectInContentBox, expectNoHangingDots, expectPagersFit, expectTimesFit, filterOptions, tooltipsInView, type Play} from '../../../.storybook/fit'
import {pageMeta, pageStory} from '../../../.storybook/page'
import GovernancePage from './page'

export default {title: 'Pages/Governance/Referenda', ...pageMeta(GovernancePage)}

const referendaTab = (rows: object[], filters: Record<string, string> = {}) =>
    pageStory({...data, referendums: listed(rows), referendumsConnection: counted(rows)}, {searchParams: {tab: 'referenda', ...filters}})

export const Empty: StoryObj = {
    ...referendaTab([]),
    play: async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('No referenda yet.')).toBeInTheDocument()
        for (const row of ['Status', 'Type', 'Track', 'Sort']) expect(await filterOptions(canvasElement, row)).toBeNull()
    },
}

const overlap = (a: Element, b: Element) => {
    const [r, s] = [a.getBoundingClientRect(), b.getBoundingClientRect()]
    return r.left < s.right && s.left < r.right && r.top < s.bottom && s.top < r.bottom
}

// the title row fits, below sm a title it would cut short gets the line to
// itself, the status keeps clear of the facts, no line ends on a middle dot and
// the submission time breaks inside the card
const referendumCardsFit: Play = async ({canvasElement}) => {
    const cards = [...canvasElement.querySelectorAll('a[href^="/referendum/"]')].map(title => title.closest('[data-slot=card]')!)
    const heads = cards.map(card => card.firstElementChild!)
    expectFits(...cards, ...heads)
    const narrow = matchMedia('(width < 40rem)').matches
    for (const head of heads) {
        const title = head.querySelector('a')!
        if (narrow && title.scrollWidth > title.clientWidth) expect(head.lastElementChild!.getBoundingClientRect().top).toBeGreaterThanOrEqual(title.getBoundingClientRect().bottom)
    }
    for (const card of cards) {
        const byline = card.querySelector('[data-slot=separator] + div')!
        const finalTally = card.querySelector('[data-slot=final-tally]')
        expectInContentBox(card, byline.lastElementChild!, ...(finalTally ? [finalTally] : []))
        for (const fact of byline.firstElementChild!.children) expect(overlap(fact, byline.lastElementChild!)).toBe(false)
    }
    expectNoHangingDots(canvasElement)
    expectTimesFit(canvasElement)
}

export const One: StoryObj = {
    ...referendaTab(referenda.slice(0, 1)),
    play: all(cardsFit, referendumCardsFit, async ({canvasElement}) => {
        expectPagersFit(canvasElement)
        expect(canvasElement.querySelectorAll('a[href^="/referendum/"]')).toHaveLength(1)
    }),
}

const tranche = (amount: number) => ({__kind: 'Treasury', value: {__kind: 'spend', assetKind: null, amount: numn(amount), beneficiary: PEOPLE[0].id, validFrom: null}})
const staged = {...referenda[5], id: '13', index: 13, title: 'Staged grant paid out in four tranches', ...proposal({__kind: 'Utility', value: {__kind: 'batch_all', calls: [200_000, 150_000, 120_000, 80_000].map(tranche)}})}
const unsigned = {...referenda[6], id: '22', index: 22, submitter: null, description: 'Pays three community teams for six months of translation work.'}

const byIndex = (index: number) => referenda.find(r => r.index === index)!
const withoutDispatch = (steps: {name: string}[]) => steps.filter(s => !s.name.startsWith('Scheduler.'))
const queued = {...byIndex(9), id: '23', index: 23, inQueue: true}
const awaitingEnactment = {...byIndex(0), id: '24', index: 24, timeline: withoutDispatch(byIndex(0).timeline), enactmentStatus: null, enactmentResult: null}
const failedEnactment = {
    ...byIndex(10),
    id: '25',
    index: 25,
    timeline: byIndex(10).timeline.map((s: {name: string}) => (s.name === 'Scheduler.Dispatched' ? {...s, error: 'Treasury.InsufficientPermission'} : s)),
    enactmentResult: {__kind: 'Err', value: 'Treasury.InsufficientPermission'},
}
const callUnavailable = {
    ...byIndex(0),
    id: '26',
    index: 26,
    timeline: byIndex(0).timeline.map((s: {name: string}) => (s.name === 'Scheduler.Dispatched' ? step('Scheduler.CallUnavailable', 597_280, 0) : s)),
    enactmentStatus: 'CallUnavailable',
    enactmentResult: null,
}
const overweight = {
    ...byIndex(0),
    id: '27',
    index: 27,
    timeline: byIndex(0).timeline.map((s: {name: string}) => (s.name === 'Scheduler.Dispatched' ? step('Scheduler.PermanentlyOverweight', 597_280, 0) : s)),
    enactmentStatus: 'PermanentlyOverweight',
    enactmentResult: null,
}
const unnoted = {
    ...byIndex(9),
    id: '30',
    index: 30,
    title: 'Unnoted lookup',
    proposalPallet: null,
    proposalMethod: null,
    proposalCalls: null,
    proposalPayouts: 0,
    proposalAmount: null,
}

const PHASES = [
    'Approved',
    'Approved · Call unavailable',
    'Approved · Exec failed',
    'Approved · Permanently overweight',
    'Awaiting deposit',
    'Cancelled',
    'Confirming',
    'Deciding',
    'Executed',
    'Killed',
    'Preparing',
    'Queueing',
    'Rejected',
    'Timed out',
]

const statusLabelOf = (el: Element) =>
    el.matches('[data-slot=status-split]') ? `${el.firstElementChild!.textContent} · ${el.lastElementChild!.textContent}` : (el.firstElementChild ?? el).textContent!

// every phase including enactment failures, a four-tranche grant counting payouts
// after the total, an unnoted lookup with no amount or method, a description
// behind its icon and a byline with no submitter
export const EveryCase: StoryObj = {
    ...referendaTab([unsigned, staged, queued, awaitingEnactment, failedEnactment, callUnavailable, overweight, unnoted, ...referenda]),
    play: all(async ({canvas, canvasElement}) => {
        const bylines = [...canvasElement.querySelectorAll('a[href^="/referendum/"]')].map(title => title.closest('[data-slot=card]')!.querySelector('[data-slot=separator] + div')!)
        expect([...new Set(bylines.map(byline => statusLabelOf(byline.lastElementChild!)))].sort()).toEqual(PHASES)
        await expect(canvas.getByText('· 4 payouts')).toBeVisible()
        expect(canvasElement.querySelectorAll('.lucide-file-text')).toHaveLength(1)
        expect(bylines.filter(byline => byline.firstElementChild!.firstElementChild!.lastElementChild!.textContent === '—')).toHaveLength(1)
        expect(canvas.getByText('Unnoted lookup').closest('[data-slot=card]')!.firstElementChild!.lastElementChild!.textContent).toBe('')
    }, referendumCardsFit),
}

export const Many: StoryObj = {
    ...referendaTab(Array.from({length: 40}, (_, i) => ({...referenda[i % referenda.length], id: String(i), index: i}))),
    play: all(cardsFit, referendumCardsFit, async ({canvasElement}) => {
        expectPagersFit(canvasElement)
        expect(canvasElement.querySelectorAll('a[href^="/referendum/"]')).toHaveLength(20)
        expect(canvasElement.querySelector('[data-slot=pagination] a[aria-label$="page 2"]')).toHaveAttribute('href', '/governance?tab=referenda&page=2&size=20')
    }),
}

const DECIDING = referenda.find(r => r.index === 5)!

// a quarter into its decision period at the newest indexed block while the
// chain has run past the whole period, the thresholds read a quarter in
export const IndexBehind: StoryObj = {
    ...pageStory(
        {...data, chainInfos: [{...chainInfo, head: HEAD + 300_000}], referendums: listed([{...DECIDING, decidingSince: HEAD - 60_480}]), referendumsConnection: counted([DECIDING])},
        {searchParams: {tab: 'referenda'}}
    ),
    play: async ({canvasElement}) => {
        const needs = [...canvasElement.querySelectorAll('span')].filter(el => el.children.length === 0 && el.textContent!.startsWith(' need ')).map(el => el.textContent!.trim())
        await expect(needs).toEqual(['need 87.50%', 'need 3.19%'])
        await expect(canvasElement.querySelector('[data-slot=referendum-countdown]')).toHaveTextContent('ends in 21d')
    },
}

const CONFIRMING = byIndex(6)

export const Countdowns: StoryObj = {
    ...referendaTab([CONFIRMING, DECIDING, byIndex(9), byIndex(8), queued, awaitingEnactment, byIndex(0), byIndex(2)]),
    play: all(async ({canvasElement, userEvent}) => {
        const cards = [...canvasElement.querySelectorAll('a[href^="/referendum/"]')].map(a => a.closest('[data-slot=card]')!)
        const active = cards.flatMap(card => {
            const el = card.querySelector('[data-slot=referendum-countdown]')
            return el ? [{index: card.querySelector('a')!.firstElementChild!.textContent!, text: el.textContent!, el}] : []
        })
        expect(active.map(({index, text}) => `${index} ${text}`)).toEqual(['#6 ends in 1d 20h', '#5 ends in 22d 9h', '#9 ends in 1h 10m', '#8 ends in 7d 1h'])
        const tips: string[] = []
        for (const {el} of active) {
            await userEvent.hover(el)
            tips.push(
                await waitFor(() => {
                    const id = el.getAttribute('aria-describedby')
                    expect(id).toBeTruthy()
                    return document.getElementById(id!)!.textContent!
                })
            )
        }
        await userEvent.unhover(active.at(-1)!.el)
        expect(tips).toEqual(['Confirming ends in 1d 20h · #1,015,920', 'Deciding ends in 22d 9h · #1,193,360', 'Preparing ends in 1h 10m · #1,000,420', 'Timeout in 7d 1h · #1,060,960'])
    }, referendumCardsFit),
}

export const CountdownAtDueBoundary: StoryObj = {
    ...referendaTab([
        {...CONFIRMING, id: '32', index: 32, confirmingSince: HEAD - CONFIRMING.trackParams.confirmPeriod + 1},
        {...CONFIRMING, id: '31', index: 31, confirmingSince: HEAD - CONFIRMING.trackParams.confirmPeriod},
        {...CONFIRMING, id: '30', index: 30, confirmingSince: HEAD - CONFIRMING.trackParams.confirmPeriod - 1},
    ]),
    play: all(async ({canvasElement, userEvent}) => {
        const cards = [...canvasElement.querySelectorAll('a[href^="/referendum/"]')].map(a => a.closest('[data-slot=card]')!)
        expect(cards.map(card => card.querySelector('[data-slot=referendum-countdown]')?.textContent ?? null)).toEqual(['ends in 10s', null, null])
        const remaining = cards[0].querySelector('[data-slot=referendum-countdown]')!
        await userEvent.hover(remaining)
        await waitFor(() => expect(document.getElementById(remaining.getAttribute('aria-describedby')!)!).toHaveTextContent('Confirming ends in 10s · #1,000,001'))
        await userEvent.unhover(remaining)
    }, referendumCardsFit),
}

export const CountdownAtJudgedRuntime: StoryObj = {
    ...pageStory(
        {...data, chainInfos: [{...chainInfo, blockTime: 20}], referendums: listed([CONFIRMING]), referendumsConnection: counted([CONFIRMING])},
        {searchParams: {tab: 'referenda'}}
    ),
    play: async ({canvasElement}) => expect(canvasElement.querySelector('[data-slot=referendum-countdown]')).toHaveTextContent('ends in 1d 20h'),
}

// a proposal just short of ten billion whole tokens, a tally ending on the last
// digits shown and an approval a few nays short of all
export const TruncationEdges: StoryObj = {
    ...referendaTab([{...referenda[6], proposalAmount: '9999999999999999999999999999', ayes: numn(1_150_000), nays: numn(4.35), support: numn(8_200_000)}]),
    play: all(async ({canvas}) => {
        await expect(canvas.getByText('9,999,999,999')).toBeInTheDocument()
        for (const figure of ['aye 1.15M', 'nay 4.35', 'voted 8.2M', '99.99%', '15.61%']) await expect(canvas.getByText(figure).textContent).toBe(figure)
    }, referendumCardsFit),
}

// u128 max payout, multi-payout batch, and a long method name all wrap inside the card on a 320px phone
const MAX_U128 = '340282366920938463463374607431768211455'
export const ExtremeAmountsAndMethod: StoryObj = {
    ...referendaTab([
        {...referenda[6], id: '41', index: 41, proposalAmount: MAX_U128, proposalPayouts: 12},
        {...referenda[5], id: '42', index: 42, proposalAmount: MAX_U128, proposalPayouts: 1},
        {...referenda[2], id: '43', index: 43, proposalAmount: null, proposalPayouts: null, proposalMethod: 'RuntimeUpgrade.authorize_upgrade_without_checks'},
    ]),
    play: all(cardsFit, referendumCardsFit, async ({canvas}) => {
        await expect(canvas.getByText(/12 payouts/)).toBeVisible()
        await expect(canvas.getByText('RuntimeUpgrade.authorize_upgrade_without_checks')).toBeVisible()
    }),
}

// the support bar divides by the issuance at the tally's block
export const SupportAtTallyBlock: StoryObj = {
    ...referendaTab([{...referenda[6], support: numn(10_000_000), totalIssuance: numn(120_000_000), inactiveIssuance: numn(20_000_000)}]),
    play: all(async ({canvas}) => {
        await expect(canvas.getByText('of 100M')).toBeInTheDocument()
        await expect(canvas.getByText('10.00%')).toBeInTheDocument()
    }),
}

// the longest display name and a title short enough to keep its call on the same line
export const LongNameShortTitle: StoryObj = {
    ...referendaTab([
        {...referenda[7], id: '21', index: 21, submitter: PEOPLE[7]},
        {...referenda[2], id: '20', index: 20, title: 'Hello', description: 'A remark to test the waters.'},
    ]),
    play: async context => {
        await referendumCardsFit(context)
        const head = context.canvas.getByText('Hello').closest('a')!.parentElement!.parentElement!
        await expect(head.lastElementChild!.getBoundingClientRect().top).toBeLessThan(head.querySelector('a')!.getBoundingClientRect().bottom)
    },
}

const bountyApproval = {...byIndex(9), id: '28', index: 28, ...proposal({__kind: 'Bounties', value: {__kind: 'approve_bounty', bountyId: 3}})}
const executedRemark = {...byIndex(0), id: '29', index: 29, track: byIndex(9).track, ...proposal({__kind: 'System', value: {__kind: 'remark', remark: '0x'}})}

export const FilterCounts: StoryObj = {
    ...referendaTab([queued, awaitingEnactment, failedEnactment, callUnavailable, overweight, bountyApproval, ...referenda]),
    play: async ({canvasElement}) => {
        expect(await filterOptions(canvasElement, 'Status')).toEqual([
            '[All]',
            'Deciding 1',
            'Confirming 1',
            'Preparing 2',
            'Queueing 1',
            'Awaiting deposit 2',
            'Approved 1',
            'Executed 2',
            'Exec failed 3',
            'Rejected 1',
            'Timed out 2',
            'Cancelled 1',
            'Killed 1',
        ])
        expect(await filterOptions(canvasElement, 'Type')).toEqual(['[All]', 'Treasury 14', 'Other 4'])
        expect(await filterOptions(canvasElement, 'Track')).toEqual([
            '[All]',
            'Root 0',
            'Runtime Upgrade 0',
            'Wish For Change 4',
            'Identity Admin 1',
            'Referendum Canceller 0',
            'Referendum Killer 0',
            'Small Spender 7',
            'Medium Spender 4',
            'Big Spender 2',
        ])
    },
}

export const Filtered: StoryObj = {
    ...referendaTab([executedRemark, ...referenda], {status: 'Executed', type: 'treasury'}),
    play: async ({canvasElement}) => {
        expect(canvasElement.querySelector('[data-slot=track-summary]')).toBeNull()
        const shown = [...canvasElement.querySelectorAll('a[href^="/referendum/"]')].map(a => a.firstElementChild!.textContent)
        expect(shown).toEqual(['#10', '#0'])
        expect(await filterOptions(canvasElement, 'Status')).toEqual([
            'All',
            'Deciding 1',
            'Confirming 1',
            'Preparing 0',
            'Queueing 0',
            'Awaiting deposit 2',
            'Approved 0',
            '[Executed 2]',
            'Exec failed 0',
            'Rejected 1',
            'Timed out 1',
            'Cancelled 0',
            'Killed 1',
        ])
        expect(await filterOptions(canvasElement, 'Type')).toEqual(['All', '[Treasury 2]', 'Other 1'])
        expect(await filterOptions(canvasElement, 'Track')).toEqual([
            '[All]',
            'Root 0',
            'Runtime Upgrade 0',
            'Wish For Change 0',
            'Identity Admin 0',
            'Referendum Canceller 0',
            'Referendum Killer 0',
            'Small Spender 2',
            'Medium Spender 0',
            'Big Spender 0',
        ])
    },
}

export const ResetPageOnFilterOrSort: StoryObj = {
    ...referendaTab(
        Array.from({length: 25}, (_, i) => ({...referenda[i % referenda.length], id: String(i), index: i})),
        {type: 'treasury', page: '2'}
    ),
    play: async ({canvas, userEvent}) => {
        await userEvent.click(canvas.getByRole('combobox', {name: 'Track'}))
        const tracks = await within(document.body).findByRole('listbox')
        await userEvent.click(within(tracks).getByRole('option', {name: /Small Spender/}))
        await expect(getRouter().push).toHaveBeenCalledWith('/governance?tab=referenda&type=treasury&track=30', {scroll: false})
        await waitFor(() => expect(within(document.body).queryByRole('listbox')).toBeNull())

        await userEvent.click(canvas.getByRole('combobox', {name: 'Sort'}))
        const sorts = await within(document.body).findByRole('listbox')
        await userEvent.click(within(sorts).getByRole('option', {name: 'Latest activity'}))
        await expect(getRouter().push).toHaveBeenLastCalledWith('/governance?tab=referenda&type=treasury&sort=activity', {scroll: false})
    },
}

const byActivity = (a: {lastActivityAt: string; index: number}, b: {lastActivityAt: string; index: number}) =>
    Date.parse(b.lastActivityAt) - Date.parse(a.lastActivityAt) || b.index - a.index

const orderedReferendaTab = (rows: typeof referenda, filters: Record<string, string>, seenOrders: unknown[]) =>
    pageStory(
        {
            ...data,
            referendums: (args: {where?: {status_eq?: string}; orderBy?: string[]; limit?: number; offset?: number}) => {
                if (args.limit != null) seenOrders.push(args.orderBy)
                const ordered = args.orderBy?.[0] === 'lastActivityAt_DESC' && args.orderBy?.[1] === 'index_DESC' ? [...rows].sort(byActivity) : rows
                return listed(ordered)(args)
            },
            referendumsConnection: counted(rows),
        },
        {searchParams: {tab: 'referenda', ...filters}}
    )

const defaultSortOrders: unknown[] = []
export const DefaultSort: StoryObj = {
    ...orderedReferendaTab(referenda, {}, defaultSortOrders),
    play: async ({canvas, canvasElement}) => {
        expectFits(canvas.getByRole('combobox', {name: 'Sort'}).parentElement!.parentElement!)
        expect(await filterOptions(canvasElement, 'Sort')).toEqual(['[Newest]', 'Latest activity'])
        expect(defaultSortOrders.at(-1)).toEqual(['index_DESC'])
    },
}

const activitySortOrders: unknown[] = []
export const SortedByActivity: StoryObj = {
    ...orderedReferendaTab(referenda, {type: 'treasury', sort: 'activity'}, activitySortOrders),
    play: async ({canvasElement}) => {
        expect(await filterOptions(canvasElement, 'Sort')).toEqual(['Newest', '[Latest activity]'])
        expect(activitySortOrders.at(-1)).toEqual(['lastActivityAt_DESC', 'index_DESC'])
        const shown = [...canvasElement.querySelectorAll('a[href^="/referendum/"]')].map(a => a.firstElementChild!.textContent)
        expect(shown).toEqual(['#8', '#6', '#5', '#7', '#4', '#10', '#0', '#1', '#11'])
    },
}

export const KeepSortAcrossFilterAndPager: StoryObj = {
    ...referendaTab(
        Array.from({length: 30}, (_, i) => ({...referenda[0], id: String(i), index: i})),
        {type: 'treasury', sort: 'activity'}
    ),
    play: async ({canvas, canvasElement, userEvent}) => {
        const page2 = canvasElement.querySelector('[data-slot=pagination] a[aria-label$="page 2"]')!
        expect(page2).toHaveAttribute('href', '/governance?tab=referenda&type=treasury&sort=activity&page=2&size=20')

        await userEvent.click(canvas.getByRole('combobox', {name: 'Track'}))
        const tracks = await within(document.body).findByRole('listbox')
        await userEvent.click(within(tracks).getByRole('option', {name: /Small Spender/}))
        await expect(getRouter().push).toHaveBeenCalledWith('/governance?tab=referenda&type=treasury&track=30&sort=activity', {scroll: false})

        await userEvent.click(canvas.getByRole('combobox', {name: 'Sort'}))
        const sorts = await within(document.body).findByRole('listbox')
        await userEvent.click(within(sorts).getByRole('option', {name: 'Newest'}))
        await expect(getRouter().push).toHaveBeenLastCalledWith('/governance?tab=referenda&type=treasury', {scroll: false})
    },
}

const summaryParams = (summary: Element) =>
    [...summary.firstElementChild!.firstElementChild!.children].map(cell => [cell.firstElementChild!.textContent, cell.lastElementChild!.textContent])

export const FilteredEmpty: StoryObj = {
    ...referendaTab([failedEnactment, ...referenda], {status: 'ExecutedWithError', type: 'treasury', track: '0'}),
    play: all(axesLegible, cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('No matching referenda.')).toBeInTheDocument()
        const summary = canvasElement.querySelector('[data-slot=track-summary]')!
        expect(summaryParams(summary)).toEqual([
            ['Max spend', '—'],
            ['Decision deposit', '100,000 NUMN'],
            ['Prepare period', '1d'],
            ['Decision period', '28d'],
            ['Confirm period', '1d'],
            ['Min enact period', '1d'],
        ])
        expect(summary.querySelector('[data-slot=track-deciding-count]')).toHaveTextContent('0 / 1')
        expect(summary.querySelectorAll('[data-slot=track-slot-idle]')).toHaveLength(1)
        expect(await filterOptions(canvasElement, 'Status')).toEqual([
            'All',
            'Deciding 0',
            'Confirming 0',
            'Preparing 0',
            'Queueing 0',
            'Awaiting deposit 0',
            'Approved 0',
            'Executed 0',
            '[Exec failed 0]',
            'Rejected 0',
            'Timed out 0',
            'Cancelled 0',
            'Killed 0',
        ])
        expect(await filterOptions(canvasElement, 'Type')).toEqual(['All', '[Treasury 0]', 'Other 0'])
        expect(await filterOptions(canvasElement, 'Track')).toEqual([
            'All',
            '[Root 0]',
            'Runtime Upgrade 0',
            'Wish For Change 0',
            'Identity Admin 0',
            'Referendum Canceller 0',
            'Referendum Killer 0',
            'Small Spender 1',
            'Medium Spender 0',
            'Big Spender 0',
        ])
    }),
}

export const SelectedTrack: StoryObj = {
    ...referendaTab(
        [
            {...byIndex(9), id: '31', index: 31, title: 'Preparing grant on medium spender', track: CONFIRMING.track},
            {...byIndex(9), id: '32', index: 32, title: 'Queued grant on medium spender', track: CONFIRMING.track, inQueue: true},
            ...referenda,
        ],
        {track: '31'}
    ),
    play: all(axesLegible, cardsFit, tooltipsInView, referendumCardsFit, async ({canvas, canvasElement, userEvent}) => {
        const summary = canvasElement.querySelector('[data-slot=track-summary]')!
        expect(summaryParams(summary)).toEqual([
            ['Max spend', '1,000,000 NUMN'],
            ['Decision deposit', '200 NUMN'],
            ['Prepare period', '4h'],
            ['Decision period', '28d'],
            ['Confirm period', '3d'],
            ['Min enact period', '1d'],
        ])
        const prepareTrigger = summary.firstElementChild!.firstElementChild!.children[2].querySelector('[data-slot=tooltip-trigger]')!
        await userEvent.hover(prepareTrigger)
        await expect(await within(document.body).findByRole('tooltip')).toHaveTextContent('1,440 blocks')
        await userEvent.unhover(prepareTrigger)

        expect(summary.querySelector('[data-slot=track-deciding-count]')).toHaveTextContent('1 / 20')
        expect(summary.querySelectorAll('[data-slot=track-slot-used]')).toHaveLength(1)
        expect(summary.querySelectorAll('[data-slot=track-slot-idle]')).toHaveLength(9)
        const phaseCounts = [...summary.querySelectorAll('[data-slot=track-phase-count]')].map(el => el.textContent)
        expect(phaseCounts).toEqual(['1', '1'])
        expect(within(summary as HTMLElement).getByRole('link', {name: 'View track status'})).toHaveAttribute('href', '/governance?tab=tracks')

        const decidingDot = summary.querySelector('[data-slot=track-slot-used]')!
        await userEvent.hover(decidingDot)
        await expect(await within(document.body).findByRole('tooltip')).toHaveTextContent(/#6 · Confirming with approval/)
        await userEvent.unhover(decidingDot)

        await userEvent.click(canvas.getByRole('button', {name: 'Atom feed'}))
        const popover = (await within(document.body).findByText('Referenda lifecycle events in Medium Spender')).closest('[data-slot="popover-content"]') as HTMLElement
        expect(within(popover).getAllByRole('link', {name: /Open XML/}).map(a => a.getAttribute('href'))).toEqual([
            '/governance/track/31/atom.xml',
            '/governance/atom.xml',
        ])
        await userEvent.keyboard('{Escape}')
        await waitFor(() => expect(document.querySelector('[data-slot="popover-content"]')).toBeNull())
    }),
}

const tallyFacts = (el: Element) => [...el.querySelectorAll('[data-slot=dot-row] > span')].map(s => s.lastElementChild!.textContent!)

export const FinalTalliesOnEndedCards: StoryObj = {
    ...referendaTab([
        CONFIRMING,
        DECIDING,
        byIndex(9),
        byIndex(8),
        queued,
        awaitingEnactment,
        byIndex(0),
        failedEnactment,
        callUnavailable,
        overweight,
        byIndex(1),
        byIndex(11),
        byIndex(3),
        byIndex(2),
        byIndex(4),
    ]),
    play: all(async ({canvasElement, userEvent}) => {
        const cards = [...canvasElement.querySelectorAll('a[href^="/referendum/"]')].map(a => a.closest('[data-slot=card]')!)
        const tallied = cards.flatMap(card => {
            const el = card.querySelector('[data-slot=final-tally]')
            return el ? [[card.querySelector('a')!.firstElementChild!.textContent!, ...tallyFacts(el)]] : []
        })
        expect(tallied).toEqual([
            ['#24', 'Approval 88.88%', 'Support 4.95%'],
            ['#0', 'Approval 88.88%', 'Support 4.95%'],
            ['#25', 'Approval 95.23%', 'Support 6.66%'],
            ['#26', 'Approval 88.88%', 'Support 4.95%'],
            ['#27', 'Approval 88.88%', 'Support 4.95%'],
            ['#1', 'Approval 27.27%', 'Support 1.33%'],
            ['#11', 'Approval 73.68%', 'Support 1.04%'],
            ['#3', 'Approval —', 'Support 0.00%'],
            ['#2', 'Approval 75.00%', 'Support 0.47%'],
            ['#4', 'Approval 4.65%', 'Support 0.28%'],
        ])

        const tallyOf = (label: string) => cards.find(c => c.querySelector('a')!.firstElementChild!.textContent === label)!.querySelector('[data-slot=final-tally]')!
        const rowsOf = async (el: Element) => {
            el.scrollIntoView({block: 'center'})
            await userEvent.hover(el)
            return waitFor(() => {
                const id = el.getAttribute('aria-describedby')
                expect(id).toBeTruthy()
                const cells = [...document.getElementById(id!)!.firstElementChild!.children].map(c => c.textContent!)
                return Array.from({length: cells.length / 2}, (_, i) => [cells[i * 2], cells[i * 2 + 1]])
            })
        }
        const voted = tallyOf('#0')
        const empty = tallyOf('#3')
        expect(await rowsOf(voted)).toEqual([
            ['Aye', '3.2M NUMN (88.88%)'],
            ['Nay', '400K NUMN (11.11%)'],
            ['Support', '2.6M NUMN'],
            ['Active issuance', '≈52.51M NUMN'],
        ])
        expect(await rowsOf(empty)).toEqual([
            ['Aye', '0 NUMN'],
            ['Nay', '0 NUMN'],
            ['Support', '0 NUMN'],
            ['Active issuance', '≈52.51M NUMN'],
        ])
        await userEvent.unhover(empty)
    }, referendumCardsFit),
}

const barTones = (bar: Element) => [...bar.children].map(c => ['bg-good', 'bg-destructive', 'bg-border'].find(bg => c.classList.contains(bg)))

export const FinalTallyBarBoundaries: StoryObj = {
    ...referendaTab([
        {...byIndex(3), id: '40', index: 40, ayes: '0', nays: '0', support: '0'},
        {...byIndex(0), id: '41', index: 41, ayes: '1', nays: '0', support: '1'},
        {...byIndex(1), id: '42', index: 42, ayes: '0', nays: '1', support: '0'},
        {...byIndex(0), id: '43', index: 43, ayes: String(BigInt(numn(3_200_000)) - 1n), nays: '1'},
        {...byIndex(1), id: '44', index: 44, ayes: '1', nays: String(BigInt(numn(3_200_000)) - 1n)},
    ]),
    play: all(async ({canvasElement}) => {
        const tallies = [...canvasElement.querySelectorAll('[data-slot=final-tally]')]
        const bars = tallies.map(t => t.querySelector('[data-slot=tally-bar]')!)
        expect(bars.map(barTones)).toEqual([
            ['bg-border'],
            ['bg-good'],
            ['bg-destructive'],
            ['bg-good', 'bg-destructive'],
            ['bg-good', 'bg-destructive'],
        ])
        expect(tallies.map(tallyFacts)).toEqual([
            ['Approval —', 'Support 0.00%'],
            ['Approval 100.00%', 'Support <0.01%'],
            ['Approval 0.00%', 'Support 0.00%'],
            ['Approval 99.99%', 'Support 4.95%'],
            ['Approval <0.01%', 'Support 1.33%'],
        ])
        expect(bars[3].lastElementChild!.getBoundingClientRect().width).toBeGreaterThanOrEqual(3.5)
        expect(bars[4].firstElementChild!.getBoundingClientRect().width).toBeGreaterThanOrEqual(3.5)
    }, referendumCardsFit),
}

export const EmptyPastLastPage: StoryObj = {
    ...referendaTab(referenda, {page: '99'}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('No referenda yet.')).toBeInTheDocument()
        expectPagersFit(canvasElement)
    }),
}
