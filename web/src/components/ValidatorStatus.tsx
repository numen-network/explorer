'use client'

import {BlockLink} from '@/components/links'
import {Tip} from '@/components/Tip'
import {Badge} from '@/components/ui/badge'
import {camelLabel, fmtInt, fmtSpan} from '@/lib/format'
import type {ValidatorRow} from '@/lib/gql'
import {variantName} from '@/lib/variant'

/** Current offline score for a sitting validator. */
export function OfflineScore({v, threshold}: {v: ValidatorRow; threshold: number}) {
    if (!v.active || v.offlineSessionCount == null) return <span className="text-dim">—</span>
    return (
        <span className={v.offlineSessionCount > 0 ? 'text-warn' : undefined}>
            {fmtInt(v.offlineSessionCount)}<span className="text-dim"> / {fmtInt(threshold)}</span>
        </span>
    )
}

type Lifecycle = Pick<ValidatorRow, 'active' | 'status' | 'kicked' | 'rejoinCooldown' | 'lockExpiry'>

// ValidatorLocks has no Pending. An Active lock outside the session set is
// still waiting for a session boundary to promote it
function look(v: Lifecycle) {
    switch (v.status) {
        case 'Active':
            return v.active ? {label: 'Active', variant: 'pos'} as const : {label: 'Pending', variant: 'primary'} as const
        case 'ExitRequested':
            return {label: 'Exit requested', variant: 'warn'} as const
        case 'Kicked': {
            const reason = variantName(v.kicked)
            return {label: reason ? `Kicked · ${reason}` : 'Kicked', variant: 'neg'} as const
        }
        default:
            return {label: camelLabel(v.status), variant: 'idle'} as const
    }
}

export function ValidatorStatus({v}: {v: Lifecycle}) {
    const {label, variant} = look(v)
    return <Badge variant={variant}>{label}</Badge>
}

export function LockExpiry({v, renewEvery}: {v: Lifecycle; renewEvery: string}) {
    if (v.status === 'Active')
        return (
            <Tip text={`Renews every ${renewEvery}`}>
                <span>Auto-renews</span>
            </Tip>
        )
    return v.lockExpiry != null ? `#${fmtInt(v.lockExpiry)}` : '—'
}

/** Scheduled height and remaining time at the chain's target block interval. */
export function ValidatorDeadline({height, head, blockTime}: {height: number; head: number; blockTime: number}) {
    const remaining = (height - head) * blockTime
    return (
        <span className="inline-grid justify-items-end">
            <BlockLink height={height} />
            {remaining > 0 && <span className="text-[11px] leading-4 font-normal text-muted-foreground">in {fmtSpan(remaining, 'd')}</span>}
        </span>
    )
}

/** The cooldown ends after this block. */
export function RejoinAfter({v, head, blockTime}: {v: Lifecycle; head: number; blockTime?: number}) {
    if (v.rejoinCooldown == null || v.rejoinCooldown <= head) return '—'
    return blockTime == null ? <BlockLink height={v.rejoinCooldown} /> : <ValidatorDeadline height={v.rejoinCooldown} head={head} blockTime={blockTime} />
}
