import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {shortAddr} from '@/components/AddressText'
import {shortHash} from '@/lib/format'
import type {AccountRef, ProposalNode, ReferendumSpendRow} from '@/lib/gql'
import {blake2_256} from '@/lib/hash'
import {spendPeriodAt} from '@/lib/spendPeriod'
import {ss58Encode} from '@/lib/ss58'
import {HEAD, hex, numn, PEOPLE} from '../../../mock/fixtures.js'
import {MAX_U128} from '../../../mock/fixtures/accounts.js'
import {CHAIN, proposal} from '../../../mock/fixtures/governance.js'
import {all, cardsFit} from '../../.storybook/fit'
import {RequestCard} from './RequestCard'

const meta = {title: 'Pages/Referendum/Request'} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

const DAY = 8640
const party = new Map<string, AccountRef>(PEOPLE.map(p => [p.id, {identityDisplay: null, ...p}]))
const id = (n: number) => ({__kind: 'Id', value: PEOPLE[n].id})
const ss58 = (n: number) => ss58Encode(PEOPLE[n].id, CHAIN.ss58)

type Call = {__kind: string; value: {__kind: string; [arg: string]: unknown}}
const call = (pallet: string, method: string, args: Record<string, unknown> = {}): Call => ({__kind: pallet, value: {__kind: method, ...args}})
const batch = (...calls: Call[]) => call('Utility', 'batch_all', {calls})
const spend = (amount: number, payee: number, validFrom: number | null = null) => call('Treasury', 'spend', {assetKind: null, amount: numn(amount), beneficiary: PEOPLE[payee].id, validFrom})
const spendLocal = (amount: number, payee: number) => call('Treasury', 'spend_local', {amount: numn(amount), beneficiary: id(payee)})
const nodesOf = (root: Call) => proposal(root).proposalCalls as ProposalNode[]

interface Case {
    root?: Call
    track?: string
    spends?: Partial<ReferendumSpendRow>[]
    enacted?: boolean
    head?: number
    bounties?: [number, string][]
    known?: Map<string, AccountRef>
}

const renderCard = ({root, track = 'small_spender', spends = [], enacted = false, head = HEAD, bounties = [], known = party}: Case) => (
    <RequestCard
        index={12}
        track={track}
        nodes={root ? nodesOf(root) : []}
        spends={spends.map((s, i) => ({id: `spend-${i}`, kind: 'spend', status: 'AssetSpendApproved', validFrom: null, expireAt: null, paidAt: null, proposalCall: null, ...s}))}
        enacted={enacted}
        chain={CHAIN}
        head={head}
        nextSpend={spendPeriodAt(head, 10000).next}
        party={known}
        bounties={new Map(bounties)}
    />
)

const card = (spec: Case): Story => ({
    render: () => <div className="max-w-[380px]">{renderCard(spec)}</div>,
})

const sheet = (items: [label: string, spec: Case][]): Story => ({
    render: () => (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[repeat(auto-fill,minmax(min(100%,300px),380px))]">
            {items.map(([label, spec]) => (
                <div key={label} data-case={label} className="min-w-0 max-w-[380px] space-y-1.5">
                    <p className="text-xs text-muted-foreground">{label}</p>
                    {renderCard(spec)}
                </div>
            ))}
        </div>
    ),
})

const slotOf = (root: HTMLElement, label: string) => root.querySelector<HTMLElement>(`[data-case="${label}"]`)!
const payoutNotes = (root: HTMLElement) => [...root.querySelectorAll('div.text-dim')].map(el => el.textContent)

export const SinglePayout: Story = {
    ...sheet([
        ['Treasury.spend', {root: spend(50_000, 1)}],
        ['Treasury.spend_local', {root: spendLocal(12_000.5, 0)}],
    ]),
    play: all(cardsFit, async ({canvasElement}) => {
        const asset = within(slotOf(canvasElement, 'Treasury.spend'))
        await expect(asset.getByText('Treasury spend')).toBeVisible()
        await expect(asset.getByText('50,000 NUMN')).toBeVisible()
        await expect(asset.getByRole('link', {name: /Orbit Labs/})).toHaveAttribute('href', `/account/${ss58(1)}`)
        await expect(asset.getByText('Immediately')).toBeVisible()
        await expect(asset.queryByText('Total')).toBeNull()
        await expect(asset.queryByText(/payout/)).toBeNull()

        const local = within(slotOf(canvasElement, 'Treasury.spend_local'))
        await expect(local.getByText('Treasury spend')).toBeVisible()
        await expect(local.getByText('12,000 NUMN')).toBeVisible()
        await expect(local.getByRole('link', {name: /Polaris Guild/})).toHaveAttribute('href', `/account/${ss58(0)}`)
        await expect(local.getByText('Next spend period')).toBeVisible()
        await expect(local.queryByText('Total')).toBeNull()
        await expect(local.queryByText(/payout/)).toBeNull()
    }),
}

export const EveryRelease: Story = {
    ...card({
        root: batch(
            spend(200_000, 0),
            spend(150_000, 1, HEAD - 2_000),
            spend(130_000, 6, HEAD),
            spend(120_000, 3, HEAD + 1),
            spend(90_000, 5, HEAD + 45 * DAY + 1_234),
            spend(80_000, 2, HEAD + 3 * 365 * DAY),
            spendLocal(60_000, 4)
        ),
    }),
    play: async context => {
        const {canvasElement, canvas, userEvent} = context
        await userEvent.click(canvas.getByRole('button', {name: 'Show all 7'}))
        await expect(payoutNotes(canvasElement)).toEqual([
            'Immediately',
            'Immediately · #998,000',
            'Immediately · #1,000,000',
            'In 10s · #1,000,001',
            'In 1mo 15d · #1,390,034',
            'In 3y · #10,460,800',
            'Next spend period',
        ])
        await cardsFit(context)
    },
}

export const PayoutCollapseThreshold: Story = {
    ...sheet([
        ['At threshold (5)', {root: batch(spend(10_000, 0), spend(20_000, 1), spend(30_000, 2), spend(40_000, 3), spend(50_000, 4))}],
        ['Past threshold (6)', {root: batch(spend(10_000, 0), spend(20_000, 1), spend(30_000, 2), spend(40_000, 3), spend(50_000, 4), spend(60_000, 5))}],
    ]),
    play: async context => {
        const {canvasElement, userEvent} = context
        const five = within(slotOf(canvasElement, 'At threshold (5)'))
        await expect(five.getByText('5 payouts')).toBeVisible()
        await expect(five.getByText('150,000 NUMN')).toBeVisible()
        await expect(five.getByText('50,000 NUMN')).toBeVisible()
        await expect(five.queryByRole('button', {name: /^Show all/})).toBeNull()

        const six = within(slotOf(canvasElement, 'Past threshold (6)'))
        await expect(six.getByText('6 payouts')).toBeVisible()
        await expect(six.getByText('210,000 NUMN')).toBeVisible()
        await expect(six.getByText('50,000 NUMN')).toBeVisible()
        await expect(six.queryByText('60,000 NUMN')).toBeNull()
        await userEvent.click(six.getByRole('button', {name: 'Show all 6'}))
        await expect(six.getByText('60,000 NUMN')).toBeVisible()
        await expect(six.queryByRole('button', {name: 'Show all 6'})).toBeNull()
        await cardsFit(context)
    },
}

const staged = batch(
    spend(2_000_000, 0),
    spend(1_500_000, 1),
    spend(1_000_000, 2, HEAD + 30 * DAY),
    spend(1_000_000, 2, HEAD + 60 * DAY),
    spend(1_000_000, 2, HEAD + 90 * DAY),
    spend(450_000, 3),
    spend(2_500_000, 4, HEAD + 14 * DAY)
)

export const ManyPayouts: Story = {
    ...card({root: staged}),
    play: async context => {
        const {canvas, userEvent} = context
        await expect(canvas.getByText('7 payouts')).toBeVisible()
        await expect(canvas.getByText('9,450,000 NUMN')).toBeVisible()
        await expect(canvas.queryByText('2,500,000 NUMN')).toBeNull()
        await userEvent.click(canvas.getByRole('button', {name: 'Show all 7'}))
        await expect(canvas.getByText('2,500,000 NUMN')).toBeVisible()
        await expect(canvas.queryByRole('button', {name: 'Show all 7'})).toBeNull()
        await cardsFit(context)
    },
}

const assetStates = batch(...Array.from({length: 13}, (_, i) => spend(1_000 * (i + 1), i % 8)))

export const EnactedPayoutStates: Story = {
    ...sheet([
        [
            'Asset spends',
            {
                root: assetStates,
                enacted: true,
                spends: [
                    {proposalCall: 1, validFrom: HEAD, expireAt: HEAD + 20 * DAY},
                    {proposalCall: 2, validFrom: HEAD - 10, expireAt: HEAD + 1},
                    {proposalCall: 3, validFrom: HEAD + 1, expireAt: HEAD + 30 * DAY},
                    {proposalCall: 4, validFrom: HEAD + 3 * DAY, expireAt: HEAD + 33 * DAY},
                    {proposalCall: 5, validFrom: HEAD - 30 * DAY, expireAt: HEAD},
                    {proposalCall: 6, validFrom: HEAD - 31 * DAY, expireAt: HEAD - DAY},
                    {proposalCall: 7, status: 'Paid', paidAt: HEAD - 5},
                    {proposalCall: 8, status: 'SpendProcessed', paidAt: HEAD - 5},
                    {proposalCall: 9, status: 'SpendProcessed'},
                    {proposalCall: 10, status: 'PaymentFailed', paidAt: HEAD - 5, expireAt: HEAD + 5 * DAY},
                    {proposalCall: 11, status: 'PaymentFailed', paidAt: HEAD - 5, expireAt: HEAD},
                    {proposalCall: 12, status: 'AssetSpendVoided'},
                ],
            },
        ],
        [
            'Local spends',
            {
                root: batch(spendLocal(1_000, 0), spendLocal(2_000, 1), spendLocal(3_000, 2)),
                enacted: true,
                spends: [
                    {proposalCall: 1, kind: 'spend_local', status: 'SpendApproved'},
                    {proposalCall: 2, kind: 'spend_local', status: 'Awarded'},
                    {proposalCall: 3, kind: 'spend_local', status: 'Removed'},
                ],
            },
        ],
    ]),
    play: async context => {
        const {canvasElement, userEvent} = context
        const assetEl = slotOf(canvasElement, 'Asset spends')
        await userEvent.click(within(assetEl).getByRole('button', {name: 'Show all 13'}))
        await expect(payoutNotes(assetEl)).toEqual([
            'ClaimableExpires in 20d · #1,172,800',
            'ClaimableExpires in 10s · #1,000,001',
            'PendingClaimable in 10s · #1,000,001',
            'PendingClaimable in 3d · #1,025,920',
            'Expired',
            'Expired',
            'Paid',
            'Paid',
            'Expired',
            'FailedExpires in 5d · #1,043,200',
            'Failed',
            'Voided',
            'Not created',
        ])

        const localEl = slotOf(canvasElement, 'Local spends')
        await expect(payoutNotes(localEl)).toEqual(['ApprovedAwarded in 6h 13m · #1,002,240', 'Paid', 'Voided'])
        await cardsFit(context)
    },
}

export const LocalPayoutPeriodBoundary: Story = {
    ...sheet([
        [
            'End of period (#8,639)',
            {
                root: spendLocal(1_000, 0),
                enacted: true,
                head: DAY - 1,
                spends: [{proposalCall: 0, kind: 'spend_local', status: 'SpendApproved'}],
            },
        ],
        [
            'Start of new period (#8,640)',
            {
                root: spendLocal(1_000, 0),
                enacted: true,
                head: DAY,
                spends: [{proposalCall: 0, kind: 'spend_local', status: 'SpendApproved'}],
            },
        ],
    ]),
    play: all(cardsFit, async ({canvasElement}) => {
        await expect(payoutNotes(slotOf(canvasElement, 'End of period (#8,639)'))).toEqual(['ApprovedAwarded in 10s · #8,640'])
        await expect(payoutNotes(slotOf(canvasElement, 'Start of new period (#8,640)'))).toEqual(['ApprovedAwarded in 1d · #17,280'])
    }),
}

export const PayeesWithoutIdentity: Story = {
    ...card({root: batch(spend(1_000, 0), spend(0.000001, 1)), known: new Map()}),
    play: all(cardsFit, async ({canvas}) => {
        await expect(canvas.getByText('2 payouts')).toBeVisible()
        await expect(canvas.getByText('Total')).toBeVisible()
        await expect(canvas.getAllByText('1,000 NUMN')).toHaveLength(2)
        await expect(canvas.getByText('0 NUMN')).toBeVisible()
        await expect(canvas.getByRole('link', {name: shortAddr(ss58(0))})).toHaveAttribute('href', `/account/${ss58(0)}`)
        await expect(canvas.getByRole('link', {name: shortAddr(ss58(1))})).toHaveAttribute('href', `/account/${ss58(1)}`)
        await expect(canvas.queryByText('Polaris Guild')).toBeNull()
        await expect(canvas.queryByText('Orbit Labs')).toBeNull()
    }),
}

const LONG_SUFFIX = 'thirtytwobyteunbreakablesuffix00'

export const ExtremeAmount: Story = {
    ...sheet([
        ['Single MAX_U128 payout', {root: call('Treasury', 'spend', {assetKind: null, amount: MAX_U128, beneficiary: PEOPLE[7].id, validFrom: null})}],
        [
            'Multi-payout extreme total',
            {
                root: batch(
                    call('Treasury', 'spend', {assetKind: null, amount: MAX_U128, beneficiary: PEOPLE[7].id, validFrom: null}),
                    call('Treasury', 'spend', {assetKind: null, amount: MAX_U128, beneficiary: PEOPLE[0].id, validFrom: null})
                ),
            },
        ],
        [
            'Long curator and extreme fee',
            {root: call('Bounties', 'approve_bounty_with_curator', {bountyId: 9, curator: id(7), fee: MAX_U128}), bounties: [[9, MAX_U128]]},
        ],
        [
            'Long authority and 32-byte suffix',
            {root: call('Identity', 'add_username_authority', {authority: id(7), suffix: hex(LONG_SUFFIX), allocation: 4_294_967_295}), track: 'identity_admin'},
        ],
    ]),
    play: all(cardsFit, async ({canvasElement}) => {
        const single = within(slotOf(canvasElement, 'Single MAX_U128 payout'))
        await expect(single.getByText('Treasury spend')).toBeVisible()
        await expect(single.getByText('340,282,366,920,938,463,463 NUMN')).toBeVisible()
        await expect(single.getByRole('link', {name: /Longest display a chain can hold/})).toHaveAttribute('href', `/account/${ss58(7)}`)
        await expect(single.getByText('Immediately')).toBeVisible()

        const multi = within(slotOf(canvasElement, 'Multi-payout extreme total'))
        await expect(multi.getByText('2 payouts')).toBeVisible()
        await expect(multi.getByText('680,564,733,841,876,926,926 NUMN')).toBeVisible()

        const curator = within(slotOf(canvasElement, 'Long curator and extreme fee'))
        await expect(curator.getByRole('link', {name: /Longest display a chain can hold/})).toHaveAttribute('href', `/account/${ss58(7)}`)
        await expect(curator.getByText('340,282,366,920,938,463,463 NUMN')).toBeVisible()

        const authority = within(slotOf(canvasElement, 'Long authority and 32-byte suffix'))
        await expect(authority.getByRole('link', {name: /Longest display a chain can hold/})).toHaveAttribute('href', `/account/${ss58(7)}`)
        await expect(authority.getByText(LONG_SUFFIX)).toBeVisible()
    }),
}

const RUNTIME_BLOB = 'a runtime blob'
const RUNTIME_BLOB_HASH = blake2_256(new TextEncoder().encode(RUNTIME_BLOB))

export const DescribedCalls: Story = {
    ...sheet([
        ['Bounties.approve_bounty', {root: call('Bounties', 'approve_bounty', {bountyId: 7}), bounties: [[7, numn(25_000)]]}],
        ['Bounties.approve_bounty_with_curator', {root: call('Bounties', 'approve_bounty_with_curator', {bountyId: 9, curator: id(4), fee: numn(500)})}],
        ['Identity.add_registrar', {root: call('Identity', 'add_registrar', {account: id(5)}), track: 'identity_admin'}],
        ['Identity.remove_registrar', {root: call('Identity', 'remove_registrar', {index: 2}), track: 'identity_admin'}],
        ['Identity.add_username_authority', {root: call('Identity', 'add_username_authority', {authority: id(3), suffix: hex('numen'), allocation: 10_000}), track: 'identity_admin'}],
        ['Identity.remove_username_authority', {root: call('Identity', 'remove_username_authority', {suffix: hex('numen'), authority: id(3)}), track: 'identity_admin'}],
        ['Referenda.cancel', {root: call('Referenda', 'cancel', {index: 4}), track: 'referendum_canceller'}],
        ['Referenda.kill', {root: call('Referenda', 'kill', {index: 5}), track: 'referendum_killer'}],
        ['Prime.upgrade', {root: call('Prime', 'upgrade', {code: hex(RUNTIME_BLOB)}), track: 'runtime_upgrade'}],
    ]),
    play: all(cardsFit, async ({canvasElement}) => {
        const approve = within(slotOf(canvasElement, 'Bounties.approve_bounty'))
        await expect(approve.getByText('Approve bounty')).toBeVisible()
        await expect(approve.getByRole('link', {name: '#7'})).toHaveAttribute('href', '/bounty/7')
        await expect(approve.getByText('25,000 NUMN')).toBeVisible()

        const curator = within(slotOf(canvasElement, 'Bounties.approve_bounty_with_curator'))
        await expect(curator.getByText('Approve bounty')).toBeVisible()
        await expect(curator.getByRole('link', {name: '#9'})).toHaveAttribute('href', '/bounty/9')
        await expect(curator.getByText('—')).toBeVisible()
        await expect(curator.getByRole('link', {name: /Spamlord/})).toHaveAttribute('href', `/account/${ss58(4)}`)
        await expect(curator.getByText('500 NUMN')).toBeVisible()

        const addReg = within(slotOf(canvasElement, 'Identity.add_registrar'))
        await expect(addReg.getByText('Add registrar')).toBeVisible()
        await expect(addReg.getByRole('link', {name: /Nova Fund/})).toHaveAttribute('href', `/account/${ss58(5)}`)

        const remReg = within(slotOf(canvasElement, 'Identity.remove_registrar'))
        await expect(remReg.getByText('Remove registrar')).toBeVisible()
        await expect(remReg.getByText('#2')).toBeVisible()

        const addAuth = within(slotOf(canvasElement, 'Identity.add_username_authority'))
        await expect(addAuth.getByText('Add username authority')).toBeVisible()
        await expect(addAuth.getByRole('link', {name: /Redshift/})).toHaveAttribute('href', `/account/${ss58(3)}`)
        await expect(addAuth.getByText('numen')).toBeVisible()
        await expect(addAuth.getByText('10,000')).toBeVisible()

        const remAuth = within(slotOf(canvasElement, 'Identity.remove_username_authority'))
        await expect(remAuth.getByText('Remove username authority')).toBeVisible()
        await expect(remAuth.getByRole('link', {name: /Redshift/})).toHaveAttribute('href', `/account/${ss58(3)}`)
        await expect(remAuth.getByText('numen')).toBeVisible()
        await expect(remAuth.queryByText('Allocation')).toBeNull()

        const cancel = within(slotOf(canvasElement, 'Referenda.cancel'))
        await expect(cancel.getByText('Cancel referendum')).toBeVisible()
        await expect(cancel.getByRole('link', {name: '#4'})).toHaveAttribute('href', '/referendum/4')

        const kill = within(slotOf(canvasElement, 'Referenda.kill'))
        await expect(kill.getByText('Kill referendum')).toBeVisible()
        await expect(kill.getByRole('link', {name: '#5'})).toHaveAttribute('href', '/referendum/5')

        const upgrade = within(slotOf(canvasElement, 'Prime.upgrade'))
        await expect(upgrade.getByText('Upgrade runtime')).toBeVisible()
        await expect(upgrade.getByText(shortHash(RUNTIME_BLOB_HASH))).toBeVisible()
        await expect(upgrade.getByRole('button', {name: 'copy'})).toBeVisible()
        await expect(upgrade.getByText('14 bytes')).toBeVisible()
    }),
}

export const MixedBatch: Story = {
    ...sheet([
        [
            'Plural other calls',
            {
                root: batch(spend(8_000, 3, HEAD + 9 * DAY), call('Bounties', 'approve_bounty', {bountyId: 7}), call('System', 'remark_with_event', {remark: hex('grants')}), batch(call('System', 'remark', {remark: '0x'}))),
                bounties: [[7, numn(25_000)]],
            },
        ],
        [
            'Singular other call',
            {
                root: batch(spend(8_000, 3, HEAD + 9 * DAY), call('System', 'remark', {remark: '0x'})),
            },
        ],
    ]),
    play: all(cardsFit, async ({canvasElement}) => {
        const plural = within(slotOf(canvasElement, 'Plural other calls'))
        await expect(plural.getByText('Treasury spend')).toBeVisible()
        await expect(plural.getByText('Approve bounty')).toBeVisible()
        await expect(plural.getByText('2 other calls')).toBeVisible()
        await expect(plural.getByRole('link', {name: 'See call'})).toHaveAttribute('href', '/referendum/12?tab=call')

        const singular = within(slotOf(canvasElement, 'Singular other call'))
        await expect(singular.getByText('Treasury spend')).toBeVisible()
        await expect(singular.getByText('1 other call')).toBeVisible()
        await expect(singular.getByRole('link', {name: 'See call'})).toHaveAttribute('href', '/referendum/12?tab=call')
    }),
}

export const FallbackRequests: Story = {
    ...sheet([
        ['Root track', {root: call('System', 'set_storage', {items: []}), track: 'root'}],
        ['Wish for change track', {root: spend(1_000, 0), track: 'wish_for_change'}],
        ['Unknown call', {root: call('System', 'remark', {remark: hex('hello')})}],
        ['Non-Id address', {root: call('Identity', 'add_registrar', {account: {__kind: 'Index', value: 1}}), track: 'identity_admin'}],
        ['Empty batch', {root: batch()}],
        ['No call', {}],
    ]),
    play: all(cardsFit, async ({canvasElement}) => {
        for (const label of ['Root track', 'Wish for change track', 'Unknown call', 'Non-Id address', 'Empty batch']) {
            const box = within(slotOf(canvasElement, label))
            await expect(box.getByRole('link', {name: 'See call'})).toHaveAttribute('href', '/referendum/12?tab=call')
        }
        await expect(within(slotOf(canvasElement, 'Wish for change track')).queryByText('Treasury spend')).toBeNull()
        await expect(within(slotOf(canvasElement, 'Non-Id address')).queryByText('Add registrar')).toBeNull()

        const empty = within(slotOf(canvasElement, 'No call'))
        await expect(empty.getByText('—')).toBeVisible()
        await expect(empty.queryByRole('link', {name: 'See call'})).toBeNull()
    }),
}
