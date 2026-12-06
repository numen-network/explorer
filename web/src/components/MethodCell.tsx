'use client'

import {NONE} from '@/components/Detail'
import {Tip} from '@/components/Tip'
import {Badge} from '@/components/ui/badge'
import type {EvmTxMethod} from '@/lib/evmCallData'

export function MethodCell({method, symbol}: {method: EvmTxMethod | undefined; symbol: string}) {
    if (!method || method.kind === 'none') return NONE
    switch (method.kind) {
        case 'call': {
            const tip = method.signature ? (method.source === '4byte' ? `${method.signature} · 4byte` : method.signature) : method.label
            return (
                <Tip text={tip}>
                    <Badge variant="primary" className="inline-block max-w-[140px] truncate align-middle font-mono">
                        {method.label}
                    </Badge>
                </Tip>
            )
        }
        case 'transfer':
            return (
                <Tip text={`Transfer ${symbol}`}>
                    <Badge variant="idle">{method.label}</Badge>
                </Tip>
            )
        case 'create':
            return <Badge variant="idle">{method.label}</Badge>
        case 'unknown':
            return (
                <Tip text={method.label}>
                    <Badge variant="idle" className="font-mono">
                        {method.label}
                    </Badge>
                </Tip>
            )
    }
}
