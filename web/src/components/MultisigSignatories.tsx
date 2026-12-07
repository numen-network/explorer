'use client'

import {useState} from 'react'
import {Check} from 'lucide-react'
import AccountLink from '@/components/AccountLink'
import type {AccountRef} from '@/lib/gql'
import {fmtInt} from '@/lib/format'

const COLLAPSE_AT = 12

export function MultisigSignatories({
    entries,
    open,
}: {
    entries: {id: string; addr: string; acc: AccountRef; approved: boolean}[]
    open: boolean
}) {
    const [expanded, setExpanded] = useState(false)
    const overflow = entries.length > COLLAPSE_AT
    const shown = overflow && !expanded ? entries.slice(0, COLLAPSE_AT) : entries

    return (
        <div>
            <div className="divide-y border-t text-sm">
                {shown.map(entry => (
                    <div key={entry.id} className="flex items-center justify-between gap-3 py-2.5">
                        <AccountLink addr={entry.addr} acc={entry.acc} className="min-w-0" />
                        {entry.approved ? (
                            <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-good">
                                Approved
                                <Check className="size-3.5" strokeWidth={2.2} aria-hidden />
                            </span>
                        ) : (
                            <span className="shrink-0 text-xs text-muted-foreground">{open ? 'Not yet' : 'Not signed'}</span>
                        )}
                    </div>
                ))}
            </div>
            {overflow && (
                <button
                    type="button"
                    onClick={() => setExpanded(v => !v)}
                    className="mt-1 cursor-pointer text-xs font-medium text-primary hover:underline"
                >
                    {expanded ? 'Show fewer signatories' : `Show all ${fmtInt(entries.length)} signatories`}
                </button>
            )}
        </div>
    )
}
