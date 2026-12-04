'use client'

import {cn} from 'cn'
import {EvmAddrLink} from '@/components/links'
import PairBadge from '@/components/PairBadge'
import TokenIcon from '@/components/TokenIcon'
import {Badge} from '@/components/ui/badge'
import type {ChainProps} from '@/lib/chain'
import type {ContractTokenRef} from '@/lib/contractRankings'

export default function ContractLabel({
    address,
    token,
    chain,
    full = false,
}: {
    address: string
    token?: ContractTokenRef | null
    chain: ChainProps
    full?: boolean
}) {
    const isNative = address === chain.nativeErc20
    const isPair = token != null && token.token0 != null && token.token1 != null
    const tokenTag = !isPair ? (token?.symbol ?? token?.name ?? null) : null
    const badgeFit = full ? 'shrink-0' : 'min-w-0 truncate'
    return (
        <span className={cn('inline-flex max-w-full min-w-0 items-center gap-x-1.5 gap-y-0.5 align-top', full && 'flex-wrap')}>
            <EvmAddrLink addr={address} full={full} />
            {isNative ? (
                <Badge variant="idle" className={cn('font-normal', badgeFit)}>
                    {chain.symbol} (native)
                </Badge>
            ) : isPair ? (
                <PairBadge token={token} className={badgeFit} />
            ) : tokenTag ? (
                <Badge variant="idle" className={cn('max-w-32 truncate font-normal', badgeFit)}>
                    <TokenIcon addr={address} />
                    {tokenTag}
                </Badge>
            ) : null}
        </span>
    )
}
