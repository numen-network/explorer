'use client'

import {Jump} from '@/components/links'
import {Tip} from '@/components/Tip'
import {Badge} from '@/components/ui/badge'
import type {WellKnown} from '@/lib/config'
import {PROJECT_WEBSITE_TIP, PUBLIC_NAME_TIP, safeWebUrl} from '@/lib/tokenProfile'

export default function ContractTags({known}: {known: WellKnown}) {
    const site = safeWebUrl(known.website)
    return (
        <>
            <Tip text={PUBLIC_NAME_TIP}>
                <Badge variant="primary">{known.label}</Badge>
            </Tip>
            {known.project &&
                (site ? (
                    <Tip text={PROJECT_WEBSITE_TIP}>
                        <Badge
                            variant="idle"
                            className="inline-flex items-center gap-1 bg-card font-medium text-primary hover:border-primary/40 hover:underline"
                            render={<a href={site} target="_blank" rel="noopener noreferrer" />}
                        >
                            {known.project} <Jump />
                        </Badge>
                    </Tip>
                ) : (
                    <Badge variant="idle" className="bg-card font-normal">
                        {known.project}
                    </Badge>
                ))}
        </>
    )
}
