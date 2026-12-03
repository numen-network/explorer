'use client'
import {useRouter} from 'next/navigation'
import type {MouseEvent, ReactNode} from 'react'
import {cn} from 'cn'
import {Card} from '@/components/ui/card'

export default function CardLink({href, className, children}: {href: string; className?: string; children: ReactNode}) {
    const router = useRouter()
    const onClick = (e: MouseEvent<HTMLDivElement>) => {
        if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
        if ((e.target as HTMLElement).closest('a, button')) return
        if (window.getSelection()?.toString()) return
        router.push(href)
    }
    return (
        <Card
            onClick={onClick}
            className={cn(
                'cursor-pointer transition-[border-color,box-shadow] hover:border-primary/40 hover:shadow-[0_4px_16px_-4px_rgb(20_24_33/0.10)]',
                className
            )}
        >
            {children}
        </Card>
    )
}
