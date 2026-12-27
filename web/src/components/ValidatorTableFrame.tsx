import type {ReactNode} from 'react'
import ScrollStrip from '@/components/ScrollStrip'
import {Card} from '@/components/ui/card'

/** Keeps wide validator tables inside their cards with scroll controls. */
export default function ValidatorTableFrame({children}: {children: ReactNode}) {
    return (
        <Card size="flush" className="min-w-0">
            <ScrollStrip look="disc" stripClassName="*:min-w-full *:shrink-0 [&_[data-slot=table-container]]:overflow-visible">
                {children}
            </ScrollStrip>
        </Card>
    )
}
