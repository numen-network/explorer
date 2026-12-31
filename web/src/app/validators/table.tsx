'use client'

import {useMemo, type ReactNode} from 'react'
import AccountLink from '@/components/AccountLink'
import Approx from '@/components/Approx'
import {columnsFor, DataTable} from '@/components/DataTable'
import {NONE} from '@/components/Detail'
import HelpTip from '@/components/HelpTip'
import {Tip} from '@/components/Tip'
import {emptyText} from '@/components/EmptyList'
import {BlockLink} from '@/components/links'
import SortHead from '@/components/SortHead'
import {TimeCell, TimeModeButton} from '@/components/TimeCell'
import {Progress} from '@/components/ui/progress'
import {LockExpiry, OfflineScore, RejoinAfter, ValidatorStatus} from '@/components/ValidatorStatus'
import type {ValidatorSort, ValidatorSortBy} from '@/lib/actionFilters'
import type {ChainProps} from '@/lib/chain'
import {fmtBalance, fmtInt, fmtPct} from '@/lib/format'
import type {SessionRow, ValidatorListRow} from '@/lib/gql'
import {OFFENCE_LABEL} from '@/lib/offences'
import {ss58Encode} from '@/lib/ss58'
import type {ValidatorRules} from '@/lib/validatorRules'

const col = columnsFor<ValidatorListRow>()
const num = {align: 'right', cellClassName: 'font-mono'} as const
const tally = (v: ValidatorListRow, kind: string) => v.offences.filter(o => o.kind === kind).length

/** The order the list runs in, null while it runs by last session, and where each sortable heading leads. */
export interface ValidatorSorting {
    sort: ValidatorSort | null
    hrefs: Record<ValidatorSortBy, string>
}

const compact = 'md:[&_th]:px-2.5 md:[&_td]:px-2.5 md:[&_th:first-child]:pl-4 md:[&_td:first-child]:pl-4 md:[&_th:last-child]:pr-4 md:[&_td:last-child]:pr-4 max-md:[&_td]:px-2 max-md:[&_th]:px-2 max-md:[&_td]:text-[13px] max-md:[&_td:first-child]:pl-3 max-md:[&_th:first-child]:pl-3'

function Offences({v}: {v: ValidatorListRow}) {
    const equivocations = tally(v, 'Equivocation')
    const fraud = tally(v, 'StateProofFraud')
    return (
        <Tip text={`Equivocations ${fmtInt(equivocations)} · State proof fraud ${fmtInt(fraud)}`}>
            <span tabIndex={0} className={fraud + equivocations ? 'cursor-help text-destructive' : 'cursor-help'}>{fmtInt(fraud + equivocations)}</span>
        </Tip>
    )
}

function AmountHead({children, symbol}: {children: ReactNode; symbol: string}) {
    return <div>{children}<div className="text-[10px] text-dim md:hidden">{symbol}</div></div>
}

function Amount({value, chain, approx = false}: {value: string | bigint | null; chain: ChainProps; approx?: boolean}) {
    if (value == null) return NONE
    const figure = approx ? <Approx planck={value} decimals={chain.decimals} /> : fmtBalance(value, chain.decimals)
    return <>{figure}<span className="max-md:hidden"> {chain.symbol}</span></>
}

export function ValidatorsTable({rows, chain, head, rules, sorting, filtered}: {rows: ValidatorListRow[]; chain: ChainProps; head: number; rules: ValidatorRules; sorting: ValidatorSorting; filtered: boolean}) {
    const columns = useMemo(
        () =>
            col.columns([
                ...(rules.bonded ? [
                    col.display({
                        id: 'validator',
                        header: 'Validator',
                        meta: {className: 'w-full min-w-28 md:min-w-36'},
                        cell: ({row}) => (
                            <div className="grid justify-items-start gap-1">
                                <AccountLink addr={ss58Encode(row.original.account.id, chain.ss58)} acc={row.original.account} />
                                <span className="md:hidden"><ValidatorStatus v={row.original} /></span>
                            </div>
                        ),
                    }),
                    col.display({id: 'status', header: 'Status', meta: {className: 'hidden md:table-cell'}, cell: ({row}) => <ValidatorStatus v={row.original} />}),
                    col.display({
                        id: 'bonded',
                        header: () => <AmountHead symbol={chain.symbol}><SortHead label="Bonded" href={sorting.hrefs.bonded} dir={sorting.sort?.dir} /></AmountHead>,
                        meta: num,
                        cell: ({row}) => <Amount value={row.original.bondedAmount} chain={chain} approx />,
                    }),
                    col.display({
                        id: 'rewards',
                        header: () => <AmountHead symbol={chain.symbol}>Rewards<HelpTip text="Session rewards paid since genesis." /></AmountHead>,
                        meta: num,
                        cell: ({row}) => <Amount value={row.original.rewards} chain={chain} approx />,
                    }),
                    col.display({
                        id: 'score',
                        header: () => <>Offline score<HelpTip text="Current score and the threshold for an offline kick." /></>,
                        meta: num,
                        cell: ({row}) => <OfflineScore v={row.original} threshold={rules.offlineThreshold} />,
                    }),
                    col.display({id: 'unlock', header: 'Unlock block', meta: num, cell: ({row}) => row.original.unlockBlock == null ? NONE : <BlockLink height={row.original.unlockBlock} />}),
                ] : [
                    col.display({id: 'validator', header: 'Validator', meta: {className: 'w-full'}, cell: ({row}) => <AccountLink full addr={ss58Encode(row.original.account.id, chain.ss58)} acc={row.original.account} />}),
                    col.display({id: 'status', header: 'Status', cell: ({row}) => <ValidatorStatus v={row.original} />}),
                    col.display({id: 'locked', header: () => <SortHead label="Locked" href={sorting.hrefs.locked} dir={sorting.sort?.by === 'locked' ? sorting.sort.dir : undefined} />, meta: num, cell: ({row}) => fmtBalance(row.original.lockedAmount, chain.decimals, chain.symbol)}),
                    col.display({id: 'expiry', header: 'Lock expiry', meta: num, cell: ({row}) => <LockExpiry v={row.original} renewEvery={rules.renewEvery} />}),
                ]),
                col.display({id: 'rejoin', header: 'Rejoin after', meta: num, cell: ({row}) => <RejoinAfter v={row.original} head={head} />}),
                ...(!rules.bonded ? [col.display({id: 'offline', header: OFFENCE_LABEL.Offline, meta: num, cell: ({row}) => fmtInt(tally(row.original, 'Offline'))})] : []),
                rules.bonded
                    ? col.display({id: 'offences', header: 'Offences (30d)', meta: num, cell: ({row}) => <Offences v={row.original} />})
                    : col.display({id: 'equivocations', header: OFFENCE_LABEL.Equivocation, meta: num, cell: ({row}) => fmtInt(tally(row.original, 'Equivocation'))}),
                col.display({id: 'first', header: 'First seen', meta: {align: 'right'}, cell: ({row}) => <BlockLink height={row.original.firstSeenBlock} />}),
                col.display({id: 'session', header: 'Last session', meta: num, cell: ({row}) => (row.original.lastActiveSession != null ? `#${fmtInt(row.original.lastActiveSession)}` : '—')}),
            ]),
        [chain, head, rules, sorting]
    )
    return <DataTable className={rules.bonded ? compact : undefined} columns={columns} rows={rows} empty={filtered ? emptyText('validators', true) : undefined} getRowId={v => v.id} />
}

const sessionCol = columnsFor<SessionRow>()

// the session running at the head shows how far it has got, sized to the text
// when full. an end past the head is one the page hasn't reached yet
function SessionEnd({s, head, length}: {s: SessionRow; head: number; length: number}) {
    if (s.endBlock != null && s.endBlock <= head) return <BlockLink height={s.endBlock} />
    const done = head - s.startBlock + 1
    return (
        <div className="ml-auto grid w-fit whitespace-nowrap">
            <span aria-hidden className="invisible h-0">
                {fmtInt(length)} / {fmtInt(length)}
            </span>
            <span>
                {fmtInt(done)}
                <span className="text-dim"> / {fmtInt(length)}</span>
            </span>
            <Progress value={Math.min(100, (done / length) * 100)} className="mt-1 h-1.5" />
        </div>
    )
}

function SessionRewards({s, head, chain, from}: {s: SessionRow; head: number; chain: ChainProps; from: number}) {
    if (s.endBlock == null || s.endBlock >= head || s.endBlock + 1 < from) return NONE
    const paid = BigInt(s.rewardsPaid)
    const treasury = BigInt(s.rewardsToTreasury)
    const total = paid + treasury
    const amount = <Amount value={total} chain={chain} />
    if (total === 0n) return amount
    const recipients = [
        {label: 'Validators', value: paid, tone: 'bg-good'},
        {label: 'Treasury', value: treasury, tone: 'bg-primary'},
    ]
    const detail = (
        <div className="grid grid-cols-[auto_1fr_auto_auto] items-center gap-x-2.5 gap-y-1.5 text-xs tabular-nums">
            {recipients.map(({label, value, tone}) => (
                <div className="contents" key={label}>
                    <span className={`size-2 rounded-full ${tone}`} />
                    <span>{label}</span>
                    <span className="text-right font-semibold">{fmtBalance(value, chain.decimals, chain.symbol)}</span>
                    <span className="text-right text-background/75">{fmtPct(value, total)}</span>
                </div>
            ))}
        </div>
    )
    return (
        <Tip text={detail} className="py-2" align="end" sideOffset={8}>
            <div tabIndex={0} className="-my-2 cursor-pointer rounded-sm py-2 text-right">{amount}</div>
        </Tip>
    )
}

export function SessionsTable({rows, head, length, rewardsFrom, chain}: {rows: SessionRow[]; head: number; length: number; rewardsFrom?: number; chain: ChainProps}) {
    const showOffline = rewardsFrom == null || rows.some(s => s.offline > 0)
    const columns = useMemo(
        () =>
            sessionCol.columns([
                sessionCol.display({id: 'id', header: rewardsFrom == null ? 'ID' : 'Session', meta: {className: 'w-full', cellClassName: 'font-mono'}, cell: ({row}) => `#${fmtInt(row.original.index)}`}),
                sessionCol.display({id: 'begin', header: rewardsFrom == null ? 'Block Begin' : 'Block begin', meta: {align: 'right'}, cell: ({row}) => <BlockLink height={row.original.startBlock} />}),
                sessionCol.display({id: 'end', header: rewardsFrom == null ? 'Block End' : 'Block end', meta: {align: 'right'}, cell: ({row}) => <SessionEnd s={row.original} head={head} length={length} />}),
                sessionCol.display({id: 'time', header: () => <TimeModeButton />, meta: {cellClassName: 'text-muted-foreground'}, cell: ({row}) => <TimeCell iso={row.original.timestamp} />}),
                sessionCol.display({id: 'validators', header: 'Validators', meta: num, cell: ({row}) => fmtInt(row.original.validatorCount)}),
                ...(showOffline ? [sessionCol.display({id: 'offline', header: 'Offline', meta: num, cell: ({row}) => fmtInt(row.original.offline)})] : []),
                sessionCol.display({id: 'equivocations', header: 'Equivocations', meta: num, cell: ({row}) => fmtInt(row.original.equivocations)}),
                sessionCol.display({id: 'kicked', header: 'Kicked', meta: num, cell: ({row}) => fmtInt(row.original.kicked)}),
                ...(rewardsFrom == null ? [] : [
                    sessionCol.display({
                        id: 'rewards',
                        header: () => <AmountHead symbol={chain.symbol}>Rewards</AmountHead>,
                        meta: num,
                        cell: ({row}) => <SessionRewards s={row.original} chain={chain} head={head} from={rewardsFrom} />,
                    }),
                ]),
            ]),
        [head, length, chain, rewardsFrom, showOffline]
    )
    return <DataTable className={rewardsFrom == null ? undefined : compact} columns={columns} rows={rows} getRowId={s => String(s.index)} />
}
