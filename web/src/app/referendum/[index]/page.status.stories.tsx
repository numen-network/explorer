import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, waitFor, within} from 'storybook/test'
import {at, block, chainInfo, HEAD, numn} from '../../../../../mock/fixtures.js'
import {snapshots, step} from '../../../../../mock/fixtures/governance.js'
import type {RawStep} from '@/components/timeline'
import {fmtInt} from '@/lib/format'
import {blocksConstant} from '@/lib/runtime'
import {all, cardsFit, expectInContentBox, progressIn} from '../../../../.storybook/fit'
import {pageMeta} from '../../../../.storybook/page'
import ReferendumPage from './page'
import {card, curated, deciding, secondAttempt, story} from './page.stories.helpers'

export default {title: 'Pages/Referendum/Status', ...pageMeta(ReferendumPage)}

const phaseTimes = (root: HTMLElement) => [...root.querySelectorAll('[data-slot=phase-time]')].map(e => e.textContent)
const statusCardEl = (root: HTMLElement) => within(root).getByText('Status').closest<HTMLElement>('[data-slot=card]')!
const attempts = (root: HTMLElement) => card(root, 'Status').getByText('Attempts').nextElementSibling!.textContent

export const DecidingIndexBehind: StoryObj = {
    ...story({...curated(5), decidingSince: HEAD - 60_480}, 'call', {chainInfos: [{...chainInfo, head: HEAD + 300_000, finalizedHead: HEAD + 299_998}]}),
    play: all(cardsFit, async ({canvasElement}) => expect(progressIn(canvasElement)).toEqual([100, 25, 0, 0])),
}

export const PeriodsAtJudgedRuntime: StoryObj = {
    ...story({...deciding(28, 'Periods read at the runtime the referendum was judged under'), trackParams: {...(curated(5).trackParams as object), preparePeriod: 540, confirmPeriod: 36_000}}, 'call', {chainInfos: [{...chainInfo, blockTime: 20}]}),
    play: all(cardsFit, async ({canvasElement}) => {
        for (const span of ['1h 30m', '28d', '4d 4h', '1d']) await expect(card(canvasElement, 'Status').getByText(span)).toBeInTheDocument()
    }),
}

export const WaitingForDecisionDeposit: StoryObj = {
    ...story(curated(8), 'call'),
    play: all(cardsFit, async ({canvasElement}) => {
        const timeoutAt = (curated(8).submittedAt as number) + blocksConstant(block(HEAD).specVersion, 'Referenda.UndecidingTimeout')
        const row = card(canvasElement, 'Status').getByText('Timeout').parentElement!
        await expect(row.lastElementChild).toHaveTextContent(/^in \S/)
        await expect(row.querySelector('a')).toHaveTextContent(`#${fmtInt(timeoutAt)}`)
        await expect(attempts(canvasElement)).toBe('0')
    }),
}

export const Preparing: StoryObj = {
    ...story(curated(9), 'call'),
    play: all(cardsFit, async ({canvasElement}) => {
        await expect(card(canvasElement, 'Status').queryByText('Timeout')).toBeNull()
        await expect(phaseTimes(canvasElement)).toEqual(['1h 10m remaining · #1,000,420'])
        await expect(attempts(canvasElement)).toBe('0')
    }),
}

const queueing = {
    ...curated(9),
    id: '29',
    index: 29,
    title: 'Queued after prepare period with track at deciding capacity',
    submittedAt: 999_000,
    submittedTimestamp: at(999_000),
    inQueue: true,
    timeline: [step('Referenda.Submitted', 999_000, 2), step('Referenda.DecisionDepositPlaced', 999_050, 4)],
}

export const Queueing: StoryObj = {
    ...story(queueing, 'call'),
    play: all(cardsFit, async ({canvasElement}) => {
        await expect(progressIn(canvasElement)).toEqual([100, 0, 0, 0])
        await expect(phaseTimes(canvasElement)).toEqual(['Ended · #999,720'])
        await expect(card(canvasElement, 'Status').queryByText('Timeout')).toBeNull()
        await expect(attempts(canvasElement)).toBe('0')
    }),
}

export const PhaseTimesDeciding: StoryObj = {
    ...story(curated(5), 'call'),
    play: all(cardsFit, async ({canvasElement}) =>
        expect(phaseTimes(canvasElement)).toEqual(['Ended · #951,440', '22d 9h remaining · #1,193,360', 'Est. start in 17d · #1,147,035', 'Est. start in 24d · #1,207,515'])
    ),
}

const readyToConfirm = {
    ...curated(5),
    id: '30',
    index: 30,
    title: 'Deciding with tally already past both curves',
    submittedAt: HEAD - 1_440,
    submittedTimestamp: at(HEAD - 1_440),
    decidingSince: HEAD,
    ayes: numn(50_000_000),
    nays: '0',
    support: numn(50_000_000),
    timeline: [step('Referenda.Submitted', HEAD - 1_440, 6), step('Referenda.DecisionDepositPlaced', HEAD - 1_400, 4), step('Referenda.DecisionStarted', HEAD, 0)],
    snapshots: snapshots([[HEAD, 50_000_000, 0, 50_000_000]]),
}

export const PhaseTimesReadyToConfirm: StoryObj = {
    ...story(readyToConfirm, 'call'),
    play: all(cardsFit, async ({canvasElement}) =>
        expect(phaseTimes(canvasElement)).toEqual(['Ended · #1,000,000', '28d remaining · #1,241,920', 'Est. start in 10s · #1,000,001', 'Est. start in 7d · #1,060,481'])
    ),
}

export const PhaseTimesExpectedToFail: StoryObj = {
    ...story({...curated(5), ayes: '1000000000000000000000000'}, 'call'),
    play: all(cardsFit, async ({canvasElement}) =>
        expect(phaseTimes(canvasElement)).toEqual(['Ended · #951,440', '22d 9h remaining · #1,193,360', 'Expected to fail', 'Expected to fail'])
    ),
}

export const PhaseTimesConfirming: StoryObj = {
    ...story(curated(6), 'call'),
    play: all(cardsFit, async ({canvasElement}) => {
        await expect(phaseTimes(canvasElement)).toEqual(['Ended · #961,440', '23d 12h remaining · #1,203,360', '1d 20h remaining · #1,015,920', 'Est. start in 1d 20h · #1,015,920'])
        await expect(statusCardEl(canvasElement).querySelector('.w-px.bg-foreground')).toBeNull()
        await expect(attempts(canvasElement)).toBe('1')
    }),
}

const pastDecision = {...curated(6), trackParams: {...(curated(6).trackParams as object), decisionPeriod: 30_000}}
export const PhaseTimesConfirmingPastDecision: StoryObj = {
    ...story(pastDecision, 'call'),
    play: async context => {
        const {canvasElement, userEvent} = context
        await cardsFit(context)
        await expect(phaseTimes(canvasElement)).toEqual(['Ended · #961,440', '1d 20h remaining · #1,015,920', '1d 20h remaining · #1,015,920', 'Est. start in 1d 20h · #1,015,920'])
        await expect(progressIn(canvasElement)[1]).toBeCloseTo(((HEAD - 961_440) / 54_480) * 100)
        const tick = statusCardEl(canvasElement).querySelector<HTMLElement>('.w-px.bg-foreground')!
        await expect(parseFloat(tick.style.left)).toBeCloseTo((30_000 / 54_480) * 100)
        const span = card(canvasElement, 'Status').getByText('3d 11h')
        const spanRect = span.getBoundingClientRect()
        const tickRect = tick.getBoundingClientRect()
        await expect(Math.abs((spanRect.left + spanRect.right) / 2 - (tickRect.left + tickRect.right) / 2)).toBeLessThan(3)
        const decisionBar = tick.parentElement!
        await userEvent.hover(decisionBar)
        const tip = await within(document.body).findByRole('tooltip')
        await expect(tip).toHaveTextContent('3d 11h decision period ended at #991,440, max decision time is 6d 7h')
        await userEvent.unhover(decisionBar)
        await waitFor(() => expect(within(document.body).queryByRole('tooltip')).toBeNull())
    },
}

const willExceedDecision = {...curated(6), trackParams: {...(curated(6).trackParams as object), decisionPeriod: 43_200}}
export const ConfirmingWillExceedDecision: StoryObj = {
    ...story(willExceedDecision, 'call'),
    play: async context => {
        const {canvasElement, userEvent} = context
        await cardsFit(context)
        await expect(phaseTimes(canvasElement)).toEqual(['Ended · #961,440', '1d 20h remaining · #1,015,920', '1d 20h remaining · #1,015,920', 'Est. start in 1d 20h · #1,015,920'])
        const tick = statusCardEl(canvasElement).querySelector<HTMLElement>('.w-px.bg-foreground')!
        await expect(parseFloat(tick.style.left)).toBeCloseTo((43_200 / 54_480) * 100)
        const span = card(canvasElement, 'Status').getByText('5d')
        const spanRect = span.getBoundingClientRect()
        const tickRect = tick.getBoundingClientRect()
        await expect(Math.abs((spanRect.left + spanRect.right) / 2 - (tickRect.left + tickRect.right) / 2)).toBeLessThan(3)
        const decisionBar = tick.parentElement!
        await userEvent.hover(decisionBar)
        const tip = await within(document.body).findByRole('tooltip')
        await expect(tip).toHaveTextContent('5d decision period ends at #1,004,640, max decision time is 6d 7h')
        await userEvent.unhover(decisionBar)
        await waitFor(() => expect(within(document.body).queryByRole('tooltip')).toBeNull())
    },
}

// mark near 100% keeps its span inside the status card without clipping the right edge
const markNearRight = {...curated(6), trackParams: {...(curated(6).trackParams as object), decisionPeriod: 54_000}}
export const PhaseMarkNearRightEdge: StoryObj = {
    ...story(markNearRight, 'call'),
    play: async context => {
        const {canvasElement} = context
        await cardsFit(context)
        const statusCard = statusCardEl(canvasElement)
        const label = within(statusCard).getByText('Decision')
        const span = within(statusCard).getByText('6d 6h')
        const bar = statusCard.querySelector<HTMLElement>('.w-px.bg-foreground')!.parentElement!
        expectInContentBox(statusCard, span)
        await expect(span.getBoundingClientRect().right).toBeLessThanOrEqual(bar.getBoundingClientRect().right + 0.5)
        await expect(span.getBoundingClientRect().left).toBeGreaterThanOrEqual(label.getBoundingClientRect().right)
    },
}

// mark near 0% stays clear of the Decision label on the left even on a 320px phone
const markNearLeft = {...curated(6), trackParams: {...(curated(6).trackParams as object), decisionPeriod: 6_000}}
export const PhaseMarkNearLeftEdge: StoryObj = {
    ...story(markNearLeft, 'call'),
    play: async context => {
        const {canvasElement} = context
        await cardsFit(context)
        const statusCard = statusCardEl(canvasElement)
        const label = within(statusCard).getByText('Decision')
        const span = within(statusCard).getByText('16h 40m')
        const bar = statusCard.querySelector<HTMLElement>('.w-px.bg-foreground')!.parentElement!
        expectInContentBox(statusCard, span)
        await expect(span.getBoundingClientRect().left).toBeGreaterThanOrEqual(label.getBoundingClientRect().right)
        await expect(span.getBoundingClientRect().right).toBeLessThanOrEqual(bar.getBoundingClientRect().right + 0.5)
    },
}

// lazy timeout: head has reached or passed submittedAt + UndecidingTimeout before a nudge
const undecidingTimeout = blocksConstant(block(HEAD).specVersion, 'Referenda.UndecidingTimeout')
const staleDeposit = {
    ...curated(8),
    id: '31',
    index: 31,
    submittedAt: HEAD - undecidingTimeout - 100,
    submittedTimestamp: at(HEAD - undecidingTimeout - 100),
}
export const TimeoutPastDue: StoryObj = {
    ...story(staleDeposit, 'call'),
    play: async context => {
        await cardsFit(context)
        const row = card(context.canvasElement, 'Status').getByText('Timeout').parentElement!
        await expect(row.lastElementChild).toHaveTextContent(`Ended · #${fmtInt(HEAD - 100)}`)
    },
}

// lazy confirmation close: head has passed confirmDue before the pallet finalizes approval
const staleConfirming = {
    ...curated(6),
    id: '32',
    index: 32,
    confirmingSince: HEAD - (curated(6).trackParams as {confirmPeriod: number}).confirmPeriod - 10,
}
export const ConfirmingPastDue: StoryObj = {
    ...story(staleConfirming, 'call'),
    play: async context => {
        await cardsFit(context)
        const times = phaseTimes(context.canvasElement)
        await expect(times[2]).toBe(`Ended · #${fmtInt(HEAD - 10)}`)
        await expect(times[3]).toBe(`Ended · #${fmtInt(HEAD - 10)}`)
    },
}

const enacting = {
    ...curated(0),
    submittedAt: 898_000,
    decidingSince: 900_000,
    confirmingSince: 988_360,
    endedAt: 997_000,
    enactsAt: 1_005_640,
    timeline: (curated(0).timeline as RawStep[]).filter(s => !s.name.startsWith('Scheduler.')),
}
export const PhaseTimesEnacting: StoryObj = {
    ...story(enacting, 'call'),
    play: all(cardsFit, async ({canvasElement}) => expect(phaseTimes(canvasElement)).toEqual(['Ended · #899,440', 'Ended · #997,000', 'Ended · #997,000', '15h 40m remaining · #1,005,640'])),
}

export const PhaseTimesEnactingRequestedLater: StoryObj = {
    ...story({...enacting, enactment: {__kind: 'After', value: 20_000}, enactsAt: 1_017_000}, 'call'),
    play: all(cardsFit, async ({canvasElement}) => {
        await expect(phaseTimes(canvasElement)[3]).toBe('1d 23h remaining · #1,017,000')
        await expect(progressIn(canvasElement)[3]).toBeCloseTo(((HEAD - 997_000) / 20_000) * 100)
    }),
}

export const PhaseTimesExecuted: StoryObj = {
    ...story(curated(0), 'call'),
    play: all(cardsFit, async ({canvasElement}) => {
        await expect(phaseTimes(canvasElement)).toEqual(['Ended · #521,440', 'Ended · #588,640', 'Ended · #588,640', 'Ended · #597,280'])
        await expect(attempts(canvasElement)).toBe('1')
    }),
}

export const SecondConfirmAttempt: StoryObj = {
    ...story(secondAttempt, 'call'),
    play: all(cardsFit, async ({canvasElement}) => {
        await expect(phaseTimes(canvasElement)).toEqual(['Ended · #701,440', 'Ended · #743,640', 'Ended · #743,640', 'Ended · #752,280'])
        await expect(attempts(canvasElement)).toBe('2')
    }),
}

export const HiddenWhenRejected: StoryObj = {
    ...story(curated(1), 'call'),
    play: all(cardsFit, async ({canvasElement}) => {
        const titles = [...canvasElement.querySelectorAll('[data-slot=card-title]')].map(el => el.textContent)
        expect(titles).toContain('Request')
        expect(titles).toContain('Tally')
        expect(titles).not.toContain('Status')
    }),
}
