'use client'

import Link from '@/components/Link'
import {useMemo} from 'react'
import Approx from '@/components/Approx'
import {columnsFor, DataTable} from '@/components/DataTable'
import {NONE} from '@/components/Detail'
import HelpTip from '@/components/HelpTip'
import {BlockLink, EvmAddrLink} from '@/components/links'
import {LIQUIDITY_TIP, LP_HOLDERS_TIP, PoolRateText, RATE_TIP, ReserveAmount} from '@/components/PoolRate'
import ShareBar from '@/components/ShareBar'
import TokenIcon from '@/components/TokenIcon'
import {fmtInt} from '@/lib/format'
import type {EvmActivity, TokenRow} from '@/lib/gql'
import {isPairToken, pairSides, poolRate} from '@/lib/poolRatio'

export interface Holder {
    id: string
    address: string
    balance: string
    rank?: number
    activity: EvmActivity
}

const hcol = columnsFor<Holder>()

export function HoldersTable({rows, offset, supply, decimals, symbol}: {rows: Holder[]; offset: number; supply: string | null; decimals: number; symbol?: string}) {
    const columns = useMemo(
        () =>
            hcol.columns([
                hcol.display({id: 'rank', header: '#', meta: {cellClassName: 'font-mono text-muted-foreground'}, cell: ({row}) => fmtInt(row.original.rank ?? offset + row.index + 1)}),
                hcol.display({id: 'address', header: 'Address', meta: {className: 'w-full'}, cell: ({row}) => <EvmAddrLink addr={row.original.address} full />}),
                hcol.display({id: 'balance', header: 'Balance', meta: {align: 'right', cellClassName: 'font-mono'}, cell: ({row}) => <Approx planck={row.original.balance} decimals={decimals} symbol={symbol} />}),
                hcol.display({id: 'share', header: 'Share', meta: {align: 'right'}, cell: ({row}) => <ShareBar part={row.original.balance} whole={supply} />}),
                hcol.display({id: 'txs', header: 'Transactions', meta: {align: 'right', cellClassName: 'font-mono'}, cell: ({row}) => fmtInt(row.original.activity.txCount)}),
                hcol.display({id: 'first', header: 'First seen', meta: {align: 'right'}, cell: ({row}) => <BlockLink height={row.original.activity.firstSeenBlock} />}),
                hcol.display({id: 'last', header: 'Last active', meta: {align: 'right'}, cell: ({row}) => row.original.activity.lastActiveBlock != null && <BlockLink height={row.original.activity.lastActiveBlock} />}),
            ]),
        [offset, supply, decimals, symbol]
    )
    return <DataTable columns={columns} rows={rows} empty="No Data" getRowId={h => h.id} />
}

export interface PoolRow {
    pair: TokenRow
    swaps: number
    quoteHref: string
}

const pcol = columnsFor<PoolRow>()

export function PoolsTable({rows, tokenAddress}: {rows: PoolRow[]; tokenAddress: string}) {
    const columns = useMemo(
        () =>
            pcol.columns([
                pcol.display({
                    id: 'pair',
                    header: 'Trading Pair',
                    cell: ({row}) => {
                        const p = row.original.pair
                        if (!isPairToken(p)) return NONE
                        const {base, quote} = pairSides(p, tokenAddress)
                        return (
                            <div className="flex flex-col gap-0.5 leading-snug">
                                <Link href={`/token/${p.id}`} className="font-medium text-primary hover:underline">
                                    <TokenIcon addr={base.address} />
                                    {base.label} / <TokenIcon addr={quote.address} />
                                    {quote.label}
                                </Link>
                                {p.symbol && <span className="text-xs text-muted-foreground">{p.symbol}</span>}
                            </div>
                        )
                    },
                }),
                pcol.display({
                    id: 'liquidity',
                    header: () => (
                        <>
                            Liquidity
                            <HelpTip text={LIQUIDITY_TIP} />
                        </>
                    ),
                    meta: {align: 'right', cellClassName: 'font-mono'},
                    cell: ({row}) => {
                        const p = row.original.pair
                        if (!isPairToken(p)) return NONE
                        const {base, quote} = pairSides(p, tokenAddress)
                        if (base.reserve == null || quote.reserve == null) return NONE
                        return (
                            <div className="flex flex-col items-end gap-0.5 leading-snug">
                                <span>
                                    <ReserveAmount planck={base.reserve} decimals={base.decimals ?? 0} tipSymbol={base.symbol ?? undefined} />{' '}
                                    <span className="text-muted-foreground">{base.label}</span>
                                </span>
                                <span>
                                    <ReserveAmount planck={quote.reserve} decimals={quote.decimals ?? 0} tipSymbol={quote.symbol ?? undefined} />{' '}
                                    <Link href={row.original.quoteHref} className="text-primary hover:underline">
                                        {quote.label}
                                    </Link>
                                </span>
                            </div>
                        )
                    },
                }),
                pcol.display({
                    id: 'rate',
                    header: () => (
                        <>
                            Exchange Rate
                            <HelpTip text={RATE_TIP} />
                        </>
                    ),
                    meta: {align: 'right', cellClassName: 'font-mono'},
                    cell: ({row}) => {
                        const p = row.original.pair
                        if (!isPairToken(p)) return NONE
                        const {base, quote} = pairSides(p, tokenAddress)
                        const fwd = poolRate(base.reserve, base.decimals, quote.reserve, quote.decimals)
                        if (!fwd) return NONE
                        const inv = poolRate(quote.reserve, quote.decimals, base.reserve, base.decimals)
                        return <PoolRateText baseLabel={base.label} quoteLabel={quote.label} rate={fwd} inverse={inv} />
                    },
                }),
                pcol.display({
                    id: 'holders',
                    header: () => (
                        <>
                            LP Holders
                            <HelpTip text={LP_HOLDERS_TIP} />
                        </>
                    ),
                    meta: {align: 'right', cellClassName: 'font-mono'},
                    cell: ({row}) => fmtInt(row.original.pair.holderCount),
                }),
                pcol.display({
                    id: 'swaps',
                    header: 'Swaps',
                    meta: {align: 'right', cellClassName: 'font-mono'},
                    cell: ({row}) => fmtInt(row.original.swaps),
                }),
                pcol.display({
                    id: 'contract',
                    header: 'Contract',
                    meta: {align: 'right'},
                    cell: ({row}) => <EvmAddrLink addr={row.original.pair.id} plain contract />,
                }),
            ]),
        [tokenAddress]
    )
    return <DataTable columns={columns} rows={rows} empty="No Data" getRowId={r => r.pair.id} />
}
