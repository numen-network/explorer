import {fmtInt, fmtSpan} from './format'

export const SPEND_KIND_LABEL: Record<string, string> = {spend_local: 'Local', spend: 'Spend'}

// where a spend stands at the indexed head. the status is the Treasury event it
// raised last, Removed once Approvals drops it, and an approved asset spend moves on with the head alone
export const SPEND_STATES = ['Approved', 'Pending', 'Claimable', 'Expired', 'Paid', 'Failed', 'Voided'] as const
export type SpendState = (typeof SPEND_STATES)[number]

export const SPEND_STATE_TONE: Record<SpendState, 'pos' | 'warn' | 'neg' | 'idle'> = {
    Approved: 'warn',
    Pending: 'idle',
    Claimable: 'warn',
    Expired: 'neg',
    Paid: 'pos',
    Failed: 'neg',
    Voided: 'neg',
}

export const SPEND_STATE_TIP: Record<SpendState, string> = {
    Approved: 'Awaiting payout after approval',
    Pending: 'Waiting for the claim window to open',
    Claimable: 'Open to be claimed before expiry',
    Expired: 'Claim window closed before payout',
    Paid: 'Funds have been disbursed',
    Failed: 'Payment failed and can be retried',
    Voided: 'Proposal or payment has been voided and invalidated',
}

export interface SpendTimes {
    status: string
    validFrom: number | null
    expireAt: number | null
    paidAt: number | null
}

// Paid and an expiry both end in SpendProcessed, only a Paid before it tells them apart
export function spendState(s: SpendTimes, head: number): SpendState {
    switch (s.status) {
        case 'SpendApproved':
            return 'Approved'
        case 'Awarded':
        case 'Paid':
            return 'Paid'
        case 'PaymentFailed':
            return 'Failed'
        case 'Removed':
        case 'AssetSpendVoided':
            return 'Voided'
        case 'SpendProcessed':
            return s.paidAt != null ? 'Paid' : 'Expired'
        case 'AssetSpendApproved':
            if (s.expireAt != null && s.expireAt <= head) return 'Expired'
            if (s.validFrom != null && s.validFrom > head) return 'Pending'
            return 'Claimable'
        default:
            throw new Error(`unhandled spend status ${s.status}`)
    }
}

// spendState as a TreasurySpend filter, an approved asset spend always carries both bounds
export function spendStateWhere(state: SpendState, head: number): string {
    const approved = 'status_eq: "AssetSpendApproved"'
    switch (state) {
        case 'Approved':
            return 'status_eq: "SpendApproved"'
        case 'Pending':
            return `${approved}, validFrom_gt: ${head}, expireAt_gt: ${head}`
        case 'Claimable':
            return `${approved}, validFrom_lte: ${head}, expireAt_gt: ${head}`
        case 'Expired':
            return `OR: [{${approved}, expireAt_lte: ${head}}, {status_eq: "SpendProcessed", paidAt_isNull: true}]`
        case 'Paid':
            return 'OR: [{status_in: ["Awarded", "Paid"]}, {status_eq: "SpendProcessed", paidAt_isNull: false}]'
        case 'Failed':
            return 'status_eq: "PaymentFailed"'
        case 'Voided':
            return 'status_in: ["AssetSpendVoided", "Removed"]'
    }
}

export interface PayoutClock {
    head: number
    blockTime: number
    nextSpend: number
}

export interface PayoutState {
    label: SpendState | 'Not created'
    tone: 'pos' | 'warn' | 'neg' | 'idle'
    note?: string
}

// how long until a block, and the block itself
export const untilBlock = (block: number, head: number, blockTime: number) => `${fmtSpan((block - head) * blockTime)} · #${fmtInt(block)}`

// where a payout stands once the enactment ran, with how long its next step is away
export function payoutState(spend: SpendTimes | undefined, clock: PayoutClock): PayoutState {
    if (spend == null) return {label: 'Not created', tone: 'neg'}
    const label = spendState(spend, clock.head)
    const left = (block: number) => untilBlock(block, clock.head, clock.blockTime)
    const note = {
        Approved: `Awarded in ${left(clock.nextSpend)}`,
        Pending: spend.validFrom != null ? `Claimable in ${left(spend.validFrom)}` : undefined,
        Claimable: spend.expireAt != null ? `Expires in ${left(spend.expireAt)}` : undefined,
        Failed: spend.expireAt != null && spend.expireAt > clock.head ? `Expires in ${left(spend.expireAt)}` : undefined,
    }[label as string]
    return {label, tone: SPEND_STATE_TONE[label], note}
}

export function spendWindowTip(s: Pick<SpendTimes, 'validFrom' | 'expireAt'>): string | undefined {
    if (s.validFrom == null || s.expireAt == null) return undefined
    return `Valid from #${fmtInt(s.validFrom)} · Expire at #${fmtInt(s.expireAt)}`
}
