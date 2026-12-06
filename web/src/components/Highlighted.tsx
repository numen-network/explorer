import {Fragment} from 'react'
import {highlightRuns} from '@/lib/search'

export default function Highlighted({text, query}: {text: string; query: string}) {
    return (
        <>
            {highlightRuns(text, query).map((run, i) =>
                run.match ? (
                    <mark key={i} className="rounded-[3px] bg-warn-soft px-0.5 text-foreground">
                        {run.text}
                    </mark>
                ) : (
                    <Fragment key={i}>{run.text}</Fragment>
                )
            )}
        </>
    )
}
