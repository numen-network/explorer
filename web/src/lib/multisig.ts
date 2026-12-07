import {variantName} from '@/lib/variant'

export type MultisigState = 'pending' | 'executed' | 'failed' | 'cancelled'

export const MULTISIG_STATE_LABEL: Record<MultisigState, string> = {
    pending: 'Pending',
    executed: 'Executed',
    failed: 'Exec failed',
    cancelled: 'Cancelled',
}

export const MULTISIG_STATE_VARIANT = {
    pending: 'warn',
    executed: 'pos',
    failed: 'neg',
    cancelled: 'idle',
} as const

export const isMultisigOpen = (status: string) => status === 'NewMultisig' || status === 'MultisigApproval'

export function multisigStateOf(op: {status: string; result?: unknown}): MultisigState {
    if (op.status === 'MultisigExecuted') return variantName(op.result) === 'Err' ? 'failed' : 'executed'
    if (isMultisigOpen(op.status)) return 'pending'
    return 'cancelled'
}

const CANONICAL_OP_ID = /^(0x[0-9a-fA-F]{64})-(0x[0-9a-fA-F]{64})-(\d+)-(\d+)$/

/** Normalize hex segments to lowercase for canonical operation ids. */
export function normalizeMultisigOpId(raw: string): string | null {
    const trimmed = raw.trim()
    if (!trimmed || trimmed.length > 200 || /\s/.test(trimmed)) return null
    const m = CANONICAL_OP_ID.exec(trimmed)
    return m ? `${m[1].toLowerCase()}-${m[2].toLowerCase()}-${m[3]}-${m[4]}` : trimmed
}
