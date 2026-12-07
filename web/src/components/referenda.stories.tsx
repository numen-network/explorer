import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import type {ReactNode} from 'react'
import {expect, waitFor, within} from 'storybook/test'
import type {OngoingReferendumSummary, ReferendumRow} from '@/lib/gql'
import {MAX_TRACK_SLOTS, PHASE_LABEL, PHASE_TIP, phaseOf, referendumCountdown, type Phase} from '@/lib/referendum'
import {blockTimeAt, blocksConstant} from '@/lib/runtime'
import {referenda} from '../../../mock/data.js'
import {CHAIN} from '../../../mock/fixtures/accounts.js'
import {at, block, HEAD, person} from '../../../mock/fixtures.js'
import {expectFits} from '../../.storybook/fit'
import {Gauge, ReferendumByline, StatusBadge, StatusTag, ThresholdBar, TrackDeciding, TrackPhaseCount} from './referenda'

const meta = {title: 'Components/Referenda'} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

const PHASES = Object.keys(PHASE_LABEL) as Phase[]
const NUMN = 10n ** 18n

function Case({label, children}: {label: string; children: ReactNode}) {
    return (
        <div className="grid grid-cols-[180px_minmax(0,320px)] items-center gap-4 py-2">
            <span className="text-xs text-muted-foreground">{label}</span>
            <div>{children}</div>
        </div>
    )
}

export const EveryPhase: Story = {
    render: () => (
        <div className="flex flex-wrap gap-2">
            {PHASES.map(phase => (
                <StatusBadge key={phase} phase={phase} />
            ))}
        </div>
    ),
    play: async ({canvasElement}) => {
        const items = [...canvasElement.querySelector('.flex-wrap')!.children]
        expectFits(...items)
        expect(items.map(b => (b.matches('[data-slot=status-split]') ? [b.firstElementChild!.textContent, b.lastElementChild!.textContent] : b.textContent))).toEqual([
            'Awaiting deposit',
            'Preparing',
            'Queueing',
            'Deciding',
            'Confirming',
            'Approved',
            'Executed',
            ['Approved', 'Exec failed'],
            ['Approved', 'Call unavailable'],
            ['Approved', 'Permanently overweight'],
            'Rejected',
            'Cancelled',
            'Timed out',
            'Killed',
        ])
    },
}

export const PhaseTip: Story = {
    render: () => <StatusBadge phase="ExecutedWithError" />,
    play: async ({canvas, userEvent}) => {
        const tipOf = async (el: Element) => {
            await userEvent.hover(el)
            return waitFor(() => {
                const id = el.getAttribute('aria-describedby')
                expect(id).toBeTruthy()
                return document.getElementById(id!)!.textContent
            })
        }
        await expect(await tipOf(canvas.getByText('Approved'))).toBe('Vote passed')
        await expect(await tipOf(canvas.getByText('Exec failed'))).toBe(PHASE_TIP.ExecutedWithError)
    },
}

const byIndex = (index: number) => referenda.find(r => r.index === index)!
const countdownOf = (r: (typeof referenda)[number]) =>
    referendumCountdown(r, HEAD, blocksConstant(block(HEAD).specVersion, 'Referenda.UndecidingTimeout'), blockTimeAt(r.trackParams.runtime.specVersion))
const COUNTDOWN_ROWS = [byIndex(8), byIndex(9), {...byIndex(9), id: '23', inQueue: true}, byIndex(5), byIndex(6)]

export const PhaseCountdowns: Story = {
    render: () => (
        <div className="flex flex-wrap gap-2">
            {COUNTDOWN_ROWS.map(r => (
                <StatusBadge key={r.id} phase={phaseOf(r)} countdown={countdownOf(r)} />
            ))}
        </div>
    ),
    play: async ({canvasElement}) => {
        const items = [...canvasElement.querySelector('.flex-wrap')!.children]
        expectFits(...items)
        expect(items.map(el => [(el.firstElementChild ?? el).textContent, el.querySelector('[data-slot=referendum-countdown]')?.textContent ?? null])).toEqual([
            ['Awaiting deposit', 'ends in 7d 1h'],
            ['Preparing', 'ends in 1h 10m'],
            ['Queueing', null],
            ['Deciding', 'ends in 22d 9h'],
            ['Confirming', 'ends in 1d 20h'],
        ])
        expect(items.flatMap(el => (el.querySelector('[data-slot=referendum-countdown]') ? [el.querySelector('[data-slot=referendum-countdown]')!.className.includes('bg-warn-soft')] : []))).toEqual([
            true,
            true,
            false,
            false,
        ])
    },
}

export const CountdownTip: Story = {
    render: () => <StatusBadge phase="WaitingForDeposit" countdown={countdownOf(byIndex(8))} />,
    play: async ({canvas, canvasElement, userEvent}) => {
        const tipOf = async (el: Element) => {
            await userEvent.hover(el)
            return waitFor(() => {
                const id = el.getAttribute('aria-describedby')
                expect(id).toBeTruthy()
                return document.getElementById(id!)!.textContent
            })
        }
        await expect(await tipOf(canvas.getByText('Awaiting deposit'))).toBe(PHASE_TIP.WaitingForDeposit)
        await expect(await tipOf(canvasElement.querySelector('[data-slot=referendum-countdown]')!)).toBe('Timeout in 7d 1h · #1,060,960')
    },
}

// the soft form a table row shows
export const EveryPhaseTag: Story = {
    render: () => (
        <div className="flex flex-wrap gap-2">
            {PHASES.map(phase => (
                <StatusTag key={phase} phase={phase} />
            ))}
        </div>
    ),
    play: async ({canvasElement}) => {
        const items = [...canvasElement.querySelector('.flex-wrap')!.children]
        expectFits(...items)
        expect(items.map(b => (b.matches('[data-slot=status-tag-split]') ? [b.firstElementChild!.textContent, b.lastElementChild!.textContent] : b.textContent))).toEqual([
            'Awaiting deposit',
            'Preparing',
            'Queueing',
            'Deciding',
            'Confirming',
            'Approved',
            'Executed',
            ['Approved', 'Exec failed'],
            ['Approved', 'Call unavailable'],
            ['Approved', 'Permanently overweight'],
            'Rejected',
            'Cancelled',
            'Timed out',
            'Killed',
        ])
    },
}

// the byline reads the submitter, the track, the submission time and the phase
const REFERENDUM: ReferendumRow = {
    id: '10',
    index: 10,
    origin: null,
    proposalHash: null,
    title: null,
    description: null,
    proposalPallet: null,
    proposalMethod: null,
    proposalPayouts: null,
    proposalAmount: null,
    proposalBeneficiary: null,
    submittedAt: 600_000,
    submittedTimestamp: at(600_000),
    status: 'Approved',
    decidingSince: 669_000,
    confirmingSince: 690_000,
    inQueue: null,
    endedAt: 698_640,
    ayes: '0',
    nays: '0',
    support: '0',
    totalIssuance: referenda[1].totalIssuance,
    inactiveIssuance: referenda[1].inactiveIssuance,
    timeline: null,
    submitter: person(0),
    track: referenda[1].track,
    trackParams: referenda[1].trackParams,
}

export const BylineWithSubmitter: Story = {
    render: () => <ReferendumByline r={REFERENDUM} chain={CHAIN} />,
    play: async ({canvasElement}) => expect(canvasElement.querySelector('a[href^="/account/"]')).toHaveTextContent('Polaris Guild'),
}

export const BylineWithoutSubmitter: Story = {
    render: () => <ReferendumByline r={{...REFERENDUM, submitter: null}} chain={CHAIN} />,
    play: async ({canvas, canvasElement}) => {
        await expect(canvasElement.querySelector('a[href^="/account/"]')).toBeNull()
        await expect(canvas.getByText('—')).toBeInTheDocument()
    },
}

export const BylineWithCountdown: Story = {
    render: () => <ReferendumByline r={{...byIndex(6), submitter: person(0)} as unknown as ReferendumRow} chain={CHAIN} countdown={countdownOf(byIndex(6))} />,
    play: async ({canvasElement}) => {
        expect(canvasElement.querySelector('[data-slot=status-countdown]')?.firstElementChild).toHaveTextContent('Confirming')
        expect(canvasElement.querySelector('[data-slot=referendum-countdown]')).toHaveTextContent('ends in 1d 20h')
    },
}

export const SplitGauge: Story = {
    render: () => (
        <>
            <Case label="no votes">
                <Gauge value={null} variant="split" />
            </Case>
            <Case label="all nay">
                <Gauge value={0} variant="split" />
            </Case>
            <Case label="aye 37%">
                <Gauge value={37} variant="split" />
            </Case>
            <Case label="all aye">
                <Gauge value={100} variant="split" />
            </Case>
            <Case label="aye 62% under a 90% need">
                <Gauge value={62} need={90} variant="split" />
            </Case>
            <Case label="aye 95% over a 90% need">
                <Gauge value={95} need={90} variant="split" />
            </Case>
        </>
    ),
}

export const SolidGauge: Story = {
    render: () => (
        <>
            <Case label="no support">
                <Gauge value={0} variant="solid" />
            </Case>
            <Case label="support 3% under a 4% need">
                <Gauge value={3} need={4} variant="solid" />
            </Case>
            <Case label="support 7% over a 4% need">
                <Gauge value={7} need={4} variant="solid" />
            </Case>
            <Case label="support past 100%">
                <Gauge value={140} need={50} variant="solid" />
            </Case>
        </>
    ),
}

// a figure reads green once it meets its need, red short of it, and grey with nothing to measure
export const EveryThresholdOutcome: Story = {
    render: () => (
        <>
            <Case label="approval passing">
                <ThresholdBar label="Approval" variant="split" part={895n} whole={1000n} need={84.1} foot={<span>aye 5.09M</span>} />
            </Case>
            <Case label="approval failing">
                <ThresholdBar label="Approval" variant="split" part={596n} whole={1000n} need={90} />
            </Case>
            <Case label="approval with no votes">
                <ThresholdBar label="Approval" variant="split" part={0n} whole={0n} need={100} />
            </Case>
            <Case label="approval one planck short of all">
                <ThresholdBar label="Approval" variant="split" part={3_200_000n * NUMN - 1n} whole={3_200_000n * NUMN} need={84.1} />
            </Case>
            <Case label="support passing">
                <ThresholdBar label="Support" variant="solid" part={74n} whole={1000n} need={3.6} />
            </Case>
            <Case label="support failing">
                <ThresholdBar label="Support" variant="solid" part={27n} whole={1000n} need={3.9} />
            </Case>
            <Case label="support a sliver of issuance">
                <ThresholdBar label="Support" variant="solid" part={5n * NUMN} whole={52_000_000n * NUMN} need={0.5} />
            </Case>
            <Case label="support with no issuance read">
                <ThresholdBar label="Support" variant="solid" part={0n} whole={0n} need={0.5} />
            </Case>
        </>
    ),
    play: async ({canvas}) => {
        const figures = canvas.getAllByText(/^need /).map(need => need.parentElement!)
        await expect(figures.map(figure => figure.textContent)).toEqual([
            '89.50% need 84.10%',
            '59.60% need 90.00%',
            '— need 100.00%',
            '99.99% need 84.10%',
            '7.40% need 3.60%',
            '2.70% need 3.90%',
            '<0.01% need 0.50%',
            '— need 0.50%',
        ])
        await expect(figures.map(figure => figure.firstElementChild!.className)).toEqual([
            'text-good',
            'text-destructive',
            'text-muted-foreground',
            'text-good',
            'text-good',
            'text-destructive',
            'text-destructive',
            'text-muted-foreground',
        ])
    },
}

const makeOngoing = (index: number, overrides: Partial<OngoingReferendumSummary> = {}): OngoingReferendumSummary => ({
    ...(byIndex(5) as unknown as OngoingReferendumSummary),
    index,
    title: `Proposal ${index}`,
    submitter: person(index % 4),
    ...overrides,
})

export const TrackSlots: Story = {
    render: () => {
        const twelve = Array.from({length: MAX_TRACK_SLOTS + 2}, (_, i) => makeOngoing(i + 1))
        const two = twelve.slice(0, 2)
        const ten = twelve.slice(0, MAX_TRACK_SLOTS)
        return (
            <>
                <Case label="zero capacity">
                    <TrackDeciding refs={[]} max={0} ss58={CHAIN.ss58} />
                </Case>
                <Case label="single slot idle">
                    <TrackDeciding refs={[]} max={1} ss58={CHAIN.ss58} />
                </Case>
                <Case label="single slot full">
                    <TrackDeciding refs={two.slice(0, 1)} max={1} ss58={CHAIN.ss58} />
                </Case>
                <Case label="stacked partial">
                    <TrackDeciding refs={two} max={MAX_TRACK_SLOTS} ss58={CHAIN.ss58} />
                </Case>
                <Case label="inline partial">
                    <TrackDeciding refs={two} max={MAX_TRACK_SLOTS} ss58={CHAIN.ss58} inline />
                </Case>
                <Case label="exact slot cap">
                    <TrackDeciding refs={ten} max={MAX_TRACK_SLOTS} ss58={CHAIN.ss58} />
                </Case>
                <Case label="overflow past slot cap">
                    <TrackDeciding refs={twelve} max={20} ss58={CHAIN.ss58} />
                </Case>
            </>
        )
    },
    play: async ({canvasElement, userEvent}) => {
        const items = [...canvasElement.querySelectorAll('[data-slot=track-deciding]')]
        const shape = (el: Element) => ({
            text: el.querySelector('[data-slot=track-deciding-count]')!.textContent,
            dots: [...(el.querySelector('[data-slot=track-slots]')?.children ?? [])].map(d =>
                d.matches('[data-slot=track-slot-idle]') ? 'idle' : 'used'
            ),
        })
        expect(items.map(shape)).toEqual([
            {text: '0 / 0', dots: []},
            {text: '0 / 1', dots: ['idle']},
            {text: '1 / 1', dots: ['used']},
            {text: `2 / ${MAX_TRACK_SLOTS}`, dots: [...Array(MAX_TRACK_SLOTS - 2).fill('idle'), 'used', 'used']},
            {text: `2 / ${MAX_TRACK_SLOTS}`, dots: ['used', 'used', ...Array(MAX_TRACK_SLOTS - 2).fill('idle')]},
            {text: `${MAX_TRACK_SLOTS} / ${MAX_TRACK_SLOTS}`, dots: Array(MAX_TRACK_SLOTS).fill('used')},
            {text: `${MAX_TRACK_SLOTS + 2} / 20`, dots: Array(MAX_TRACK_SLOTS).fill('used')},
        ])
        const lastDot = items[6].querySelectorAll('[data-slot=track-slot-used]')[MAX_TRACK_SLOTS - 1]
        await userEvent.hover(lastDot)
        const tip = await within(document.body).findByRole('tooltip')
        expect([...tip.querySelectorAll('a')].map(a => a.textContent)).toEqual(['#10 · Proposal 10', '#11 · Proposal 11', '#12 · Proposal 12'])
        await userEvent.unhover(lastDot)
    },
}

export const TrackPhaseCounts: Story = {
    render: () => (
        <div className="flex items-center gap-6">
            <TrackPhaseCount refs={[]} ss58={CHAIN.ss58} />
            <TrackPhaseCount
                refs={[
                    makeOngoing(30, {title: null, decidingSince: null, inQueue: true, submitter: null}),
                    makeOngoing(31, {decidingSince: null, inQueue: true, submitter: person(0)}),
                ]}
                ss58={CHAIN.ss58}
            />
        </div>
    ),
    play: async ({canvasElement, userEvent}) => {
        expect(canvasElement.querySelector('[data-slot=track-phase-count]')).toHaveTextContent('2')
        const active = canvasElement.querySelector('[data-slot=track-phase-count]')!
        await userEvent.hover(active)
        const tip = await within(document.body).findByRole('tooltip')
        expect([...tip.querySelectorAll('a')].map(a => [a.textContent, a.getAttribute('href')])).toEqual([
            ['#30 · [Big Spender] Referendum #30', '/referendum/30'],
            ['#31 · Proposal 31', '/referendum/31'],
        ])
        expect([...tip.querySelectorAll('a')].map(a => a.nextElementSibling!.textContent)).toEqual([
            'Queueing',
            'Proposer: Polaris Guild · Queueing',
        ])
        await userEvent.unhover(active)
    },
}
