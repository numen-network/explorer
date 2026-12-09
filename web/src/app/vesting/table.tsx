'use client'

import Link from '@/components/Link'
import {useMemo} from 'react'
import AccountLink from '@/components/AccountLink'
import {tabHref} from '@/components/account/shared'
import {AmountCell} from '@/components/AmountCell'
import {columnsFor, DataTable, expander} from '@/components/DataTable'
import {emptyText} from '@/components/EmptyList'
import HelpTip from '@/components/HelpTip'
import {BlockLink, Jump} from '@/components/links'
import SortHead from '@/components/SortHead'
import type {VestingOrder} from '@/lib/actionFilters'
import type {ChainProps} from '@/lib/chain'
import {fmtInt} from '@/lib/format'
import {ss58Encode} from '@/lib/ss58'
import type {VestingListRow, VestingScheduleItem} from './types'

const num = {align: 'right', cellClassName: 'font-mono'} as const
const schedCol = columnsFor<VestingScheduleItem>()

function VestingDetail({row, chain}: {row: VestingListRow; chain: ChainProps}) {
    const addr = ss58Encode(row.id, chain.ss58)
    const columns = useMemo(
        () =>
            schedCol.columns([
                schedCol.display({
                    id: 'total',
                    header: 'Total',
                    meta: {className: 'px-0 py-2 first:pl-0', cellClassName: 'font-mono'},
                    cell: ({row: s}) => <AmountCell planck={s.original.locked} chain={chain} />,
                }),
                schedCol.display({
                    id: 'perBlock',
                    header: 'Per block',
                    meta: {align: 'right', className: 'py-2', cellClassName: 'font-mono'},
                    cell: ({row: s}) => <AmountCell planck={s.original.perBlock} chain={chain} />,
                }),
                schedCol.display({
                    id: 'start',
                    header: 'Starting block',
                    meta: {align: 'right', className: 'py-2'},
                    cell: ({row: s}) => <BlockLink height={s.original.start} />,
                }),
                schedCol.display({
                    id: 'end',
                    header: 'Fully vested at',
                    meta: {align: 'right', className: 'py-2'},
                    cell: ({row: s}) => <BlockLink height={s.original.end} />,
                }),
                schedCol.display({
                    id: 'unlockable',
                    header: 'Unlockable *',
                    meta: {align: 'right', className: 'py-2', cellClassName: 'font-mono'},
                    cell: ({row: s}) => <AmountCell planck={s.original.unlockable} chain={chain} />,
                }),
                schedCol.display({
                    id: 'stillVesting',
                    header: 'Still vesting *',
                    meta: {align: 'right', className: 'px-0 py-2 last:pr-0', cellClassName: 'font-mono'},
                    cell: ({row: s}) => <AmountCell planck={s.original.stillVesting} chain={chain} />,
                }),
            ]),
        [chain]
    )
    return (
        <div className="bg-[#fafaf9] px-5 py-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="text-[13px] font-semibold">
                    Schedules <span className="ml-1 text-xs font-normal text-muted-foreground">{fmtInt(row.schedules.length)}</span>
                </h3>
                <Link href={tabHref(addr, 'vesting')} className="text-xs text-primary hover:underline">
                    View vesting tab <Jump />
                </Link>
            </div>
            <DataTable columns={columns} rows={row.schedules} className="mt-1" />
        </div>
    )
}

const col = columnsFor<VestingListRow>()

export function VestingListTable({
    rows,
    chain,
    order,
    sortHref,
    filtered,
}: {
    rows: VestingListRow[]
    chain: ChainProps
    order: VestingOrder
    sortHref: string
    filtered: boolean
}) {
    const columns = useMemo(
        () =>
            col.columns([
                col.display({
                    id: 'account',
                    header: 'Account',
                    meta: {className: 'w-full'},
                    cell: ({row}) => <AccountLink addr={ss58Encode(row.original.id, chain.ss58)} acc={row.original.account} />,
                }),
                col.display({
                    id: 'inLock',
                    header: () => (
                        <>
                            <SortHead label="In lock" href={sortHref} dir={order} />
                            <HelpTip text="Current balance in vesting lock" />
                        </>
                    ),
                    meta: num,
                    cell: ({row}) => <AmountCell planck={row.original.inLock} chain={chain} />,
                }),
                col.display({
                    id: 'total',
                    header: () => (
                        <>
                            Total
                            <HelpTip text="Total balance across all vesting schedules" />
                        </>
                    ),
                    meta: num,
                    cell: ({row}) => <AmountCell planck={row.original.total} chain={chain} />,
                }),
                col.display({
                    id: 'schedules',
                    header: 'Schedules',
                    meta: num,
                    cell: ({row}) => fmtInt(row.original.schedules.length),
                }),
                col.display({
                    id: 'unlockable',
                    header: () => (
                        <>
                            Unlockable *
                            <HelpTip text="Vested balance still in lock that can be unlocked by calling vest" />
                        </>
                    ),
                    meta: num,
                    cell: ({row}) => <AmountCell planck={row.original.unlockable} chain={chain} />,
                }),
                col.display({
                    id: 'stillVesting',
                    header: 'Still vesting *',
                    meta: num,
                    cell: ({row}) => <AmountCell planck={row.original.stillVesting} chain={chain} />,
                }),
                expander(col),
            ]),
        [chain, order, sortHref]
    )
    return (
        <DataTable
            columns={columns}
            rows={rows}
            empty={emptyText('vesting accounts', filtered)}
            getRowId={r => r.id}
            canExpand={r => r.schedules.length > 0}
            expand={r => <VestingDetail row={r} chain={chain} />}
        />
    )
}
