import Link from '@/components/Link'
import type {ReactNode} from 'react'
import {ShieldCheck} from 'lucide-react'
import {cn} from 'cn'
import TabScroller from '@/components/TabScroller'
import {Badge} from '@/components/ui/badge'
import {fmtInt} from '@/lib/format'

// links under a rule, the active bar sitting on that rule
const LINK = 'relative inline-flex flex-none items-center justify-center gap-1.5 px-1 pb-3 text-sm font-normal whitespace-nowrap text-muted-foreground transition-all after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-primary after:opacity-0 after:transition-opacity hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-1 focus-visible:outline-ring data-active:text-foreground data-active:after:opacity-100'

export interface TabItem {
    label: string
    count?: number
    verified?: boolean
    href: string
    active: boolean
}

// the bold copy is hidden but still measured, so the strip holds its
// positions when the active tab moves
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

function Caption({item}: {item: TabItem}) {
    return (
        <>
            <Label text={item.label} active={item.active} />
            {item.verified && (
                <ShieldCheck
                    aria-hidden
                    data-slot="verified"
                    className="size-3.5 shrink-0 text-good [&_path:first-child]:fill-good [&_path:last-child]:stroke-card"
                />
            )}
            {item.count != null && (
                <Badge variant="secondary" className="rounded-full px-2 text-muted-foreground">
                    {fmtInt(item.count)}
                </Badge>
            )}
        </>
    )
}

// a section title that switches what the card under it lists, as tall as a plain title
const HEADING = 'text-[17px] font-semibold whitespace-nowrap text-muted-foreground hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-1 focus-visible:outline-ring data-active:text-foreground'

// a tab is a link, so the strip is the url and only the page being read is built.
// a tab switches the view in place, so the page keeps its scroll
export function TabNav({items, className, variant, 'aria-label': label}: {items: TabItem[]; className?: string; variant?: 'heading'; 'aria-label': string}) {
    if (variant === 'heading')
        return (
            <nav aria-label={label} className={cn('flex min-w-0 flex-wrap items-baseline gap-x-5', className)}>
                {items.map(t => (
                    <Link key={t.href} href={t.href} scroll={false} aria-current={t.active ? 'page' : undefined} data-active={t.active} className={HEADING}>
                        {t.label}
                        {t.count != null && <span className="ml-1.5 text-sm font-medium text-muted-foreground">{fmtInt(t.count)}</span>}
                    </Link>
                ))}
            </nav>
        )
    return (
        <nav aria-label={label} className={cn('flex items-center border-b', className)}>
            <TabScroller>
                {items.map(t => (
                    <Link key={t.href} href={t.href} scroll={false} aria-current={t.active ? 'page' : undefined} data-active={t.active} className={LINK}>
                        <Caption item={t} />
                    </Link>
                ))}
            </TabScroller>
        </nav>
    )
}

export interface Panel {
    slug: string
    label: string
    group?: string
    count?: number
    verified?: boolean
    body: () => ReactNode
}

export interface PanelTabs {
    active: Panel
    items: TabItem[]
    sub?: TabItem[]
}

export function panelTabs(panels: Panel[], at: string | undefined, href: (slug: string) => string): PanelTabs {
    const active = panels.find(p => p.slug === at) ?? panels[0]
    const groups = [...new Set(panels.map(p => p.group ?? p.label))]
    const items = groups.map((g): TabItem => {
        const members = panels.filter(p => (p.group ?? p.label) === g)
        const counted = members.filter(p => p.count != null)
        return {
            label: g,
            count: counted.length > 0 ? counted.reduce((n, p) => n + p.count!, 0) : undefined,
            verified: members.some(p => p.verified) || undefined,
            href: href(members[0].slug),
            active: (active.group ?? active.label) === g,
        }
    })
    const sub = active.group
        ? panels
              .filter(p => p.group === active.group)
              .map((p): TabItem => ({label: p.label, count: p.count, verified: p.verified, href: href(p.slug), active: p === active}))
        : undefined
    return {active, items, sub}
}

export function TabStrips({tabs, children, 'aria-label': label}: {tabs: PanelTabs; children?: ReactNode; 'aria-label': string}) {
    return (
        <>
            <TabNav aria-label={label} items={tabs.items} />
            {children}
            {tabs.sub && <TabNav aria-label={tabs.active.group!} items={tabs.sub} className="mt-4" />}
        </>
    )
}
