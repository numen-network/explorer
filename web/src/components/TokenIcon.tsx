'use client'

import {cn} from 'cn'
import {useTokenIcon} from '@/components/wellKnown'

const SIZES = {
    inline: 'mr-[0.35em] inline size-[1.2em] shrink-0 align-[-0.25em]',
    md: 'size-7 shrink-0 rounded-full',
    lg: 'mt-0.5 size-10 shrink-0 rounded-full',
} as const

export default function TokenIcon({addr, size = 'inline', className}: {addr: string; size?: keyof typeof SIZES; className?: string}) {
    const src = useTokenIcon(addr)
    return src ? <img src={src} alt="" className={cn(SIZES[size], className)} /> : null
}
