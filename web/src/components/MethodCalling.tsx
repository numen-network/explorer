'use client'

import {useMemo, useState} from 'react'
import CopyBtn from '@/components/CopyBtn'
import {NONE} from '@/components/Detail'
import Dropdown, {type DropdownOption} from '@/components/Dropdown'
import {EvmValue} from '@/components/EvmValue'
import {Tip} from '@/components/Tip'
import {Badge} from '@/components/ui/badge'
import {Button} from '@/components/ui/button'
import {Table, TableBody, TableCell, TableHead, TableHeader, TableRow} from '@/components/ui/table'
import {callDataToUtf8, splitCallData, type DecodedCall} from '@/lib/evmCallData'

type RawMode = 'default' | 'utf8' | 'raw'

const RAW_MODES: DropdownOption<RawMode>[] = [
    {value: 'default', label: 'Default View'},
    {value: 'utf8', label: 'UTF-8'},
    {value: 'raw', label: 'Raw Data'},
]

export function MethodCalling({input, decoded}: {input: string; decoded: DecodedCall | null}) {
    const canDecode = decoded != null && decoded.params.length > 0
    const [showDecoded, setShowDecoded] = useState(canDecode)
    const [rawMode, setRawMode] = useState<RawMode>('default')
    const parts = useMemo(() => splitCallData(input), [input])
    const utf8 = useMemo(() => (rawMode === 'utf8' ? callDataToUtf8(input) : ''), [input, rawMode])

    return (
        <div className="w-full min-w-0 overflow-hidden rounded-lg border bg-background font-sans">
            {decoded && (
                <div className="flex flex-wrap items-center gap-2 border-b bg-card px-3 py-2 font-code text-xs leading-5 text-foreground wrap-break-word">
                    <span>{decoded.signature}</span>
                    {decoded.source === '4byte' && (
                        <Tip text="Matched by 4-byte signature database">
                            <Badge variant="idle" className="font-sans">
                                4byte
                            </Badge>
                        </Tip>
                    )}
                </div>
            )}

            {showDecoded && decoded ? (
                <div className="bg-card">
                    <Table className="text-xs">
                        <TableHeader>
                            <TableRow className="bg-background hover:bg-background">
                                <TableHead className="h-auto w-8 px-3 py-1.5 text-xs font-medium first:pl-3">#</TableHead>
                                <TableHead className="h-auto px-3 py-1.5 text-xs font-medium">Name</TableHead>
                                <TableHead className="h-auto px-3 py-1.5 text-xs font-medium">Type</TableHead>
                                <TableHead className="h-auto w-full px-3 py-1.5 text-xs font-medium last:pr-3">Data</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody className="font-code">
                            {decoded.params.map(p => (
                                <TableRow key={p.index} className="hover:bg-transparent">
                                    <TableCell className="px-3 py-2 align-top text-muted-foreground first:pl-3">{p.index}</TableCell>
                                    <TableCell className="px-3 py-2 align-top">{p.name || NONE}</TableCell>
                                    <TableCell className="px-3 py-2 align-top text-muted-foreground">{p.type}</TableCell>
                                    <TableCell className="px-3 py-2 align-top last:pr-3 sm:whitespace-normal">
                                        <EvmValue value={p.value} />
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </div>
            ) : (
                <div className="max-h-60 overflow-auto bg-card px-3 py-2.5 font-code text-xs leading-5">
                    {rawMode === 'default' && (
                        <>
                            <div className="break-all">
                                <span className="text-muted-foreground">MethodID:</span> {parts.methodId || NONE}
                            </div>
                            {parts.chunks.length > 0 && (
                                <div className="mt-1 space-y-0.5 text-muted-foreground">
                                    {parts.chunks.map((chunk, i) => (
                                        <div key={i} className="break-all">
                                            <span className="text-dim">[{i}]:</span> {chunk}
                                        </div>
                                    ))}
                                </div>
                            )}
                        </>
                    )}
                    {rawMode === 'utf8' && <div className="break-all whitespace-pre-wrap">{utf8 || NONE}</div>}
                    {rawMode === 'raw' && (
                        <div className="break-all">
                            {input}
                            <CopyBtn text={input} />
                        </div>
                    )}
                </div>
            )}

            <div className="flex flex-wrap items-center gap-2 border-t bg-background px-3 py-2">
                {showDecoded ? (
                    <Button type="button" variant="outline" size="sm" className="h-7 bg-card text-xs" onClick={() => setShowDecoded(false)}>
                        Switch Back
                    </Button>
                ) : (
                    <>
                        <Dropdown value={rawMode} options={RAW_MODES} onChange={setRawMode} label="View input as" className="h-7 text-xs" />
                        {canDecode && (
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="h-7 bg-card text-xs text-primary hover:bg-primary-soft hover:text-primary"
                                onClick={() => setShowDecoded(true)}
                            >
                                Decode
                            </Button>
                        )}
                    </>
                )}
            </div>
        </div>
    )
}
