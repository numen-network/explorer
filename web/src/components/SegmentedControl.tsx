import Link from '@/components/Link'
import {cn} from 'cn'
import {TabsList, TabsTrigger} from '@/components/ui/tabs'

const STRIP =
    'flex h-auto min-h-8 w-fit max-w-full flex-wrap items-center justify-center gap-1 rounded-lg border bg-card p-0.5 group-data-horizontal/tabs:h-auto group-data-horizontal/tabs:min-h-8 in-[.overflow-x-auto]:max-w-none in-[.overflow-x-auto]:flex-nowrap'
// a hidden medium-weight copy of the label reserves each option's picked width
const ITEM =
    'relative inline-flex h-6.5 max-w-full flex-1 flex-col items-center gap-0 justify-center rounded-lg px-2.5 py-0 text-sm font-normal whitespace-nowrap text-muted-foreground transition-all before:invisible before:h-0 before:overflow-hidden before:font-medium before:select-none before:content-[attr(data-label)] hover:text-primary focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-1 focus-visible:outline-ring data-active:bg-primary/8 data-active:font-medium data-active:text-primary'
const SM = {strip: 'min-h-6 group-data-horizontal/tabs:min-h-6 rounded-md', item: 'h-4.5 rounded-[5px] px-2 text-xs'}

export interface SegmentLink {
    label: string
    href: string
    active: boolean
}

type Props = {size?: 'default' | 'sm'; className?: string} & ({options: SegmentLink[]; 'aria-label': string} | {options: [value: string, label: string][]})

// picks one of a few options and applies it right away. options with an href
// are links that rewrite the url and keep the scroll, value pairs trigger the
// shadcn Tabs root around the control to switch panels already on the page.
// sm sits beside content rather than among the filter controls
export default function SegmentedControl(props: Props) {
    const sm = props.size === 'sm'
    const strip = cn(STRIP, sm && SM.strip, props.className)
    const item = cn(ITEM, sm && SM.item)
    if ('aria-label' in props) {
        return (
            <nav aria-label={props['aria-label']} className={strip}>
                {props.options.map(o => (
                    <Link key={o.href} href={o.href} scroll={false} aria-current={o.active ? 'page' : undefined} data-active={o.active} data-label={o.label} className={item}>
                        {o.label}
                    </Link>
                ))}
            </nav>
        )
    }
    return (
        <TabsList activateOnFocus className={strip}>
            {props.options.map(([value, label]) => (
                <TabsTrigger key={value} value={value} data-label={label} className={cn(item, 'border-0 group-data-[variant=default]/tabs-list:data-active:shadow-none')}>
                    {label}
                </TabsTrigger>
            ))}
        </TabsList>
    )
}
