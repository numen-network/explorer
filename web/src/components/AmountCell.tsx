'use client'

import Approx from '@/components/Approx'
import {Tip} from '@/components/Tip'
import type {ChainProps} from '@/lib/chain'
import {approxParts, fmtBalance, signOf} from '@/lib/format'

export function AmountCell({planck, chain, breakable, showSymbol = true, move}: {planck: string | bigint; chain: ChainProps; breakable?: boolean; showSymbol?: boolean; move?: boolean}) {
    const symbol = showSymbol ? chain.symbol : undefined
    const {exact} = approxParts(planck, chain.decimals, symbol, move)
    const node = <Approx planck={planck} decimals={chain.decimals} symbol={symbol} move={move} breakable={breakable} />
    if (exact) return node
    const n = BigInt(planck)
    const sign = move || n < 0n ? signOf(n) : ''
    const full = `${sign}${fmtBalance(n < 0n ? -n : n, chain.decimals, chain.symbol)}`
    return (
        <Tip text={full}>
            <span>{node}</span>
        </Tip>
    )
}
