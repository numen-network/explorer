'use client'
import {useEffect, useRef, useState, type ReactNode, type RefObject} from 'react'
import {ChevronDown, ChevronLeft, ChevronRight, ChevronUp} from 'lucide-react'
import {Button} from '@/components/ui/button'
import {cn} from 'cn'

// line suits a row of text. its pb-3 mirrors a tab's bottom band, so the icon
// centers on the label. disc suits taller items, with a finger-sized circle.
// both fill the 42px edge band that scroll-px-10.5 keeps clear
const LOOKS = {
    line: {
        band: 'pb-3 text-muted-foreground hover:text-foreground',
        left: 'pr-6',
        right: 'pl-6',
        face: 'flex',
        icon: 'size-4',
    },
    bar: {
        band: 'text-muted-foreground hover:text-foreground',
        left: 'pr-6',
        right: 'pl-6',
        face: 'flex',
        icon: 'size-4',
    },
    disc: {
        band: 'w-10.5',
        left: 'justify-start',
        right: 'justify-end',
        face: 'flex size-9 items-center justify-center rounded-full border bg-card text-foreground shadow-sm group-hover/button:bg-muted',
        icon: 'size-5',
    },
}

interface Props {
    children: ReactNode
    look: keyof typeof LOOKS
    axis?: 'x' | 'y'
    className?: string
    stripClassName?: string
    stripRef?: RefObject<HTMLDivElement | null>
}

// the arrows stand in for the scrollbar and serve pointers only. a focused
// item scrolls itself clear of them
export default function ScrollStrip({children, look, axis = 'x', className, stripClassName, stripRef}: Props) {
    const own = useRef<HTMLDivElement>(null)
    const ref = stripRef ?? own
    const vertical = axis === 'y'
    const [state, setState] = useState({start: false, end: false})
    const sync = () => {
        const el = ref.current
        if (!el) return
        const start = vertical ? el.scrollTop > 1 : el.scrollLeft > 1
        const end = vertical
            ? el.scrollTop + el.clientHeight < el.scrollHeight - 1
            : el.scrollLeft + el.clientWidth < el.scrollWidth - 1
        setState(prev => (prev.start === start && prev.end === end ? prev : {start, end}))
    }
    useEffect(() => {
        const el = ref.current
        if (!el) return
        const ro = new ResizeObserver(sync)
        const observeChildren = () => {
            ro.disconnect()
            ro.observe(el)
            for (const child of el.children) ro.observe(child)
        }
        observeChildren()
        sync()
        const mo = new MutationObserver(() => {
            observeChildren()
            sync()
        })
        mo.observe(el, {childList: true, subtree: true, characterData: true})
        return () => {
            mo.disconnect()
            ro.disconnect()
        }
    }, [ref, vertical])
    const nudge = (dir: 1 | -1) =>
        ref.current?.scrollBy(
            vertical ? {top: dir * ref.current.clientHeight * 0.6, behavior: 'smooth'} : {left: dir * ref.current.clientWidth * 0.6, behavior: 'smooth'}
        )
    const l = LOOKS[look]
    if (vertical) {
        const vArrow = 'absolute inset-x-0 z-10 h-7 w-full rounded-none bg-origin-border bg-clip-border from-background via-background/80 to-transparent text-muted-foreground hover:bg-transparent hover:text-foreground'
        return (
            <div className={cn('relative', className)}>
                {state.start && (
                    <Button variant="ghost" size="icon-xs" aria-label="Scroll up" tabIndex={-1} onClick={() => nudge(-1)} className={cn(vArrow, 'top-0 items-start bg-gradient-to-b pt-0.5')}>
                        <span className="flex">
                            <ChevronUp className="size-4" />
                        </span>
                    </Button>
                )}
                <div ref={ref} onScroll={sync} className={cn('flex flex-col scroll-py-8 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden', stripClassName)}>
                    {children}
                </div>
                {state.end && (
                    <Button variant="ghost" size="icon-xs" aria-label="Scroll down" tabIndex={-1} onClick={() => nudge(1)} className={cn(vArrow, 'bottom-0 items-end bg-gradient-to-t pb-0.5')}>
                        <span className="flex">
                            <ChevronDown className="size-4" />
                        </span>
                    </Button>
                )}
            </div>
        )
    }
    const arrow = 'absolute inset-y-0 z-10 h-auto w-auto rounded-none bg-origin-border bg-clip-border from-background to-transparent hover:bg-transparent'
    return (
        <div className={cn('relative', className)}>
            {state.start && (
                <Button variant="ghost" size="icon-xs" aria-label="Scroll left" tabIndex={-1} onClick={() => nudge(-1)} className={cn(arrow, 'left-0 bg-gradient-to-r', l.band, l.left)}>
                    <span className={l.face}>
                        <ChevronLeft className={l.icon} />
                    </span>
                </Button>
            )}
            <div ref={ref} onScroll={sync} className={cn('flex scroll-px-10.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden', stripClassName)}>
                {children}
            </div>
            {state.end && (
                <Button variant="ghost" size="icon-xs" aria-label="Scroll right" tabIndex={-1} onClick={() => nudge(1)} className={cn(arrow, 'right-0 bg-gradient-to-l', l.band, l.right)}>
                    <span className={l.face}>
                        <ChevronRight className={l.icon} />
                    </span>
                </Button>
            )}
        </div>
    )
}
