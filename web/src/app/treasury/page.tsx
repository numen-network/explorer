import type {Metadata} from 'next'
import Approx from '@/components/Approx'
import {BountyTable} from '@/components/BountyTable'
import FeedButton from '@/components/FeedButton'
import Pager from '@/components/Pager'
import {FilterSelect} from '@/components/pills'
import StatTile from '@/components/StatTile'
import {TabNav} from '@/components/Tabs'
import {Card} from '@/components/ui/card'
import {Progress} from '@/components/ui/progress'
import {withHeads} from '@/components/withHeads'
import {TreasuryTable} from '@/app/governance/tables'
import {governanceFiltersUrl, loadTreasuryFilters, SPEND_KINDS, treasuryFiltersUrl} from '@/lib/actionFilters'
import {chainDbHead, chainProps} from '@/lib/chain'
import {fmtInt, fmtPct, fmtSpan, pctToNum, trackLabel} from '@/lib/format'
import {bountiesPage, treasurySpendDetails, treasurySpendsPage, treasurySummary} from '@/lib/gql'
import {atomAlternates} from '@/lib/metadata'
import {paging} from '@/lib/paging'
import {phaseOf} from '@/lib/referendum'
import {loadRuntimes} from '@/lib/runtime'
import {spendPeriodAt} from '@/lib/spendPeriod'
import {SPEND_KIND_LABEL, SPEND_STATES, spendState} from '@/lib/spends'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = {
    title: 'Treasury',
    ...atomAlternates([{url: '/treasury/atom.xml', title: 'Treasury & Bounties'}]),
}

async function TreasuryPage(props: PageProps<'/treasury'>) {
    await loadRuntimes()
    const sp = await props.searchParams
    const raw = loadTreasuryFilters(sp)
    const tab = raw.tab ?? 'spends'
    const pg = paging(sp)
    const [chain, head] = await Promise.all([chainProps(), chainDbHead()])
    const sum = await treasurySummary(head.height)
    const trackIds = sum.trackList.map(t => t.id)
    const chosen = (v: string | null, values: readonly string[]) => (v && values.includes(v) ? v : '')
    const kind = tab === 'spends' ? (raw.kind ?? '') : ''
    const status = tab === 'spends' ? chosen(raw.status, SPEND_STATES) : ''
    const track = tab === 'spends' ? chosen(raw.track, trackIds) : ''
    const on: Record<string, string> = tab === 'spends' ? {kind, status, track} : {}

    const [spends, bounties] = await Promise.all([
        tab === 'spends'
            ? treasurySpendsPage(pg.size, pg.offset, {kind: [...SPEND_KINDS], status: [...SPEND_STATES], track: trackIds}, on, head.height).then(async page => ({
                  ...page,
                  ...(await treasurySpendDetails(page.rows, head.height)),
              }))
            : null,
        tab === 'bounties' ? bountiesPage(pg.size, pg.offset, {status: []}, {}) : null,
    ])

    let requesting = 0n
    let confirming = 0n
    let requestingCount = 0
    for (const r of sum.ongoing) {
        if (r.proposalAmount != null) {
            const amount = BigInt(r.proposalAmount)
            requesting += amount
            requestingCount += 1
            if (phaseOf(r) === 'Confirming') confirming += amount
        }
    }

    let claimable = 0n
    let pending = 0n
    let approvedSpend = 0n
    for (const s of sum.unpaid) {
        const amount = BigInt(s.amount)
        const state = spendState(s, head.height)
        if (state === 'Claimable') claimable += amount
        else if (state === 'Pending') pending += amount
        else if (state === 'Approved') approvedSpend += amount
    }
    const unpaidTotal = claimable + pending + approvedSpend
    const latest = sum.dailyStats[0]
    const spendPeriod = spendPeriodAt(head.height, head.specVersion)
    const trackName = (id: string) => trackLabel(sum.trackList.find(t => t.id === id)?.name ?? id)

    const facetHref = (field: string, value: string) => {
        const next: Record<string, string> = {...on, ...(field ? {[field]: value} : {})}
        return treasuryFiltersUrl('/treasury', {
            tab: tab === 'spends' ? null : tab,
            kind: (next.kind || null) as (typeof SPEND_KINDS)[number] | null,
            status: next.status || null,
            track: next.track || null,
        })
    }

    const pageTotal = tab === 'spends' ? (spends?.total ?? 0) : (bounties?.total ?? 0)

    return (
        <div>
            <div className="mt-6 flex items-center justify-between gap-3">
                <h1 className="text-lg font-semibold">Treasury</h1>
                <FeedButton feeds={[{href: '/treasury/atom.xml', title: 'Treasury & Bounties', description: 'Treasury spends, bounties, and child bounties'}]} />
            </div>

            <div className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <StatTile
                    label="Treasury pot"
                    value={latest ? <Approx planck={latest.treasuryPot} decimals={chain.decimals} symbol={chain.symbol} breakable /> : '—'}
                />
                <StatTile
                    label="Treasury requesting"
                    href={governanceFiltersUrl('/governance', {type: 'treasury'})}
                    value={<Approx planck={requesting} decimals={chain.decimals} symbol={chain.symbol} breakable />}
                    chips={[
                        {
                            text: <Approx planck={confirming} decimals={chain.decimals} />,
                            note: 'confirming',
                            tone: confirming > 0n ? 'primary' : 'idle',
                            href: governanceFiltersUrl('/governance', {status: 'Confirming', type: 'treasury'}),
                        },
                        {
                            text: fmtInt(requestingCount),
                            note: requestingCount === 1 ? 'referendum' : 'referenda',
                            tone: requestingCount > 0 ? 'fg' : 'idle',
                        },
                    ]}
                />
                <StatTile
                    label="To be awarded"
                    tip="Approved spends users claim manually, plus local spends awarded at the end of the spend period"
                    value={<Approx planck={unpaidTotal} decimals={chain.decimals} symbol={chain.symbol} breakable />}
                    chips={[
                        {
                            text: <Approx planck={claimable} decimals={chain.decimals} />,
                            note: 'claimable',
                            tone: claimable > 0n ? 'warn' : 'idle',
                            href: treasuryFiltersUrl('/treasury', {status: 'Claimable'}),
                        },
                        {
                            text: <Approx planck={pending} decimals={chain.decimals} />,
                            note: 'pending',
                            tone: pending > 0n ? 'fg' : 'idle',
                            href: treasuryFiltersUrl('/treasury', {status: 'Pending'}),
                        },
                        ...(approvedSpend > 0n
                            ? [
                                  {
                                      text: <Approx planck={approvedSpend} decimals={chain.decimals} />,
                                      note: 'approved',
                                      tone: 'warn' as const,
                                      href: treasuryFiltersUrl('/treasury', {status: 'Approved'}),
                                  },
                              ]
                            : []),
                    ]}
                />
                <StatTile
                    label="Spend period"
                    tip="Approved local spends and bounties are awarded at the end of each spend period"
                    value={
                        <>
                            {fmtSpan(spendPeriod.blocksLeft * chain.blockTime)}
                            <span className="font-normal text-dim"> / {fmtSpan(spendPeriod.period * chain.blockTime)}</span>
                        </>
                    }
                    foot={
                        <div className="flex items-center gap-3">
                            <Progress value={pctToNum(BigInt(spendPeriod.elapsed), BigInt(spendPeriod.period))} className="h-1.5 min-w-10 flex-1" />
                            <span className="shrink-0 font-mono text-muted-foreground">
                                {fmtPct(spendPeriod.elapsed, spendPeriod.period)} <span className="text-dim">· #{fmtInt(spendPeriod.next)}</span>
                            </span>
                        </div>
                    }
                />
            </div>

            <div className="mt-7">
                <TabNav
                    aria-label="Treasury"
                    items={[
                        {label: 'Spends', count: sum.spends.totalCount, href: '/treasury?tab=spends', active: tab === 'spends'},
                        {label: 'Bounties', count: sum.bounties.totalCount, href: '/treasury?tab=bounties', active: tab === 'bounties'},
                    ]}
                />
                <div className="mt-4">
                    {spends && spends.all > 0 && (
                        <div className="mb-4 flex flex-wrap items-center gap-x-6 gap-y-2">
                            <FilterSelect label="Kind" labelClassName="w-12" values={[...SPEND_KINDS]} counts={spends.counts.kind} labelOf={v => SPEND_KIND_LABEL[v]} value={kind} href={v => facetHref('kind', v)} />
                            <FilterSelect label="Status" labelClassName="w-12" values={[...SPEND_STATES]} counts={spends.counts.status} labelOf={v => v} value={status} href={v => facetHref('status', v)} />
                            <FilterSelect label="Track" labelClassName="w-12" values={trackIds} counts={spends.counts.track} labelOf={trackName} value={track} href={v => facetHref('track', v)} />
                        </div>
                    )}
                    {spends && (
                        <Card size="flush">
                            <TreasuryTable rows={spends.rows} details={spends.stepsById} blockTimes={spends.blockTimes} nextSpend={spendPeriod.next} chain={chain} filtered={spends.all > 0 && !!(kind || status || track)} />
                        </Card>
                    )}
                    {bounties && (
                        <Card size="flush">
                            <BountyTable rows={bounties.rows} chain={chain} />
                        </Card>
                    )}
                </div>
                <Pager paging={pg} total={pageTotal} href={facetHref('', '')} />
            </div>
        </div>
    )
}

export default withHeads(TreasuryPage)
