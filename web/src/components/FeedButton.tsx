'use client'

import {Fragment, useEffect, useRef, useState} from 'react'
import {Check, Copy, ExternalLink, Rss} from 'lucide-react'
import {cn} from 'cn'
import {Button} from '@/components/ui/button'
import {Popover, PopoverContent, PopoverTrigger} from '@/components/ui/popover'
import {INLINE_ICON_BUTTON} from './inlineIconButton'

export interface FeedItem {
    href: string
    title: string
    description: string
}

function BreakableUrl({url}: {url: string}) {
    const parts = url.split('/')
    return (
        <>
            {parts.map((part, i) => (
                <Fragment key={i}>
                    {i > 0 && (
                        <>
                            /<wbr />
                        </>
                    )}
                    {part}
                </Fragment>
            ))}
        </>
    )
}

function FeedRows({feeds}: {feeds: FeedItem[]}) {
    const [copied, setCopied] = useState<string | null>(null)
    const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
    useEffect(() => () => clearTimeout(timer.current), [])
    const resolve = (href: string) => (typeof window !== 'undefined' ? new URL(href, window.location.origin).href : href)
    const copy = (href: string, full: string) => {
        navigator.clipboard
            ?.writeText(full)
            .then(() => {
                clearTimeout(timer.current)
                setCopied(href)
                timer.current = setTimeout(() => setCopied(null), 1200)
            })
            .catch(() => {})
    }

    return (
        <>
            {feeds.map((item, i) => {
                const full = resolve(item.href)
                const isCopied = copied === item.href
                return (
                    <div key={item.href} className={cn(i > 0 && 'mt-3 border-t pt-3')}>
                        <div className="flex items-baseline justify-between gap-2">
                            <span className="text-[13px] font-semibold text-foreground">{item.title}</span>
                            <a
                                href={item.href}
                                target="_blank"
                                rel="noopener"
                                className="inline-flex shrink-0 items-center gap-1 text-xs text-primary hover:underline"
                            >
                                Open XML
                                <ExternalLink className="size-3" />
                            </a>
                        </div>
                        <div className="mt-0.5 text-xs leading-[17px] text-muted-foreground">{item.description}</div>
                        <div className="mt-2 flex items-start gap-1.5">
                            <div className="min-w-0 flex-1 rounded-md border bg-background px-2 py-1 font-mono text-[11.5px] leading-4 wrap-anywhere text-foreground select-all">
                                <BreakableUrl url={full} />
                            </div>
                            <Button
                                variant="outline"
                                size="sm"
                                aria-label={`Copy ${item.title} feed URL`}
                                onClick={() => copy(item.href, full)}
                                className="h-7 shrink-0 bg-card text-xs"
                            >
                                {isCopied ? <Check className="text-good" /> : <Copy />}
                                {isCopied ? 'Copied' : 'Copy'}
                            </Button>
                        </div>
                    </div>
                )
            })}
        </>
    )
}

export default function FeedButton({
    feeds,
    variant = 'button',
    label = 'Atom',
    ariaLabel = 'Atom feed',
    className,
}: {
    feeds: FeedItem[]
    variant?: 'button' | 'inline'
    label?: string
    ariaLabel?: string
    className?: string
}) {
    const trigger =
        variant === 'inline' ? (
            <Button
                variant="outline"
                size="icon-xs"
                aria-label={ariaLabel}
                className={cn(INLINE_ICON_BUTTON, 'ml-1 data-popup-open:text-primary', className)}
            >
                <Rss className="size-2.5" />
            </Button>
        ) : (
            <Button
                variant="outline"
                size="sm"
                aria-label={ariaLabel}
                className={cn('bg-card data-popup-open:border-primary/40 data-popup-open:text-primary', className)}
            >
                <Rss />
                {label}
            </Button>
        )

    return (
        <Popover>
            <PopoverTrigger render={trigger} />
            <PopoverContent align="end" collisionPadding={16} className="w-[min(21.5rem,calc(100vw-2rem))] gap-0 p-4">
                <FeedRows feeds={feeds} />
            </PopoverContent>
        </Popover>
    )
}
