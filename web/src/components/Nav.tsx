'use client'
import {Fragment, useState} from 'react'
import Link from '@/components/Link'
import {usePathname} from 'next/navigation'
import {NavigationMenu} from '@base-ui/react/navigation-menu'
import {Check, ChevronDown, Menu} from 'lucide-react'
import {cn} from 'cn'
import logo from '@/app/icon.svg'
import {Jump} from '@/components/links'
import {Tip} from '@/components/Tip'
import {Badge} from '@/components/ui/badge'
import {Button} from '@/components/ui/button'
import {Sheet, SheetContent, SheetTitle, SheetTrigger} from '@/components/ui/sheet'
import {fmtInt} from '@/lib/format'

interface NavLink {
    href: string
    label: string
    badge?: 'ongoing'
}

interface NavGroup {
    label: string
    badge?: 'ongoing'
    sections: NavLink[][]
}

type NavEntry = {kind: 'link'; href: string; label: string; drawerGroup?: string} | {kind: 'group'; group: NavGroup}

const ENTRIES: NavEntry[] = [
    {kind: 'link', href: '/', label: 'Home'},
    {
        kind: 'group',
        group: {
            label: 'Chain',
            sections: [
                [
                    {href: '/blocks', label: 'Blocks'},
                    {href: '/transfers', label: 'Transfers'},
                    {href: '/extrinsics', label: 'Extrinsics'},
                    {href: '/events', label: 'Events'},
                    {href: '/txs', label: 'EVM Txs'},
                ],
                [
                    {href: '/contracts', label: 'Contracts'},
                    {href: '/runtime', label: 'Runtime'},
                    {href: '/prime', label: 'Prime'},
                ],
            ],
        },
    },
    {
        kind: 'group',
        group: {
            label: 'Accounts',
            sections: [
                [
                    {href: '/accounts', label: 'Accounts'},
                    {href: '/identity', label: 'Identity'},
                    {href: '/usernames', label: 'Usernames'},
                    {href: '/vesting', label: 'Vesting'},
                ],
            ],
        },
    },
    {kind: 'link', href: '/tokens', label: 'Tokens', drawerGroup: 'Assets'},
    {
        kind: 'group',
        group: {
            label: 'Governance',
            badge: 'ongoing',
            sections: [
                [
                    {href: '/governance', label: 'Referenda', badge: 'ongoing'},
                    {href: '/delegation', label: 'Delegation'},
                    {href: '/treasury', label: 'Treasury'},
                    {href: '/preimages', label: 'Preimages'},
                    {href: '/scheduler', label: 'Scheduler'},
                ],
            ],
        },
    },
    {
        kind: 'group',
        group: {
            label: 'Network',
            sections: [
                [
                    {href: '/validators', label: 'Validators'},
                    {href: '/miners', label: 'Miners'},
                ],
            ],
        },
    },
    {kind: 'link', href: '/charts', label: 'Charts', drawerGroup: 'Analytics'},
    {kind: 'link', href: '/tools', label: 'Tools', drawerGroup: 'Utilities'},
]

const matches = (path: string, href: string) => (href === '/' ? path === '/' : path === href || path.startsWith(`${href}/`))

const groupMatches = (path: string, group: NavGroup) => group.sections.some(sec => sec.some(item => matches(path, item.href)))

function CountPill({count}: {count: number}) {
    return (
        <span className="inline-flex min-w-4.5 items-center justify-center rounded-full bg-primary-soft px-1.5 py-0.5 text-[11px] leading-none font-semibold text-primary tabular-nums">
            {fmtInt(count)}
        </span>
    )
}

export default function Nav({chain, api, ongoing = 0}: {chain: string; api?: string; ongoing?: number}) {
    const path = usePathname()
    const [open, setOpen] = useState(false)
    const linkTone = (href: string) => (matches(path, href) ? 'font-medium text-primary' : 'hover:text-primary')
    const current = (href: string) => (href === path ? 'page' : undefined)
    const badgeCount = (badge?: 'ongoing') => (badge === 'ongoing' && ongoing > 0 ? ongoing : 0)

    return (
        <header className="border-b bg-card">
            <div className="mx-auto flex h-14 max-w-[1400px] items-center gap-4 px-6 xl:gap-6">
                <div className="flex shrink-0 items-center gap-1">
                    <Sheet open={open} onOpenChange={setOpen}>
                        <SheetTrigger render={<Button variant="ghost" size="icon" aria-label="Menu" className="-ml-2 size-9 hover:bg-transparent lg:hidden" />}>
                            <Menu className="size-5" />
                        </SheetTrigger>
                        <SheetContent side="left" aria-describedby={undefined} className="gap-0 overflow-y-auto bg-card p-6 data-[side=left]:w-72">
                            <SheetTitle className="sr-only">Menu</SheetTitle>
                            <nav aria-label="Main" className="mt-6 space-y-4 text-sm">
                                {ENTRIES.map(entry => {
                                    if (entry.kind === 'link' && !entry.drawerGroup) {
                                        return (
                                            <Link
                                                key={entry.href}
                                                href={entry.href}
                                                aria-current={current(entry.href)}
                                                onClick={() => setOpen(false)}
                                                className={`block py-1 ${linkTone(entry.href)}`}
                                            >
                                                {entry.label}
                                            </Link>
                                        )
                                    }
                                    const heading = entry.kind === 'group' ? entry.group.label : entry.drawerGroup!
                                    const items: NavLink[] = entry.kind === 'group' ? entry.group.sections.flat() : [{href: entry.href, label: entry.label}]
                                    return (
                                        <div key={heading}>
                                            <div className="mb-1 text-xs font-medium text-muted-foreground">{heading}</div>
                                            <div className="space-y-0.5 pl-2.5">
                                                {items.map(item => {
                                                    const n = badgeCount(item.badge)
                                                    return (
                                                        <Link
                                                            key={item.href}
                                                            href={item.href}
                                                            aria-current={current(item.href)}
                                                            onClick={() => setOpen(false)}
                                                            className={`flex items-center justify-between py-1.5 ${linkTone(item.href)}`}
                                                        >
                                                            <span>{item.label}</span>
                                                            {n > 0 && <CountPill count={n} />}
                                                        </Link>
                                                    )
                                                })}
                                            </div>
                                        </div>
                                    )
                                })}
                                {api && (
                                    <a href={api} target="_blank" rel="noopener" onClick={() => setOpen(false)} className="block border-t pt-3 hover:text-primary">
                                        API <Jump />
                                    </a>
                                )}
                            </nav>
                        </SheetContent>
                    </Sheet>
                    <Link href="/" className="flex items-center gap-2">
                        <img src={logo.src} width={18} height={18} alt="" />
                        <span className="text-[16px] font-bold tracking-tight">
                            Numen<span className="font-normal text-muted-foreground"> Explorer</span>
                        </span>
                    </Link>
                </div>
                <NavigationMenu.Root aria-label="Main" delay={80} closeDelay={120} className="hidden lg:block">
                    <NavigationMenu.List className="flex items-center gap-3.5 text-[13px] xl:gap-5 xl:text-sm">
                        {ENTRIES.map(entry => {
                            if (entry.kind === 'link') {
                                return (
                                    <NavigationMenu.Item key={entry.href}>
                                        <NavigationMenu.Link active={entry.href === path} render={<Link href={entry.href} />} className={`whitespace-nowrap ${linkTone(entry.href)}`}>
                                            {entry.label}
                                        </NavigationMenu.Link>
                                    </NavigationMenu.Item>
                                )
                            }
                            const {group} = entry
                            const active = groupMatches(path, group)
                            const n = badgeCount(group.badge)
                            return (
                                <NavigationMenu.Item key={group.label} value={group.label}>
                                    <NavigationMenu.Trigger
                                        data-active={active || undefined}
                                        className={cn(
                                            'inline-flex cursor-pointer items-center gap-1 whitespace-nowrap outline-none hover:text-primary focus-visible:text-primary data-popup-open:text-primary [&[data-popup-open]_svg]:rotate-180',
                                            active && 'font-medium text-primary'
                                        )}
                                    >
                                        <span>{group.label}</span>
                                        {n > 0 && <CountPill count={n} />}
                                        <ChevronDown className="size-3.5 shrink-0 text-muted-foreground transition-transform duration-150" />
                                    </NavigationMenu.Trigger>
                                    <NavigationMenu.Content className="min-w-44 p-1">
                                        {group.sections.map((sec, si) => (
                                            <Fragment key={si}>
                                                {si > 0 && <div role="separator" className="-mx-1 my-1 h-px bg-border" />}
                                                {sec.map(item => {
                                                    const itemActive = matches(path, item.href)
                                                    const itemCount = badgeCount(item.badge)
                                                    return (
                                                        <NavigationMenu.Link
                                                            key={item.href}
                                                            closeOnClick
                                                            active={item.href === path}
                                                            render={<Link href={item.href} />}
                                                            className={cn(
                                                                'flex w-full cursor-pointer items-center justify-between gap-4 rounded-md px-2.5 py-1.5 text-[13px] leading-snug whitespace-nowrap outline-none transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:bg-accent focus-visible:text-accent-foreground',
                                                                itemActive && 'bg-primary/8 font-medium text-primary hover:bg-primary/12 hover:text-primary focus-visible:bg-primary/12 focus-visible:text-primary'
                                                            )}
                                                        >
                                                            <span>{item.label}</span>
                                                            {(itemCount > 0 || itemActive) && (
                                                                <span className="flex items-center gap-1.5">
                                                                    {itemCount > 0 && <CountPill count={itemCount} />}
                                                                    {itemActive && <Check className="size-3.5 text-primary" />}
                                                                </span>
                                                            )}
                                                        </NavigationMenu.Link>
                                                    )
                                                })}
                                            </Fragment>
                                        ))}
                                    </NavigationMenu.Content>
                                </NavigationMenu.Item>
                            )
                        })}
                        {api && (
                            <NavigationMenu.Item>
                                <NavigationMenu.Link href={api} target="_blank" rel="noopener" className="whitespace-nowrap hover:text-primary">
                                    API <Jump />
                                </NavigationMenu.Link>
                            </NavigationMenu.Item>
                        )}
                    </NavigationMenu.List>
                    <NavigationMenu.Portal>
                        <NavigationMenu.Positioner
                            align="start"
                            sideOffset={8}
                            collisionPadding={12}
                            className="z-50 h-(--positioner-height) w-(--positioner-width) max-w-(--available-width) transition-[top,left,right,bottom] duration-150 ease-out before:absolute before:content-[''] data-instant:transition-none data-[side=bottom]:before:inset-x-0 data-[side=bottom]:before:-top-2 data-[side=bottom]:before:h-2"
                        >
                            <NavigationMenu.Popup
                                render={<div />}
                                data-slot="nav-popup"
                                className="relative h-(--popup-height) w-(--popup-width) origin-(--transform-origin) rounded-lg border bg-popover text-popover-foreground shadow-lg outline-none transition-[opacity,transform,width,height] duration-150 ease-out data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0"
                            >
                                <NavigationMenu.Viewport className="relative h-full w-full overflow-hidden" />
                            </NavigationMenu.Popup>
                        </NavigationMenu.Positioner>
                    </NavigationMenu.Portal>
                </NavigationMenu.Root>
                {chain && (
                    <Tip text={chain}>
                        <Badge variant="outline" className="ml-auto min-w-0 shrink truncate bg-background px-2 py-1 text-xs text-muted-foreground">
                            {chain}
                        </Badge>
                    </Tip>
                )}
            </div>
        </header>
    )
}
