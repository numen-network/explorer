'use client'

import Link from 'next/link'
import {useMemo, type ReactNode} from 'react'
import Approx from '@/components/Approx'
import {columnsFor, DataTable} from '@/components/DataTable'
import {NONE} from '@/components/Detail'
import HelpTip from '@/components/HelpTip'
import {BlockLink, EvmAddrLink} from '@/components/links'
import PairBadge from '@/components/PairBadge'
import {Tip} from '@/components/Tip'
import TokenIcon from '@/components/TokenIcon'
import {useTokenProfile} from '@/components/wellKnown'
import {fmtInt} from '@/lib/format'
import type {NftCollectionRow, TokenRow} from '@/lib/gql'
import {NFT_TOKEN_IDS_TIP} from '@/lib/nft'

const col = columnsFor<TokenRow>()
const nftCol = columnsFor<NftCollectionRow>()

function TokenCell({
    addr,
    href,
    name,
    symbol,
    extra,
}: {
    addr: string
    href: string
    name: string | null
    symbol: string | null
    extra?: ReactNode
}) {
    const profile = useTokenProfile(addr)
    const desc = profile?.description
    if (!desc) {
        return (
            <>
                <Link href={href} className="text-primary hover:underline">
                    <TokenIcon addr={addr} />
                    <span className="font-medium">{name ?? 'Unknown'}</span>
                    {symbol && <span className="ml-1.5 text-xs">{symbol}</span>}
                </Link>
                {extra}
            </>
        )
    }
    return (
        <div className="flex min-w-0 items-center gap-2.5">
            {profile.logo && <TokenIcon addr={addr} size="md" />}
            <div className="min-w-0 flex-1">
                <div>
                    <Link href={href} className="text-primary hover:underline">
                        <span className="font-medium">{name ?? 'Unknown'}</span>
                        {symbol && <span className="ml-1.5 text-xs">{symbol}</span>}
                    </Link>
                    {extra}
                </div>
                <Tip text={desc} align="start">
                    <p className="mt-0.5 max-w-[240px] truncate text-xs text-muted-foreground md:max-w-[280px] xl:max-w-md">{desc}</p>
                </Tip>
            </div>
        </div>
    )
}

export function TokensTable({rows}: {rows: TokenRow[]}) {
    const columns = useMemo(
        () =>
            col.columns([
                col.display({
                    id: 'token',
                    header: 'Token',
                    meta: {className: 'w-full'},
                    cell: ({row}) => (
                        <TokenCell
                            addr={row.original.id}
                            href={`/token/${row.original.id}`}
                            name={row.original.name}
                            symbol={row.original.symbol}
                            extra={<PairBadge token={row.original} className="ml-2" />}
                        />
                    ),
                }),
                col.display({id: 'contract', header: 'Contract', cell: ({row}) => <EvmAddrLink addr={row.original.id} plain contract />}),
                col.display({
                    id: 'supply',
                    header: 'Total supply',
                    meta: {align: 'right', cellClassName: 'font-mono'},
                    cell: ({row}) =>
                        row.original.totalSupply != null ? (
                            <Approx planck={row.original.totalSupply} decimals={row.original.decimals ?? 0} symbol={row.original.symbol ?? undefined} />
                        ) : (
                            NONE
                        ),
                }),
                col.display({id: 'holders', header: 'Holders', meta: {align: 'right', cellClassName: 'font-mono'}, cell: ({row}) => fmtInt(row.original.holderCount)}),
                col.display({id: 'transfers', header: 'Transfers', meta: {align: 'right', cellClassName: 'font-mono'}, cell: ({row}) => fmtInt(row.original.transferCount)}),
                col.display({
                    id: 'first',
                    header: 'First seen',
                    meta: {align: 'right'},
                    cell: ({row}) => <BlockLink height={row.original.deployTx?.block.height ?? row.original.firstBlock} />,
                }),
            ]),
        []
    )
    return <DataTable columns={columns} rows={rows} empty="No tokens seen yet." getRowId={t => t.id} />
}

export function NftCollectionsTable({rows, standard}: {rows: NftCollectionRow[]; standard: string}) {
    const columns = useMemo(
        () =>
            nftCol.columns([
                nftCol.display({
                    id: 'token',
                    header: 'Token',
                    meta: {className: 'w-full'},
                    cell: ({row}) => (
                        <TokenCell
                            addr={row.original.id}
                            href={`/nft/${row.original.id}`}
                            name={row.original.name}
                            symbol={row.original.symbol}
                        />
                    ),
                }),
                nftCol.display({id: 'contract', header: 'Contract', cell: ({row}) => <EvmAddrLink addr={row.original.id} plain contract />}),
                nftCol.display({
                    id: 'items',
                    header: () => (
                        <>
                            Token IDs
                            <HelpTip text={NFT_TOKEN_IDS_TIP} />
                        </>
                    ),
                    meta: {align: 'right', cellClassName: 'font-mono'},
                    cell: ({row}) => fmtInt(row.original.tokenCount),
                }),
                nftCol.display({id: 'holders', header: 'Holders', meta: {align: 'right', cellClassName: 'font-mono'}, cell: ({row}) => fmtInt(row.original.holderCount)}),
                nftCol.display({id: 'transfers', header: 'Transfers', meta: {align: 'right', cellClassName: 'font-mono'}, cell: ({row}) => fmtInt(row.original.transferCount)}),
                nftCol.display({
                    id: 'first',
                    header: 'First seen',
                    meta: {align: 'right'},
                    cell: ({row}) => <BlockLink height={row.original.deployTx?.block.height ?? row.original.firstBlock} />,
                }),
            ]),
        []
    )
    return <DataTable columns={columns} rows={rows} empty={`No ${standard} collections seen yet.`} getRowId={c => c.id} />
}
