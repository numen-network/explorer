'use client'

import Link from '@/components/Link'
import {useMemo} from 'react'
import AccountLink from '@/components/AccountLink'
import {columnsFor, DataTable} from '@/components/DataTable'
import {NONE} from '@/components/Detail'
import {BlockLink} from '@/components/links'
import {TimeCell, TimeModeButton} from '@/components/TimeCell'
import {Badge} from '@/components/ui/badge'
import {usernameFiltersUrl} from '@/lib/actionFilters'
import type {ChainProps} from '@/lib/chain'
import {fmtBalance, fmtInt} from '@/lib/format'
import type {UsernameAuthorityRow, UsernameRow} from '@/lib/gql'
import {ss58Encode} from '@/lib/ss58'

const PROVIDER_LABEL: Record<string, string> = {AuthorityDeposit: 'Deposit'}

const STATUS_BADGE: Record<string, 'pos' | 'idle' | 'warn'> = {Active: 'pos', Pending: 'idle', Unbinding: 'warn'}

const ucol = columnsFor<UsernameRow>()

export function UsernamesTable({rows, chain, empty}: {rows: UsernameRow[]; chain: ChainProps; empty: string}) {
    const columns = useMemo(
        () =>
            ucol.columns([
                ucol.display({
                    id: 'username',
                    header: 'Username',
                    meta: {className: 'w-full'},
                    cell: ({row}) => (
                        <span className="inline-flex items-center gap-2">
                            <span className="font-medium">{row.original.id}</span>
                            {row.original.primary && <Badge variant="primary">Primary</Badge>}
                        </span>
                    ),
                }),
                ucol.display({id: 'account', header: 'Account', cell: ({row}) => <AccountLink addr={ss58Encode(row.original.owner.id, chain.ss58)} acc={row.original.owner} />}),
                ucol.display({id: 'time', header: () => <TimeModeButton />, meta: {cellClassName: 'text-muted-foreground'}, cell: ({row}) => <TimeCell iso={row.original.grantedAt} />}),
                ucol.display({id: 'status', header: 'Status', cell: ({row}) => <Badge variant={STATUS_BADGE[row.original.status]}>{row.original.status}</Badge>}),
                ucol.display({id: 'expires', header: 'Expires', cell: ({row}) => (row.original.expiresAt != null ? <BlockLink height={row.original.expiresAt} /> : NONE)}),
                ucol.display({id: 'provider', header: 'Provider', cell: ({row}) => PROVIDER_LABEL[row.original.provider] ?? row.original.provider}),
                ucol.display({id: 'deposit', header: 'Deposit', meta: {align: 'right', cellClassName: 'font-mono'}, cell: ({row}) => (row.original.deposit != null ? fmtBalance(row.original.deposit, chain.decimals, chain.symbol) : NONE)}),
            ]),
        [chain]
    )
    return <DataTable columns={columns} rows={rows} empty={empty} getRowId={r => r.id} />
}

const acol = columnsFor<UsernameAuthorityRow>()

export function UsernameAuthoritiesTable({rows, chain, empty}: {rows: UsernameAuthorityRow[]; chain: ChainProps; empty: string}) {
    const columns = useMemo(
        () =>
            acol.columns([
                acol.display({id: 'authority', header: 'Authority', meta: {className: 'w-full'}, cell: ({row}) => <AccountLink addr={ss58Encode(row.original.account.id, chain.ss58)} acc={row.original.account} />}),
                acol.display({
                    id: 'suffix',
                    header: 'Suffix',
                    meta: {cellClassName: 'font-mono'},
                    cell: ({row}) => (
                        <Link href={usernameFiltersUrl('/usernames', {suffix: row.original.id})} className="text-primary hover:underline">
                            .{row.original.id}
                        </Link>
                    ),
                }),
                acol.display({id: 'time', header: () => <TimeModeButton />, meta: {cellClassName: 'text-muted-foreground'}, cell: ({row}) => (row.original.addedAt != null ? <TimeCell iso={row.original.addedAt} /> : NONE)}),
                acol.display({id: 'usernames', header: 'Usernames', meta: {align: 'right', cellClassName: 'font-mono'}, cell: ({row}) => fmtInt(row.original.usernameCount)}),
                acol.display({id: 'allocation', header: 'Allocation left', meta: {align: 'right', cellClassName: 'font-mono'}, cell: ({row}) => fmtInt(row.original.allocation)}),
            ]),
        [chain]
    )
    return <DataTable columns={columns} rows={rows} empty={empty} getRowId={r => r.id} />
}
