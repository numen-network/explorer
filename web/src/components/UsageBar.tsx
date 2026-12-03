import {cn} from 'cn'
import {pctToNum} from '@/lib/format'

export function UsageBar({used, limit, label, className}: {used: bigint; limit: bigint; label: string; className?: string}) {
    const pct = Math.min(100, Math.max(0, pctToNum(used, limit)))
    return (
        <div
            role="progressbar"
            aria-label={label}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={pct}
            className={cn('mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-border', className)}
        >
            {used > 0n && limit > 0n && <div className="h-full min-w-1 rounded-full bg-primary" style={{width: `${pct}%`}} />}
        </div>
    )
}
