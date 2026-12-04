import {NONE} from '@/components/Detail'
import {fmtInt, fmtPctMove} from '@/lib/format'

export default function YesterdayTransfers({count, prev}: {count: number | null; prev: number | null}) {
    if (count == null) return NONE
    if (prev == null || prev <= 0) return fmtInt(count)
    const diff = count - prev
    const tone = diff > 0 ? 'text-good' : diff < 0 ? 'text-destructive' : 'text-muted-foreground'
    return (
        <span>
            {fmtInt(count)} <span className={tone}>({fmtPctMove(diff, prev)})</span>
        </span>
    )
}
