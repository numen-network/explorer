'use client'

import Link from 'next/link'
import {useMemo} from 'react'
import {columnsFor, DataTable} from '@/components/DataTable'
import {NONE} from '@/components/Detail'
import HelpTip from '@/components/HelpTip'
import {EvmAddrLink} from '@/components/links'
import NftTokenId from '@/components/NftTokenId'
import ShareBar from '@/components/ShareBar'
import SortHead from '@/components/SortHead'
import {TimeCell, TimeZoneToggle} from '@/components/TimeCell'
import type {NftInventoryOrder} from '@/lib/actionFilters'
import {fmtInt} from '@/lib/format'
import type {NftHolderRow, NftTokenRow} from '@/lib/gql'
import {NFT_HOLDER_TIP, NFT_ID_TYPE_TIP, NFT_LATEST_TXN_TIME_TIP, NFT_RECENT_TRANSFERS_TIP, NFT_TOKEN_HOLDERS_TIP} from '@/lib/nft'

const hcol = columnsFor<NftHolderRow>()
const icol = columnsFor<NftTokenRow>()

export function NftHoldersTable({
    rows,
    offset,
    standard,
    supply,
    filtered = false,
}: {
    rows: NftHolderRow[]
    offset: number
    standard: string
    supply: string | null
    filtered?: boolean
}) {
    const is721 = standard === 'ERC721'
    const columns = useMemo(() => {
        const base = [
            hcol.display({id: 'rank', header: '#', meta: {cellClassName: 'font-mono text-muted-foreground'}, cell: ({row}) => offset + row.index + 1}),
            hcol.display({id: 'holder', header: 'Holders', meta: {className: 'w-full'}, cell: ({row}) => <EvmAddrLink addr={row.original.address} full />}),
        ]
        if (is721) {
            base.push(
                hcol.display({
                    id: 'amount',
                    header: 'Amount',
                    meta: {align: 'right', cellClassName: 'font-mono'},
                    cell: ({row}) => fmtInt(row.original.balance ?? row.original.tokenTypeCount),
                }),
                hcol.display({
                    id: 'pct',
                    header: 'Percentage',
                    meta: {align: 'right'},
                    cell: ({row}) => <ShareBar part={row.original.balance ?? String(row.original.tokenTypeCount)} whole={supply} />,
                })
            )
        } else {
            base.push(
                hcol.display({
                    id: 'idType',
                    header: () => (
                        <>
                            ID Type
                            <HelpTip text={NFT_ID_TYPE_TIP} />
                        </>
                    ),
                    meta: {align: 'right', cellClassName: 'font-mono'},
                    cell: ({row}) => fmtInt(row.original.tokenTypeCount),
                })
            )
        }
        base.push(
            hcol.display({
                id: 'recent',
                header: () => (
                    <span className="inline-flex items-center gap-1">
                        <span>Recent Transfers</span>
                        <TimeZoneToggle />
                        <HelpTip text={NFT_RECENT_TRANSFERS_TIP} />
                    </span>
                ),
                meta: {align: 'right', cellClassName: 'text-muted-foreground'},
                cell: ({row}) => <TimeCell iso={row.original.lastTransferTimestamp} />,
            })
        )
        return hcol.columns(base)
    }, [offset, is721, supply])

    return <DataTable columns={columns} rows={rows} empty={filtered ? 'No matching token holders.' : 'No token holders yet.'} getRowId={h => h.id} />
}

export function NftInventoryTable({
    rows,
    collection,
    standard,
    order,
    sortHref,
    empty = 'No token IDs held.',
}: {
    rows: NftTokenRow[]
    collection: string
    standard: string
    order: NftInventoryOrder
    sortHref: string
    empty?: string
}) {
    const is721 = standard === 'ERC721'
    const columns = useMemo(() => {
        const tokenIdCol = icol.display({
            id: 'tokenId',
            header: () => <SortHead label="Token ID" href={sortHref} dir={order} />,
            meta: {className: is721 ? undefined : 'w-full', cellClassName: 'font-mono'},
            cell: ({row}) => <NftTokenId tokenId={row.original.tokenId} href={`/nft/${collection}/${row.original.tokenId}`} className="font-mono font-medium text-primary hover:underline" />,
        })
        const middleCol = is721
            ? icol.display({
                  id: 'holder',
                  header: () => (
                      <>
                          Holder
                          <HelpTip text={NFT_HOLDER_TIP} />
                      </>
                  ),
                  meta: {className: 'w-full'},
                  cell: ({row}) => (row.original.owner ? <EvmAddrLink addr={row.original.owner} full /> : NONE),
              })
            : icol.display({
                  id: 'holders',
                  header: () => (
                      <>
                          Token Holders
                          <HelpTip text={NFT_TOKEN_HOLDERS_TIP} />
                      </>
                  ),
                  meta: {align: 'right', cellClassName: 'font-mono'},
                  cell: ({row}) => (
                      <Link href={`/nft/${collection}/${row.original.tokenId}?tab=inventory`} className="text-primary hover:underline">
                          {fmtInt(row.original.holderCount)}
                      </Link>
                  ),
              })
        const timeCol = icol.display({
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
        })
        return icol.columns([tokenIdCol, middleCol, timeCol])
    }, [collection, is721, order, sortHref])

    return <DataTable columns={columns} rows={rows} empty={empty} getRowId={t => t.id} />
}
