import {ChevronLeftIcon, ChevronRightIcon} from 'lucide-react'
import {cn} from 'cn'
import {Tip} from '@/components/Tip'
import {buttonVariants} from '@/components/ui/button'
import {Pagination, PaginationContent, PaginationItem, PaginationNext, PaginationPrevious} from '@/components/ui/pagination'

export interface PrevNextNavProps {
    label: string
    prevHref: string | null
    nextHref: string | null
    prevTip: string
    nextTip: string
    className?: string
}

function Step({dir, href, tip}: {dir: 'prev' | 'next'; href: string | null; tip: string}) {
    const align = dir === 'next' ? 'end' : 'center'
    if (href) {
        const LinkEl = dir === 'prev' ? PaginationPrevious : PaginationNext
        return (
            <Tip text={tip} align={align}>
                <LinkEl href={href} aria-label={tip} />
            </Tip>
        )
    }
    return (
        <Tip text={tip} align={align}>
            <span
                role="link"
                aria-disabled="true"
                aria-label={tip}
                className={cn(
                    buttonVariants({variant: 'ghost', size: 'default'}),
                    'cursor-default opacity-50 hover:bg-transparent hover:text-foreground',
                    dir === 'prev' ? 'pl-1.5!' : 'pr-1.5!'
                )}
            >
                {dir === 'prev' ? (
                    <>
                        <ChevronLeftIcon data-icon="inline-start" />
                        <span className="hidden sm:block">Previous</span>
                    </>
                ) : (
                    <>
                        <span className="hidden sm:block">Next</span>
                        <ChevronRightIcon data-icon="inline-end" />
                    </>
                )}
            </span>
        </Tip>
    )
}

export function PrevNextNav({label, prevHref, nextHref, prevTip, nextTip, className}: PrevNextNavProps) {
    return (
        <Pagination aria-label={label} className={cn('mr-0 ml-auto w-auto', className)}>
            <PaginationContent>
                <PaginationItem>
                    <Step dir="prev" href={prevHref} tip={prevTip} />
                </PaginationItem>
                <PaginationItem>
                    <Step dir="next" href={nextHref} tip={nextTip} />
                </PaginationItem>
            </PaginationContent>
        </Pagination>
    )
}
