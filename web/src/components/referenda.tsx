import type {ReactNode} from 'react'
import {cn} from 'cn'
import AccountLink from '@/components/AccountLink'
import Approx from '@/components/Approx'
import {NONE} from '@/components/Detail'
import DotRow from '@/components/DotRow'
import {TimeCell} from '@/components/TimeCell'
import {Tip} from '@/components/Tip'
import {Badge} from '@/components/ui/badge'
import type {ChainProps} from '@/lib/chain'
import {fmtPct, pctToNum, trackLabel} from '@/lib/format'
import type {ReferendumDepositRow, ReferendumRow} from '@/lib/gql'
import {PHASE_LABEL, PHASE_TIP, phaseOf, type Phase, type ReferendumCountdown} from '@/lib/referendum'
import {ss58Encode} from '@/lib/ss58'

const FRAMED = 'bg-destructive shadow-[inset_0_0_0_2px_var(--destructive),inset_0_0_0_3px_var(--card)]'

const PHASE_BG: Record<Phase, string> = {
    WaitingForDeposit: 'bg-warn',
    Preparing: 'bg-warn',
    Queueing: 'bg-warn',
    Deciding: 'bg-primary',
    Confirming: 'bg-primary',
    Approved: 'bg-good',
    Executed: 'bg-good',
    ExecutedWithError: 'bg-destructive',
    CallUnavailable: 'bg-destructive',
    PermanentlyOverweight: 'bg-destructive',
    Rejected: FRAMED,
    TimedOut: 'bg-muted-foreground',
    Cancelled: 'bg-muted-foreground',
    Killed: FRAMED,
}

export function StatusBadge({phase, countdown, className}: {phase: Phase; countdown?: ReferendumCountdown | null; className?: string}) {
    if (!countdown)
        return (
            <Tip text={PHASE_TIP[phase]}>
                <Badge className={cn('block min-w-0 shrink rounded-md px-3 py-1.5 text-xs leading-none font-semibold text-ellipsis', PHASE_BG[phase], className)}>{PHASE_LABEL[phase]}</Badge>
            </Tip>
        )
    const soft = PHASE_TONE[phase] === 'warn' ? 'bg-warn-soft text-warn' : 'bg-primary-soft text-primary'
    return (
        <div data-slot="status-countdown" className={cn('inline-flex min-w-0 shrink items-center overflow-hidden rounded-md text-xs leading-none', className)}>
            <Tip text={PHASE_TIP[phase]}>
                <Badge className={cn('block min-w-0 shrink rounded-none px-3 py-1.5 text-xs leading-none font-semibold text-ellipsis max-sm:px-2', PHASE_BG[phase])}>{PHASE_LABEL[phase]}</Badge>
            </Tip>
            <Tip text={countdown.tip}>
                <span data-slot="referendum-countdown" className={cn('block shrink-0 px-2.5 py-1.5 font-mono text-xs leading-none font-medium whitespace-nowrap max-sm:px-2', soft)}>
                    {countdown.text}
                </span>
            </Tip>
        </div>
    )
}

const PHASE_TONE: Record<Phase, 'primary' | 'pos' | 'neg' | 'warn' | 'muted'> = {
    WaitingForDeposit: 'warn',
    Preparing: 'warn',
    Queueing: 'warn',
    Deciding: 'primary',
    Confirming: 'primary',
    Approved: 'pos',
    Executed: 'pos',
    ExecutedWithError: 'neg',
    CallUnavailable: 'neg',
    PermanentlyOverweight: 'neg',
    Rejected: 'neg',
    TimedOut: 'muted',
    Cancelled: 'muted',
    Killed: 'neg',
}

// the soft form a table row shows, in the tones PHASE_BG gives the cards
export function DepositState({state}: {state: ReferendumDepositRow['state']}) {
    return <span className={state === 'Slashed' ? 'text-destructive' : undefined}>{state}</span>
}

export function StatusTag({phase}: {phase: Phase}) {
    return (
        <Tip text={PHASE_TIP[phase]}>
            <Badge variant={PHASE_TONE[phase]}>{PHASE_LABEL[phase]}</Badge>
        </Tip>
    )
}

export function ReferendumByline({r, chain, countdown, className}: {r: ReferendumRow; chain: ChainProps; countdown?: ReferendumCountdown | null; className?: string}) {
    return (
        <div className={cn('flex flex-wrap items-center gap-x-4 gap-y-2 text-xs', className)}>
            <DotRow className="min-w-0">
                {r.submitter ? <AccountLink addr={ss58Encode(r.submitter.id, chain.ss58)} acc={r.submitter} /> : NONE}
                <Badge variant="secondary" className="rounded-full px-3 py-1 text-xs text-muted-foreground">
                    {trackLabel(r.track.name)}
                </Badge>
                <span className="text-muted-foreground">
                    <TimeCell iso={r.submittedTimestamp} cycle />
                </span>
            </DotRow>
            <StatusBadge phase={phaseOf(r)} countdown={countdown} className="ml-auto" />
        </div>
    )
}

// split reads green aye against red nay with the tally line between them,
// solid reads support against the issuance that never voted, the tick is
// what the curve demands right now
export function Gauge({value, need, variant, thin}: {value: number | null; need?: number | null; variant: 'split' | 'solid'; thin?: boolean}) {
    const clamp = (n: number) => Math.min(100, Math.max(0, n))
    const v = clamp(value ?? 0)
    return (
        <div className={cn('relative flex overflow-hidden rounded-full', thin ? 'h-1' : 'h-2')}>
            {value === null ? (
                <div className="flex-1 bg-border" />
            ) : (
                <>
                    <div className={variant === 'split' ? 'bg-good' : 'bg-support'} style={{width: `${v}%`}} />
                    {variant === 'split' && v > 0 && v < 100 && <div className={cn('shrink-0 bg-card', thin ? 'w-0.5' : 'w-[3px]')} />}
                    <div className={`flex-1 ${variant === 'split' ? 'bg-destructive' : 'bg-background'}`} />
                </>
            )}
            {need != null && <span className="absolute top-0 h-full w-px bg-foreground" style={{left: `${clamp(need)}%`}} />}
        </div>
    )
}

// both thresholds of a live referendum in a row's 40px slot, approval over support
export function ThresholdPair({ayes, nays, support, issuance, need}: {ayes: bigint; nays: bigint; support: bigint; issuance: bigint; need: {approval: number; support: number}}) {
    const cast = ayes + nays
    const line = (label: string, part: bigint, whole: bigint, at: number) => (
        <div>
            {label} {fmtPct(part, whole)} need {fmtPct(at, 100)}
        </div>
    )
    return (
        <Tip
            text={
                <div className="font-mono">
                    {line('Approval', ayes, cast, need.approval)}
                    {line('Support', support, issuance, need.support)}
                </div>
            }
        >
            <div data-slot="threshold-pair" className="flex w-10 shrink-0 flex-col gap-[3px] self-center">
                <Gauge value={cast > 0n ? pctToNum(ayes, cast) : null} need={need.approval} variant="split" thin />
                <Gauge value={issuance > 0n ? pctToNum(support, issuance) : null} need={need.support} variant="solid" thin />
            </div>
        </Tip>
    )
}

export function FinalTally({
    ayes,
    nays,
    support,
    issuance,
    chain,
}: {
    ayes: bigint
    nays: bigint
    support: bigint
    issuance: bigint
    chain: {decimals: number; symbol: string}
}) {
    const cast = ayes + nays
    const parts = [
        {v: ayes, bg: 'bg-good'},
        {v: nays, bg: 'bg-destructive'},
    ].filter(p => p.v > 0n)
    const row = (label: string, planck: bigint, share?: string) => (
        <>
            <span className="font-semibold">{label}</span>
            <span className="text-right font-mono">
                <Approx planck={planck} decimals={chain.decimals} symbol={chain.symbol} />
                {share && ` (${share})`}
            </span>
        </>
    )
    return (
        <Tip
            text={
                <div className="grid grid-cols-[auto_auto] gap-x-4 gap-y-0.5">
                    {row('Aye', ayes, cast > 0n ? fmtPct(ayes, cast) : undefined)}
                    {row('Nay', nays, cast > 0n ? fmtPct(nays, cast) : undefined)}
                    {row('Support', support)}
                    {row('Active issuance', issuance)}
                </div>
            }
        >
            <div data-slot="final-tally" className="mt-3 flex w-fit max-w-full flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                <div data-slot="tally-bar" className="flex h-1 w-12 shrink-0 gap-0.5 overflow-hidden rounded-full">
                    {parts.length === 0 ? (
                        <div className="flex-1 bg-border" />
                    ) : (
                        parts.map(p => <div key={p.bg} className={`min-w-1 basis-0 ${p.bg}`} style={{flexGrow: pctToNum(p.v, cast)}} />)
                    )}
                </div>
                <DotRow>
                    <span className="whitespace-nowrap">
                        <span className="text-muted-foreground">Approval </span>
                        <span className="font-mono">{fmtPct(ayes, cast)}</span>
                    </span>
                    <span className="whitespace-nowrap">
                        <span className="text-muted-foreground">Support </span>
                        <span className="font-mono">{fmtPct(support, issuance)}</span>
                    </span>
                </DotRow>
            </div>
        </Tip>
    )
}

export function ThresholdBar({label, part, whole, need, variant, foot}: {label: string; part: bigint; whole: bigint; need: number; variant: 'split' | 'solid'; foot?: ReactNode}) {
    const value = whole > 0n ? pctToNum(part, whole) : null
    const tone = value === null ? 'text-muted-foreground' : value >= need ? 'text-good' : 'text-destructive'
    return (
        <div className="min-w-0">
            <div className="flex items-baseline justify-between gap-2 text-[11px]">
                <span className="text-muted-foreground">{label}</span>
                <span className="font-mono">
                    <span className={tone}>{fmtPct(part, whole)}</span>
                    <span className="text-muted-foreground"> need {fmtPct(need, 100)}</span>
                </span>
            </div>
            <div className="mt-1">
                <Gauge value={value} need={need} variant={variant} />
            </div>
            {foot && <div className="mt-1 flex justify-between gap-2 font-mono text-[10px] text-muted-foreground">{foot}</div>}
        </div>
    )
}
