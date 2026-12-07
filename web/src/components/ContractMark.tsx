import {cn} from 'cn'
import {Tip} from '@/components/Tip'

const SIZES = {
    sm: 'rounded-[5px] px-1 py-[3px] text-[10px]/none',
    lg: 'rounded-[5px] px-1.5 py-[4.5px] text-[11px]/none',
} as const

// neutral SC prefix that sits outside the link so its tooltip stays separate
export function ContractMark({size = 'sm', inline = false, className}: {size?: keyof typeof SIZES; inline?: boolean; className?: string}) {
    return (
        <Tip text="Smart contract account">
            <span
                className={cn(
                    'inline-flex shrink-0 items-center justify-center bg-dim/38 font-sans font-semibold tracking-tight text-foreground select-none',
                    SIZES[size],
                    inline && 'relative top-[calc(0.5ex-0.5cap)] align-middle',
                    className
                )}
            >
                SC
            </span>
        </Tip>
    )
}
