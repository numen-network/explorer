import Approx from '@/components/Approx'
import Pager from '@/components/Pager'
import StatTile from '@/components/StatTile'
import ValidatorTableFrame from '@/components/ValidatorTableFrame'
import {LockExpiry, OfflineScore, RejoinAfter, ValidatorDeadline, ValidatorStatus} from '@/components/ValidatorStatus'
import {Card} from '@/components/ui/card'
import {chainDbHead, windowStart, type ChainProps} from '@/lib/chain'
import {fmtInt, fmtPct} from '@/lib/format'
import {validatorOffenceCounts, validatorOffences, validatorPayouts, validatorSnapshot, type ValidatorRow} from '@/lib/gql'
import {OFFENCE_DAYS, OFFENCE_LABEL} from '@/lib/offences'
import {paging} from '@/lib/paging'
import {loadRuntimes} from '@/lib/runtime'
import {validatorRules} from '@/lib/validatorRules'
import ValidatorRewardsTable from './ValidatorRewardsTable'
import {ValidatorOffencesTable} from './ValidatorOffencesTable'
import {tabHref, type TabCtx} from './shared'

export default async function Validator({hex, addr, sp}: TabCtx) {
    const pg = paging(sp)
    const page = await validatorOffences(hex, pg.size, pg.offset)
    return (
        <>
            <Card size="flush">
                <ValidatorOffencesTable rows={page.offences} />
            </Card>
            <Pager paging={pg} total={page.all.totalCount} href={tabHref(addr, 'validator')} />
        </>
    )
}

/** Session payouts with links to the paying block and event. */
export async function ValidatorRewards({hex, addr, sp, chain, total}: TabCtx & {total: number}) {
    const pg = paging(sp)
    const page = await validatorPayouts(hex, pg.size, pg.offset)
    return (
        <>
            <ValidatorTableFrame>
                <ValidatorRewardsTable rows={page.validatorPayouts} chain={chain} />
            </ValidatorTableFrame>
            <Pager paging={pg} total={total} href={tabHref(addr, 'validator-rewards')} />
        </>
    )
}

// the tile the whole Validator group shares, above its tab strip
export async function ValidatorHead({hex, chain, v}: {hex: string; chain: ChainProps; v: ValidatorRow}) {
    const head = await chainDbHead()
    await loadRuntimes(head.specVersion)
    const rules = validatorRules(head, chain)
    if (rules.bonded) {
        const {session} = await validatorSnapshot(head.height)
        const amount = (value: string | null) => value == null ? '—' : <Approx planck={value} decimals={chain.decimals} symbol={chain.symbol} breakable />
        return (
            <StatTile
                label="Status"
                value={<ValidatorStatus v={v} />}
                beside={[
                    {label: 'Bonded', value: amount(v.bondedAmount)},
                    {label: 'Voting weight', value: v.votingWeight == null ? '—' : fmtPct(v.votingWeight, session.totalVotingWeight), tip: 'Share of voting weight in the enacted GRANDPA set.'},
                    {label: 'Rewards', value: amount(v.rewards), tip: 'Session rewards paid since genesis.'},
                    {label: 'Offline score', value: <OfflineScore v={v} threshold={rules.offlineThreshold} />},
                    ...(v.unlockBlock == null ? [] : [{label: 'Unlock block', value: <ValidatorDeadline height={v.unlockBlock} head={head.height} blockTime={chain.blockTime} />}]),
                    ...(v.rejoinCooldown != null && v.rejoinCooldown > head.height ? [{label: 'Rejoin after', value: <RejoinAfter v={v} head={head.height} blockTime={chain.blockTime} />}] : []),
                ]}
                grid
                chips={v.lastActiveSession == null ? [] : [{text: `#${fmtInt(v.lastActiveSession)}`, note: 'last active session', tone: 'idle'}]}
                className="mt-4"
            />
        )
    }
    const counts = await validatorOffenceCounts(hex, windowStart(head, OFFENCE_DAYS))
    return <ValidatorTile v={v} offline={counts.offline.totalCount} equivocations={counts.equivocations.totalCount} chain={chain} head={head.height} renewEvery={rules.renewEvery} className="mt-4" />
}

export function ValidatorTile({v, offline, equivocations, chain, head, renewEvery, className}: {v: ValidatorRow; offline: number; equivocations: number; chain: ChainProps; head: number; renewEvery: string; className?: string}) {
    return (
        <StatTile
            label="Status"
            value={<ValidatorStatus v={v} />}
            beside={[
                {label: 'Locked', value: <Approx planck={v.lockedAmount} decimals={chain.decimals} symbol={chain.symbol} breakable />},
                {label: 'Lock expiry', value: <LockExpiry v={v} renewEvery={renewEvery} />},
                {label: 'Rejoin after', value: <RejoinAfter v={v} head={head} />},
                {label: OFFENCE_LABEL.Offline, value: fmtInt(offline)},
                {label: OFFENCE_LABEL.Equivocation, value: fmtInt(equivocations)},
                {label: 'Last active session', value: v.lastActiveSession != null ? `#${fmtInt(v.lastActiveSession)}` : '—'},
            ]}
            grid
            className={className}
        />
    )
}
