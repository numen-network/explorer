'use client'

import Approx from '@/components/Approx'
import {Tip} from '@/components/Tip'
import type {ChainProps} from '@/lib/chain'
import {approxParts, fmtBalance} from '@/lib/format'

export function AmountCell({planck, chain, breakable, showSymbol = true}: {planck: string | bigint; chain: ChainProps; breakable?: boolean; showSymbol?: boolean}) {
    const symbol = showSymbol ? chain.symbol : undefined
    const {exact} = approxParts(planck, chain.decimals, symbol)
    const node = <Approx planck={planck} decimals={chain.decimals} symbol={symbol} breakable={breakable} />
    return exact ? (
        node
    ) : (
        <Tip text={fmtBalance(planck, chain.decimals, chain.symbol)}>
            <span>{node}</span>
        </Tip>
    )
}
