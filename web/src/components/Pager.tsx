'use client'
import {useId, useState} from 'react'
import {useRouter} from 'next/navigation'
import * as pagination from '@zag-js/pagination'
import {normalizeProps, useMachine} from '@zag-js/react'
import {ChevronsLeft, ChevronsRight, Ellipsis} from 'lucide-react'
import {cn} from 'cn'
import Dropdown from '@/components/Dropdown'
import {Input} from '@/components/ui/input'
import {Label} from '@/components/ui/label'
import {Pagination, PaginationContent, PaginationItem, PaginationLink, PaginationNext, PaginationPrevious} from '@/components/ui/pagination'
import {Tip} from '@/components/Tip'
import {fmtCount, fmtInt} from '@/lib/format'
import {MAX_LIST_ROWS, PAGE_SIZES, type Paging} from '@/lib/paging'

interface Props {
    paging: Paging
    total: number
    href: string
    maxRows?: number
    onPageChange?: (paging: Paging) => void
    className?: string
}

const JUMP = 5
const off = 'pointer-events-none opacity-50'
const ACTIVE = 'border-primary bg-primary bg-clip-border text-primary-foreground hover:bg-primary hover:text-primary-foreground'

// px at text-sm, kept in step with the classes below
const ARROWS = {icon: 68, label: 173}
const LINK = {min: 32, inset: 14, digit: 9}
const GAP = 2
const OVERHANG = 6
const slot = (p: pagination.Api['pages'][number]) => (p.type === 'page' ? Math.max(LINK.min, LINK.inset + LINK.digit * String(p.value).length) : LINK.min)
const span = ({pages}: pagination.Api, arrows: number) => pages.reduce((px, p) => px + GAP + slot(p), arrows + GAP - OVERHANG)

// the url is the state unless onPageChange owns it in memory, the machines only lay out the page windows and their aria
export default function Pager({paging: {page, size}, total, href, maxRows = MAX_LIST_ROWS, onPageChange, className = 'mt-3'}: Props) {
    const router = useRouter()
    const [goto, setGoto] = useState('')
    const url = (p: number, s: number) => {
        const [path, query] = href.split('?')
        const q = new URLSearchParams(query)
        q.set('page', String(p))
        q.set('size', String(s))
        return `${path}?${q}`
    }
    const go = (p: number, s: number) => {
        if (onPageChange) onPageChange({page: p, size: s, offset: (p - 1) * s})
        else router.push(url(p, s), {scroll: false})
    }
    const navClick = (p: number, disabled = false) =>
        onPageChange
            ? (e: React.MouseEvent<HTMLAnchorElement>) => {
                  e.preventDefault()
                  if (!disabled) go(p, size)
              }
            : undefined
    const capped = Number.isFinite(maxRows) && total > maxRows
    const shown = capped ? maxRows : total
    const totalPages = Math.max(1, Math.ceil(shown / size))
    const clamped = Math.min(Math.max(page, 1), totalPages)
    const prevPage = page > 1 ? Math.min(page - 1, totalPages) : null
    const nextPage = page < totalPages ? page + 1 : null
    const props = {count: Math.max(shown, 1), pageSize: size, page: clamped, type: 'link', getPageUrl: d => url(d.page, d.pageSize)} satisfies Partial<pagination.Props>
    const api = pagination.connect(useMachine(pagination.machine, {...props, id: useId(), siblingCount: 2}), normalizeProps)
    const narrow = pagination.connect(useMachine(pagination.machine, {...props, id: useId(), siblingCount: 0}), normalizeProps)
    const narrowest = pagination.connect(useMachine(pagination.machine, {...props, id: useId(), siblingCount: 0, boundaryCount: 0}), normalizeProps)
    const jump = () => {
        const raw = goto.trim()
        if (!raw) return
        const n = Math.min(api.totalPages, Math.max(1, Math.floor(Number(raw))))
        if (!n) return
        setGoto('')
        go(n, size)
    }
    // a container query can't read a custom property, so every set of widths gets rules of its own
    const widths = [span(api, ARROWS.label), span(narrow, ARROWS.label), span(narrow, ARROWS.icon)]
    const fit = widths.join('-')
    const swap = (px: number, media: string, hide: number, show: number) =>
        `@container (width < ${px / 16}rem) { @media ${media} { [data-fit="${fit}"] [data-slots="${hide}"] { display: none } [data-fit="${fit}"] [data-slots="${show}"] { display: list-item } } }`
    // slots keep their nodes, so a sliding window changes the numbers under the accent instead of fading it through a neighbour
    const slots = ({pages, totalPages, getItemProps}: pagination.Api, n: number, hide: string) => {
        const current = pages.findIndex(p => p.type === 'page' && p.value === clamped)
        return pages.map((p, i) => {
            if (p.type === 'page') {
                const active = p.value === page
                return (
                    <PaginationItem key={i} className={hide} data-slots={n}>
                        <PaginationLink
                            {...getItemProps(p)}
                            aria-current={active ? 'page' : undefined}
                            data-selected={active ? '' : undefined}
                            href={url(p.value, size)}
                            rel="nofollow"
                            scroll={false}
                            onClick={navClick(p.value)}
                            isActive={active}
                            size="default"
                            className={cn('min-w-8 px-1.5 transition-none', active && ACTIVE)}
                        >
                            {p.value}
                        </PaginationLink>
                    </PaginationItem>
                )
            }
            const back = i < current
            const target = back ? Math.max(1, clamped - JUMP) : Math.min(totalPages, clamped + JUMP)
            const label = `${back ? 'Previous' : 'Next'} ${fmtCount(JUMP, 'page')}`
            const Arrows = back ? ChevronsLeft : ChevronsRight
            return (
                <PaginationItem key={i} className={hide} data-slots={n}>
                    <Tip text={label}>
                        <PaginationLink href={url(target, size)} rel="nofollow" scroll={false} onClick={navClick(target)} aria-label={label}>
                            <Ellipsis className="group-hover/button:hidden" />
                            <Arrows className="hidden group-hover/button:block" />
                        </PaginationLink>
                    </Tip>
                </PaginationItem>
            )
        })
    }
    return (
        <Pagination className={cn('@container flex-wrap items-center justify-end gap-x-4 gap-y-2', className)} {...api.getRootProps()} data-fit={fit}>
            <PaginationContent className="-mr-1.5">
                <style href={fit} precedence="pager">
                    {swap(widths[0], '(width >= 48rem)', 9, 5) + swap(widths[1], '(width >= 40rem)', 5, 3) + swap(widths[2], '(width < 40rem)', 5, 3)}
                </style>
                <PaginationItem>
                    <PaginationPrevious {...api.getPrevTriggerProps()} data-disabled={prevPage === null ? '' : undefined} href={url(prevPage ?? 1, size)} rel="nofollow" scroll={false} onClick={navClick(prevPage ?? 1, prevPage === null)} aria-disabled={prevPage === null} className={cn(prevPage === null && off)} />
                </PaginationItem>
                {slots(narrowest, 3, 'hidden')}
                {slots(narrow, 5, 'md:hidden')}
                {slots(api, 9, 'max-md:hidden')}
                <PaginationItem>
                    <PaginationNext {...api.getNextTriggerProps()} data-disabled={nextPage === null ? '' : undefined} href={url(nextPage ?? totalPages, size)} rel="nofollow" scroll={false} onClick={navClick(nextPage ?? totalPages, nextPage === null)} aria-disabled={nextPage === null} className={cn(nextPage === null && off)} />
                </PaginationItem>
            </PaginationContent>
            {capped && <span className="text-xs text-muted-foreground">Latest {fmtInt(maxRows)}</span>}
            <Dropdown label="Rows per page" value={String(size)} options={PAGE_SIZES.map(n => ({value: String(n), label: `${n} / page`}))} onChange={v => go(1, Number(v))} />
            <Label className="font-normal">
                Go to page
                <Input value={goto} onChange={e => setGoto(e.target.value)} inputMode="numeric" pattern="[0-9]*" className="min-w-16 bg-card text-center" style={{width: `calc(${String(api.totalPages).length + 1}ch + 1.25rem + 2px)`}} onKeyDown={e => e.key === 'Enter' && jump()} />
            </Label>
        </Pagination>
    )
}
