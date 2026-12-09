'use client'

import Link from '@/components/Link'
import {useMemo} from 'react'
import {columnsFor, DataTable} from '@/components/DataTable'
import {NONE} from '@/components/Detail'
import HashText from '@/components/HashText'
import {BlockLink, EvmAddrLink, EvmTxLink, ExtrinsicLink} from '@/components/links'
import NftTokenId from '@/components/NftTokenId'
import {TimeCell, TimeModeButton} from '@/components/TimeCell'
import TokenIcon from '@/components/TokenIcon'
import {Badge} from '@/components/ui/badge'
import {fmtInt} from '@/lib/format'
import type {NftTransferRow} from '@/lib/gql'

const col = columnsFor<NftTransferRow>()

export type NftTransfersView = 'collection' | 'item' | 'block' | 'list'

export function NftTransfersTable({
    rows,
    view = 'collection',
    standard,
}: {
    rows: NftTransferRow[]
    view?: NftTransfersView
    standard?: string
}) {
    const showAmount = view === 'block' || standard === 'ERC1155'
    const columns = useMemo(() => {
        const all = {
            tx: col.display({
                id: 'tx',
                header: 'Transaction',
                cell: ({row}) => {
                    const t = row.original
                    if (t.transaction) return <EvmTxLink hash={t.transaction.id} />
                    if (t.extrinsic) return <ExtrinsicLink id={t.extrinsic.id} />
                    return NONE
                },
            }),
            block: col.display({id: 'block', header: 'Block', cell: ({row}) => <BlockLink height={row.original.block.height} />}),
            time: col.display({
                id: 'time',
                header: () => <TimeModeButton />,
                meta: {cellClassName: 'text-muted-foreground'},
                cell: ({row}) => <TimeCell iso={row.original.timestamp} />,
            }),
            from: col.display({id: 'from', header: 'From', meta: view === 'list' ? undefined : {className: 'w-1/2'}, cell: ({row}) => <EvmAddrLink addr={row.original.from} />}),
            to: col.display({id: 'to', header: 'To', meta: view === 'list' ? undefined : {className: 'w-1/2'}, cell: ({row}) => <EvmAddrLink addr={row.original.to} />}),
            collection: col.display({
                id: 'collection',
                header: 'Collection',
                cell: ({row}) => {
                    const c = row.original.collection
                    return (
                        <span className="inline-flex items-center gap-1.5">
                            <Link href={`/nft/${c.id}`} className="text-primary hover:underline">
                                <TokenIcon addr={c.id} />
                                {c.symbol ?? c.name ?? <HashText hash={c.id} />}
                            </Link>
                            {view !== 'list' && (
                                <Badge variant="idle" className="font-normal">
                                    {c.standard}
                                </Badge>
                            )}
                        </span>
                    )
                },
            }),
            tokenId: col.display({
                id: 'tokenId',
                header: 'Token ID',
                meta: {align: 'right', cellClassName: 'font-mono'},
                cell: ({row}) => {
                    const t = row.original
                    return view === 'item' ? (
                        <NftTokenId tokenId={t.tokenId} prefix={false} />
                    ) : (
                        <NftTokenId tokenId={t.tokenId} href={`/nft/${t.collection.id}/${t.tokenId}`} />
                    )
                },
            }),
            amount: col.display({
                id: 'amount',
                header: 'Amount',
                meta: {align: 'right', cellClassName: 'font-mono'},
                cell: ({row}) => fmtInt(row.original.amount),
            }),
        }
        const keys: (keyof typeof all)[] =
            view === 'block'
                ? ['tx', 'from', 'to', 'collection', 'tokenId', 'amount']
                : view === 'list'
                  ? showAmount
                      ? ['tx', 'block', 'time', 'from', 'to', 'tokenId', 'amount', 'collection']
                      : ['tx', 'block', 'time', 'from', 'to', 'tokenId', 'collection']
                  : showAmount
                    ? ['tx', 'block', 'time', 'from', 'to', 'tokenId', 'amount']
                    : ['tx', 'block', 'time', 'from', 'to', 'tokenId']
        return col.columns(keys.map(k => all[k]))
    }, [view, showAmount])

    return <DataTable empty="No transfers yet." emptyClassName="py-5" columns={columns} rows={rows} getRowId={t => t.id} />
}
