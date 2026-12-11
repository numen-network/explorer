'use client'

import {cn} from 'cn'
import {TokenLogo, useTokenIcon} from '@/components/wellKnown'

const SIZES = {
    inline: 'mr-[0.35em] inline size-[1.2em] shrink-0 align-[-0.25em]',
    md: 'size-7 shrink-0 rounded-full',
    lg: 'mt-0.5 size-10 shrink-0 rounded-full',
} as const

export default function TokenIcon({addr, size = 'inline', className}: {addr: string; size?: keyof typeof SIZES; className?: string}) {
    return <TokenLogo src={useTokenIcon(addr)} className={cn(SIZES[size], className)} />
}
