'use client'
import Link from 'next/link'
import {usePathname} from 'next/navigation'
import {useState} from 'react'
import {Menu} from 'lucide-react'
import logo from '@/app/icon.svg'
import {Jump} from '@/components/links'
import {Tip} from '@/components/Tip'
import {Badge} from '@/components/ui/badge'
import {Button} from '@/components/ui/button'
import {Sheet, SheetContent, SheetTitle, SheetTrigger} from '@/components/ui/sheet'

const ITEMS: [string, string][] = [
    ['/', 'Home'],
    ['/blocks', 'Blocks'],
    ['/transfers', 'Transfers'],
    ['/extrinsics', 'Extrinsics'],
    ['/txs', 'EVM Txs'],
    ['/events', 'Events'],
    ['/accounts', 'Accounts'],
    ['/people', 'People'],
    ['/tokens', 'Tokens'],
    ['/contracts', 'Contracts'],
    ['/governance', 'Governance'],
    ['/validators', 'Validators'],
    ['/miners', 'Miners'],
    ['/charts', 'Charts'],
]

export default function Nav({chain, api}: {chain: string; api?: string}) {
    const path = usePathname()
    const [open, setOpen] = useState(false)
    const tone = (href: string) => ((href === '/' ? path === '/' : path.startsWith(href)) ? 'font-medium text-primary' : 'hover:text-primary')
    const current = (href: string) => (href === path ? 'page' : undefined)
    return (
        <header className="border-b bg-card">
            <div className="mx-auto flex h-14 max-w-[1400px] items-center gap-4 px-6 2xl:gap-7">
                <div className="flex shrink-0 items-center gap-1">
                    <Sheet open={open} onOpenChange={setOpen}>
                        <SheetTrigger render={<Button variant="ghost" size="icon" aria-label="Menu" className="-ml-2 size-9 hover:bg-transparent xl:hidden" />}>
                            <Menu className="size-5" />
                        </SheetTrigger>
                        <SheetContent side="left" aria-describedby={undefined} className="gap-0 overflow-y-auto bg-card p-6 data-[side=left]:w-72">
                            <SheetTitle className="sr-only">Menu</SheetTitle>
                            <nav aria-label="Main" className="mt-6 text-sm">
                                {ITEMS.map(([href, label]) => (
                                    <Link key={href} href={href} aria-current={current(href)} onClick={() => setOpen(false)} className={`block py-2 ${tone(href)}`}>
                                        {label}
                                    </Link>
                                ))}
                                {api && (
                                    <a href={api} target="_blank" rel="noopener" onClick={() => setOpen(false)} className="block py-2 hover:text-primary">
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
                {/* the labels fit beside the brand only on a wide screen,
                    so narrower screens tuck them behind the burger */}
                <nav aria-label="Main" className="hidden items-center gap-2.5 text-[13px] xl:flex 2xl:gap-5 2xl:text-sm">
                    {ITEMS.map(([href, label]) => (
                        <Link key={href} href={href} aria-current={current(href)} className={`whitespace-nowrap ${tone(href)}`}>
                            {label}
                        </Link>
                    ))}
                    {api && (
                        <a href={api} target="_blank" rel="noopener" className="whitespace-nowrap hover:text-primary">
                            API <Jump />
                        </a>
                    )}
                </nav>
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
