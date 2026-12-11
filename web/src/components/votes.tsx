'use client'

import Link from '@/components/Link'
import {useMemo, type ReactNode} from 'react'
import AccountLink from '@/components/AccountLink'
import Approx from '@/components/Approx'
import {columnsFor, DataTable, expander} from '@/components/DataTable'
import {NONE} from '@/components/Detail'
import {BlockLink, Jump} from '@/components/links'
import Pager from '@/components/Pager'
import PivotalBadge, {type Stake} from '@/components/PivotalBadge'
import {FilterChip} from '@/components/pills'
import SearchBox from '@/components/SearchBox'
import ShareBar from '@/components/ShareBar'
import {Card} from '@/components/ui/card'
import {fmtCount, fmtInt} from '@/lib/format'
import type {IdentityRef} from '@/lib/identity'
import type {Paging} from '@/lib/paging'
import type {Pivotal} from '@/lib/pivotal'

export interface Delegator {
    addr: string
    acc?: IdentityRef
    conviction: string
    capital: string
    votes: string
}

export interface VoteEntry {
    id: string
    addr: string
    acc?: IdentityRef
    conviction: string
    capital: string
    selfVotes: string
    delegatorCount: number
    delegatedCapital: string
    delegatedVotes: string
    delegators: Delegator[]
    block: number
}

/** A split vote, its amounts in the order of the list's labels. */
export interface SplitEntry {
    id: string
    addr: string
    acc?: IdentityRef
    amounts: string[]
    block: number
}

export interface VoteGroup {
    label: string
    total: number
    href: string
    active: boolean
}

// conviction and delegations only reach the tally through a standard vote, a
// split shows the parts it was split into. whole is the tally of the side
// a standard vote counts toward
export type VoteRows = {kind: 'standard'; whole: string; rows: VoteEntry[]} | {kind: 'split'; labels: string[]; rows: SplitEntry[]}

// a new search opens the first list it finds votes in
const SEARCH_RESETS = ['group']

const LEAD = 'font-mono'
const AUX = 'font-mono text-muted-foreground'

export function Stat({label, value}: {label: string; value: ReactNode}) {
    return (
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 border-t py-2 first:border-t-0">
            <span className="text-muted-foreground">{label}</span>
            <span className="ml-auto min-w-0 text-right font-mono wrap-anywhere">{value}</span>
        </div>
    )
}

function Voter({addr, acc, pivotal, stake}: {addr: string; acc?: IdentityRef; pivotal: Pivotal | null; stake: Stake}) {
    return (
        <span className="flex min-w-0 items-center gap-2">
            <AccountLink addr={addr} acc={acc} />
            <PivotalBadge pivotal={pivotal} addr={addr} stake={stake} />
        </span>
    )
}

const dcol = columnsFor<Delegator>()

/** What a standard vote brings to the tally, its own part and every delegation it carries, moreHref holding the delegators past the inline few. */
export function VoteDetail({v, moreHref, decimals, symbol, pivotal = null}: {v: VoteEntry; moreHref: string; decimals: number; symbol: string; pivotal?: Pivotal | null}) {
    const hidden = v.delegatorCount - v.delegators.length
    const columns = useMemo(
        () => [
            dcol.display({id: 'delegator', header: 'Delegator', meta: {className: 'w-full px-0 py-2 first:pl-0'}, cell: ({row}) => <Voter addr={row.original.addr} acc={row.original.acc} pivotal={pivotal} stake="delegation" />}),
            dcol.display({
                id: 'capital',
                header: 'Capital',
                meta: {align: 'right', className: 'py-2', cellClassName: LEAD},
                cell: ({row}) => (
                    <>
                        <Approx planck={row.original.capital} decimals={decimals} symbol={symbol} /> <span className="text-dim">{row.original.conviction}</span>
                    </>
                ),
            }),
            dcol.display({id: 'votes', header: 'Votes', meta: {align: 'right', className: 'px-0 py-2 last:pr-0', cellClassName: AUX}, cell: ({row}) => <Approx planck={row.original.votes} decimals={decimals} symbol={symbol} />}),
        ],
        [decimals, symbol, pivotal]
    )
    return (
        <div className="bg-[#fafaf9] px-5 py-4">
            <div className="grid grid-cols-[minmax(0,1fr)] gap-x-10 gap-y-4 sm:grid-cols-2">
                <div>
                    <h3 className="text-[13px] font-semibold">Direct votes</h3>
                    <div className="mt-1 text-sm">
                        <Stat label="Votes" value={<Approx planck={v.selfVotes} decimals={decimals} symbol={symbol} breakable />} />
                        <Stat label="Conviction" value={v.conviction} />
                        <Stat label="Capital" value={<Approx planck={v.capital} decimals={decimals} symbol={symbol} breakable />} />
                    </div>
                </div>
                <div>
                    <h3 className="text-[13px] font-semibold">Received votes</h3>
                    <div className="mt-1 text-sm">
                        <Stat label="Votes" value={<Approx planck={v.delegatedVotes} decimals={decimals} symbol={symbol} breakable />} />
                        <Stat label="Delegators" value={fmtInt(v.delegatorCount)} />
                        <Stat label="Capital" value={<Approx planck={v.delegatedCapital} decimals={decimals} symbol={symbol} breakable />} />
                    </div>
                </div>
            </div>
            {v.delegators.length > 0 && (
                <div className="mt-5">
                    <h3 className="text-[13px] font-semibold">Delegation list</h3>
                    <DataTable columns={columns} rows={v.delegators} getRowId={d => d.addr} className="mt-1" />
                    {hidden > 0 && (
                        <Link href={moreHref} className="mt-2 inline-block text-xs text-primary hover:underline">
                            {fmtCount(hidden, 'more delegator')} on the account page <Jump />
                        </Link>
                    )}
                </div>
            )}
        </div>
    )
}

function blockColumn<T extends {block: number}>(helper: ReturnType<typeof columnsFor<T>>) {
    return helper.display({id: 'block', header: 'Block', meta: {align: 'right'}, cell: ({row}) => <BlockLink height={row.original.block} />})
}

const col = columnsFor<VoteEntry>()

function StandardTable({rows, whole, decimals, symbol, empty, pivotal}: {rows: VoteEntry[]; whole: string; decimals: number; symbol: string; empty: string; pivotal: Pivotal | null}) {
    const columns = useMemo(
        () => [
            col.display({id: 'account', header: 'Account', meta: {className: 'w-full'}, cell: ({row}) => <Voter addr={row.original.addr} acc={row.original.acc} pivotal={pivotal} stake="vote" />}),
            col.display({
                id: 'capital',
                header: 'Capital',
                meta: {align: 'right', cellClassName: LEAD},
                cell: ({row}) => (
                    <>
                        <Approx planck={row.original.capital} decimals={decimals} symbol={symbol} /> <span className="text-dim">{row.original.conviction}</span>
                    </>
                ),
            }),
            col.display({id: 'votes', header: 'Votes', meta: {align: 'right', cellClassName: AUX}, cell: ({row}) => <Approx planck={row.original.selfVotes} decimals={decimals} symbol={symbol} />}),
            col.display({
                id: 'delegated',
                header: 'Received',
                meta: {align: 'right', cellClassName: AUX},
                cell: ({row}) =>
                    row.original.delegatorCount > 0 ? (
                        <>
                            <Approx planck={row.original.delegatedVotes} decimals={decimals} symbol={symbol} /> <span className="text-dim">({fmtInt(row.original.delegatorCount)})</span>
                        </>
                    ) : (
                        NONE
                    ),
            }),
            col.display({
                id: 'share',
                header: 'Share',
                meta: {align: 'right'},
                cell: ({row}) => <ShareBar part={String(BigInt(row.original.selfVotes) + BigInt(row.original.delegatedVotes))} whole={whole} />,
            }),
            blockColumn(col),
            expander(col),
        ],
        [whole, decimals, symbol, pivotal]
    )
    return <DataTable columns={columns} rows={rows} empty={empty} getRowId={v => v.id} canExpand={() => true} expand={v => <VoteDetail v={v} moreHref={`/account/${v.addr}`} decimals={decimals} symbol={symbol} pivotal={pivotal} />} />
}

const scol = columnsFor<SplitEntry>()

function SplitTable({labels, rows, decimals, symbol, empty, pivotal}: {labels: string[]; rows: SplitEntry[]; decimals: number; symbol: string; empty: string; pivotal: Pivotal | null}) {
    const columns = useMemo(
        () => [
            scol.display({id: 'account', header: 'Account', meta: {className: 'w-full'}, cell: ({row}) => <Voter addr={row.original.addr} acc={row.original.acc} pivotal={pivotal} stake="vote" />}),
            ...labels.map((label, i) =>
                scol.display({
                    id: label,
                    header: label,
                    meta: {align: 'right', cellClassName: i === 0 ? LEAD : AUX},
                    cell: ({row}) => <Approx planck={row.original.amounts[i]} decimals={decimals} symbol={symbol} />,
                })
            ),
            blockColumn(scol),
        ],
        [labels, decimals, symbol, pivotal]
    )
    return <DataTable columns={columns} rows={rows} empty={empty} getRowId={v => v.id} />
}

export default function VoteLists({groups, list, pivotal, searched, paging, decimals, symbol}: {groups: VoteGroup[]; list: VoteRows; pivotal: Pivotal | null; searched: boolean; paging: Paging; decimals: number; symbol: string}) {
    const group = groups.find(g => g.active)!
    const empty = `No ${searched ? 'matching ' : ''}${group.label.toLowerCase()} votes.`
    return (
        <div>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                    {groups.map(g => (
                        <FilterChip key={g.label} label={g.label} count={g.total} href={g.href} active={g.active} />
                    ))}
                </div>
                <SearchBox placeholder="Search for address/identity" resets={SEARCH_RESETS} className="w-full sm:w-90" />
            </div>
            <Card size="flush">
                {list.kind === 'standard' ? (
                    <StandardTable rows={list.rows} whole={list.whole} decimals={decimals} symbol={symbol} empty={empty} pivotal={pivotal} />
                ) : (
                    <SplitTable labels={list.labels} rows={list.rows} decimals={decimals} symbol={symbol} empty={empty} pivotal={pivotal} />
                )}
            </Card>
            <Pager paging={paging} total={group.total} href={group.href} />
        </div>
    )
}
