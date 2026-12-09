'use client'
import Link from '@/components/Link'
import {Check, ChevronDown} from 'lucide-react'
import {cn} from 'cn'
import TabScroller from '@/components/TabScroller'
import {DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger} from '@/components/ui/dropdown-menu'
import {CHARTS, GROUPS, chartBySlug} from '@/lib/charts'

// matches TabNav's strip rhythm so detail pages share the overview's header bar
const TAB =
    'relative inline-flex flex-none items-center justify-center gap-1 px-1 pb-3 text-sm font-normal whitespace-nowrap text-muted-foreground transition-all after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-primary after:opacity-0 after:transition-opacity hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-1 focus-visible:outline-ring data-active:text-foreground data-active:after:opacity-100 data-popup-open:text-foreground [&[data-popup-open]_svg]:rotate-180'

function Label({text, active}: {text: string; active: boolean}) {
    return (
        <span className="grid">
            <span aria-hidden className="invisible col-start-1 row-start-1 font-semibold">
                {text}
            </span>
            <span className={cn('col-start-1 row-start-1', active && 'font-semibold')}>{text}</span>
        </span>
    )
}

export default function ChartMobileNav({active, className}: {active: string; className?: string}) {
    const activeGroup = chartBySlug(active)?.group
    return (
        <nav aria-label="Chart groups" className={cn('flex items-center border-b', className)}>
            <TabScroller>
                <Link href="/charts" className={TAB}>
                    All
                </Link>
                {GROUPS.map(group => {
                    const isActive = group === activeGroup
                    const items = CHARTS.filter(c => c.group === group)
                    return (
                        <DropdownMenu key={group} modal={false}>
                            <DropdownMenuTrigger data-active={isActive} className={cn(TAB, 'cursor-pointer')}>
                                <Label text={group} active={isActive} />
                                <ChevronDown className="size-3.5 shrink-0 text-muted-foreground transition-transform duration-150" />
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="start" className="w-auto min-w-44 border shadow-lg ring-0">
                                {items.map(c => {
                                    const current = c.slug === active
                                    return (
                                        <DropdownMenuItem
                                            key={c.slug}
                                            nativeButton={false}
                                            render={<Link href={`/charts/${c.slug}`} aria-current={current ? 'page' : undefined} />}
                                            className={cn(
                                                'cursor-pointer justify-between gap-3 px-2.5 py-1.5 text-[13px] leading-snug',
                                                current && 'bg-primary/8 font-medium text-primary focus:bg-primary/8 focus:text-primary focus:**:text-primary'
                                            )}
                                        >
                                            <span>{c.title}</span>
                                            {current && <Check className="size-3.5 text-primary" />}
                                        </DropdownMenuItem>
                                    )
                                })}
                            </DropdownMenuContent>
                        </DropdownMenu>
                    )
                })}
            </TabScroller>
        </nav>
    )
}
