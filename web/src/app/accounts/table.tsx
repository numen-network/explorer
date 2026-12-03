'use client'

import {useMemo} from 'react'
import AccountLink from '@/components/AccountLink'
import Approx from '@/components/Approx'
import {columnsFor, DataTable} from '@/components/DataTable'
import HelpTip from '@/components/HelpTip'
import {BlockLink} from '@/components/links'
import ShareBar from '@/components/ShareBar'
import {Tip} from '@/components/Tip'
import type {FeeRankRow, TransferMetric, TransferRankRow} from '@/lib/accountRankings'
import type {ChainProps} from '@/lib/chain'
import {approxParts, fmtBalance, fmtInt, pctToNum} from '@/lib/format'
import type {AccountListRow, LockedAccountRow} from '@/lib/gql'
import {ss58Encode} from '@/lib/ss58'

const TIERS: [min: number, emoji: string][] = [
    [0.1, '\u{1F40B}'],
    [0.01, '\u{1F988}'],
    [0.001, '\u{1F42C}'],
    [0.0001, '\u{1F41F}'],
    [0.00001, '\u{1F980}'],
    [0.000001, '\u{1F990}'],
]

const tier = (pct: number) => TIERS.find(([min]) => pct >= min)?.[1] ?? ''

export function AmountCell({planck, chain, breakable}: {planck: string | bigint; chain: ChainProps; breakable?: boolean}) {
    const {exact} = approxParts(planck, chain.decimals, chain.symbol)
    const node = <Approx planck={planck} decimals={chain.decimals} symbol={chain.symbol} breakable={breakable} />
    return exact ? (
        node
    ) : (
        <Tip text={fmtBalance(planck, chain.decimals, chain.symbol)}>
            <span>{node}</span>
        </Tip>
    )
}

const col = columnsFor<AccountListRow>()

export function AccountsTable({rows, chain, issuance}: {rows: AccountListRow[]; chain: ChainProps; issuance: string}) {
    const columns = useMemo(() => {
        const total = BigInt(issuance)
        return col.columns([
            col.display({id: 'account', header: 'Account', meta: {className: 'w-full'}, cell: ({row}) => <AccountLink full addr={ss58Encode(row.original.id, chain.ss58)} acc={row.original} />}),
            col.display({
                id: 'balance',
                header: 'Balance',
                meta: {align: 'right', cellClassName: 'font-mono'},
                cell: ({row}) => {
                    const held = BigInt(row.original.balance)
                    const mark = held > 0n ? tier(pctToNum(held, total)) : ''
                    return (
                        <>
                            {mark && <span className="mr-1.5">{mark}</span>}
                            <Approx planck={held} decimals={chain.decimals} symbol={chain.symbol} />
                        </>
                    )
                },
            }),
            col.display({id: 'share', header: 'Share', meta: {align: 'right'}, cell: ({row}) => <ShareBar part={row.original.balance} whole={issuance} />}),
            col.display({id: 'extrinsics', header: 'Extrinsics', meta: {align: 'right', cellClassName: 'font-mono'}, cell: ({row}) => fmtInt(row.original.nonce)}),
            col.display({id: 'first', header: 'First seen', meta: {align: 'right'}, cell: ({row}) => <BlockLink height={row.original.firstSeenBlock} />}),
            col.display({id: 'last', header: 'Last active', meta: {align: 'right'}, cell: ({row}) => row.original.lastActiveBlock != null && <BlockLink height={row.original.lastActiveBlock} />}),
        ])
    }, [chain, issuance])
    return <DataTable columns={columns} rows={rows} getRowId={a => a.id} />
}

const lockedCol = columnsFor<LockedAccountRow>()

export function LockedAccountsTable({rows, first, chain, totalLocked}: {rows: LockedAccountRow[]; first: number; chain: ChainProps; totalLocked: string}) {
    const columns = useMemo(
        () =>
            lockedCol.columns([
                lockedCol.display({id: 'rank', header: '#', meta: {cellClassName: 'font-mono text-muted-foreground'}, cell: ({row}) => fmtInt(first + row.index)}),
                lockedCol.display({id: 'account', header: 'Account', meta: {className: 'w-full'}, cell: ({row}) => <AccountLink full addr={ss58Encode(row.original.id, chain.ss58)} acc={row.original} />}),
                lockedCol.display({
                    id: 'locked',
                    header: () => (
                        <>
                            Locked
                            <HelpTip text="Balance minus transferable, covering frozen locks, reserved deposits, and existential deposit" />
                        </>
                    ),
                    meta: {align: 'right', cellClassName: 'font-mono'},
                    cell: ({row}) => <AmountCell planck={row.original.locked} chain={chain} />,
                }),
                lockedCol.display({id: 'percentage', header: 'Percentage', meta: {align: 'right'}, cell: ({row}) => <ShareBar part={row.original.locked} whole={totalLocked} />}),
                lockedCol.display({id: 'frozen', header: 'Frozen', meta: {align: 'right', cellClassName: 'font-mono'}, cell: ({row}) => <AmountCell planck={row.original.frozen} chain={chain} />}),
                lockedCol.display({id: 'reserved', header: 'Reserved', meta: {align: 'right', cellClassName: 'font-mono'}, cell: ({row}) => <AmountCell planck={row.original.reserved} chain={chain} />}),
                lockedCol.display({id: 'balance', header: 'Balance', meta: {align: 'right', cellClassName: 'font-mono'}, cell: ({row}) => <AmountCell planck={row.original.balance} chain={chain} />}),
            ]),
        [chain, first, totalLocked]
    )
    return <DataTable columns={columns} rows={rows} empty="No locked accounts." getRowId={a => a.id} />
}

const transferCol = columnsFor<TransferRankRow>()

export function TransferRankTable({
    rows,
    first,
    by,
    totalVolume,
    totalCount,
    windowed,
    chain,
}: {
    rows: TransferRankRow[]
    first: number
    by: TransferMetric
    totalVolume: string
    totalCount: number
    windowed: boolean
    chain: ChainProps
}) {
    const columns = useMemo(() => {
        const volume = transferCol.display({
            id: 'volume',
            header: 'Transfer Volume',
            meta: {align: 'right', cellClassName: 'font-mono'},
            cell: ({row}) => <AmountCell planck={row.original.volume} chain={chain} />,
        })
        const transfers = transferCol.display({
            id: 'transfers',
            header: 'Transfers',
            meta: {align: 'right', cellClassName: 'font-mono'},
            cell: ({row}) => fmtInt(row.original.count),
        })
        const percentage = transferCol.display({
            id: 'percentage',
            header: 'Percentage',
            meta: {align: 'right'},
            cell: ({row}) => (by === 'volume' ? <ShareBar part={row.original.volume} whole={totalVolume} /> : <ShareBar part={String(row.original.count)} whole={String(totalCount)} />),
        })
        return transferCol.columns([
            transferCol.display({id: 'rank', header: '#', meta: {cellClassName: 'font-mono text-muted-foreground'}, cell: ({row}) => fmtInt(first + row.index)}),
            transferCol.display({id: 'account', header: 'Account', meta: {className: 'w-full'}, cell: ({row}) => <AccountLink full addr={ss58Encode(row.original.id, chain.ss58)} acc={row.original.acc} />}),
            ...(by === 'volume' ? [volume, percentage, transfers] : [transfers, percentage, volume]),
        ])
    }, [by, chain, first, totalCount, totalVolume])
    return <DataTable columns={columns} rows={rows} empty={windowed ? 'No transfers in this window.' : 'No transfers yet.'} getRowId={r => r.id} />
}

const feeCol = columnsFor<FeeRankRow>()

export function FeeRankTable({rows, first, totalFees, windowed, chain}: {rows: FeeRankRow[]; first: number; totalFees: string; windowed: boolean; chain: ChainProps}) {
    const columns = useMemo(
        () =>
            feeCol.columns([
                feeCol.display({id: 'rank', header: '#', meta: {cellClassName: 'font-mono text-muted-foreground'}, cell: ({row}) => fmtInt(first + row.index)}),
                feeCol.display({id: 'account', header: 'Account', meta: {className: 'w-full'}, cell: ({row}) => <AccountLink full addr={ss58Encode(row.original.id, chain.ss58)} acc={row.original.acc} />}),
                feeCol.display({id: 'fees', header: 'Fees', meta: {align: 'right', cellClassName: 'font-mono'}, cell: ({row}) => <AmountCell planck={row.original.fees} chain={chain} />}),
                feeCol.display({id: 'percentage', header: 'Percentage', meta: {align: 'right'}, cell: ({row}) => <ShareBar part={row.original.fees} whole={totalFees} />}),
                feeCol.display({id: 'treasury', header: 'To treasury', meta: {align: 'right', cellClassName: 'font-mono'}, cell: ({row}) => <AmountCell planck={row.original.feeTreasury} chain={chain} />}),
                feeCol.display({id: 'miner', header: 'To miner', meta: {align: 'right', cellClassName: 'font-mono'}, cell: ({row}) => <AmountCell planck={row.original.feeMiner} chain={chain} />}),
                feeCol.display({id: 'tip', header: 'Tip', meta: {align: 'right', cellClassName: 'font-mono'}, cell: ({row}) => <AmountCell planck={row.original.tip} chain={chain} />}),
            ]),
        [chain, first, totalFees]
    )
    return <DataTable columns={columns} rows={rows} empty={windowed ? 'No fees in this window.' : 'No fees yet.'} getRowId={r => r.id} />
}
