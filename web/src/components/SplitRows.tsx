import {Children, type ReactNode} from 'react'
import {cn} from 'cn'
import {Card} from '@/components/ui/card'

// rows never shrink below their widest part, so the card scrolls sideways instead
export function SplitRows({children, empty = 'None'}: {children: ReactNode; empty?: ReactNode}) {
    const hasRows = Children.toArray(children).length > 0
    return (
        <Card size="flush">
            {hasRows ? (
                <div className="overflow-x-auto">
                    <div className="min-w-min divide-y whitespace-nowrap">{children}</div>
                </div>
            ) : (
                <div className="px-5 py-5 text-sm text-muted-foreground">{empty}</div>
            )}
        </Card>
    )
}

export function SplitRow({lead, children, className}: {lead: ReactNode; children: ReactNode; className?: string}) {
    return (
        <div className={cn('flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 px-5 py-2.5 text-sm', className)}>
            <div className="flex items-center gap-3">{lead}</div>
            <div className="flex items-center gap-3">{children}</div>
        </div>
    )
}
