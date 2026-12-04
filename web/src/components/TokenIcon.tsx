'use client'

import {cn} from 'cn'
import {useTokenIcon} from '@/components/wellKnown'

export default function TokenIcon({addr, className}: {addr: string; className?: string}) {
    const src = useTokenIcon(addr)
    return src ? <img src={src} alt="" className={cn('mr-[0.35em] inline size-[1.2em] shrink-0 align-[-0.25em]', className)} /> : null
}
