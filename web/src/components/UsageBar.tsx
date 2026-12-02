import {pctToNum} from '@/lib/format'

export function UsageBar({used, limit, label}: {used: bigint; limit: bigint; label: string}) {
    const pct = Math.min(100, Math.max(0, pctToNum(used, limit)))
    return (
        <div
            role="progressbar"
            aria-label={label}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={pct}
            className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-border"
        >
            {used > 0n && limit > 0n && <div className="h-full min-w-1 rounded-full bg-primary" style={{width: `${pct}%`}} />}
        </div>
    )
}
