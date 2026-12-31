'use client'

import {ChevronRight} from 'lucide-react'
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
import {LockExpiry, OfflineScore, RejoinAfter, ValidatorDeadline, ValidatorStatus} from '@/components/ValidatorStatus'
import type {ValidatorSort, ValidatorSortBy} from '@/lib/actionFilters'
import type {ChainProps} from '@/lib/chain'
import {fmtBalance, fmtInt, fmtPct} from '@/lib/format'
import type {SessionRow, ValidatorListRow, ValidatorWeights} from '@/lib/gql'
import {OFFENCE_LABEL} from '@/lib/offences'
import {ss58Encode} from '@/lib/ss58'
import {Weight, WeightHead} from './Weight'
import {SessionDetails} from './SessionDetails'
import type {ValidatorRules} from '@/lib/validatorRules'

const col = columnsFor<ValidatorListRow>()
const num = {align: 'right', cellClassName: 'font-mono'} as const
const tally = (v: ValidatorListRow, kind: string) => v.offences.filter(o => o.kind === kind).length

/** Server ordering and links for sortable headings. */
export interface ValidatorSorting {
    sort: ValidatorSort | null
    hrefs: Record<ValidatorSortBy, string>
    weightOrders: {by: 'voting' | 'reward'; dir: 'asc' | 'desc'; href: string}[]
}

const compact = '[&_th]:px-1.5 [&_td:not([colspan])]:px-1.5 [&_th:first-child]:pl-3.5 [&_td:first-child:not([colspan])]:pl-3.5 [&_th:last-child]:pr-3.5 [&_td:last-child:not([colspan])]:pr-3.5 max-md:[&_td:not([colspan])]:text-[13px] max-md:[&_th]:px-1 max-md:[&_td:not([colspan])]:px-1 max-md:[&_td:first-child:not([colspan])]:pl-2.5 max-md:[&_th:first-child]:pl-2.5'

function qualification(v: ValidatorListRow) {
    let assessed = v.partial.length
    let passed = v.partial.filter(r => r.qualified).length
    for (const day of v.days) {
        assessed += day.assessed
        passed += day.qualified
    }
    return fmtPct(passed, assessed)
}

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

export function ValidatorsTable({rows, chain, head, rules, weights, sorting, filtered}: {weights?: ValidatorWeights; rows: ValidatorListRow[]; chain: ChainProps; head: number; rules: ValidatorRules; sorting: ValidatorSorting; filtered: boolean}) {
    const columns = useMemo(
        () =>
            col.columns([
                ...(rules.bonded ? [
                    col.display({
                        id: 'validator',
                        header: 'Validator',
                        meta: {className: 'w-full min-w-41 md:min-w-47 max-md:[&_.truncate]:text-xs'},
                        cell: ({row}) => (
                            <div className="grid justify-items-start gap-1">
                                <AccountLink addr={ss58Encode(row.original.account.id, chain.ss58)} acc={row.original.account} />
                                <ValidatorStatus v={row.original} />
                            </div>
                        ),
                    }),
                    col.display({
                        id: 'weight',
                        header: () => <WeightHead sorting={sorting} />,
                        meta: {...num, className: 'min-w-29 md:min-w-31', cellClassName: '[&_div>span.font-mono]:text-foreground'},
                        cell: ({row}) => weights ? <Weight row={row.original} totals={weights} sort={sorting.sort} /> : NONE,
                    }),
                    col.display({
                        id: 'bonded',
                        header: () => <AmountHead symbol={chain.symbol}><SortHead label="Bonded" href={sorting.hrefs.bonded} dir={sorting.sort?.by === 'bonded' ? sorting.sort.dir : undefined} /></AmountHead>,
                        meta: num,
                        cell: ({row}) => <Amount value={row.original.bondedAmount} chain={chain} approx />,
                    }),
                    col.display({
                        id: 'rewards',
                        header: () => <AmountHead symbol={chain.symbol}><SortHead label="Rewards" href={sorting.hrefs.rewards} dir={sorting.sort?.by === 'rewards' ? sorting.sort.dir : undefined} /><HelpTip text="Session rewards paid since genesis." /></AmountHead>,
                        meta: num,
                        cell: ({row}) => <Amount value={row.original.rewards} chain={chain} approx />,
                    }),
                    col.display({
                        id: 'qualified',
                        header: () => <>Qualified (30d)<HelpTip text="Share of assessed sessions passed in the last 30 days. Excludes the current session and migration grace." /></>,
                        meta: num,
                        cell: ({row}) => qualification(row.original),
                    }),
                    col.display({
                        id: 'score',
                        header: () => <>Offline score<HelpTip text="Current score and the threshold for an offline kick." /></>,
                        meta: num,
                        cell: ({row}) => <OfflineScore v={row.original} threshold={rules.offlineThreshold} />,
                    }),
                    ...(rows.some(v => v.unlockBlock != null) ? [col.display({
                        id: 'unlock', header: 'Unlock block', meta: num,
                        cell: ({row}) => row.original.unlockBlock == null ? NONE : <ValidatorDeadline height={row.original.unlockBlock} head={head} blockTime={chain.blockTime} />,
                    })] : []),
                ] : [
                    col.display({id: 'validator', header: 'Validator', meta: {className: 'w-full'}, cell: ({row}) => <AccountLink full addr={ss58Encode(row.original.account.id, chain.ss58)} acc={row.original.account} />}),
                    col.display({id: 'status', header: 'Status', cell: ({row}) => <ValidatorStatus v={row.original} />}),
                    col.display({id: 'locked', header: () => <SortHead label="Locked" href={sorting.hrefs.locked} dir={sorting.sort?.by === 'locked' ? sorting.sort.dir : undefined} />, meta: num, cell: ({row}) => fmtBalance(row.original.lockedAmount, chain.decimals, chain.symbol)}),
                    col.display({id: 'expiry', header: 'Lock expiry', meta: num, cell: ({row}) => <LockExpiry v={row.original} renewEvery={rules.renewEvery} />}),
                ]),
                ...(!rules.bonded || rows.some(v => (v.rejoinCooldown ?? 0) > head) ? [col.display({
                    id: 'rejoin', header: 'Rejoin after', meta: num,
                    cell: ({row}) => <RejoinAfter v={row.original} head={head} blockTime={rules.bonded ? chain.blockTime : undefined} />,
                })] : []),
                ...(!rules.bonded ? [col.display({id: 'offline', header: OFFENCE_LABEL.Offline, meta: num, cell: ({row}) => fmtInt(tally(row.original, 'Offline'))})] : []),
                rules.bonded
                    ? col.display({id: 'offences', header: 'Offences (30d)', meta: num, cell: ({row}) => <Offences v={row.original} />})
                    : col.display({id: 'equivocations', header: OFFENCE_LABEL.Equivocation, meta: num, cell: ({row}) => fmtInt(tally(row.original, 'Equivocation'))}),
                col.display({id: 'first', header: 'First seen', meta: {align: 'right'}, cell: ({row}) => <BlockLink height={row.original.firstSeenBlock} />}),
                col.display({id: 'session', header: 'Last session', meta: num, cell: ({row}) => (row.original.lastActiveSession != null ? `#${fmtInt(row.original.lastActiveSession)}` : '—')}),
            ]),
        [chain, head, rules, sorting, rows, weights]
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
    const amount = <Amount value={total} chain={chain} approx />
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
    const legacy = rewardsFrom == null
    const showOffline = legacy || rows.some(s => s.offline > 0)
    const columns = useMemo(() => {
        const validators = sessionCol.display({id: 'validators', header: 'Validators', meta: num, cell: ({row}) => fmtInt(row.original.validatorCount)})
        return sessionCol.columns([
            sessionCol.display({
                id: 'id', header: legacy ? 'ID' : 'Session', meta: {className: 'w-full', cellClassName: 'font-mono'},
                cell: ({row}) => row.getCanExpand() ? (
                    <button type="button" data-expand aria-expanded={row.getIsExpanded()} className="inline-flex cursor-pointer items-center gap-1.5 aria-expanded:text-primary">
                        <ChevronRight className={row.getIsExpanded() ? 'size-3 rotate-90' : 'size-3'} />
                        #{fmtInt(row.original.index)}
                    </button>
                ) : `#${fmtInt(row.original.index)}`,
            }),
            ...(legacy ? [] : [
                validators,
                sessionCol.display({
                    id: 'paid', header: () => <>Paid<HelpTip text="Validators who received a payout for this session." /></>, meta: num,
                    cell: ({row}) => row.original.endBlock == null || row.original.endBlock + 1 < rewardsFrom ? NONE : fmtInt(row.original.paidCount),
                }),
                sessionCol.display({
                    id: 'qualified', header: 'Qualified', meta: num,
                    cell: ({row: {original: s}}) => s.qualifiedCount == null ? NONE : (
                        <Tip text={`${fmtInt(s.assessedCount! - s.qualifiedCount)} missed`}><span tabIndex={0}>{fmtPct(s.qualifiedCount, s.assessedCount)}</span></Tip>
                    ),
                }),
                sessionCol.display({
                    id: 'anchored', header: 'Anchored', meta: num,
                    cell: ({row: {original: s}}) => {
                        if (s.finalityAdvanced == null) return NONE
                        if (s.finalityAdvanced) return <span className="text-good">Yes</span>
                        if (s.endBlock == null) return 'Pending'
                        return <span className="text-warn">No</span>
                    },
                }),
            ]),
            sessionCol.display({id: 'begin', header: legacy ? 'Block Begin' : 'Block begin', meta: {align: 'right'}, cell: ({row}) => <BlockLink height={row.original.startBlock} />}),
            sessionCol.display({id: 'end', header: legacy ? 'Block End' : 'Block end', meta: {align: 'right'}, cell: ({row}) => <SessionEnd s={row.original} head={head} length={length} />}),
            sessionCol.display({id: 'time', header: () => <TimeModeButton />, meta: {cellClassName: 'text-muted-foreground'}, cell: ({row}) => <TimeCell iso={row.original.timestamp} />}),
            ...(legacy ? [validators] : []),
            ...(showOffline ? [sessionCol.display({id: 'offline', header: 'Offline', meta: num, cell: ({row}) => fmtInt(row.original.offline)})] : []),
            sessionCol.display({id: 'equivocations', header: 'Equivocations', meta: num, cell: ({row}) => fmtInt(row.original.equivocations)}),
            ...(legacy ? [] : [sessionCol.display({id: 'fraud', header: 'Proof fraud', meta: num, cell: ({row}) => fmtInt(row.original.proofFrauds)})]),
            sessionCol.display({
                id: 'kicked', header: 'Kicked', meta: num,
                cell: ({row}) => row.original.kickBreaker
                    ? <Tip text="The offline kick circuit breaker tripped."><span tabIndex={0} className="text-warn">{fmtInt(row.original.kicked)} · Paused</span></Tip>
                    : fmtInt(row.original.kicked),
            }),
            ...(legacy ? [] : [sessionCol.display({
                id: 'rewards',
                header: () => <AmountHead symbol={chain.symbol}>Rewards</AmountHead>,
                meta: num,
                cell: ({row}) => <SessionRewards s={row.original} chain={chain} head={head} from={rewardsFrom} />,
            })]),
        ])
    }, [head, length, chain, rewardsFrom, showOffline, legacy])
    return (
        <DataTable
            className={legacy ? undefined : compact}
            columns={columns}
            rows={rows}
            getRowId={s => String(s.index)}
            canExpand={s => !legacy && s.totalVotingWeight != null && s.validatorCount > 0}
            expand={s => <SessionDetails index={s.index} liveHead={s.endBlock == null ? head : null} chain={chain} />}
        />
    )
}
