'use client'

import CopyBtn from '@/components/CopyBtn'
import {NONE} from '@/components/Detail'
import {EvmAddrLink} from '@/components/links'
import type {DecodedValue} from '@/lib/evmCallData'

export function EvmValue({value}: {value: DecodedValue}) {
    switch (value.kind) {
        case 'address':
            return (
                <>
                    <EvmAddrLink addr={value.address} full copy={false} />
                    <CopyBtn text={value.address} />
                </>
            )
        case 'scalar':
            return value.text === '' ? NONE : <span className="break-all">{value.text}</span>
        case 'list':
            if (value.items.length === 0) return <span className="text-muted-foreground">[]</span>
            return (
                <div className="space-y-1">
                    {value.items.map((item, i) => (
                        <div key={i} className="flex items-start gap-1.5">
                            <span className="shrink-0 text-dim">[{i}]</span>
                            <div className="min-w-0 flex-1">
                                <EvmValue value={item} />
                            </div>
                        </div>
                    ))}
                </div>
            )
        case 'tuple':
            if (value.fields.length === 0) return <span className="text-muted-foreground">{'{}'}</span>
            return (
                <div className="space-y-1 rounded-md border bg-background px-2.5 py-1.5">
                    {value.fields.map(([name, field], i) => (
                        <div key={`${name}-${i}`} className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                            <span className="inline-flex min-w-0 items-baseline gap-1.5">
                                <span className="text-muted-foreground wrap-anywhere">{name}</span>
                                <span className="shrink-0 text-dim">:</span>
                            </span>
                            <div className="min-w-0 grow basis-[min(100%,10rem)]">
                                <EvmValue value={field} />
                            </div>
                        </div>
                    ))}
                </div>
            )
    }
}
