import type {ReactNode} from 'react'
import {Info} from 'lucide-react'
import CopyBtn from '@/components/CopyBtn'
import HashText from '@/components/HashText'
import {Tip} from '@/components/Tip'
import {Badge} from '@/components/ui/badge'
import {Table, TableBody, TableCell, TableHead, TableHeader, TableRow} from '@/components/ui/table'
import type {Change, RuntimeDiff} from '@/lib/runtimeDiff'

const VARIANT = {Added: 'pos', Removed: 'neg', Changed: 'warn'} as const

// rows sit one step in from their section title
const INDENT = 'first:pl-9'

const NULL = <span className="text-muted-foreground">Null</span>

export function DiffChangeBadge({change}: {change: Change}) {
    return <Badge variant={VARIANT[change]}>{change}</Badge>
}

export function DiffName({name, doc}: {name: string; doc?: string}) {
    return (
        <>
            <div className="wrap-anywhere whitespace-normal">{name}</div>
            {doc && <div className="mt-0.5 text-xs whitespace-normal text-muted-foreground">{doc}</div>}
        </>
    )
}

export function DiffValue({value}: {value: ReactNode}) {
    return <div className="wrap-anywhere whitespace-normal">{value ?? NULL}</div>
}

export function CodeHash({hash}: {hash: string}) {
    return (
        <span className="inline-flex items-center gap-1">
            <HashText hash={hash} />
            <CopyBtn text={hash} />
        </span>
    )
}

export function InterfaceOnlyTip({className}: {className?: string}) {
    return (
        <Tip text="Compared from runtime metadata. Changes to logic or permissions don't show up here.">
            <span className={className ?? 'inline-flex w-fit items-center gap-1 text-xs text-muted-foreground'}>
                <Info className="size-3.5" />
                Interface changes only
            </span>
        </Tip>
    )
}

// same column widths on every table, so they line up down the panel
export function DiffSection({title, head, rows}: {title: string; head: [string, string, string]; rows: ReactNode[][]}) {
    return (
        <section className="border-b pt-5 last:border-b-0">
            <h3 className="mb-2 px-5 text-sm font-semibold">{title}</h3>
            <Table className="min-w-[680px] table-fixed">
                <colgroup>
                    <col />
                    <col className="w-[170px]" />
                    <col className="w-[190px]" />
                </colgroup>
                <TableHeader>
                    <TableRow className="hover:bg-transparent">
                        {head.map((h, i) => (
                            <TableHead key={h} className={i === 0 ? INDENT : undefined}>
                                {h}
                            </TableHead>
                        ))}
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {rows.length === 0 ? (
                        <TableRow>
                            <TableCell colSpan={3} className={`text-muted-foreground ${INDENT}`}>
                                No changes
                            </TableCell>
                        </TableRow>
                    ) : (
                        rows.map((cells, i) => (
                            <TableRow key={i}>
                                {cells.map((cell, j) => (
                                    <TableCell key={j} className={j === 0 ? INDENT : undefined}>
                                        {cell}
                                    </TableCell>
                                ))}
                            </TableRow>
                        ))
                    )}
                </TableBody>
            </Table>
        </section>
    )
}

export function RuntimeDiffSections({diff, hideEmpty = false}: {diff: RuntimeDiff; hideEmpty?: boolean}) {
    const sections = [
        {
            title: 'Constants',
            head: ['Constant', 'Previous', 'New Value'] as [string, string, string],
            rows: diff.constants.map(c => [<DiffName key="n" name={c.name} doc={c.doc} />, <DiffValue key="p" value={c.previous} />, <DiffValue key="v" value={c.next} />]),
        },
        {
            title: 'Pallets',
            head: ['Pallet', 'Change', 'Calls'] as [string, string, string],
            rows: diff.pallets.map(p => [<DiffName key="n" name={p.name} />, <DiffChangeBadge key="c" change={p.change} />, p.calls]),
        },
        {
            title: 'Calls',
            head: ['Call', 'Change', 'Arguments'] as [string, string, string],
            rows: diff.calls.map(c => [<DiffName key="n" name={c.name} doc={c.doc} />, <DiffChangeBadge key="c" change={c.change} />, <DiffValue key="a" value={c.args.join(', ') || '—'} />]),
        },
    ]
    const visible = hideEmpty ? sections.filter(s => s.rows.length > 0) : sections
    if (visible.length === 0) {
        return <div className="px-5 py-4 text-sm text-muted-foreground">No interface changes</div>
    }
    return (
        <>
            {visible.map(s => (
                <DiffSection key={s.title} title={s.title} head={s.head} rows={s.rows} />
            ))}
        </>
    )
}
