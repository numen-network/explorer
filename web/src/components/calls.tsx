import Link from '@/components/Link'
import type {ReactNode} from 'react'
import {Tip} from '@/components/Tip'
import {Badge} from '@/components/ui/badge'
import {fmtInt} from '@/lib/format'
import type {CallCount, CallRef} from '@/lib/gql'

export const qualified = (c: CallRef) => `${c.pallet}.${c.method}`

const CLASS_META: Record<string, {variant: 'idle' | 'primary' | 'muted'; tip: string}> = {
    Normal: {variant: 'idle', tip: 'User extrinsic capped at the normal share of block weight and size'},
    Operational: {variant: 'primary', tip: 'System operation allowed to use the full block limits including reserved capacity'},
    Mandatory: {variant: 'muted', tip: 'Block inherent required to run in every block'},
}

export function ClassBadge({kind}: {kind: string}) {
    const meta = CLASS_META[kind]
    const badge = (
        <Badge variant={meta?.variant ?? 'idle'} className="font-sans">
            {kind}
        </Badge>
    )
    return meta ? <Tip text={meta.tip}>{badge}</Tip> : badge
}

/** How a call ended, null when nothing it did took effect and the chain recorded no outcome. */
export function ResultBadge({success, tip}: {success: boolean | null; tip?: ReactNode}) {
    if (success === null) return <Badge variant="idle">Not applied</Badge>
    const badge = <Badge variant={success ? 'pos' : 'neg'}>{success ? 'Success' : 'Failed'}</Badge>
    return !success && tip ? (
        <Tip text={tip} className="flex-col items-start gap-0.5">
            <span>{badge}</span>
        </Tip>
    ) : (
        badge
    )
}

/** What a transfer really called, which a batch or a proxy hides from the extrinsic. */
export function CallPill({call}: {call: CallRef | null}) {
    if (!call) return <span className="text-[11px] text-dim">—</span>
    return (
        <Tip text={qualified(call)}>
            <Badge variant="primary" className="min-w-0 shrink truncate font-mono">
                {call.method}
            </Badge>
        </Tip>
    )
}

const SEP = ' · '

// how many characters of the inner line a row can hold
const LINE = 46

// a repeated name shows once with its count, which is what a batch of payouts is
export const counted = (name: string, count: number) => (count > 1 ? `${fmtInt(count)}× ${name}` : name)

// a wide batch names more calls than the row can hold, so the line keeps whole
// entries and counts the rest
function fit(parts: string[]): string {
    const line = (kept: number) => (kept < parts.length ? [...parts.slice(0, kept), `+${fmtInt(parts.length - kept)} more`] : parts).join(SEP)
    let kept = parts.length
    while (kept > 1 && line(kept).length > LINE) kept--
    return line(kept)
}

/** A list row for a call, with what it ran underneath when it wraps anything, or the root or referendum it sits in. */
export function CallCell({call, leaves, within, referendum}: {call: CallRef; leaves: CallCount[] | null; within?: CallRef | null; referendum?: number}) {
    const parts = leaves?.length ? leaves.map(c => counted(qualified(c), c.count)) : null
    return (
        <div className="font-mono text-[13px]">
            <div>{qualified(call)}</div>
            {within && <div className="mt-0.5 text-[11px] text-dim">in {qualified(within)}</div>}
            {referendum != null && (
                <div className="mt-0.5 text-[11px] text-dim">
                    in{' '}
                    <Link href={`/referendum/${referendum}`} className="hover:underline">
                        Referendum #{referendum}
                    </Link>
                </div>
            )}
            {parts && (
                <Tip text={parts.join(SEP)}>
                    <div className="mt-0.5 text-[11px] text-dim">{fit(parts)}</div>
                </Tip>
            )}
        </div>
    )
}
