import * as echarts from 'echarts'
import {expect, userEvent, waitFor, within} from 'storybook/test'
import type {RawStep} from '@/components/timeline'
import {numn, paged, PEOPLE} from '../../../../../mock/fixtures.js'
import {actionLog, castFromSnapshots, CHAIN, snapshots, standard, step} from '../../../../../mock/fixtures/governance.js'
import {ss58Encode} from '@/lib/ss58'
import {all, axesLegible, cardsFit, expectLegibleAxes, expectPagersFit, filledSpans, lastTooltipLines, tooltipsInView} from '../../../../.storybook/fit'
import {lastPage, pageMeta} from '../../../../.storybook/page'
import ReferendumPage from './page'
import {curated, story, curatedCase, cast, withPlay, secondAttempt, deciding, single, singleVote, bob, grace, everyRows, everyAction, manyVotes, many, extremeAmounts} from './page.stories.helpers'

export default {title: 'Pages/Referendum/Curves', ...pageMeta(ReferendumPage)}

const CONFIRMATION_FILL = 'rgba(76,175,80,.11)'
const SUB_FILL = 'rgba(124,130,142,.08)'

const confirmationWindows = (root: Element, count: number) => waitFor(() => expect(filledSpans(root, CONFIRMATION_FILL)[0]).toHaveLength(count))

const chartOf = (root: Element) => echarts.getInstanceByDom(root.querySelector<HTMLElement>('[_echarts_instance_]')!)!

const windowLabels = (root: Element) =>
    chartOf(root)
        .getZr()
        .storage.getDisplayList(true)
        .flatMap(el => {
            const attached = el.getTextContent()
            if (attached && !attached.ignore && typeof attached.style?.text === 'string') return [attached.style.text]
            return !el.ignore && typeof el.style?.text === 'string' ? [el.style.text] : []
        })

const votersData = (root: Element) => {
    const series = chartOf(root).getOption().series as {name?: string; data: unknown[]}[]
    return series.find(s => s.name === 'Voters')!.data
}

export const TimedOutAfterVotes = withPlay(curatedCase(11), axesLegible)

export const ApprovedAfterLongLeadIn = withPlay(curatedCase(10), axesLegible)

export const VotingInPreparePeriod = withPlay(curatedCase(9), axesLegible)

export const WaitingForDecisionDeposit = withPlay(curatedCase(8), axesLegible)

// nobody voted, so the action list has nothing to show
export const SubmittedWithoutVotes = withPlay(curatedCase(7), async context => {
    await axesLegible(context)
    const {heading, rows} = await actionList(context.canvasElement)
    await expect(heading).toBe('Actions (0)')
    await expect(cellsOf(rows[0])).toEqual(['No actions.'])
})

// actively confirming with the now line inside its confirmation window and an Ends early band ahead
export const Confirming = withPlay(curatedCase(6), all(cardsFit, axesLegible, tooltipsInView, async ({canvasElement}) => {
    await confirmationWindows(canvasElement, 1)
    await expect(windowLabels(canvasElement)).toContain('Ends early')
}))

// currently below both curves, but the tally clears both end-of-period floors and schedules a future confirmation
export const DecidingBelowCurves = withPlay(curatedCase(5), all(cardsFit, axesLegible, tooltipsInView, async ({canvasElement}) => {
    await confirmationWindows(canvasElement, 1)
}))

const aboveCurves = {...curated(5), ayes: numn(40_000_000), nays: numn(1_000_000), support: numn(40_000_000)}

// a tally that holds opens its confirmation window ahead of any ConfirmStarted
export const DecidingAboveCurves = withPlay(story(aboveCurves, 'curves', castFromSnapshots(aboveCurves)), all(cardsFit, axesLegible, tooltipsInView, async ({canvasElement}) => {
    await confirmationWindows(canvasElement, 1)
}))

export const KilledWhileDeciding = withPlay(curatedCase(4), async context => {
    await axesLegible(context)
    await confirmationWindows(context.canvasElement, 0)
})

// killed mid-confirmation with no ConfirmAborted, so endedAt closes the confirmation window with no early-end band
const killedConfirming = {
    ...curated(4),
    id: '29',
    index: 29,
    title: 'Killed while confirming, cutting the confirmation window short at endedAt',
    confirmingSince: 775_000,
    timeline: [
        ...(curated(4).timeline as RawStep[]).slice(0, 3),
        step('Referenda.ConfirmStarted', 775_000, 0),
        ...(curated(4).timeline as RawStep[]).slice(3),
    ],
}

export const KilledWhileConfirming = withPlay(story(killedConfirming, 'curves', castFromSnapshots(killedConfirming)), async context => {
    await axesLegible(context)
    await confirmationWindows(context.canvasElement, 1)
    const series = chartOf(context.canvasElement).getOption().series as {data?: [number, number][]}[]
    await expect(series.at(-2)!.data![0][1]).toBeCloseTo((790_000 - 761_440) / 360, 2)
    await expect(filledSpans(context.canvasElement, SUB_FILL)[0]).toHaveLength(1)
    const labels = windowLabels(context.canvasElement)
    await expect(labels).not.toContain('Ends early')
    await expect(labels).not.toContain('Ended early')
})

export const CancelledWhileDeciding = withPlay(curatedCase(2), axesLegible)

// the tally runs to the end of the period, so the readings there list all four lines and tooltips stay in view
export const RejectedAtEnd = withPlay(curatedCase(1), all(cardsFit, axesLegible, tooltipsInView, async ({canvasElement}) => {
    const [, ...readings] = lastTooltipLines(canvasElement)[0]
    await expect(readings.map(line => line!.replace(/[\d.]+%$/, ''))).toEqual(['Approval', 'Current approval', 'Support', 'Current support'])
}))

export const ApprovedOnFirstConfirmation = withPlay(curatedCase(0), async context => {
    await axesLegible(context)
    await confirmationWindows(context.canvasElement, 1)
})

export const TwoConfirmAttempts = withPlay(story(secondAttempt, 'curves', castFromSnapshots(secondAttempt)), async context => {
    await axesLegible(context)
    await confirmationWindows(context.canvasElement, 2)
    await expect(windowLabels(context.canvasElement)).toContain('Ended early')
})

// six thousand snapshots, the first five thousand packed close together and a swing in nays across the rest
const longRun = {
    ...curated(5),
    snapshots: snapshots(
        Array.from({length: 6_000}, (_, i) => {
            if (i < 5_000) return [951_440 + 2 * i, 800_000 + 240 * i, 100 * i, 600_000 + 40 * i]
            const v = (i - 5_000) / 999
            return [961_440 + 38 * (i - 5_000), 2_000_000 + 800_000 * v, v < 0.5 ? 500_000 + 3_000_000 * v : 2_100_000 - 200_000 * v, 800_000 + 600_000 * v]
        })
    ),
}

export const LongRun = withPlay(story(longRun, 'curves'), axesLegible)

// the action list as the page shows it, its heading, pickers, search text and rows
const actionList = async (root: HTMLElement) => {
    const heading = await within(root).findByRole('heading', {name: /^Actions/})
    const card = heading.closest<HTMLElement>('[data-slot=card]')!
    return {
        heading: heading.textContent,
        rows: [...card.querySelectorAll<HTMLElement>('tbody tr')],
        pickers: [...card.querySelectorAll('[data-slot=select-trigger]')].map(b => b.textContent),
        search: card.querySelector('input')!.value,
    }
}

const cellsOf = (row: HTMLElement) => [...row.children].map(c => c.textContent)

// every action kind, delegation weighting, impact deltas, and replaced-vote weight moves in one pass
export const ActionsEveryKind = withPlay(story(everyAction.referendum, 'curves', everyAction.data), async ({canvasElement}) => {
    const {heading, rows} = await actionList(canvasElement)
    await expect(heading).toBe('Actions (11)')
    const [action, amount, impact] = [3, 4, 5].map(i => rows.map(row => cellsOf(row)[i]))
    await expect(action[0]).toBe('Voted Nay')
    await expect(action[2]).toContain('Delegated by')
    await expect(action[3]).toContain('Undelegated by')
    await expect(amount[0]).toMatch(/\+900K$/)
    await expect(amount[1]).toMatch(/\+300K$/)
    await expect(amount.filter(a => /[+−][\d.]+[KM]?$/.test(a!))).toHaveLength(2)
    await expect(amount[2]).toMatch(/\+ .* received$/)
    await expect(amount[3]).not.toContain('received')
    await expect(impact.every(i => i !== '—')).toBe(true)
})

// every action on the referendum lands on the chart, whichever page the list is on
export const VotersEveryAction = withPlay(
    cast(deciding(28, 'Every voting action lands on the chart from any page'), manyVotes.slice(0, 25), 'curves', {}, [], {page: '2'}),
    async ({canvasElement}) => {
        const {heading, rows} = await actionList(canvasElement)
        await expect(heading).toBe('Actions (25)')
        await expect(rows).toHaveLength(5)
        const toggle = within(canvasElement).getByRole('switch', {name: 'Show Voters'})
        await expect(toggle).not.toBeChecked()
        await userEvent.click(toggle)
        await waitFor(() => expect(votersData(canvasElement)).toHaveLength(25))
        await expect(lastTooltipLines(canvasElement, 'Voters')[0].length).toBeGreaterThan(0)
    }
)

// the tooltip shows how far a vote moved from the one it replaced. the first
// vote moved nothing, so the chart draws the replacement last
const bobRows = everyRows.filter((row: EveryRow) => row.voter.id === bob.id).map((row: EveryRow) => (row.block === 954_000 ? {...row, approvalPart: null} : row))

export const VotersReplacedVote = withPlay(story(everyAction.referendum, 'curves', {...everyAction.data, ...actionLog(bobRows)}), async ({canvasElement}) => {
    await userEvent.click(within(canvasElement).getByRole('switch', {name: 'Show Voters'}))
    await waitFor(() => expect(lastTooltipLines(canvasElement, 'Voters')[0].length).toBeGreaterThan(0))
    await expect(lastTooltipLines(canvasElement, 'Voters')[0].join(' ')).toContain('+900K')
})

export const ActionsOne = withPlay(cast(single, singleVote, 'curves'), async ({canvasElement}) => {
    const {heading, rows} = await actionList(canvasElement)
    await expect(heading).toBe('Actions (1)')
    await expect(cellsOf(rows[0])[5]).not.toBe('—')
})

type EveryRow = (typeof everyRows)[number]
type PartyWhere = {id_eq?: string; OR?: {identityDisplay_containsInsensitive?: string}[]}
interface ActionWhere {
    method_eq?: string
    approvalPart_gt?: string
    approvalPart_lt?: string
    supportPart_gt?: string
    supportPart_lt?: string
    delegator_isNull?: boolean
    AND?: {OR?: {voter?: PartyWhere; delegator?: PartyWhere}[]}[]
}

const matchesParty = (acc: {id: string; identityDisplay?: string | null} | null | undefined, where: PartyWhere | undefined): boolean => {
    if (!where || !acc) return false
    if (where.id_eq != null) return acc.id === where.id_eq
    const name = where.OR?.[0]?.identityDisplay_containsInsensitive?.toLowerCase()
    return name != null && (acc.identityDisplay ?? '').toLowerCase().includes(name)
}

const filterActions = (rows: EveryRow[], where: ActionWhere = {}) =>
    rows.filter((row: EveryRow) => {
        if (where.delegator_isNull && row.delegator != null) return false
        if (where.method_eq && row.method !== where.method_eq) return false
        if (where.approvalPart_gt != null && !(row.approvalPart != null && BigInt(row.approvalPart) > BigInt(where.approvalPart_gt))) return false
        if (where.approvalPart_lt != null && !(row.approvalPart != null && BigInt(row.approvalPart) < BigInt(where.approvalPart_lt))) return false
        if (where.supportPart_gt != null && !(row.supportPart != null && BigInt(row.supportPart) > BigInt(where.supportPart_gt))) return false
        if (where.supportPart_lt != null && !(row.supportPart != null && BigInt(row.supportPart) < BigInt(where.supportPart_lt))) return false
        const or = where.AND?.[0]?.OR
        if (or) return or.some(branch => (branch.voter ? matchesParty(row.voter, branch.voter) : matchesParty(row.delegator, branch.delegator)))
        return true
    })

// evaluates the actual GraphQL where clause from referendumActions so filter, SS58, H256 and name queries are exercised end to end
const filtered = (query: Record<string, string>, expectedCount: number, pickers: string[]) =>
    withPlay(
        story(
            everyAction.referendum,
            'curves',
            {
                ...everyAction.data,
                votingActions: ({orderBy, where, limit = 20, offset = 0}: {orderBy?: string[]; where?: ActionWhere; limit?: number; offset?: number}) => {
                    const matched = filterActions(everyRows, where)
                    return paged(orderBy?.includes('block_ASC') ? matched.toReversed() : matched)({limit, offset})
                },
                votingActionsConnection: ({where}: {where?: ActionWhere}) => ({totalCount: filterActions(everyRows, where).length}),
            },
            [],
            query
        ),
        async ({canvasElement}) => {
            const list = await actionList(canvasElement)
            await expect(list.heading).toBe(`Actions (${expectedCount})`)
            await expect(list.pickers).toEqual(pickers)
            await expect(list.search).toBe(query.q ?? '')
            await expect(list.rows.map(row => (cellsOf(row).length === 1 ? cellsOf(row)[0] : 'row'))).toEqual(
                expectedCount > 0 ? Array.from({length: expectedCount}, () => 'row') : ['No matching actions.']
            )
        }
    )

export const ActionsFiltered = filtered({action: 'vote', impact: 'approval-up'}, 2, ['Vote', 'Approval up'])

export const ActionsSearchName = filtered({q: 'Polaris'}, 5, ['All actions', 'All impact'])

export const ActionsSearchAddress = filtered({q: ss58Encode(grace.id, CHAIN.ss58)}, 1, ['All actions', 'All impact'])

export const ActionsSearchH256 = filtered({q: `0x${grace.id.slice(2).toUpperCase()}`}, 1, ['All actions', 'All impact'])

export const ActionsNoMatch = filtered({q: 'nobody by this name', action: 'undelegate', impact: 'support-up'}, 0, ['Undelegate', 'Support up'])

const manyActions = (page: string, isLast = false) =>
    withPlay(cast(many, manyVotes, 'curves', {}, [], {page}), all(cardsFit, async ({canvasElement}) => {
        const {heading, rows} = await actionList(canvasElement)
        await expect(heading).toBe(`Actions (${manyVotes.length})`)
        await expect(rows.length).toBe(Math.min(20, manyVotes.length - (Number(page) - 1) * 20))
        expectPagersFit(canvasElement)
        const pager = within(within(canvasElement).getByRole('navigation', {name: 'pagination'}))
        await expect(pager.getByRole('link', {current: 'page'})).toHaveTextContent(new RegExp(`^${page}$`))
        if (isLast) await expect(pager.getByRole('link', {name: 'next page'})).toHaveAttribute('aria-disabled', 'true')
    }))

export const ActionsMany = manyActions('1')

export const ActionsPage2 = manyActions('2')

export const ActionsLastPage = manyActions(lastPage(manyVotes.length), true)

export const ActionsEmptyPastLastPage = withPlay(cast(many, manyVotes, 'curves', {}, [], {page: '99'}), all(cardsFit, async ({canvasElement}) => {
    const {rows} = await actionList(canvasElement)
    await expect(cellsOf(rows[0])).toEqual(['No actions.'])
    expectPagersFit(canvasElement)
}))

// the lines of the curves tooltip at the newest step of the tally
const tallyReadings = async (root: HTMLElement) => {
    await waitFor(() => expectLegibleAxes(root))
    return lastTooltipLines(root, 'Current approval')[0]
}

// the curves read that planck of nay off the tally too
export const ExtremeAmounts = withPlay(extremeAmounts('curves'), all(cardsFit, tooltipsInView, async ({canvasElement}) => {
    await expect(await tallyReadings(canvasElement)).toContain('Current approval99.99%')
}))

// a planck of aye against a million of nay is a sliver of approval and of
// support, not none
export const DustAye = withPlay(
    cast(
        deciding(24, 'A planck of aye against a million of nay'),
        [
            {...standard(PEOPLE[0], true, 'None', '10'), block: 952_000},
            {...standard(PEOPLE[1], false, 'Locked1x', numn(1_000_000)), block: 953_000},
        ],
        'curves'
    ),
    all(cardsFit, tooltipsInView, async ({canvasElement}) => {
        const lines = await tallyReadings(canvasElement)
        for (const line of ['Current approval<0.01%', 'Current support<0.01%']) await expect(lines).toContain(line)
    })
)
