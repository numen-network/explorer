import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import type {ReactNode} from 'react'
import {expect, waitFor, within} from 'storybook/test'
import {shortAddr} from '@/components/AddressText'
import type {OngoingReferendumSummary, ReferendumDepositRow, ReferendumRow} from '@/lib/gql'
import {MAX_TRACK_SLOTS, PHASE_LABEL, PHASE_TIP, phaseOf, referendumCountdown, type Phase} from '@/lib/referendum'
import {blockTimeAt, blocksConstant} from '@/lib/runtime'
import {ss58Encode} from '@/lib/ss58'
import {referenda} from '../../../mock/data.js'
import {CHAIN} from '../../../mock/fixtures/accounts.js'
import {at, block, HEAD, PEOPLE, person} from '../../../mock/fixtures.js'
import {expectFits, expectNoHangingDots, expectTimesFit} from '../../.storybook/fit'
import {DepositState, Gauge, ReferendumByline, StatusBadge, StatusTag, ThresholdBar, ThresholdPair, TrackDeciding, TrackPhaseCount} from './referenda'

const meta = {title: 'Components/Referenda'} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>
type UserEvent = Parameters<NonNullable<Story['play']>>[0]['userEvent']

const PHASES = Object.keys(PHASE_LABEL) as Phase[]
const NUMN = 10n ** 18n

function Case({label, wide, children}: {label: string; wide?: boolean; children: ReactNode}) {
    return (
        <div
            data-case={label}
            className={
                wide
                    ? 'grid grid-cols-1 items-center gap-x-4 gap-y-1 py-2 sm:grid-cols-[180px_minmax(0,1fr)]'
                    : 'grid grid-cols-1 items-center gap-x-4 gap-y-1 py-2 sm:grid-cols-[180px_minmax(0,320px)]'
            }
        >
            <span className="text-xs text-muted-foreground">{label}</span>
            <div className="min-w-0">{children}</div>
        </div>
    )
}

async function tipOf(el: Element, userEvent: UserEvent) {
    await userEvent.hover(el)
    return waitFor(() => {
        const id = el.getAttribute('aria-describedby')
        expect(id).toBeTruthy()
        return document.getElementById(id!)!.textContent
    })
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

export const StatusBadgeTips: Story = {
    render: () => (
        <div className="flex flex-wrap gap-2">
            <StatusBadge phase="ExecutedWithError" />
            <StatusBadge phase="WaitingForDeposit" countdown={countdownOf(byIndex(8))} />
        </div>
    ),
    play: async ({canvas, canvasElement, userEvent}) => {
        const items = [...canvasElement.querySelector('.flex-wrap')!.children]
        expectFits(...items)
        await expect(await tipOf(canvas.getByText('Approved'), userEvent)).toBe('Vote passed')
        await expect(await tipOf(canvas.getByText('Exec failed'), userEvent)).toBe(PHASE_TIP.ExecutedWithError)
        await expect(await tipOf(canvas.getByText('Awaiting deposit'), userEvent)).toBe(PHASE_TIP.WaitingForDeposit)
        const countdown = canvasElement.querySelector('[data-slot=referendum-countdown]')!
        await expect(await tipOf(countdown, userEvent)).toBe('Timeout in 7d 1h · #1,060,960')
        await userEvent.unhover(countdown)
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

export const StatusTagTipsAndPlain: Story = {
    render: () => (
        <>
            <Case label="with tooltips">
                <div data-group="tipped" className="flex flex-wrap gap-2">
                    <StatusTag phase="Deciding" />
                    <StatusTag phase="ExecutedWithError" />
                </div>
            </Case>
            <Case label="plain without tooltips">
                <div data-group="plain" className="flex flex-wrap gap-2">
                    <StatusTag phase="Deciding" plain />
                    <StatusTag phase="ExecutedWithError" plain />
                </div>
            </Case>
        </>
    ),
    play: async ({canvasElement, userEvent}) => {
        const tipped = canvasElement.querySelector<HTMLElement>('[data-group=tipped]')!
        const plain = canvasElement.querySelector<HTMLElement>('[data-group=plain]')!
        expectFits(tipped, plain)

        const deciding = within(tipped).getByText('Deciding')
        const approved = within(tipped).getByText('Approved')
        const failed = within(tipped).getByText('Exec failed')
        await expect(await tipOf(deciding, userEvent)).toBe(PHASE_TIP.Deciding)
        await expect(await tipOf(approved, userEvent)).toBe('Vote passed')
        await expect(await tipOf(failed, userEvent)).toBe(PHASE_TIP.ExecutedWithError)
        await userEvent.unhover(failed)
        await waitFor(() => expect(within(document.body).queryByRole('tooltip')).toBeNull())

        for (const label of ['Deciding', 'Approved', 'Exec failed']) {
            const el = within(plain).getByText(label)
            await userEvent.hover(el)
            expect(el.getAttribute('aria-describedby')).toBeNull()
            expect(within(document.body).queryByRole('tooltip')).toBeNull()
            await userEvent.unhover(el)
        }
    },
}

const DEPOSIT_STATES: ReferendumDepositRow['state'][] = ['Held', 'Refunded', 'Slashed']

export const DepositStates: Story = {
    render: () => (
        <div className="flex flex-wrap items-center gap-4 text-sm">
            {DEPOSIT_STATES.map(state => (
                <DepositState key={state} state={state} />
            ))}
        </div>
    ),
    play: async ({canvasElement}) => {
        const items = [...canvasElement.querySelectorAll('.flex-wrap > span')]
        expectFits(...items)
        expect(items.map(el => [el.textContent, el.classList.contains('text-destructive')])).toEqual([
            ['Held', false],
            ['Refunded', false],
            ['Slashed', true],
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

export const BylineStates: Story = {
    render: () => (
        <>
            <Case label="with submitter" wide>
                <ReferendumByline r={REFERENDUM} chain={CHAIN} />
            </Case>
            <Case label="without submitter" wide>
                <ReferendumByline r={{...REFERENDUM, submitter: null}} chain={CHAIN} />
            </Case>
            <Case label="with countdown" wide>
                <ReferendumByline r={{...byIndex(6), submitter: person(0)} as unknown as ReferendumRow} chain={CHAIN} countdown={countdownOf(byIndex(6))} />
            </Case>
            <Case label="long submitter and split failure badge" wide>
                <ReferendumByline
                    r={{...REFERENDUM, submitter: PEOPLE[7], timeline: [{name: 'Scheduler.PermanentlyOverweight'}]} as unknown as ReferendumRow}
                    chain={CHAIN}
                />
            </Case>
        </>
    ),
    play: async ({canvasElement}) => {
        const cells = [...canvasElement.querySelectorAll<HTMLElement>('[data-case] > .min-w-0')]
        expectFits(...cells)
        expectTimesFit(canvasElement)
        expectNoHangingDots(canvasElement)
        const [withSub, withoutSub, withCountdown, longSplit] = cells
        expect(withSub.querySelector('a[href^="/account/"]')).toHaveTextContent('Polaris Guild')
        expect(withoutSub.querySelector('a[href^="/account/"]')).toBeNull()
        expect(within(withoutSub).getByText('—')).toBeInTheDocument()
        expect(withCountdown.querySelector('[data-slot=status-countdown]')?.firstElementChild).toHaveTextContent('Confirming')
        expect(withCountdown.querySelector('[data-slot=referendum-countdown]')).toHaveTextContent('ends in 1d 20h')
        expect(longSplit.querySelector('a[href^="/account/"]')).toHaveTextContent('Longest display a chain can hold')
        const split = longSplit.querySelector('[data-slot=status-split]')!
        expect([split.firstElementChild!.textContent, split.lastElementChild!.textContent]).toEqual(['Approved', 'Permanently overweight'])
    },
}

const PAIR_CASES: {
    label: string
    ayes: bigint
    nays: bigint
    support: bigint
    issuance: bigint
    need: {approval: number; support: number}
    empty: [approval: boolean, support: boolean]
    tip: string
}[] = [
    {
        label: 'passing both',
        ayes: 800n,
        nays: 200n,
        support: 60n,
        issuance: 1000n,
        need: {approval: 65, support: 4},
        empty: [false, false],
        tip: 'Approval 80.00% need 65.00%Support 6.00% need 4.00%',
    },
    {
        label: 'failing both',
        ayes: 400n,
        nays: 600n,
        support: 10n,
        issuance: 1000n,
        need: {approval: 85, support: 5},
        empty: [false, false],
        tip: 'Approval 40.00% need 85.00%Support 1.00% need 5.00%',
    },
    {
        label: 'no votes cast',
        ayes: 0n,
        nays: 0n,
        support: 0n,
        issuance: 1000n,
        need: {approval: 100, support: 5},
        empty: [true, false],
        tip: 'Approval — need 100.00%Support 0.00% need 5.00%',
    },
    {
        label: 'zero active issuance',
        ayes: 0n,
        nays: 0n,
        support: 0n,
        issuance: 0n,
        need: {approval: 50, support: 0},
        empty: [true, true],
        tip: 'Approval — need 50.00%Support — need 0.00%',
    },
]

export const ThresholdPairs: Story = {
    render: () => (
        <>
            {PAIR_CASES.map(({label, ayes, nays, support, issuance, need}) => (
                <Case key={label} label={label}>
                    <ThresholdPair ayes={ayes} nays={nays} support={support} issuance={issuance} need={need} />
                </Case>
            ))}
        </>
    ),
    play: async ({canvasElement, userEvent}) => {
        const cells = [...canvasElement.querySelectorAll<HTMLElement>('[data-case] > .min-w-0')]
        expectFits(...cells)
        const pairs = [...canvasElement.querySelectorAll('[data-slot=threshold-pair]')]
        expect(pairs).toHaveLength(PAIR_CASES.length)
        for (let i = 0; i < PAIR_CASES.length; i++) {
            const gauges = [...pairs[i].children]
            expect(gauges.map(g => g.querySelector('.bg-border') !== null)).toEqual(PAIR_CASES[i].empty)
            await expect(await tipOf(pairs[i], userEvent)).toBe(PAIR_CASES[i].tip)
            await userEvent.unhover(pairs[i])
            await waitFor(() => expect(within(document.body).queryByRole('tooltip')).toBeNull())
        }
    },
}

const GAUGE_CASES: {label: string; value: number | null; need?: number; variant: 'split' | 'solid'; thin?: boolean}[] = [
    {label: 'split no votes', value: null, variant: 'split'},
    {label: 'split all nay', value: 0, variant: 'split'},
    {label: 'split aye 37%', value: 37, variant: 'split'},
    {label: 'split all aye', value: 100, variant: 'split'},
    {label: 'split aye 62% under 90% need', value: 62, need: 90, variant: 'split'},
    {label: 'split aye 95% over 90% need', value: 95, need: 90, variant: 'split'},
    {label: 'split thin aye 62%', value: 62, need: 80, variant: 'split', thin: true},
    {label: 'solid no issuance', value: null, variant: 'solid'},
    {label: 'solid no support', value: 0, variant: 'solid'},
    {label: 'solid support 3% under 4% need', value: 3, need: 4, variant: 'solid'},
    {label: 'solid support 7% over 4% need', value: 7, need: 4, variant: 'solid'},
    {label: 'solid support past 100%', value: 140, need: 50, variant: 'solid'},
    {label: 'solid thin clamped edges', value: -10, need: 120, variant: 'solid', thin: true},
]

export const GaugeVariants: Story = {
    render: () => (
        <>
            {GAUGE_CASES.map(({label, ...props}) => (
                <Case key={label} label={label}>
                    <Gauge {...props} />
                </Case>
            ))}
        </>
    ),
    play: async ({canvasElement}) => {
        const cells = [...canvasElement.querySelectorAll<HTMLElement>('[data-case] > .min-w-0')]
        expectFits(...cells)
        const shapes = cells.map(cell => {
            const gauge = cell.querySelector<HTMLElement>('.rounded-full')!
            const fill = gauge.querySelector<HTMLElement>('.bg-good, .bg-support')
            const sep = gauge.querySelector<HTMLElement>('.bg-card')
            const tick = gauge.querySelector<HTMLElement>('span')
            return {
                height: Math.round(gauge.getBoundingClientRect().height),
                empty: gauge.querySelector('.bg-border') !== null,
                fillWidth: fill?.style.width ?? null,
                fillVariant: fill ? (fill.classList.contains('bg-good') ? 'split' : 'solid') : null,
                sep: sep ? (sep.classList.contains('w-0.5') ? 'thin' : 'default') : null,
                tickLeft: tick?.style.left ?? null,
            }
        })
        expect(shapes).toEqual([
            {height: 8, empty: true, fillWidth: null, fillVariant: null, sep: null, tickLeft: null},
            {height: 8, empty: false, fillWidth: '0%', fillVariant: 'split', sep: null, tickLeft: null},
            {height: 8, empty: false, fillWidth: '37%', fillVariant: 'split', sep: 'default', tickLeft: null},
            {height: 8, empty: false, fillWidth: '100%', fillVariant: 'split', sep: null, tickLeft: null},
            {height: 8, empty: false, fillWidth: '62%', fillVariant: 'split', sep: 'default', tickLeft: '90%'},
            {height: 8, empty: false, fillWidth: '95%', fillVariant: 'split', sep: 'default', tickLeft: '90%'},
            {height: 4, empty: false, fillWidth: '62%', fillVariant: 'split', sep: 'thin', tickLeft: '80%'},
            {height: 8, empty: true, fillWidth: null, fillVariant: null, sep: null, tickLeft: null},
            {height: 8, empty: false, fillWidth: '0%', fillVariant: 'solid', sep: null, tickLeft: null},
            {height: 8, empty: false, fillWidth: '3%', fillVariant: 'solid', sep: null, tickLeft: '4%'},
            {height: 8, empty: false, fillWidth: '7%', fillVariant: 'solid', sep: null, tickLeft: '4%'},
            {height: 8, empty: false, fillWidth: '100%', fillVariant: 'solid', sep: null, tickLeft: '50%'},
            {height: 4, empty: false, fillWidth: '0%', fillVariant: 'solid', sep: null, tickLeft: '100%'},
        ])
    },
}

// a figure reads green once it meets its need, red short of it, and grey with nothing to measure
export const EveryThresholdOutcome: Story = {
    render: () => (
        <>
            <Case label="approval passing">
                <ThresholdBar label="Approval" variant="split" part={895n} whole={1000n} need={84.1} foot={<span>aye 5.09M</span>} />
            </Case>
            <Case label="approval meeting need">
                <ThresholdBar label="Approval" variant="split" part={500n} whole={1000n} need={50} />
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
            <Case label="support at zero need">
                <ThresholdBar label="Support" variant="solid" part={0n} whole={1000n} need={0} />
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
    play: async ({canvas, canvasElement}) => {
        expectFits(...canvasElement.querySelectorAll<HTMLElement>('[data-case] > .min-w-0'))
        const figures = canvas.getAllByText(/^need /).map(need => need.parentElement!)
        await expect(figures.map(figure => figure.textContent)).toEqual([
            '89.50% need 84.10%',
            '50.00% need 50.00%',
            '59.60% need 90.00%',
            '— need 100.00%',
            '99.99% need 84.10%',
            '7.40% need 3.60%',
            '0.00% need 0.00%',
            '2.70% need 3.90%',
            '<0.01% need 0.50%',
            '— need 0.50%',
        ])
        await expect(figures.map(figure => figure.firstElementChild!.className)).toEqual([
            'text-good',
            'text-good',
            'text-destructive',
            'text-muted-foreground',
            'text-good',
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
                <Case label="partial under large cap">
                    <TrackDeciding refs={two} max={20} ss58={CHAIN.ss58} />
                </Case>
                <Case label="overflow past slot cap">
                    <TrackDeciding refs={twelve} max={20} ss58={CHAIN.ss58} />
                </Case>
            </>
        )
    },
    play: async ({canvasElement, userEvent}) => {
        expectFits(...canvasElement.querySelectorAll<HTMLElement>('[data-case] > .min-w-0'))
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
            {text: '2 / 20', dots: [...Array(MAX_TRACK_SLOTS - 2).fill('idle'), 'used', 'used']},
            {text: `${MAX_TRACK_SLOTS + 2} / 20`, dots: Array(MAX_TRACK_SLOTS).fill('used')},
        ])

        const idleCount = items[1].querySelector('[data-slot=track-deciding-count]')!
        await userEvent.hover(idleCount)
        expect(idleCount.getAttribute('aria-describedby')).toBeNull()
        expect(within(document.body).queryByRole('tooltip')).toBeNull()
        await userEvent.unhover(idleCount)

        const activeCount = items[3].querySelector('[data-slot=track-deciding-count]')!
        await userEvent.hover(activeCount)
        const countTip = await within(document.body).findByRole('tooltip')
        expect([...countTip.querySelectorAll('a')].map(a => a.textContent)).toEqual(['#1 · Proposal 1', '#2 · Proposal 2'])
        await userEvent.unhover(activeCount)
        await waitFor(() => expect(within(document.body).queryByRole('tooltip')).toBeNull())

        const lastDot = items[7].querySelectorAll('[data-slot=track-slot-used]')[MAX_TRACK_SLOTS - 1]
        await userEvent.hover(lastDot)
        const tip = await within(document.body).findByRole('tooltip')
        expect([...tip.querySelectorAll('a')].map(a => a.textContent)).toEqual(['#10 · Proposal 10', '#11 · Proposal 11', '#12 · Proposal 12'])
        await userEvent.unhover(lastDot)
    },
}

const BARE_SUBMITTER = person(2)

export const TrackPhaseCounts: Story = {
    render: () => (
        <div className="flex items-center gap-6">
            <TrackPhaseCount refs={[]} ss58={CHAIN.ss58} />
            <TrackPhaseCount
                refs={[
                    makeOngoing(30, {title: null, decidingSince: null, inQueue: true, submitter: null}),
                    makeOngoing(31, {decidingSince: null, inQueue: true, submitter: person(0)}),
                    makeOngoing(32, {decidingSince: null, inQueue: true, submitter: BARE_SUBMITTER}),
                ]}
                ss58={CHAIN.ss58}
            />
        </div>
    ),
    play: async ({canvasElement, userEvent}) => {
        const empty = canvasElement.querySelector('.flex > span:first-child')!
        expect(empty).toHaveTextContent('0')
        expect(empty).toHaveClass('text-dim')
        expect(empty.getAttribute('data-slot')).toBeNull()
        await userEvent.hover(empty)
        expect(empty.getAttribute('aria-describedby')).toBeNull()
        expect(within(document.body).queryByRole('tooltip')).toBeNull()
        await userEvent.unhover(empty)

        const active = canvasElement.querySelector('[data-slot=track-phase-count]')!
        expect(active).toHaveTextContent('3')
        await userEvent.hover(active)
        const tip = await within(document.body).findByRole('tooltip')
        expect([...tip.querySelectorAll('a')].map(a => [a.textContent, a.getAttribute('href')])).toEqual([
            ['#30 · [Big Spender] Referendum #30', '/referendum/30'],
            ['#31 · Proposal 31', '/referendum/31'],
            ['#32 · Proposal 32', '/referendum/32'],
        ])
        expect([...tip.querySelectorAll('a')].map(a => a.nextElementSibling!.textContent)).toEqual([
            'Queueing',
            'Proposer: Polaris Guild · Queueing',
            `Proposer: ${shortAddr(ss58Encode(BARE_SUBMITTER.id, CHAIN.ss58))} · Queueing`,
        ])
        await userEvent.unhover(active)
    },
}
