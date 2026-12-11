import type {StoryObj} from '@storybook/nextjs-vite'
import {getRouter} from '@storybook/nextjs-vite/navigation.mock'
import * as echarts from 'echarts'
import {expect, waitFor, within} from 'storybook/test'
import data from '../../../../mock/data.js'
import {HEAD, numn} from '../../../../mock/fixtures.js'
import {counted, listed, step} from '../../../../mock/fixtures/governance.js'
import {all, axesLegible, cardsFit, filterOptions, lastTooltipLines, tooltipsInView} from '../../../.storybook/fit'
import {pageMeta, pageStory} from '../../../.storybook/page'
import GovernancePage from './page'

export default {title: 'Pages/Governance/Statistics', ...pageMeta(GovernancePage)}

// active issuance of 100M NUMN makes each 1M of capital a clean one percent turnout
const TOTAL_ISSUANCE = numn(650_000_000)
const INACTIVE_ISSUANCE = numn(550_000_000)
const U128_MAX = (2n ** 128n - 1n).toString()

const tracksById = Object.fromEntries(data.tracks.map(t => [t.id, t]))

interface RefSpec {
    index: number
    track: string
    status?: string
    submittedAt?: number
    endedAt?: number | null
    support?: number
    directVoters?: number
    delegatedVoters?: number
    directCapital?: number
    delegatedCapital?: number
    directVotes?: number
    delegatedVotes?: number
}

function statRef({
    index,
    track,
    status = 'Approved',
    submittedAt = HEAD - 10_000 + index * 10,
    endedAt = status === 'Ongoing' ? null : submittedAt + 1_000,
    support = 0,
    directVoters = 0,
    delegatedVoters = 0,
    directCapital = 0,
    delegatedCapital = 0,
    directVotes = 0,
    delegatedVotes = 0,
}: RefSpec) {
    const t = tracksById[track]
    return {
        id: String(index),
        index,
        track: t,
        trackParams: {...t, runtime: {specVersion: 10000}},
        origin: {__kind: 'Origins', value: {__kind: 'SmallSpender'}},
        proposalHash: null,
        title: `Referendum ${index}`,
        description: null,
        proposalPallet: 'System',
        proposalMethod: 'remark',
        proposalPayouts: 0,
        proposalAmount: null,
        proposalBountyIndex: null,
        proposalBeneficiary: null,
        submitter: null,
        submittedAt,
        submittedTimestamp: step('Referenda.Submitted', submittedAt, 1).timestamp,
        status,
        decidingSince: status === 'Ongoing' ? submittedAt + 100 : submittedAt + 100,
        confirmingSince: null,
        inQueue: status === 'Ongoing' ? false : null,
        endedAt,
        enactment: {__kind: 'After', value: 60},
        enactsAt: status === 'Approved' && endedAt != null ? endedAt + 60 : null,
        enactmentStatus: null,
        enactmentResult: null,
        ayes: numn(directVotes + delegatedVotes),
        nays: '0',
        support: numn(support),
        totalIssuance: TOTAL_ISSUANCE,
        inactiveIssuance: INACTIVE_ISSUANCE,
        directVoters,
        delegatedVoters,
        directCapital: numn(directCapital),
        delegatedCapital: numn(delegatedCapital),
        directVotes: numn(directVotes),
        delegatedVotes: numn(delegatedVotes),
        timeline: [step('Referenda.Submitted', submittedAt, 1)],
        deposits: [],
        snapshots: [],
    }
}

function statsStory(refs: ReturnType<typeof statRef>[], filters: Record<string, string> = {}): StoryObj {
    const ordered = [...refs].sort((a, b) => b.index - a.index)
    return pageStory(
        {
            ...data,
            referendums: listed(ordered),
            referendumsConnection: counted(ordered),
        },
        {searchParams: {tab: 'statistics', ...filters}}
    )
}

const chartsIn = (root: Element) => [...root.querySelectorAll<HTMLElement>('[_echarts_instance_]')].map(el => echarts.getInstanceByDom(el)!)
const ringCenter = (root: Element) => [...chartsIn(root)[0].getDom().nextElementSibling!.children].map(el => el.textContent)

const countItems = (root: HTMLElement) =>
    within(within(root).getByRole('list', {name: 'Referendum Count'}))
        .getAllByRole('listitem')
        .map(li => [...li.children].slice(1).map(el => el.textContent))

const legendTexts = (root: HTMLElement, name: string) =>
    [...within(root).getByRole('group', {name}).children].map(el => el.textContent)

const MANY_REFS = [
    statRef({index: 0, track: '30', directVoters: 4, delegatedVoters: 2, directCapital: 2_000_000, delegatedCapital: 1_000_000, directVotes: 5_000_000, delegatedVotes: 3_000_000, support: 3_000_000}),
    // all-nay vote keeps support at zero while turnout still counts its 4M capital as 4.00%
    statRef({index: 1, track: '30', status: 'Rejected', directVoters: 3, delegatedVoters: 0, directCapital: 4_000_000, delegatedCapital: 0, directVotes: 8_000_000, delegatedVotes: 0, support: 0}),
    statRef({index: 2, track: '30', directVoters: 5, delegatedVoters: 3, directCapital: 3_000_000, delegatedCapital: 2_000_000, directVotes: 6_000_000, delegatedVotes: 4_000_000, support: 5_000_000}),
    statRef({index: 3, track: '31', directVoters: 6, delegatedVoters: 4, directCapital: 5_000_000, delegatedCapital: 1_000_000, directVotes: 10_000_000, delegatedVotes: 2_000_000, support: 6_000_000}),
    // timed out without votes contributes 0% to Medium Spender average turnout
    statRef({index: 4, track: '31', status: 'TimedOut'}),
    statRef({index: 5, track: '1', directVoters: 8, delegatedVoters: 5, directCapital: 6_000_000, delegatedCapital: 2_000_000, directVotes: 12_000_000, delegatedVotes: 6_000_000, support: 8_000_000}),
    statRef({index: 6, track: '2', directVoters: 2, delegatedVoters: 1, directCapital: 1_000_000, delegatedCapital: 500_000, directVotes: 2_000_000, delegatedVotes: 1_000_000, support: 1_500_000}),
    statRef({index: 7, track: '10', status: 'Cancelled', directVoters: 1, delegatedVoters: 1, directCapital: 1_000_000, delegatedCapital: 1_000_000, directVotes: 1_000_000, delegatedVotes: 2_000_000, support: 2_000_000}),
    statRef({index: 8, track: '32', status: 'Killed', directVoters: 7, delegatedVoters: 3, directCapital: 7_000_000, delegatedCapital: 3_000_000, directVotes: 14_000_000, delegatedVotes: 9_000_000, support: 10_000_000}),
    statRef({index: 9, track: '0', directVoters: 10, delegatedVoters: 6, directCapital: 9_000_000, delegatedCapital: 3_000_000, directVotes: 18_000_000, delegatedVotes: 12_000_000, support: 12_000_000}),
    // ongoing referenda add to Referendum Count without entering finished turnout series
    statRef({index: 10, track: '30', status: 'Ongoing', directVoters: 2, directCapital: 5_000_000, directVotes: 5_000_000}),
    statRef({index: 11, track: '31', status: 'Ongoing', directVoters: 1, directCapital: 2_000_000, directVotes: 2_000_000}),
]

export const Empty: StoryObj = {
    ...statsStory([]),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('No referenda yet.')).toBeInTheDocument()
        expect(canvas.queryByRole('list', {name: 'Referendum Count'})).toBeNull()
        expect(within(canvasElement).queryByRole('combobox', {name: 'Track'})).toBeNull()
        expect(chartsIn(canvasElement)).toHaveLength(0)
    }),
}

// referenda submitted past HEAD stay out of Referendum Count, and ongoing ones leave the turnout series empty
export const OnlyOngoing: StoryObj = {
    ...statsStory([
        statRef({index: 0, track: '30', status: 'Ongoing', submittedAt: HEAD, directVoters: 2, directCapital: 3_000_000}),
        statRef({index: 1, track: '30', status: 'Ongoing', submittedAt: HEAD + 1, directVoters: 5, directCapital: 8_000_000}),
    ]),
    play: all(cardsFit, axesLegible, async ({canvas, canvasElement}) => {
        await waitFor(() => expect(chartsIn(canvasElement)).toHaveLength(2))
        expect(countItems(canvasElement)[0]).toEqual(['Small Spender', '1', '100.00%'])
        expect(countItems(canvasElement).slice(1).every(([, count, pct]) => count === '' && pct === '')).toBe(true)
        await expect(canvas.getByText('No referenda yet.')).toBeInTheDocument()
    }),
}

// selecting a track while no referendum on chain has finished still shows the unfiltered empty message
export const OnlyOngoingSelectedTrack: StoryObj = {
    ...statsStory([statRef({index: 0, track: '30', status: 'Ongoing', submittedAt: HEAD, directVoters: 2, directCapital: 3_000_000})], {track: '30'}),
    play: all(cardsFit, axesLegible, async ({canvas, canvasElement}) => {
        await waitFor(() => expect(chartsIn(canvasElement)).toHaveLength(2))
        await expect(canvas.getByText('No referenda yet.')).toBeInTheDocument()
        expect(canvas.queryByText('No matching referenda.')).toBeNull()
    }),
}

export const One: StoryObj = {
    ...statsStory([
        statRef({
            index: 0,
            track: '30',
            directVoters: 3,
            delegatedVoters: 2,
            directCapital: 1_500_000,
            delegatedCapital: 1_000_000,
            directVotes: 4_000_000,
            delegatedVotes: 3_000_000,
            support: 2_500_000,
        }),
    ]),
    play: all(cardsFit, axesLegible, tooltipsInView, async ({canvasElement}) => {
        await waitFor(() => expect(chartsIn(canvasElement)).toHaveLength(5))
        expect(countItems(canvasElement)[0]).toEqual(['Small Spender', '1', '100.00%'])
        expect(ringCenter(canvasElement)).toEqual(['1', 'Referenda'])
        // under ten finished referenda no slider is mounted
        for (const chart of chartsIn(canvasElement).slice(2)) {
            expect(chart.getOption().dataZoom ?? []).toEqual([])
        }
        const [ringTip, avgTip, voteTip, accTip, turnoutTip] = lastTooltipLines(canvasElement)
        expect(ringTip).toEqual(['Small Spender1 · 100.00%'])
        expect(avgTip).toEqual(['Big Spender', ' Turnout Percentage0.00%'])
        expect(voteTip).toEqual(['Referendum #0', 'Direct Capital1.5M NUMN', 'Delegation Capital1M NUMN', 'Direct Votes4M NUMN', 'Delegation Votes3M NUMN'])
        expect(accTip).toEqual(['Referendum #0', 'Direct3', 'Delegated2'])
        expect(turnoutTip).toEqual(['Referendum #0', 'Turnout Percentage2.50%'])
    }),
}

export const Many: StoryObj = {
    ...statsStory(MANY_REFS),
    play: all(cardsFit, axesLegible, tooltipsInView, async ({canvasElement}) => {
        await waitFor(() => expect(chartsIn(canvasElement)).toHaveLength(5))
        expect(countItems(canvasElement)).toEqual([
            ['Small Spender', '4', '33.33%'],
            ['Medium Spender', '3', '25.00%'],
            ['Root', '1', '8.33%'],
            ['Runtime Upgrade', '1', '8.33%'],
            ['Wish For Change', '1', '8.33%'],
            ['Identity Admin', '1', '8.33%'],
            ['Big Spender', '1', '8.33%'],
            ['Referendum Canceller', '', ''],
            ['Referendum Killer', '', ''],
        ])
        expect(ringCenter(canvasElement)).toEqual(['12', 'Referenda'])
        expect(lastTooltipLines(canvasElement)[0]).toEqual(['Big Spender1 · 8.33%'])
        const list = within(canvasElement).getByRole('list', {name: 'Referendum Count'})
        expect(within(list).getByRole('link', {name: 'Small Spender'})).toHaveAttribute('href', '/governance?tab=statistics&track=30')
        expect(within(list).getByRole('link', {name: 'Referendum Killer'})).toHaveAttribute('href', '/governance?tab=statistics&track=21')
        expect(await filterOptions(canvasElement, 'Track')).toEqual([
            '[All 12]',
            'Root 1',
            'Runtime Upgrade 1',
            'Wish For Change 1',
            'Identity Admin 1',
            'Referendum Canceller 0',
            'Referendum Killer 0',
            'Small Spender 4',
            'Medium Spender 3',
            'Big Spender 1',
        ])
        // Small Spender averages 3%, 4% and 5% across its three finished referenda (#10 is ongoing), Medium Spender averages 6% and 0%
        const avgData = (chartsIn(canvasElement)[1].getOption().series as {data: number[]}[])[0].data
        expect(avgData).toEqual([12, 8, 1.5, 2, 0, 0, 4, 3, 10])
        expect(within(canvasElement).queryByRole('navigation', {name: 'pagination'})).toBeNull()
        // ten finished referenda hit the slider floor
        for (const chart of chartsIn(canvasElement).slice(2)) {
            expect((chart.getOption().dataZoom as unknown[]).length).toBe(2)
            expect((chart.getOption().xAxis as {data: string[]}[])[0].data).toEqual(['#0', '#1', '#2', '#3', '#4', '#5', '#6', '#7', '#8', '#9'])
        }
    }),
}

// nine finished referenda sit one below the slider floor
export const BelowSliderFloor: StoryObj = {
    ...statsStory(MANY_REFS.filter(r => r.index !== 9 && r.status !== 'Ongoing')),
    play: async ({canvasElement}) => {
        await waitFor(() => expect(chartsIn(canvasElement)).toHaveLength(5))
        for (const chart of chartsIn(canvasElement).slice(2)) {
            expect(chart.getOption().dataZoom ?? []).toEqual([])
        }
    },
}

// 101 finished referenda open the zoom window on the latest 100 (#1 through #100)
export const SliderWindow: StoryObj = {
    ...statsStory(
        Array.from({length: 101}, (_, i) =>
            statRef({
                index: i,
                track: '30',
                submittedAt: 100_000 + i * 10,
                directVoters: 2,
                delegatedVoters: 1,
                directCapital: 1_000_000,
                delegatedCapital: 500_000,
                directVotes: 2_000_000,
                delegatedVotes: 1_000_000,
            })
        )
    ),
    play: all(cardsFit, axesLegible, async ({canvasElement}) => {
        await waitFor(() => expect(chartsIn(canvasElement)).toHaveLength(5))
        for (const chart of chartsIn(canvasElement).slice(2)) {
            const [inside] = chart.getOption().dataZoom as {startValue: number; endValue: number}[]
            expect([inside.startValue, inside.endValue]).toEqual([1, 100])
        }
    }),
}

export const ZeroTurnout: StoryObj = {
    ...statsStory([
        statRef({index: 0, track: '30', status: 'TimedOut'}),
        statRef({index: 1, track: '31', status: 'Cancelled'}),
    ]),
    play: all(cardsFit, axesLegible, tooltipsInView, async ({canvasElement}) => {
        await waitFor(() => expect(chartsIn(canvasElement)).toHaveLength(5))
        expect(ringCenter(canvasElement)).toEqual(['2', 'Referenda'])
        const [ringTip, avgTip, voteTip, accTip, turnoutTip] = lastTooltipLines(canvasElement)
        expect(ringTip).toEqual(['Medium Spender1 · 50.00%'])
        expect(avgTip).toEqual(['Big Spender', ' Turnout Percentage0.00%'])
        expect(voteTip).toEqual(['Referendum #1', 'Direct Capital0 NUMN', 'Delegation Capital0 NUMN', 'Direct Votes0 NUMN', 'Delegation Votes0 NUMN'])
        expect(accTip).toEqual(['Referendum #1', 'Direct0', 'Delegated0'])
        expect(turnoutTip).toEqual(['Referendum #1', 'Turnout Percentage0.00%'])
    }),
}

export const ExtremeAmounts: StoryObj = {
    ...statsStory([
        {
            ...statRef({index: 0, track: '30', directVoters: 1}),
            directCapital: '1',
            delegatedCapital: '0',
            directVotes: '1',
            delegatedVotes: '0',
            ayes: '1',
            support: '1',
        },
        {
            ...statRef({index: 1, track: '32', directVoters: 2_147_483_647, delegatedVoters: 1_000_000_000}),
            totalIssuance: U128_MAX,
            inactiveIssuance: '0',
            directCapital: U128_MAX,
            delegatedCapital: '0',
            directVotes: U128_MAX,
            delegatedVotes: U128_MAX,
            ayes: U128_MAX,
            support: U128_MAX,
        },
    ]),
    play: all(cardsFit, axesLegible, tooltipsInView, async ({canvasElement}) => {
        await waitFor(() => expect(chartsIn(canvasElement)).toHaveLength(5))
        const [ringTip, avgTip, voteTip, accTip, turnoutTip] = lastTooltipLines(canvasElement)
        expect(ringTip).toEqual(['Big Spender1 · 50.00%'])
        expect(avgTip).toEqual(['Big Spender', ' Turnout Percentage100.00%'])
        expect(voteTip).toEqual([
            'Referendum #1',
            'Direct Capital≈340.28E NUMN',
            'Delegation Capital0 NUMN',
            'Direct Votes≈340.28E NUMN',
            'Delegation Votes≈340.28E NUMN',
        ])
        expect(accTip).toEqual(['Referendum #1', 'Direct2,147,483,647', 'Delegated1,000,000,000'])
        expect(turnoutTip).toEqual(['Referendum #1', 'Turnout Percentage100.00%'])
    }),
}

export const SelectedTrack: StoryObj = {
    ...statsStory(MANY_REFS, {track: '30'}),
    play: all(cardsFit, axesLegible, tooltipsInView, async ({canvas, canvasElement, userEvent}) => {
        await waitFor(() => expect(chartsIn(canvasElement)).toHaveLength(5))
        // cross-track count card keeps all 12 referenda while per-referendum bars narrow to Small Spender's finished #0, #1 and #2
        expect(countItems(canvasElement)[0]).toEqual(['Small Spender', '4', '33.33%'])
        for (const chart of chartsIn(canvasElement).slice(2)) {
            expect((chart.getOption().xAxis as {data: string[]}[])[0].data).toEqual(['#0', '#1', '#2'])
        }
        const router = getRouter()
        router.push.mockClear()
        await userEvent.click(canvas.getByRole('combobox', {name: 'Track'}))
        await userEvent.click(within(await within(document.body).findByRole('listbox')).getByRole('option', {name: /Medium Spender/}))
        await waitFor(() => expect(within(document.body).queryByRole('listbox')).toBeNull())
        await userEvent.click(canvas.getByRole('combobox', {name: 'Track'}))
        await userEvent.click(within(await within(document.body).findByRole('listbox')).getByRole('option', {name: /^All/}))
        await waitFor(() => expect(within(document.body).queryByRole('listbox')).toBeNull())
        expect(router.push.mock.calls).toEqual([
            ['/governance?tab=statistics&track=31', {scroll: false}],
            ['/governance?tab=statistics', {scroll: false}],
        ])
    }),
}

export const FilteredEmpty: StoryObj = {
    ...statsStory(MANY_REFS, {track: '21'}),
    play: all(cardsFit, axesLegible, async ({canvas, canvasElement}) => {
        await waitFor(() => expect(chartsIn(canvasElement)).toHaveLength(2))
        await expect(canvas.getByText('No matching referenda.')).toBeInTheDocument()
    }),
}

export const DelegatedToggle: StoryObj = {
    ...One,
    play: async ({canvasElement, userEvent}) => {
        await waitFor(() => expect(chartsIn(canvasElement)).toHaveLength(5))
        const switches = within(canvasElement).getAllByRole('switch', {name: 'Delegated'})
        expect(switches).toHaveLength(2)
        expect(legendTexts(canvasElement, 'Vote Trend legend')).toEqual(['Direct Capital', 'Direct Votes', 'Delegated'])
        expect(legendTexts(canvasElement, 'Account Trend legend')).toEqual(['Direct', 'Delegated'])

        await userEvent.click(switches[0])
        await waitFor(() => expect(legendTexts(canvasElement, 'Vote Trend legend')).toEqual(['Direct Capital', 'Direct Votes']))
        expect(legendTexts(canvasElement, 'Account Trend legend')).toEqual(['Direct', 'Delegated'])
        expect(lastTooltipLines(canvasElement)[2]).toEqual(['Referendum #0', 'Direct Capital1.5M NUMN', 'Direct Votes4M NUMN'])

        await userEvent.click(switches[1])
        await waitFor(() => expect(legendTexts(canvasElement, 'Account Trend legend')).toEqual(['Direct']))
        expect(lastTooltipLines(canvasElement)[3]).toEqual(['Referendum #0', 'Direct3'])
    },
}

export const BarNavigatesToReferendum: StoryObj = {
    ...Many,
    play: async ({canvasElement}) => {
        await waitFor(() => expect(chartsIn(canvasElement)).toHaveLength(5))
        const router = getRouter()
        router.push.mockClear()
        const tap = (chart: echarts.ECharts, x: number, y: number) => {
            const canvas = chart.getDom().querySelector('canvas')!
            canvas.scrollIntoView({block: 'center'})
            const rect = canvas.getBoundingClientRect()
            const opts = {bubbles: true, clientX: rect.left + x, clientY: rect.top + y}
            canvas.dispatchEvent(new MouseEvent('mousedown', opts))
            canvas.dispatchEvent(new MouseEvent('mouseup', opts))
            canvas.dispatchEvent(new MouseEvent('click', opts))
        }
        for (const chart of chartsIn(canvasElement).slice(2)) {
            // #4 timed out without votes, clicking its column still opens /referendum/4
            const [x, y0] = chart.convertToPixel({gridIndex: 0}, [4, 0])
            tap(chart, x, y0 - 20)
            // clicking below the plot on the zoom rail leaves navigation untouched
            tap(chart, x, chart.getHeight() - 8)
        }
        expect(router.push.mock.calls.map(c => c[0])).toEqual(['/referendum/4', '/referendum/4', '/referendum/4'])
    },
}
