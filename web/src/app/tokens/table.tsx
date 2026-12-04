'use client'

import Link from 'next/link'
import {useMemo} from 'react'
import Approx from '@/components/Approx'
import {columnsFor, DataTable} from '@/components/DataTable'
import {NONE} from '@/components/Detail'
import HelpTip from '@/components/HelpTip'
import {BlockLink, EvmAddrLink} from '@/components/links'
import PairBadge from '@/components/PairBadge'
import TokenIcon from '@/components/TokenIcon'
import {fmtInt} from '@/lib/format'
import type {NftCollectionRow, TokenRow} from '@/lib/gql'
import {NFT_TOKEN_IDS_TIP} from '@/lib/nft'

const col = columnsFor<TokenRow>()
const nftCol = columnsFor<NftCollectionRow>()

export function TokensTable({rows}: {rows: TokenRow[]}) {
    const columns = useMemo(
        () =>
            col.columns([
                col.display({
                    id: 'token',
                    header: 'Token',
                    meta: {className: 'w-full'},
                    cell: ({row}) => (
                        <>
                            <Link href={`/token/${row.original.id}`} className="text-primary hover:underline">
                                <TokenIcon addr={row.original.id} />
                                <span className="font-medium">{row.original.name ?? 'Unknown'}</span>
                                {row.original.symbol && <span className="ml-1.5 text-xs">{row.original.symbol}</span>}
                            </Link>
                            <PairBadge token={row.original} className="ml-2" />
                        </>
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
                        <Link href={`/nft/${row.original.id}`} className="text-primary hover:underline">
                            <span className="font-medium">{row.original.name ?? 'Unknown'}</span>
                            {row.original.symbol && <span className="ml-1.5 text-xs">{row.original.symbol}</span>}
                        </Link>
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
