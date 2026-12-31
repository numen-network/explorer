import type {ReactNode} from 'react'
import {cn} from 'cn'
import {Progress} from '@/components/ui/progress'
import {fmtPct, pctToNum} from '@/lib/format'

// the figure sits over the bar so the cell stays one line tall
export default function ShareBar({part, whole, label}: {part: string; whole: string | null; label?: ReactNode}) {
    return (
        <div className={cn(label ? 'col-span-full grid grid-cols-subgrid grid-rows-[auto_3px] items-center justify-items-end gap-y-0.5' : 'inline-flex flex-col items-end gap-0.5 align-middle')}>
            {label && <span className="row-start-2 justify-self-start">{label}</span>}
            <span className={cn('font-mono text-[11px] leading-none text-muted-foreground', label && 'col-start-2')}>{fmtPct(part, whole)}</span>
            <Progress value={Math.min(100, pctToNum(BigInt(part), BigInt(whole ?? 0)))} className={label ? 'h-[3px] w-full' : 'h-1 w-20'} />
        </div>
    )
}
