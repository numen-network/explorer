'use client'

import Link from '@/components/Link'
import {useMemo, type MouseEvent, type ReactNode} from 'react'
import {FileText, ScrollText} from 'lucide-react'
import {cn} from 'cn'
import {PARTICIPATION_DAYS} from '@/components/account/shared'
import AccountLink from '@/components/AccountLink'
import Approx from '@/components/Approx'
import {ArgsTable} from '@/components/ArgsTable'
import {RefCell} from '@/components/bounties'
import {TextDialog} from '@/components/ClampedText'
import CopyBtn from '@/components/CopyBtn'
import {columnsFor, DataTable, expander} from '@/components/DataTable'
import {NONE} from '@/components/Detail'
import DownloadBtn from '@/components/DownloadBtn'
import {emptyText} from '@/components/EmptyList'
import FeedButton from '@/components/FeedButton'
import HashText from '@/components/HashText'
import HelpTip from '@/components/HelpTip'
import {INLINE_ICON_BUTTON} from '@/components/inlineIconButton'
import {useHeads} from '@/components/blockStatus'
import {BlockLink, ExtrinsicLink} from '@/components/links'
import {TrackDeciding, TrackPhaseCount} from '@/components/referenda'
import RefList from '@/components/RefList'
import ScrollStrip from '@/components/ScrollStrip'
import ShareBar from '@/components/ShareBar'
import {SpendTag} from '@/components/spends'
import {TimeCell} from '@/components/TimeCell'
import {CROSS, RING, StepLinks, TICK} from '@/components/timeline'
import {Tip} from '@/components/Tip'
import {Badge} from '@/components/ui/badge'
import {Button} from '@/components/ui/button'
import {Progress} from '@/components/ui/progress'
import {Separator} from '@/components/ui/separator'
import {governanceFiltersUrl} from '@/lib/actionFilters'
import type {ArgNode} from '@/lib/args'
import type {ChainProps} from '@/lib/chain'
import {convictionLabel, type Decision} from '@/lib/conviction'
import {camelLabel, fmtBalance, fmtCount, fmtInt, fmtPct, fmtSpan, pctToNum, trackLabel} from '@/lib/format'
import type {DelegateRow, DelegatorRow, MatrixReferendum, OngoingReferendumSummary, PreimageRow, SpendStep, TrackRow, TreasurySpendRow, VoterRow} from '@/lib/gql'
import {EMPTY_TRACK_OCCUPANCY, type TrackOccupancy} from '@/lib/referendum'
import {payoutState, SPEND_KIND_LABEL, SPEND_STEP_LABEL, SPEND_STEP_TONE, spendState, spendWindowProgress, spendWindowTip, type SpendWindowProgress} from '@/lib/spends'
import {ss58Encode} from '@/lib/ss58'

function stopInteractive(e: MouseEvent) {
    if ((e.target as HTMLElement).closest('a,button')) e.stopPropagation()
}

const STEP_DOT = {
    pos: 'bg-good-soft text-good',
    neg: 'bg-destructive-soft text-destructive',
    idle: 'bg-background text-muted-foreground',
    primary: 'bg-primary-soft text-primary',
} as const

function SpendWindowCard({progress}: {progress: SpendWindowProgress}) {
    if (progress.kind === 'expired') {
        return (
            <div data-slot="spend-window" className="mt-2.5 mb-2 rounded-lg border bg-card px-3.5 py-2.5">
                <div className="flex items-baseline justify-between gap-3 text-xs">
                    <span className="font-medium text-destructive">{progress.label}</span>
                    <BlockLink height={progress.target} />
                </div>
                <Progress value={100} className="mt-1.5 h-1.5 bg-border *:data-[slot=progress-indicator]:bg-destructive" />
            </div>
        )
    }
    return (
        <div data-slot="spend-window" className="mt-2.5 mb-2 rounded-lg border bg-card px-3.5 py-2.5">
            <div className="flex items-baseline justify-between gap-3 text-xs">
                <span className="font-medium text-foreground">{progress.label}</span>
                <span className="font-mono text-muted-foreground">
                    {fmtPct(progress.elapsed, progress.span)} <span className="text-dim">· #{fmtInt(progress.target)}</span>
                </span>
            </div>
            <Progress value={pctToNum(BigInt(progress.elapsed), BigInt(progress.span))} className="mt-1.5 h-1.5 bg-border" />
        </div>
    )
}

function SpendWindowBound({height, iso, indexed, blockTime}: {height: number; iso: string | null; indexed: number; blockTime: number}) {
    if (height > indexed) {
        return (
            <span className="font-mono text-xs text-muted-foreground">
                in {fmtSpan((height - indexed) * blockTime)} <span className="text-dim">·</span> <span className="text-foreground">#{fmtInt(height)}</span>
            </span>
        )
    }
    return (
        <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <BlockLink height={height} />
            {iso && (
                <span className="text-xs text-muted-foreground">
                    <TimeCell iso={iso} cycle />
                </span>
            )}
        </span>
    )
}

function SpendStepItem({step, ss58}: {step: SpendStep; ss58: number}) {
    const tone = SPEND_STEP_TONE[step.method] ?? 'idle'
    const Icon = step.method === 'Paid' || step.method === 'Awarded' ? TICK : tone === 'neg' ? CROSS : RING
    return (
        <li className="group/step relative border-t py-3.5 pl-8 first:border-t-0 first:pt-1 last:pb-1">
            <span className={cn('absolute top-3.5 -left-[13px] grid size-[25px] place-items-center rounded-full group-first/step:top-1', STEP_DOT[tone])}>
                <Icon className="size-[14px]" strokeWidth={1.75} />
            </span>
            <div className="min-w-0">
                <div className="text-sm font-medium wrap-anywhere">{SPEND_STEP_LABEL[step.method] ?? camelLabel(step.method)}</div>
                {step.timestamp && (
                    <div className="mt-0.5 text-xs text-muted-foreground">
                        <TimeCell iso={step.timestamp} cycle />
                    </div>
                )}
                <div className="mt-1.5 flex flex-col items-start gap-1 text-xs sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
                    {step.indexInBlock != null ? (
                        <StepLinks block={step.block} event={{indexInBlock: step.indexInBlock, extrinsic: step.extrinsic}} />
                    ) : (
                        <>
                            <StepLinks block={step.block} />
                            {step.extrinsic && (
                                <span data-slot="step-link" className="inline-flex items-center gap-1">
                                    <ScrollText className="size-3 shrink-0 text-muted-foreground" />
                                    <ExtrinsicLink id={step.extrinsic.id} />
                                </span>
                            )}
                        </>
                    )}
                </div>
                {step.by && (
                    <div className="mt-1.5 flex items-baseline gap-3 text-xs">
                        <span className="shrink-0 text-muted-foreground">By</span>
                        <AccountLink addr={ss58Encode(step.by.id, ss58)} acc={step.by} />
                    </div>
                )}
                {step.paymentId != null && (
                    <div className="mt-1 flex items-baseline gap-3 text-xs">
                        <span className="shrink-0 text-muted-foreground">Payment id</span>
                        <span className="font-mono wrap-anywhere">{step.paymentId}</span>
                    </div>
                )}
            </div>
        </li>
    )
}

function SpendDetail({
    spend,
    steps,
    blockTimes,
    indexed,
    chain,
}: {
    spend: TreasurySpendRow
    steps: SpendStep[]
    blockTimes: Record<number, string | null>
    indexed: number
    chain: ChainProps
}) {
    const progress = spendWindowProgress(spend, indexed, chain.blockTime)
    const proposer = spend.referendum?.submitter ?? null
    const metaRows: [string, ReactNode][] = []
    if (proposer) metaRows.push(['Proposer', <AccountLink key="p" addr={ss58Encode(proposer.id, chain.ss58)} acc={proposer} />])
    if (spend.validFrom != null) {
        metaRows.push(['Valid from', <SpendWindowBound key="vf" height={spend.validFrom} iso={blockTimes[spend.validFrom] ?? null} indexed={indexed} blockTime={chain.blockTime} />])
    }
    if (spend.expireAt != null) {
        metaRows.push(['Expire at', <SpendWindowBound key="ea" height={spend.expireAt} iso={blockTimes[spend.expireAt] ?? null} indexed={indexed} blockTime={chain.blockTime} />])
    }
    const hasMeta = progress != null || metaRows.length > 0
    const timeline = (
        <div>
            <h3 className="text-[13px] font-semibold">
                Timeline <span className="ml-1 font-mono font-normal text-dim">{fmtInt(steps.length)}</span>
            </h3>
            {steps.length === 0 ? (
                <div className="mt-2 text-sm text-muted-foreground">None</div>
            ) : (
                <ol className="mt-2 ml-3 border-l">
                    {steps.map(step => (
                        <SpendStepItem key={step.id} step={step} ss58={chain.ss58} />
                    ))}
                </ol>
            )}
        </div>
    )
    return (
        <div data-slot="spend-detail" className="bg-[color-mix(in_srgb,var(--background)_60%,var(--card))] px-5 py-4">
            {hasMeta ? (
                <div className="grid grid-cols-[minmax(0,1fr)] gap-x-10 gap-y-5 md:grid-cols-2">
                    <div>
                        <h3 className="text-[13px] font-semibold">Metadata</h3>
                        {progress && <SpendWindowCard progress={progress} />}
                        {metaRows.length > 0 && (
                            <div className={cn('@container/meta text-sm', !progress && 'mt-1')}>
                                {metaRows.map(([label, value]) => (
                                    <div key={label} className="flex flex-col gap-0.5 border-t py-2 first:border-t-0 @min-[22rem]/meta:flex-row @min-[22rem]/meta:items-baseline @min-[22rem]/meta:gap-4">
                                        <span className="shrink-0 text-muted-foreground @min-[22rem]/meta:w-26">{label}</span>
                                        <div className="min-w-0 flex-1 wrap-anywhere">{value}</div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                    {timeline}
                </div>
            ) : (
                timeline
            )}
        </div>
    )
}

const scol = columnsFor<TreasurySpendRow>()

function SpendReferendumCell({r}: {r: TreasurySpendRow['referendum']}) {
    if (!r) return NONE
    const inner = (
        <Link href={`/referendum/${r.index}`} className="truncate text-primary hover:underline">
            <span className="font-mono">#{fmtInt(r.index)}</span>
            {r.title && <span className="text-foreground"> · {r.title}</span>}
        </Link>
    )
    return (
        <div className="grid" onClick={stopInteractive}>
            {r.title ? <Tip text={r.title}>{inner}</Tip> : inner}
        </div>
    )
}

function SpendPayoutCell({s, indexed, nextSpend, blockTime}: {s: TreasurySpendRow; indexed: number; nextSpend: number; blockTime: number}) {
    const state = payoutState(s, {head: indexed, blockTime, nextSpend})
    const tip = spendWindowTip(s)
    const withTip = (text: string) => (tip ? <Tip text={tip}><span>{text}</span></Tip> : text)
    if (state.note != null) return withTip(state.note)
    if (state.label === 'Paid' && s.paidAt != null) {
        return (
            <span onClick={stopInteractive}>
                {withTip('Paid at')} <BlockLink height={s.paidAt} />
            </span>
        )
    }
    if (state.label === 'Expired' && s.expireAt != null) {
        return (
            <span onClick={stopInteractive}>
                {withTip('Expired at')} <BlockLink height={s.expireAt} />
            </span>
        )
    }
    return NONE
}

export function TreasuryTable({
    rows,
    details = {},
    blockTimes = {},
    nextSpend,
    chain,
    filtered,
}: {
    rows: TreasurySpendRow[]
    details?: Record<string, SpendStep[]>
    blockTimes?: Record<number, string | null>
    nextSpend: number
    chain: ChainProps
    filtered?: boolean
}) {
    const {indexed} = useHeads()
    const columns = useMemo(
        () =>
            scol.columns([
                scol.display({id: 'id', header: 'Id', meta: {cellClassName: 'font-mono text-xs'}, cell: ({row}) => `#${row.original.id.split('-')[1]}`}),
                scol.display({id: 'kind', header: 'Kind', meta: {cellClassName: 'text-[13px]'}, cell: ({row}) => SPEND_KIND_LABEL[row.original.kind] ?? row.original.kind}),
                scol.display({
                    id: 'beneficiary',
                    header: 'Beneficiary',
                    cell: ({row}) => (
                        <span onClick={stopInteractive}>
                            <AccountLink addr={ss58Encode(row.original.beneficiary.id, chain.ss58)} acc={row.original.beneficiary} className="max-w-52" />
                        </span>
                    ),
                }),
                scol.display({id: 'referendum', header: 'Referendum', meta: {className: 'w-full min-w-[24ch]'}, cell: ({row}) => <SpendReferendumCell r={row.original.referendum} />}),
                scol.display({
                    id: 'status',
                    header: 'Status',
                    cell: ({row}) => <SpendTag state={spendState(row.original, indexed)} />,
                }),
                scol.display({
                    id: 'payout',
                    header: 'Payout',
                    meta: {cellClassName: 'text-xs text-muted-foreground'},
                    cell: ({row}) => <SpendPayoutCell s={row.original} indexed={indexed} nextSpend={nextSpend} blockTime={chain.blockTime} />,
                }),
                scol.display({id: 'amount', header: 'Amount', meta: {align: 'right', cellClassName: 'font-mono'}, cell: ({row}) => fmtBalance(row.original.amount, chain.decimals, chain.symbol)}),
                scol.display({
                    id: 'block',
                    header: 'Block',
                    meta: {align: 'right'},
                    cell: ({row}) => (
                        <span onClick={stopInteractive}>
                            <BlockLink height={row.original.block} />
                        </span>
                    ),
                }),
                expander(scol),
            ]),
        [chain, indexed, nextSpend]
    )
    return (
        <DataTable
            columns={columns}
            rows={rows}
            empty={emptyText('spends', filtered)}
            getRowId={s => s.id}
            canExpand={() => true}
            expand={s => <SpendDetail spend={s} steps={details[s.id] ?? []} blockTimes={blockTimes} indexed={indexed} chain={chain} />}
        />
    )
}

const tcol = columnsFor<TrackRow>()
const num = {align: 'right', cellClassName: 'font-mono'} as const

export function TracksTable({rows, ongoing, chain}: {rows: TrackRow[]; ongoing: Record<string, TrackOccupancy<OngoingReferendumSummary>>; chain: ChainProps}) {
    const columns = useMemo(() => {
        // periods are stored in blocks, the block count stays on hover
        const span = (blocks: number) => (
            <Tip text={fmtCount(blocks, 'block')}>
                <span>{fmtSpan(blocks * chain.blockTime)}</span>
            </Tip>
        )
        const occ = (id: string) => ongoing[id] ?? EMPTY_TRACK_OCCUPANCY
        return tcol.columns([
            tcol.display({
                id: 'track',
                header: 'Track',
                meta: {className: 'w-full', cellClassName: 'text-[13px] font-medium'},
                cell: ({row}) => {
                    const name = trackLabel(row.original.name)
                    return (
                        <span className="inline-flex items-center">
                            <Link href={governanceFiltersUrl('/governance', {track: row.original.id})} className="text-primary hover:underline">
                                {name}
                            </Link>
                            <FeedButton
                                variant="inline"
                                ariaLabel={`Atom feed for ${name}`}
                                feeds={[{href: `/governance/track/${row.original.id}/atom.xml`, title: name, description: `Referenda lifecycle events in ${name}`}]}
                                className="ml-1.5"
                            />
                        </span>
                    )
                },
            }),
            tcol.display({id: 'spend', header: 'Max spend', meta: num, cell: ({row}) => (row.original.maxSpend ? fmtBalance(row.original.maxSpend, chain.decimals, chain.symbol) : '—')}),
            tcol.display({
                id: 'deciding',
                header: 'Deciding',
                meta: num,
                cell: ({row}) => <TrackDeciding refs={occ(row.original.id).deciding} max={row.original.maxDeciding} ss58={chain.ss58} />,
            }),
            tcol.display({id: 'queueing', header: 'Queueing', meta: num, cell: ({row}) => <TrackPhaseCount refs={occ(row.original.id).queueing} ss58={chain.ss58} />}),
            tcol.display({id: 'preparing', header: 'Preparing', meta: num, cell: ({row}) => <TrackPhaseCount refs={occ(row.original.id).preparing} ss58={chain.ss58} />}),
            tcol.display({id: 'submission', header: 'Submission deposit', meta: num, cell: () => fmtBalance(chain.submissionDeposit, chain.decimals, chain.symbol)}),
            tcol.display({id: 'deposit', header: 'Decision deposit', meta: num, cell: ({row}) => fmtBalance(row.original.decisionDeposit, chain.decimals, chain.symbol)}),
            tcol.display({id: 'prepare', header: 'Prepare', meta: num, cell: ({row}) => span(row.original.preparePeriod)}),
            tcol.display({id: 'decision', header: 'Decision', meta: num, cell: ({row}) => span(row.original.decisionPeriod)}),
            tcol.display({id: 'confirm', header: 'Confirm', meta: num, cell: ({row}) => span(row.original.confirmPeriod)}),
            tcol.display({id: 'enactment', header: 'Min enactment', meta: num, cell: ({row}) => span(row.original.minEnactmentPeriod)}),
        ])
    }, [chain, ongoing])
    return <DataTable columns={columns} rows={rows} getRowId={t => t.id} />
}

const vcol = columnsFor<VoterRow>()

export function VotersTable({rows, chain}: {rows: VoterRow[]; chain: ChainProps}) {
    const columns = useMemo(() => {
        const votes = (planck: string) => <Approx planck={planck} decimals={chain.decimals} symbol={chain.symbol} />
        return vcol.columns([
            vcol.display({id: 'voter', header: 'Voter', meta: {className: 'w-full'}, cell: ({row}) => <AccountLink addr={ss58Encode(row.original.id, chain.ss58)} acc={row.original.account} />}),
            vcol.display({id: 'last', header: 'Last Vote', cell: ({row}) => <RefCell r={row.original.lastVote} />}),
            vcol.display({id: 'counts', header: 'Vote Counts', cell: ({row}) => <VoteCounts aye={row.original.aye} nay={row.original.nay} split={row.original.split} abstain={row.original.abstain} />}),
            vcol.display({id: 'participation', header: `Participation (${PARTICIPATION_DAYS}d)`, meta: num, cell: ({row}) => (row.original.open > 0 ? fmtPct(row.original.voted, row.original.open) : NONE)}),
            vcol.display({id: 'direct', header: 'Direct Votes', meta: num, cell: ({row}) => votes(row.original.directVotes)}),
            vcol.display({id: 'received', header: 'Received Votes', meta: num, cell: ({row}) => votes(row.original.receivedVotes)}),
            vcol.display({id: 'delegated', header: 'Delegated Votes', meta: num, cell: ({row}) => votes(row.original.delegatedVotes)}),
        ])
    }, [chain])
    return <DataTable columns={columns} rows={rows} empty={emptyText('voters')} getRowId={v => v.id} />
}

const dcol = columnsFor<DelegateRow>()

const WIN_RATE_TIP = 'A win counts a finished referendum where an aye vote was approved or a nay vote was not approved'

function VotesDelta({delta, decimals}: {delta: string; decimals: number}) {
    const n = BigInt(delta)
    const tone = n > 0n ? 'text-good' : n < 0n ? 'text-destructive' : 'text-dim'
    return <div className={cn('mt-0.5 text-[11px] leading-tight', tone)}>{n === 0n ? '0' : <Approx planck={n} decimals={decimals} move />}</div>
}

function VoteCounts({aye, nay, split, abstain}: {aye: number; nay: number; split: number; abstain: number}) {
    const total = aye + nay + split + abstain
    if (total === 0) return NONE
    const parts = [
        {label: 'Aye', n: aye, textCls: 'text-good', barCls: 'bg-good'},
        {label: 'Nay', n: nay, textCls: 'text-destructive', barCls: 'bg-destructive'},
        ...(split > 0 ? [{label: 'Split', n: split, textCls: 'text-warn', barCls: 'bg-warn'}] : []),
        {label: 'Abstain', n: abstain, textCls: 'text-muted-foreground', barCls: 'bg-dim'},
    ]
    return (
        <div className="inline-flex min-w-44 flex-col gap-1 py-0.5 text-left">
            <div className="text-xs leading-none whitespace-nowrap">
                <span className="text-muted-foreground">Total</span> <span className="font-mono font-semibold text-foreground">{fmtInt(total)}</span>
                {parts.map(p => (
                    <span key={p.label}>
                        <span className="mx-1.5 text-dim">·</span>
                        <span className={p.textCls}>{p.label}</span> <span className="font-mono font-medium text-foreground">{fmtInt(p.n)}</span>
                    </span>
                ))}
            </div>
            <div data-slot="vote-counts-bar" className="flex h-1 w-full overflow-hidden rounded-full">
                {parts
                    .filter(p => p.n > 0)
                    .map((p, i) => (
                        <div key={p.label} className={cn('min-w-1 basis-0', p.barCls, i > 0 && 'ml-0.5')} style={{flexGrow: p.n}} />
                    ))}
            </div>
        </div>
    )
}

function WinRate({wins, decided}: {wins: number; decided: number}) {
    if (decided === 0) return NONE
    const tone = wins * 10 >= decided * 7 ? 'text-good' : wins * 2 >= decided ? 'text-warn' : 'text-destructive'
    return <span className={tone}>{fmtPct(wins, decided)}</span>
}

export function DelegatesTable({rows, totalVotes, chain, singleTrack, filtered}: {rows: DelegateRow[]; totalVotes: string; chain: ChainProps; singleTrack?: boolean; filtered?: boolean}) {
    const columns = useMemo(
        () =>
            dcol.columns([
                dcol.display({id: 'delegate', header: 'Delegate', meta: {className: 'w-full'}, cell: ({row}) => <AccountLink addr={ss58Encode(row.original.id, chain.ss58)} acc={row.original.account} />}),
                dcol.display({id: 'delegators', header: 'Delegators', meta: num, cell: ({row}) => fmtInt(row.original.delegators)}),
                ...(!singleTrack ? [dcol.display({id: 'tracks', header: 'Tracks', meta: num, cell: ({row}) => fmtInt(row.original.tracks)})] : []),
                dcol.display({id: 'capital', header: 'Capital', meta: num, cell: ({row}) => <Approx planck={row.original.capital} decimals={chain.decimals} symbol={chain.symbol} />}),
                dcol.display({
                    id: 'votes',
                    header: () => (
                        <>
                            {singleTrack ? 'Votes' : 'Max Delegated'} <span className="font-normal text-dim">(7d)</span>
                        </>
                    ),
                    meta: num,
                    cell: ({row}) => (
                        <>
                            <Approx planck={row.original.votes} decimals={chain.decimals} symbol={chain.symbol} />
                            <VotesDelta delta={row.original.change7d} decimals={chain.decimals} />
                        </>
                    ),
                }),
                dcol.display({id: 'share', header: 'Vote Share', meta: {align: 'right'}, cell: ({row}) => <ShareBar part={row.original.votes} whole={totalVotes} />}),
                dcol.display({id: 'counts', header: 'Vote Counts', cell: ({row}) => <VoteCounts aye={row.original.aye} nay={row.original.nay} split={row.original.split} abstain={row.original.abstain} />}),
                dcol.display({id: 'participation', header: `Participation (${PARTICIPATION_DAYS}d)`, meta: num, cell: ({row}) => (row.original.open > 0 ? fmtPct(row.original.voted, row.original.open) : NONE)}),
                dcol.display({
                    id: 'winRate',
                    header: () => (
                        <>
                            Win Rate
                            <HelpTip text={WIN_RATE_TIP} />
                        </>
                    ),
                    meta: num,
                    cell: ({row}) => <WinRate wins={row.original.wins} decided={row.original.decided} />,
                }),
            ]),
        [chain, singleTrack, totalVotes]
    )
    return <DataTable columns={columns} rows={rows} empty={emptyText('delegates', filtered)} getRowId={d => d.id} />
}

const STANCE_LABEL: Record<Decision, string> = {
    aye: 'Aye',
    nay: 'Nay',
    split: 'Split',
    abstain: 'Abstain',
}

const STANCE_BG: Record<Decision, string> = {
    aye: 'bg-[color-mix(in_srgb,var(--good)_45%,var(--card))]',
    nay: 'bg-[color-mix(in_srgb,var(--destructive)_45%,var(--card))]',
    split: 'bg-[color-mix(in_srgb,var(--warn)_45%,var(--card))]',
    abstain: 'bg-[color-mix(in_srgb,var(--dim)_55%,var(--card))]',
}

const MATRIX_LEGEND: {stance: Decision | null; label: string}[] = [
    {stance: 'aye', label: 'Aye'},
    {stance: 'nay', label: 'Nay'},
    {stance: 'split', label: 'Split'},
    {stance: 'abstain', label: 'Abstain'},
    {stance: null, label: 'No Vote'},
]

function VoteStatus({stance}: {stance: Decision | null}) {
    return (
        <span role="img" aria-label={stance ? STANCE_LABEL[stance] : 'No Vote'} className="inline-flex size-5 items-center justify-center">
            {stance ? <span className={cn('size-3 rounded-[2px]', STANCE_BG[stance])} /> : <span className="h-0.5 w-2 rounded-[1px] bg-dim" />}
        </span>
    )
}

export function DelegateVotesMatrix({
    rows,
    referenda,
    ss58,
    filtered,
}: {
    rows: DelegateRow[]
    referenda: MatrixReferendum[]
    ss58: number
    filtered?: boolean
}) {
    if (referenda.length === 0) return <div className="py-2 text-sm text-muted-foreground">{emptyText('referenda', filtered)}</div>
    const hasSplit = rows.some(d => referenda.some(r => d.stanceByRef[r.index] === 'split'))
    const legend = MATRIX_LEGEND.filter(item => item.stance !== 'split' || hasSplit)
    return (
        <div data-slot="delegate-votes-matrix">
            <div className="relative flex">
                <div className="pointer-events-none absolute inset-x-0 top-8 h-px bg-border" />
                <div className="w-34 shrink-0 pr-3 whitespace-nowrap sm:w-56 sm:pr-4">
                    <div className="flex h-8 items-center text-xs font-medium text-muted-foreground">Account</div>
                    <div className="flex flex-col gap-y-2.5 py-3">
                        {rows.map(d => (
                            <div key={d.id} className="flex h-5 min-w-0 items-center text-sm">
                                <AccountLink addr={ss58Encode(d.id, ss58)} acc={d.account} copy={false} />
                            </div>
                        ))}
                    </div>
                </div>
                <ScrollStrip look="disc" className="min-w-0 flex-1 [--background:var(--card)]">
                    {referenda.map(r => (
                        <div key={r.index} data-slot="matrix-column" className="w-14 shrink-0 sm:w-15">
                            <div className="flex h-8 items-center justify-center">
                                <Tip text={r.title ?? `[${trackLabel(r.track.name)}] Referendum #${r.index}`}>
                                    <Link href={`/referendum/${r.index}`} className="font-mono text-xs font-medium text-muted-foreground hover:text-primary hover:underline">
                                        #{r.index}
                                    </Link>
                                </Tip>
                            </div>
                            <div className="flex flex-col items-center gap-y-2.5 py-3">
                                {rows.map(d => (
                                    <VoteStatus key={d.id} stance={d.stanceByRef[r.index] ?? null} />
                                ))}
                            </div>
                        </div>
                    ))}
                </ScrollStrip>
            </div>
            <Separator />
            <div role="group" aria-label="Votes legend" className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5 pt-3 text-xs text-muted-foreground">
                {legend.map(item => (
                    <span key={item.label} className="inline-flex items-center gap-1.5">
                        <VoteStatus stance={item.stance} />
                        {item.label}
                    </span>
                ))}
            </div>
        </div>
    )
}

const gcol = columnsFor<DelegatorRow>()

export function DelegatorsTable({rows, chain, singleTrack, filtered}: {rows: DelegatorRow[]; chain: ChainProps; singleTrack?: boolean; filtered?: boolean}) {
    const columns = useMemo(
        () =>
            gcol.columns([
                gcol.display({id: 'delegator', header: 'Delegator', meta: {className: 'w-1/2'}, cell: ({row}) => <AccountLink addr={ss58Encode(row.original.who.id, chain.ss58)} acc={row.original.who} />}),
                gcol.display({id: 'target', header: 'Target', meta: {className: 'w-1/2'}, cell: ({row}) => <AccountLink addr={ss58Encode(row.original.target.id, chain.ss58)} acc={row.original.target} />}),
                ...(!singleTrack ? [gcol.display({id: 'track', header: 'Track', meta: {cellClassName: 'text-[13px]'}, cell: ({row}) => trackLabel(row.original.track.name)})] : []),
                gcol.display({id: 'conviction', header: 'Conviction', meta: {cellClassName: 'font-mono'}, cell: ({row}) => convictionLabel(row.original.conviction)}),
                gcol.display({id: 'capital', header: 'Capital', meta: num, cell: ({row}) => <Approx planck={row.original.balance} decimals={chain.decimals} symbol={chain.symbol} />}),
                gcol.display({id: 'votes', header: 'Votes', meta: num, cell: ({row}) => <Approx planck={row.original.votes} decimals={chain.decimals} symbol={chain.symbol} />}),
            ]),
        [chain, singleTrack]
    )
    return <DataTable columns={columns} rows={rows} empty={emptyText('delegators', filtered)} getRowId={d => d.id} />
}

export type PreimageView = Omit<PreimageRow, 'bytes' | 'calls'> & {call: string | null; raw: string | null; view: ArgNode | null; text: {text: string; full?: string} | null; download: string | null}

const pcol = columnsFor<PreimageView>()

const PREIMAGE_TONE = {Requested: 'pos', Unrequested: 'primary', Cleared: 'idle'} as const

// the same text set twice on one referendum is one reference
function preimageRefs({metadataActions, referenda}: PreimageView) {
    const texts = new Map(metadataActions.map(a => [a.referendum.index, a.referendum.title]))
    const refs = [...texts].map(([index, title]) => ({index, title, href: `/referendum/${index}?tab=text`}))
    return [...refs, ...referenda.map(({index, title}) => ({index, title, href: `/referendum/${index}?tab=call`}))].sort((a, b) => a.index - b.index)
}

// its buttons sit in a row that expands, clicks stop here
function PreimageContent({row}: {row: PreimageView}) {
    return (
        <span className="inline-flex items-center" onClick={e => e.stopPropagation()}>
            {row.call || row.raw ? <span className="font-mono text-[13px]">{row.call ?? row.raw}</span> : row.title ? <span className="block max-w-22 truncate text-[13px] 2xl:max-w-96">{row.title}</span> : '—'}
            {row.text && (
                <TextDialog
                    {...row.text}
                    trigger={
                        <Button variant="outline" size="icon-xs" aria-label="View text" className={cn(INLINE_ICON_BUTTON, 'ml-1.5')}>
                            <FileText className="size-2.5" />
                        </Button>
                    }
                />
            )}
            {row.download && <DownloadBtn href={row.download} />}
        </span>
    )
}

export function PreimagesTable({rows, chain, filtered}: {rows: PreimageView[]; chain: ChainProps; filtered?: boolean}) {
    const columns = useMemo(
        () =>
            pcol.columns([
                pcol.display({
                    id: 'hash',
                    header: 'Hash',
                    meta: {cellClassName: 'font-mono text-xs'},
                    cell: ({row}) => (
                        <span className="inline-flex items-center" onClick={e => e.stopPropagation()}>
                            <HashText hash={row.original.hash} />
                            <CopyBtn text={row.original.hash} />
                        </span>
                    ),
                }),
                pcol.display({id: 'type', header: 'Type', meta: {cellClassName: 'text-[13px]'}, cell: ({row}) => row.original.kind ?? '—'}),
                pcol.display({id: 'content', header: 'Content', meta: {className: 'w-full'}, cell: ({row}) => <PreimageContent row={row.original} />}),
                pcol.display({id: 'referenda', header: 'Referenda', cell: ({row}) => <RefList refs={preimageRefs(row.original)} />}),
                pcol.display({
                    id: 'status',
                    header: 'Status',
                    cell: ({row}) => {
                        const {status, requestCount} = row.original
                        return <Badge variant={PREIMAGE_TONE[status as keyof typeof PREIMAGE_TONE] ?? 'idle'}>{status === 'Requested' && requestCount > 0 ? `Requested(${requestCount})` : status}</Badge>
                    },
                }),
                pcol.display({id: 'size', header: 'Size', meta: num, cell: ({row}) => (row.original.len == null ? '—' : fmtCount(row.original.len, 'byte'))}),
                pcol.display({
                    id: 'depositor',
                    header: 'Depositor',
                    cell: ({row}) => (row.original.depositor ? <AccountLink addr={ss58Encode(row.original.depositor.id, chain.ss58)} acc={row.original.depositor} /> : '—'),
                }),
                pcol.display({id: 'deposit', header: 'Deposit', meta: num, cell: ({row}) => (row.original.deposit == null ? '—' : <Approx planck={row.original.deposit} decimals={chain.decimals} symbol={chain.symbol} />)}),
                pcol.display({id: 'noted', header: 'Noted', meta: {align: 'right'}, cell: ({row}) => (row.original.notedBlock == null ? '—' : <BlockLink height={row.original.notedBlock} />)}),
                pcol.display({id: 'cleared', header: 'Cleared', meta: {align: 'right'}, cell: ({row}) => (row.original.clearedBlock == null ? '—' : <BlockLink height={row.original.clearedBlock} />)}),
                expander(pcol),
            ]),
        [chain]
    )
    return (
        <DataTable
            columns={columns}
            rows={rows}
            empty={emptyText('preimages', filtered)}
            getRowId={p => p.id}
            canExpand={p => p.view != null}
            expand={p => (
                <div className="px-5 py-3">
                    <ArgsTable node={p.view!} chain={chain} />
                </div>
            )}
        />
    )
}
