'use client'

import {useMemo} from 'react'
import {columnsFor, DataTable} from '@/components/DataTable'
import HelpTip from '@/components/HelpTip'
import {EvmAddrLink} from '@/components/links'
import NftTokenId from '@/components/NftTokenId'
import {TimeCell, TimeZoneToggle} from '@/components/TimeCell'
import {fmtInt} from '@/lib/format'
import type {NftBalanceRow} from '@/lib/gql'
import {NFT_HOLDER_TIP, NFT_LATEST_TXN_TIME_TIP} from '@/lib/nft'

const col = columnsFor<NftBalanceRow>()

export function NftItemInventoryTable({
    rows,
    offset,
    standard,
}: {
    rows: NftBalanceRow[]
    offset: number
    standard: string
}) {
    const is721 = standard === 'ERC721'
    const columns = useMemo(() => {
        if (is721) {
            return col.columns([
                col.display({
                    id: 'tokenId',
                    header: 'Token ID',
                    meta: {cellClassName: 'font-mono'},
                    cell: ({row}) => <NftTokenId tokenId={row.original.tokenId} />,
                }),
                col.display({
                    id: 'holder',
                    header: () => (
                        <>
                            Holder
                            <HelpTip text={NFT_HOLDER_TIP} />
                        </>
                    ),
                    meta: {className: 'w-full'},
                    cell: ({row}) => <EvmAddrLink addr={row.original.owner} full />,
                }),
                col.display({
                    id: 'latest',
                    header: () => (
                        <span className="inline-flex items-center gap-1">
                            <span>Latest Txn Time</span>
                            <TimeZoneToggle />
                            <HelpTip text={NFT_LATEST_TXN_TIME_TIP} />
                        </span>
                    ),
                    meta: {align: 'right', cellClassName: 'text-muted-foreground'},
                    cell: ({row}) => <TimeCell iso={row.original.lastTransferTimestamp} />,
                }),
            ])
        }
        return col.columns([
            col.display({id: 'rank', header: '#', meta: {cellClassName: 'font-mono text-muted-foreground'}, cell: ({row}) => fmtInt(offset + row.index + 1)}),
            col.display({id: 'holder', header: 'Holder', meta: {className: 'w-full'}, cell: ({row}) => <EvmAddrLink addr={row.original.owner} full />}),
            col.display({
                id: 'amount',
                header: 'Amount',
                meta: {align: 'right', cellClassName: 'font-mono'},
                cell: ({row}) => (row.original.balance != null ? fmtInt(row.original.balance) : '—'),
            }),
            col.display({
                id: 'latest',
                header: () => (
                    <span className="inline-flex items-center gap-1">
                        <span>Latest Txn Time</span>
                        <TimeZoneToggle />
                        <HelpTip text={NFT_LATEST_TXN_TIME_TIP} />
                    </span>
                ),
                meta: {align: 'right', cellClassName: 'text-muted-foreground'},
                cell: ({row}) => <TimeCell iso={row.original.lastTransferTimestamp} />,
            }),
        ])
    }, [offset, is721])

    return <DataTable columns={columns} rows={rows} empty="No current holders." getRowId={b => b.id} />
}
