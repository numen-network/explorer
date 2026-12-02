import ClampedText from '@/components/ClampedText'
import CopyBtn from '@/components/CopyBtn'
import DownloadBtn from '@/components/DownloadBtn'
import HashText from '@/components/HashText'
import type {RemarkNote} from '@/lib/args'
import {fmtCount} from '@/lib/format'

export function NoteItem({note}: {note: RemarkNote}) {
    if (note.kind === 'text') {
        if (note.full) return <ClampedText text={note.text} bytes={note.bytes} full={note.full} />
        return <div className="max-h-48 overflow-y-auto font-sans whitespace-pre-wrap wrap-anywhere">{note.text}</div>
    }
    if (note.download) {
        return (
            <>
                <HashText hash={note.hex} /> <span className="text-xs text-muted-foreground">({fmtCount(note.bytes, 'byte')})</span>
                <DownloadBtn href={note.download} />
            </>
        )
    }
    return (
        <>
            <HashText hash={note.hex} full />
            <CopyBtn text={note.hex} />
        </>
    )
}

export function RemarkNotes({notes}: {notes: RemarkNote[]}) {
    if (notes.length === 1) return <NoteItem note={notes[0]} />
    return (
        <div className="divide-y">
            {notes.map(note => (
                <div key={note.id} className="py-1.5 first:pt-0 last:pb-0">
                    <NoteItem note={note} />
                </div>
            ))}
        </div>
    )
}
