import {useEffect, useState} from 'react'
import AccountLink from '@/components/AccountLink'
import Approx from '@/components/Approx'
import HelpTip from '@/components/HelpTip'
import {Badge} from '@/components/ui/badge'
import {Tip} from '@/components/Tip'
import type {ChainProps} from '@/lib/chain'
import {fmtBalance, fmtPct} from '@/lib/format'
import type {DutyRow, SessionBreakdown} from '@/lib/gql'
import {ss58Encode} from '@/lib/ss58'

function Checks({duty, open, grace}: {duty: DutyRow; open: boolean; grace: boolean}) {
    if (grace || (!open && duty.qualified == null)) return <Tip text={grace ? 'Migration grace session' : 'Not assessed'}><span>—</span></Tip>
    const result = open ? 'In progress' : duty.qualified ? 'Passed' : 'Missed'
    const absent = open ? 'Pending' : 'Missed'
    const proof = (p: DutyRow['proof1']) => p == null ? absent : p.challenged ? 'Challenged' : 'Recorded'
    const states = [
        ['Vote', 'GRANDPA vote', duty.voted ? 'Recorded' : duty.voteExempt ? 'Exempt' : absent],
        ['P1', 'First state proof', proof(duty.proof1)],
        ['P2', 'Second state proof', proof(duty.proof2)],
    ]
    const detail = [result, ...states.map(([, name, status]) => `${name} · ${status}`)].join('\n')
    return (
        <Tip text={<span className="whitespace-pre-line">{detail}</span>}>
            <span className="inline-flex items-center gap-1" tabIndex={0} role="group" aria-label={detail}>
                {states.map(([label, , state]) => (
                    <Badge key={label} className="min-w-[23px] rounded px-1 py-px text-center leading-4" variant={state === 'Recorded' ? 'pos' : state === 'Pending' ? 'muted' : state === 'Exempt' ? 'primary' : 'neg'}>{label}</Badge>
                ))}
            </span>
        </Tip>
    )
}

const grid = 'grid grid-cols-[minmax(0,1fr)_3.25rem_3.25rem_4rem] items-center gap-x-1 gap-y-0.5 border-b py-1.5 text-right tabular-nums last:border-0 md:grid-cols-[minmax(0,1fr)_7rem_7.5rem_7.5rem_15rem] md:gap-x-2 lg:grid-cols-[minmax(0,1fr)_7.5rem_9rem_9rem_16rem] lg:gap-x-4'
const checks = 'max-md:col-start-1 max-md:row-start-2 max-md:text-left md:text-center'
const share = (part: string | null, whole: string | null) => part == null ? '—' : fmtPct(part, whole)

/** Refresh open sessions with the indexed head. Settled sessions have immutable checks and payments. */
export function SessionDetails({index, liveHead, chain}: {index: number; liveHead: number | null; chain: ChainProps}) {
    const [session, setSession] = useState<SessionBreakdown | null>()
    useEffect(() => {
        const controller = new AbortController()
        const {signal} = controller
        fetch(`/api/validators/session/${index}`, {signal, cache: 'no-store'})
            .then(async res => {
                const value = res.ok ? await res.json() as SessionBreakdown : null
                if (!signal.aborted) setSession(value)
            })
            .catch(() => {
                if (!signal.aborted) setSession(null)
            })
        return () => controller.abort()
    }, [index, liveHead])

    if (!session) return (
        <div role="status" className="px-4 py-3 text-xs text-muted-foreground">
            {session === null ? 'Unable to load session details.' : 'Loading session details…'}
        </div>
    )
    return <DutyRows session={session} chain={chain} />
}

function DutyRows({session, chain}: {session: SessionBreakdown; chain: ChainProps}) {
    const amounts = new Map(session.payouts.map(p => [p.validator.id, p.amount]))
    const open = session.endBlock == null
    return (
        <div className="bg-muted/40 py-2 pr-11 pl-3 text-xs md:pl-6 lg:px-12 lg:text-[13px]">
            <div className={`${grid} text-[11px] text-muted-foreground md:text-xs max-md:[&_svg]:hidden`}>
                <span className="text-left">Validator</span>
                <span className={checks}>Checks<HelpTip text="GRANDPA vote and two state proofs. Green means recorded, gray pending, blue exempt and red missed or challenged." /></span>
                <span className="max-md:row-span-2">Voting weight<HelpTip text="Share of GRANDPA voting weight in the enacted set." /></span>
                <span className="max-md:row-span-2">Reward weight<HelpTip text="Share of total paid weight at session start." /></span>
                <span className="max-md:row-span-2">Payout<span className="block md:hidden">{chain.symbol}</span></span>
            </div>
            {session.duties.map(duty => {
                const {account} = duty.validator
                const amount = amounts.get(account.id) ?? '0'
                return (
                    <div key={account.id} className={grid}>
                        <span className="min-w-0 truncate text-left"><AccountLink addr={ss58Encode(account.id, chain.ss58)} acc={account} copy={false} /></span>
                        <span className={checks}><Checks duty={duty} open={open} grace={session.isMigrationGrace} /></span>
                        <span className="max-md:row-span-2">{share(duty.votingWeight, session.totalVotingWeight)}</span>
                        <span className="max-md:row-span-2">{share(duty.paidWeight, session.totalPaidWeight)}</span>
                        <span className={`max-md:row-span-2 ${amount === '0' ? 'text-dim' : ''}`}>
                            {open ? '—' : <>
                                <span className="hidden wrap-anywhere md:inline">{fmtBalance(amount, chain.decimals, chain.symbol)}</span>
                                <span className="md:hidden"><Approx planck={amount} decimals={chain.decimals} breakable /></span>
                            </>}
                        </span>
                    </div>
                )
            })}
        </div>
    )
}
