import {Check, X} from 'lucide-react'
import {cn} from 'cn'
import {Tip} from '@/components/Tip'
import {Badge} from '@/components/ui/badge'
import {fmtInt} from '@/lib/format'
import {MULTISIG_STATE_LABEL, MULTISIG_STATE_VARIANT, type MultisigState} from '@/lib/multisig'

export const MAX_APPROVAL_SEGMENTS = 24

export function MultisigStatusBadge({state, errorName, errorDoc}: {state: MultisigState; errorName?: string | null; errorDoc?: string | null}) {
    const badge = <Badge variant={MULTISIG_STATE_VARIANT[state]}>{MULTISIG_STATE_LABEL[state]}</Badge>
    if (state !== 'failed' || (!errorName && !errorDoc)) return badge
    return (
        <Tip
            text={
                <>
                    {errorName && <span className="font-mono font-medium">{errorName}</span>}
                    {errorDoc && <span className="text-background/80">{errorDoc}</span>}
                </>
            }
            className="flex-col items-start gap-0.5"
        >
            <span>{badge}</span>
        </Tip>
    )
}

function ProgressOutcome({approved, threshold, state}: {approved: number; threshold: number; state: MultisigState}) {
    switch (state) {
        case 'executed':
            return (
                <span className="inline-flex items-center gap-1 font-medium text-good">
                    Executed
                    <Check className="size-3" strokeWidth={2.2} aria-hidden />
                </span>
            )
        case 'failed':
            return (
                <span className="inline-flex items-center gap-1 font-medium text-destructive">
                    Exec failed
                    <X className="size-3" strokeWidth={2.2} aria-hidden />
                </span>
            )
        case 'cancelled':
            return <span className="text-muted-foreground">Cancelled</span>
        case 'pending': {
            const remaining = Math.max(0, threshold - approved)
            if (remaining === 0) return <span className="font-medium text-good">Threshold reached</span>
            return <span className="text-muted-foreground">{fmtInt(remaining)} more needed</span>
        }
    }
}

export function ApprovalProgress({approved, threshold, state}: {approved: number; threshold: number; state: MultisigState}) {
    const safeThreshold = Math.max(1, threshold)
    const filled = Math.min(Math.max(0, approved), safeThreshold)
    const pct = Math.min(100, Math.round((filled / safeThreshold) * 100))

    return (
        <div>
            {safeThreshold <= MAX_APPROVAL_SEGMENTS ? (
                <div
                    role="progressbar"
                    aria-label="Approval progress"
                    aria-valuemin={0}
                    aria-valuemax={safeThreshold}
                    aria-valuenow={filled}
                    data-slot="approval-segments"
                    className={cn('flex', safeThreshold > 12 ? 'gap-0.5' : 'gap-1')}
                >
                    {Array.from({length: safeThreshold}, (_, i) => (
                        <div
                            key={i}
                            data-slot="approval-segment"
                            data-filled={i < filled ? 'true' : undefined}
                            className={cn('h-2 flex-1 rounded-[3px]', i < filled ? 'bg-good' : 'bg-border')}
                        />
                    ))}
                </div>
            ) : (
                <div
                    role="progressbar"
                    aria-label="Approval progress"
                    aria-valuemin={0}
                    aria-valuemax={safeThreshold}
                    aria-valuenow={filled}
                    data-slot="approval-bar"
                    className="h-2 w-full overflow-hidden rounded-full bg-border"
                >
                    {filled > 0 && <div className="h-full rounded-full bg-good" style={{width: `${pct}%`}} />}
                </div>
            )}
            <div className="mt-2 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-xs">
                <span className="font-mono text-muted-foreground">
                    {fmtInt(approved)} of {fmtInt(threshold)} required
                </span>
                <ProgressOutcome approved={approved} threshold={threshold} state={state} />
            </div>
        </div>
    )
}
