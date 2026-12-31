import AccountLink from '@/components/AccountLink'
import ScrollStrip from '@/components/ScrollStrip'
import {Tip} from '@/components/Tip'
import {BlockLink} from '@/components/links'
import {Card} from '@/components/ui/card'
import {Table, TableBody, TableCell, TableHead, TableHeader, TableRow} from '@/components/ui/table'
import type {ChainProps} from '@/lib/chain'
import {fmtInt, fmtPct} from '@/lib/format'
import {stallEvidence, type ValidatorSnapshot} from '@/lib/gql'
import {ss58Encode} from '@/lib/ss58'

export default async function StallWarning({session, chain}: {session: ValidatorSnapshot; chain: ChainProps}) {
    const {validators, stallPrevotes} = await stallEvidence(session.index)
    const votes = new Map<string, typeof stallPrevotes[number]>()
    for (const vote of stallPrevotes) if (!votes.has(vote.account.id)) votes.set(vote.account.id, vote)
    const sums = {canonical: 0n, noncanonical: 0n, silent: 0n}
    const rows = validators.map(({account, votingWeight}) => {
        const vote = votes.get(account.id)
        const kind = !vote ? 'silent' : vote.isCanonical ? 'canonical' : 'noncanonical'
        sums[kind] += BigInt(votingWeight)
        return {account, votingWeight, vote}
    })
    const share = (value: bigint | string) => fmtPct(value, session.totalVotingWeight)
    return (
        <Card size="flush" className="mt-4 gap-0">
            <div role="alert" className="grid gap-1.5 border-b bg-warn-soft px-4 py-3 text-xs">
                <strong className="text-sm">No finality advance for {fmtInt(session.stalledSessions)} {session.stalledSessions === 1 ? 'session' : 'sessions'}</strong>
                <div>Last anchor <BlockLink height={session.anchorBlock} /> · Session #{fmtInt(session.index)} · GRANDPA set #{fmtInt(session.grandpaSetId)}</div>
                <div>Validator payouts and bond refunds are paused.</div>
            </div>
            <h2 className="px-4 pt-3 text-sm font-semibold">Stall prevotes</h2>
            <div className="flex flex-wrap gap-x-5 gap-y-1 px-4 py-2 text-xs text-muted-foreground">
                <span>{share(sums.canonical)} canonical</span>
                <span>{share(sums.noncanonical)} noncanonical</span>
                <span>{share(sums.silent)} not recorded</span>
            </div>
            <ScrollStrip look="disc" stripClassName="*:min-w-full *:shrink-0 [&_[data-slot=table-container]]:overflow-visible">
                <Table className="whitespace-nowrap text-right">
                    <TableHeader><TableRow>
                        {['Validator', 'Voting weight', 'Prevote', 'Target', 'Round', 'Recorded in'].map(label => <TableHead key={label} className="text-right first:text-left">{label}</TableHead>)}
                    </TableRow></TableHeader>
                    <TableBody>
                        {rows.map(({account, votingWeight, vote}) => (
                            <TableRow key={account.id}>
                                <TableCell className="text-left"><AccountLink addr={ss58Encode(account.id, chain.ss58)} acc={account} copy={false} /></TableCell>
                                <TableCell>{share(votingWeight)}</TableCell>
                                <TableCell className={!vote ? 'text-muted-foreground' : vote.isCanonical ? 'text-good' : 'text-warn'}>
                                    {!vote ? 'Not recorded' : vote.isCanonical ? 'Canonical' : 'Noncanonical'}
                                </TableCell>
                                <TableCell>{vote ? <Tip text={`GRANDPA set #${fmtInt(vote.setId)} · ${vote.targetHash}`}><span tabIndex={0}>#{fmtInt(vote.targetNumber)}</span></Tip> : '—'}</TableCell>
                                <TableCell>{vote ? fmtInt(vote.round) : '—'}</TableCell>
                                <TableCell>{vote ? <BlockLink height={vote.recordedAt} /> : '—'}</TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </ScrollStrip>
        </Card>
    )
}
