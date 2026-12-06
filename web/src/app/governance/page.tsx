import type {Metadata} from 'next'
import Link from 'next/link'
import type {ReactNode} from 'react'
import {FileText} from 'lucide-react'
import {qualified} from '@/components/calls'
import {describePreimage} from '@/lib/args'
import {markArgs} from '@/lib/argMarks'
import {PARTICIPATION_DAYS, participationFrom} from '@/components/account/shared'
import Approx from '@/components/Approx'
import {NONE} from '@/components/Detail'
import EmptyList from '@/components/EmptyList'
import FeedButton, {type FeedItem} from '@/components/FeedButton'
import Pager from '@/components/Pager'
import StatTile, {type StatChip} from '@/components/StatTile'
import SearchBox from '@/components/SearchBox'
import {TabNav} from '@/components/Tabs'
import {Tip} from '@/components/Tip'
import {FilterSelect} from '@/components/pills'
import {GovernanceStatsOverview, GovernanceTurnoutCharts, ThresholdChart, TrackDelegationCharts} from '@/components/charts'
import {FinalTally, ReferendumByline, ThresholdBar, TrackDeciding, TrackPhaseCount} from '@/components/referenda'
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card'
import {Progress} from '@/components/ui/progress'
import {Separator} from '@/components/ui/separator'
import {governanceFiltersUrl, loadGovernanceFilters, PREIMAGE_STATUSES, PRIME_PALLETS, REFERENDUM_SORTS, SCHEDULER_RESULT_LABEL, SCHEDULER_RESULTS, SPEND_KINDS, type PrimePallet, type ReferendumSort, type SchedulerResult} from '@/lib/actionFilters'
import {chainDbHead, chainProps, windowStart} from '@/lib/chain'
import {fmtBalance, fmtCount, fmtInt, fmtPct, fmtSpan, pctToNum, shortHash, trackLabel, truncFixed} from '@/lib/format'
import type {Curve} from '@/lib/curves'
import {buildGovernanceStats} from '@/lib/governanceStats'
import {primeCallViews} from '@/lib/primeCalls'
import {activeIssuanceOf, EMPTY_TRACK_OCCUPANCY, needsNow, ONGOING_PHASES, PHASE_LABEL, phaseOf, REFERENDUM_STATUSES, REFERENDUM_TYPE_LABEL, REFERENDUM_TYPES, referendumCountdown, trackOccupancy, type Phase, type ReferendumType} from '@/lib/referendum'
import {delegatesPage, delegatorsPage, executedTasksPage, firstBlockSince, governanceStats, governanceSummary, preimagesPage, primeCallsCount, primeCallsPage, primeKeyChangesPage, primeOverview, referendaPage, scheduledTasksPage, specVersionAt, trackList, tracksPage, treasurySpendDetails, treasurySpendsPage, votersPage} from '@/lib/gql'
import {atomAlternates} from '@/lib/metadata'
import {paging} from '@/lib/paging'
import {blockTimeAt, blocksConstant, callPallets, loadRuntimes} from '@/lib/runtime'
import {scheduledTaskViews} from '@/lib/scheduler'
import {spendPeriodAt} from '@/lib/spendPeriod'
import {SPEND_KIND_LABEL, SPEND_STATES, spendState} from '@/lib/spends'
import {PrimeCallsTable, PrimeKeyChanges, PrimeOverview} from './prime'
import {ExecutedTasksTable, ScheduledTasksTable} from './scheduler'
import {DelegatesTable, DelegateVotesMatrix, DelegatorsTable, PreimagesTable, TracksTable, TreasuryTable, VotersTable} from './tables'
import {withHeads} from '@/components/withHeads'

export const dynamic = 'force-dynamic'

export async function generateMetadata(props: PageProps<'/governance'>): Promise<Metadata> {
    const raw = loadGovernanceFilters(await props.searchParams)
    if (raw.tab === 'treasury') {
        return {
            title: 'Governance',
            ...atomAlternates([
                {url: '/treasury/atom.xml', title: 'Treasury & Bounties'},
                {url: '/governance/atom.xml', title: 'Governance'},
            ]),
        }
    }
    if (raw.track) {
        try {
            const {tracks} = await trackList()
            const matched = tracks.find(t => t.id === raw.track)
            if (matched) {
                return {
                    title: 'Governance',
                    ...atomAlternates([
                        {url: `/governance/track/${matched.id}/atom.xml`, title: `Governance · ${trackLabel(matched.name)}`},
                        {url: '/governance/atom.xml', title: 'Governance'},
                    ]),
                }
            }
        } catch {}
    }
    return {
        title: 'Governance',
        ...atomAlternates([
            {url: '/governance/atom.xml', title: 'Governance'},
            {url: '/treasury/atom.xml', title: 'Treasury & Bounties'},
        ]),
    }
}

async function preimageViews(status: string, hash: string, limit: number, offset: number) {
    const page = await preimagesPage(status, hash, limit, offset)
    const rows = await Promise.all(
        page.rows.map(async ({bytes, calls, ...p}) => {
            const view = bytes ? describePreimage(p.id, bytes, await specVersionAt(p.notedBlock!)) : null
            const body = view?.kind === 'fields' ? view.fields[0][1] : null
            return {...p, call: calls?.[0] ? qualified(calls[0]) : null, raw: p.kind === 'Raw' && bytes ? shortHash(bytes) : null, view, text: body?.kind === 'hex' && body.text ? {text: body.text.text, full: body.text.full} : null, download: bytes ? `/api/bytes?preimage=${p.id}&hash=${p.hash}` : null}
        })
    )
    await markArgs(rows.map(p => p.view))
    return {...page, rows}
}

async function GovernancePage(props: PageProps<'/governance'>) {
    await loadRuntimes()
    const sp = await props.searchParams
    const raw = loadGovernanceFilters(sp)
    const tab = raw.tab ?? 'referenda'
    const pg = paging(sp)
    const [chain, head, sum] = await Promise.all([chainProps(), chainDbHead(), governanceSummary()])
    const trackIds = sum.trackList.map(t => t.id)
    const chosen = (v: string | null, values: readonly string[]) => (v && values.includes(v) ? v : '')
    const track = chosen(raw.track, trackIds)
    const kind = tab === 'treasury' ? (raw.kind ?? '') : ''
    const type = tab === 'referenda' ? (raw.type ?? '') : ''
    const sort = tab === 'referenda' ? (raw.sort ?? '') : ''
    const allPallets = tab === 'scheduler-executed' ? callPallets() : []
    const primePallet = tab === 'prime' ? (chosen(raw.pallet, PRIME_PALLETS) as PrimePallet | '') : ''
    const pallet = tab === 'prime' ? primePallet : tab === 'scheduler-executed' ? chosen(raw.pallet, allPallets) : ''
    const query = tab === 'preimages' ? raw.q.trim() : ''
    const status = chosen(raw.status, tab === 'referenda' ? REFERENDUM_STATUSES : tab === 'treasury' ? SPEND_STATES : tab === 'preimages' ? PREIMAGE_STATUSES : tab === 'scheduler-executed' ? SCHEDULER_RESULTS : [])
    const on: Record<string, string> = tab === 'referenda' ? {status, type, track} : tab === 'treasury' ? {kind, status, track} : tab === 'delegates' || tab === 'delegators' || tab === 'statistics' ? {track} : tab === 'prime' ? {pallet} : tab === 'preimages' ? {status, q: query} : tab === 'scheduler-executed' ? {status, pallet} : {}

    const [refs, spends, tracks, voters, delegates, delegators, statRows, primeData, preimages, scheduledData, executedData] = await Promise.all([
        tab === 'referenda' ? referendaPage(pg.size, pg.offset, {status: [...REFERENDUM_STATUSES], type: [...REFERENDUM_TYPES], track: trackIds}, on, sort) : null,
        tab === 'treasury'
            ? treasurySpendsPage(pg.size, pg.offset, {kind: [...SPEND_KINDS], status: [...SPEND_STATES], track: trackIds}, on, head.height).then(async page => ({
                  ...page,
                  ...(await treasurySpendDetails(page.rows, head.height)),
              }))
            : null,
        tab === 'tracks' ? tracksPage(pg.size, pg.offset) : null,
        tab === 'voters' ? firstBlockSince(windowStart(head, PARTICIPATION_DAYS)).then(windowBlock => votersPage(pg.size, pg.offset, head.height, first => participationFrom(first, windowBlock))) : null,
        tab === 'delegates'
            ? Promise.all([firstBlockSince(windowStart(head, 7)), firstBlockSince(windowStart(head, PARTICIPATION_DAYS))]).then(([from7d, windowBlock]) =>
                  delegatesPage(pg.size, pg.offset, trackIds, track, head.height, from7d, first => participationFrom(first, windowBlock))
              )
            : null,
        tab === 'delegators' ? delegatorsPage(pg.size, pg.offset, trackIds, track) : null,
        tab === 'statistics' ? governanceStats(head.height) : null,
        tab === 'prime' || tab === 'prime-keys'
            ? primeOverview().then(async overview => {
                  if (tab === 'prime') {
                      const calls = await primeCallsPage(overview.tenures, primePallet, pg.size, pg.offset)
                      return {overview, calls: {...calls, rows: await primeCallViews(calls.rows)}, keys: null, totalCalls: calls.all}
                  }
                  const [totalCalls, keys] = await Promise.all([primeCallsCount(overview.tenures), primeKeyChangesPage(pg.size, pg.offset)])
                  return {overview, calls: null, keys, totalCalls}
              })
            : null,
        tab === 'preimages' ? preimageViews(status, query, pg.size, pg.offset) : null,
        tab === 'scheduler' ? scheduledTasksPage(pg.size, pg.offset).then(async d => ({...d, rows: await scheduledTaskViews(d.rows)})) : null,
        tab === 'scheduler-executed' ? executedTasksPage(status as SchedulerResult | '', pallet, allPallets, pg.size, pg.offset).then(async d => ({...d, rows: await scheduledTaskViews(d.rows)})) : null,
    ])

    const stats = statRows ? buildGovernanceStats(sum.trackList, statRows, track) : null
    const latest = sum.dailyStats[0]
    const activeIssuance = latest ? BigInt(latest.issuanceTotal) - BigInt(latest.issuanceInactive) : 0n
    const pageTotal = {referenda: refs?.total ?? 0, treasury: spends?.total ?? 0, tracks: sum.tracks.totalCount, voters: sum.voters.totalCount, delegates: delegates?.total ?? 0, delegators: delegators?.total ?? 0, statistics: null, prime: primeData?.calls?.total ?? 0, 'prime-keys': primeData?.overview.keyChanges ?? 0, preimages: preimages?.total ?? 0, scheduler: scheduledData?.total ?? 0, 'scheduler-executed': executedData?.total ?? 0}[tab]

    const phaseCounts: Partial<Record<Phase, number>> = {}
    let requesting = 0n
    let confirming = 0n
    let requestingCount = 0
    for (const r of sum.ongoing) {
        const phase = phaseOf(r)
        phaseCounts[phase] = (phaseCounts[phase] ?? 0) + 1
        if (r.proposalAmount != null) {
            const amount = BigInt(r.proposalAmount)
            requesting += amount
            requestingCount += 1
            if (phase === 'Confirming') confirming += amount
        }
    }
    const ongoingChips: StatChip[] = ONGOING_PHASES.map(phase => {
        const n = phaseCounts[phase] ?? 0
        return {
            text: fmtInt(n),
            note: PHASE_LABEL[phase].toLowerCase(),
            tone: n === 0 ? 'idle' : phase === 'Confirming' || phase === 'Deciding' ? 'primary' : 'warn',
            href: governanceFiltersUrl('/governance', {status: phase}),
        }
    })
    const treasuryChips: StatChip[] = [
        {text: <Approx planck={requesting} decimals={chain.decimals} />, note: 'requesting', tone: requesting > 0n ? 'fg' : 'idle'},
        {text: <Approx planck={confirming} decimals={chain.decimals} />, note: 'confirming', tone: confirming > 0n ? 'primary' : 'idle'},
    ]

    let claimable = 0n
    let pending = 0n
    let approvedSpend = 0n
    for (const s of spends?.unpaid ?? []) {
        const amount = BigInt(s.amount)
        const state = spendState(s, head.height)
        if (state === 'Claimable') claimable += amount
        else if (state === 'Pending') pending += amount
        else if (state === 'Approved') approvedSpend += amount
    }
    const unpaidTotal = claimable + pending + approvedSpend
    const spendPeriod = spends ? spendPeriodAt(head.height, head.specVersion) : null
    const spendOverview = spends && spendPeriod && (
        <div className="mb-4 grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-3">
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
                        href: governanceFiltersUrl('/governance', {tab: 'treasury', status: 'Claimable'}),
                    },
                    {
                        text: <Approx planck={pending} decimals={chain.decimals} />,
                        note: 'pending',
                        tone: pending > 0n ? 'fg' : 'idle',
                        href: governanceFiltersUrl('/governance', {tab: 'treasury', status: 'Pending'}),
                    },
                    ...(approvedSpend > 0n
                        ? [
                              {
                                  text: <Approx planck={approvedSpend} decimals={chain.decimals} />,
                                  note: 'approved',
                                  tone: 'warn' as const,
                                  href: governanceFiltersUrl('/governance', {tab: 'treasury', status: 'Approved'}),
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
    )

    // a pick keeps the other dimensions and drops paging
    const facetHref = (field: string, value: string) => {
        const next: Record<string, string> = {...on, ...(sort ? {sort} : {}), ...(field ? {[field]: value} : {})}
        return governanceFiltersUrl('/governance', {
            tab,
            q: next.q || '',
            kind: (next.kind || null) as (typeof SPEND_KINDS)[number] | null,
            status: next.status || null,
            type: (next.type || null) as ReferendumType | null,
            track: next.track || null,
            pallet: next.pallet || null,
            sort: (next.sort || null) as ReferendumSort | null,
        })
    }
    const FacetRow = ({label, field, values, counts, labelOf}: {label: string; field: string; values: string[]; counts: Record<string, number>; labelOf: (v: string) => string}) => (
        <FilterSelect label={label} labelClassName="w-12" values={values} counts={counts} labelOf={labelOf} value={on[field] ?? ''} href={v => facetHref(field, v)} />
    )
    const trackName = (id: string) => trackLabel(sum.trackList.find(t => t.id === id)?.name ?? id)

    const spendFilter = spends && spends.all > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-x-6 gap-y-2">
            <FacetRow label="Kind" field="kind" values={[...SPEND_KINDS]} counts={spends.counts.kind} labelOf={v => SPEND_KIND_LABEL[v]} />
            <FacetRow label="Status" field="status" values={[...SPEND_STATES]} counts={spends.counts.status} labelOf={v => v} />
            <FacetRow label="Track" field="track" values={trackIds} counts={spends.counts.track} labelOf={trackName} />
        </div>
    )

    const referendaFilter = refs && refs.all > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-x-6 gap-y-2">
            <FacetRow label="Status" field="status" values={[...REFERENDUM_STATUSES]} counts={refs.counts.status} labelOf={v => PHASE_LABEL[v as Phase]} />
            <FacetRow label="Type" field="type" values={[...REFERENDUM_TYPES]} counts={refs.counts.type} labelOf={v => REFERENDUM_TYPE_LABEL[v as ReferendumType]} />
            <FacetRow label="Track" field="track" values={trackIds} counts={refs.counts.track} labelOf={trackName} />
            <FilterSelect
                label="Sort"
                labelClassName="w-12"
                all={false}
                values={['', ...REFERENDUM_SORTS]}
                labelOf={v => (v === 'activity' ? 'Latest activity' : 'Newest')}
                value={sort}
                href={v => facetHref('sort', v)}
            />
        </div>
    )

    const delegationData = delegates ?? delegators
    const trackDelegationById = new Map((delegationData?.trackDelegations ?? []).map(t => [t.id, t]))
    const delegationTracks = sum.trackList.map(t => {
        const d = trackDelegationById.get(t.id)
        return {name: trackLabel(t.name), delegators: d?.delegators ?? 0, delegates: d?.delegates ?? 0, capital: d?.capital ?? '0', votes: d?.votes ?? '0'}
    })
    const delegationSum = delegationData?.summary ?? {delegates: 0, delegators: 0, capital: '0', maxTrackVotes: '0'}
    const delegationOverview = delegationData && delegationData.all > 0 && (
        <>
            <StatTile
                label="Delegates"
                value={fmtInt(delegationSum.delegates)}
                beside={[
                    {label: 'Delegators', value: fmtInt(delegationSum.delegators)},
                    {label: 'Capital', value: <Approx planck={delegationSum.capital} decimals={chain.decimals} symbol={chain.symbol} breakable />},
                    {label: 'Max delegations', value: <Approx planck={delegationSum.maxTrackVotes} decimals={chain.decimals} symbol={chain.symbol} breakable />},
                ]}
                pairs
                className="mb-4"
            />
            <TrackDelegationCharts tracks={delegationTracks} decimals={chain.decimals} symbol={chain.symbol} />
        </>
    )

    const delegationTabs = (tab === 'delegates' || tab === 'delegators') && (
        <TabNav
            aria-label="Delegates"
            className="mb-4"
            items={[
                {label: 'Delegates', count: sum.delegates.totalCount, href: '/governance?tab=delegates', active: tab === 'delegates'},
                {label: 'Delegators', count: sum.delegations.totalCount, href: '/governance?tab=delegators', active: tab === 'delegators'},
            ]}
        />
    )

    const delegationFilter = delegationData && delegationData.all > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-x-6 gap-y-2">
            <FilterSelect label="Track" labelClassName="w-12" values={trackIds} counts={delegationData.counts.track} allCount={delegationData.all} labelOf={trackName} value={track} href={v => facetHref('track', v)} />
        </div>
    )

    const statisticsPanel = stats && (
        stats.all === 0 ? (
            <Card size="flush">
                <EmptyList what="referenda" />
            </Card>
        ) : (
            <>
                <GovernanceStatsOverview stats={stats} />
                <div className="mb-4 flex flex-wrap items-center gap-x-6 gap-y-2">
                    <FilterSelect label="Track" labelClassName="w-12" values={trackIds} counts={stats.counts} allCount={stats.all} labelOf={trackName} value={track} href={v => facetHref('track', v)} />
                </div>
                {stats.finished.length === 0 ? (
                    <Card size="flush">
                        <EmptyList what="referenda" filtered={!!track && stats.finishedCount > 0} />
                    </Card>
                ) : (
                    <GovernanceTurnoutCharts rows={stats.finished} decimals={chain.decimals} symbol={chain.symbol} />
                )}
            </>
        )
    )

    const currentPrimeId = primeData?.overview.prime?.account.id ?? null
    const primePanel = primeData && (
        <>
            <PrimeOverview prime={primeData.overview.prime} calls={primeData.totalCalls} keyChanges={primeData.overview.keyChanges} chain={chain} />
            <TabNav
                aria-label="Prime"
                className="mb-4"
                items={[
                    {label: 'Calls', count: primeData.totalCalls, href: '/governance?tab=prime', active: tab === 'prime'},
                    {label: 'Key changes', count: primeData.overview.keyChanges, href: '/governance?tab=prime-keys', active: tab === 'prime-keys'},
                ]}
            />
            {primeData.calls && primeData.calls.all > 0 && (
                <div className="mb-4 flex flex-wrap items-center gap-x-6 gap-y-2">
                    <FilterSelect label="Pallet" labelClassName="w-12" values={[...PRIME_PALLETS]} counts={primeData.calls.counts} allCount={primeData.calls.all} labelOf={v => v} value={pallet} href={v => facetHref('pallet', v)} />
                </div>
            )}
            {primeData.calls && (
                <Card size="flush">
                    <PrimeCallsTable rows={primeData.calls.rows} currentPrimeId={currentPrimeId} chain={chain} filtered={!!pallet && primeData.calls.all > 0} />
                </Card>
            )}
            {primeData.keys && <PrimeKeyChanges rows={primeData.keys} currentPrimeId={currentPrimeId} chain={chain} />}
        </>
    )

    const schedulerPanel = (scheduledData || executedData) && (
        <>
            <TabNav
                aria-label="Scheduler"
                className="mb-4"
                items={[
                    {label: 'Scheduled', count: sum.scheduled.totalCount, href: '/governance?tab=scheduler', active: tab === 'scheduler'},
                    {label: 'Executed', count: scheduledData?.executed ?? executedData?.all ?? 0, href: '/governance?tab=scheduler-executed', active: tab === 'scheduler-executed'},
                ]}
            />
            {scheduledData && scheduledData.spendCount > 0 && (
                <StatTile
                    label="Scheduled Treasury Spends"
                    value={fmtInt(scheduledData.spendCount)}
                    beside={[{label: 'Amount', value: <Approx planck={scheduledData.spendTotal} decimals={chain.decimals} symbol={chain.symbol} breakable />}]}
                    pairs
                    className="mb-4"
                />
            )}
            {scheduledData && (
                <Card size="flush">
                    <ScheduledTasksTable rows={scheduledData.rows} chain={chain} />
                </Card>
            )}
            {executedData && executedData.all > 0 && (
                <div className="mb-4 flex flex-wrap items-center gap-x-6 gap-y-2">
                    <FilterSelect label="Result" labelClassName="w-12" values={[...SCHEDULER_RESULTS]} counts={executedData.counts.status} allCount={executedData.all} labelOf={v => SCHEDULER_RESULT_LABEL[v as SchedulerResult]} value={status} href={v => facetHref('status', v)} />
                    {executedData.pallets.length > 0 && (
                        <FilterSelect label="Pallet" labelClassName="w-12" values={executedData.pallets} counts={executedData.counts.pallet} allCount={executedData.all} value={pallet} href={v => facetHref('pallet', v)} />
                    )}
                </div>
            )}
            {executedData && (
                <Card size="flush">
                    <ExecutedTasksTable rows={executedData.rows} chain={chain} filtered={executedData.all > 0 && !!(status || pallet)} />
                </Card>
            )}
        </>
    )

    const byTrack = trackOccupancy(sum.ongoing)
    const selectedTrack = tab === 'referenda' && track ? sum.trackList.find(t => t.id === track) : null
    const selectedOcc = selectedTrack ? (byTrack[selectedTrack.id] ?? EMPTY_TRACK_OCCUPANCY) : EMPTY_TRACK_OCCUPANCY
    const periodSpan = (blocks: number) => (
        <Tip text={fmtCount(blocks, 'block')}>
            <span>{fmtSpan(blocks * chain.blockTime)}</span>
        </Tip>
    )
    const selectedTrackParams: [label: string, value: ReactNode][] = selectedTrack
        ? [
              ['Max spend', selectedTrack.maxSpend ? fmtBalance(selectedTrack.maxSpend, chain.decimals, chain.symbol) : NONE],
              ['Decision deposit', fmtBalance(selectedTrack.decisionDeposit, chain.decimals, chain.symbol)],
              ['Prepare period', periodSpan(selectedTrack.preparePeriod)],
              ['Decision period', periodSpan(selectedTrack.decisionPeriod)],
              ['Confirm period', periodSpan(selectedTrack.confirmPeriod)],
              ['Min enact period', periodSpan(selectedTrack.minEnactmentPeriod)],
          ]
        : []
    const selectedTrackCard = selectedTrack && (
        <Card className="mb-4 gap-0 py-4 [--card-spacing:--spacing(5)]">
            <CardContent data-slot="track-summary">
                <div className="grid grid-cols-[minmax(0,1fr)] items-center gap-5 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-7">
                    <div className="grid grid-cols-2 gap-x-4 gap-y-4 sm:grid-cols-3 sm:gap-x-6">
                        {selectedTrackParams.map(([label, value]) => (
                            <div key={label} className="min-w-0">
                                <div className="text-xs text-muted-foreground">{label}</div>
                                <div className="mt-1 font-mono text-[15px] font-semibold wrap-anywhere">{value}</div>
                            </div>
                        ))}
                    </div>
                    <div className="min-w-0">
                        <div className="mb-1 text-xs text-muted-foreground">Threshold curves</div>
                        <ThresholdChart
                            approval={selectedTrack.minApproval as Curve}
                            support={selectedTrack.minSupport as Curve}
                            seconds={selectedTrack.decisionPeriod * chain.blockTime}
                            height={156}
                        />
                    </div>
                </div>
                <Separator className="my-3" />
                <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-xs">
                    <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                        <span className="inline-flex flex-wrap items-center gap-2">
                            <span className="text-muted-foreground">Deciding</span>
                            <TrackDeciding refs={selectedOcc.deciding} max={selectedTrack.maxDeciding} ss58={chain.ss58} inline />
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                            <span className="text-muted-foreground">Queueing</span>
                            <TrackPhaseCount refs={selectedOcc.queueing} ss58={chain.ss58} />
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                            <span className="text-muted-foreground">Preparing</span>
                            <TrackPhaseCount refs={selectedOcc.preparing} ss58={chain.ss58} />
                        </span>
                    </div>
                    <Link href="/governance?tab=tracks" className="text-primary hover:underline">
                        View track status
                    </Link>
                </div>
            </CardContent>
        </Card>
    )

    const undecidingTimeout = refs ? blocksConstant(head.specVersion, 'Referenda.UndecidingTimeout') : 0
    const referenda = refs && (
        <div className="space-y-3">
            {refs.rows.length === 0 && (
                <Card size="flush">
                    <EmptyList what="referenda" filtered={refs.all > 0 && !!(status || type || track)} />
                </Card>
            )}
            {refs.rows.map(r => {
                const ayes = BigInt(r.ayes)
                const nays = BigInt(r.nays)
                const need = needsNow(r, head.height)
                const countdown = referendumCountdown(r, head.height, undecidingTimeout, blockTimeAt(r.trackParams.runtime.specVersion))
                const title = r.title ?? `[${trackLabel(r.track.name)}] Referendum #${r.index}`
                return (
                    <Card key={r.id} size="flush" className="px-7 py-5">
                        <div className="flex items-baseline gap-x-6 gap-y-1 max-sm:flex-wrap">
                            <div className="flex min-w-0 items-baseline gap-2">
                                <Tip text={r.title}>
                                    <Link href={`/referendum/${r.index}`} className="group min-w-0 truncate text-[15px]">
                                        <span>#{r.index}</span>
                                        <span className="mx-2.5 text-dim">·</span>
                                        <span className="font-semibold group-hover:text-primary">{title}</span>
                                    </Link>
                                </Tip>
                                {r.description && (
                                    <Tip text={<span className="max-w-sm whitespace-pre-wrap">{r.description}</span>}>
                                        <span className="relative top-[2px] shrink-0 cursor-help text-dim hover:text-muted-foreground">
                                            <FileText className="size-3.5" />
                                        </span>
                                    </Tip>
                                )}
                            </div>
                            <span className="ml-auto shrink-0 text-sm">
                                {r.proposalAmount != null ? (
                                    <>
                                        <span className="font-semibold">{fmtInt(truncFixed(r.proposalAmount, 0, chain.decimals))}</span>{' '}
                                        <span className="font-medium text-dim">{chain.symbol}</span>
                                        {r.proposalPayouts != null && r.proposalPayouts > 1 && <span className="text-muted-foreground"> · {fmtCount(r.proposalPayouts, 'payout')}</span>}
                                    </>
                                ) : (
                                    <span className="text-muted-foreground">{r.proposalMethod ?? ''}</span>
                                )}
                            </span>
                        </div>
                        <Separator className="my-3" />
                        <ReferendumByline r={r} chain={chain} countdown={countdown} />
                        {need ? (
                            <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-x-8 gap-y-3 sm:grid-cols-2">
                                <ThresholdBar
                                    label="Approval"
                                    variant="split"
                                    part={ayes}
                                    whole={ayes + nays}
                                    need={need.approval}
                                    foot={
                                        <>
                                            <span>aye <Approx planck={r.ayes} decimals={chain.decimals} /></span>
                                            <span>nay <Approx planck={r.nays} decimals={chain.decimals} /></span>
                                        </>
                                    }
                                />
                                <ThresholdBar
                                    label="Support"
                                    variant="solid"
                                    part={BigInt(r.support)}
                                    whole={activeIssuanceOf(r)}
                                    need={need.support}
                                    foot={
                                        <>
                                            <span>voted <Approx planck={r.support} decimals={chain.decimals} /></span>
                                            <span>of <Approx planck={activeIssuanceOf(r)} decimals={chain.decimals} /></span>
                                        </>
                                    }
                                />
                            </div>
                        ) : (
                            r.status !== 'Ongoing' && <FinalTally ayes={ayes} nays={nays} support={BigInt(r.support)} issuance={activeIssuanceOf(r)} chain={chain} />
                        )}
                    </Card>
                )
            })}
        </div>
    )

    const trackCurves = tracks && (
        <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2 xl:grid-cols-3">
            {tracks.tracks.map(t => (
                <Card key={t.id} className="gap-0 py-4 [--card-spacing:--spacing(5)]">
                    <CardHeader>
                        <CardTitle className="text-[13px] leading-normal">{trackLabel(t.name)}</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <ThresholdChart
                            approval={t.minApproval as Curve}
                            support={t.minSupport as Curve}
                            seconds={t.decisionPeriod * chain.blockTime}
                        />
                    </CardContent>
                </Card>
            ))}
        </div>
    )

    const govFeed: FeedItem = {href: '/governance/atom.xml', title: 'Governance', description: 'Referenda lifecycle events'}
    const treasuryFeed: FeedItem = {href: '/treasury/atom.xml', title: 'Treasury & Bounties', description: 'Treasury spends, bounties, and child bounties'}
    const headerFeeds: FeedItem[] =
        tab === 'treasury'
            ? [treasuryFeed, govFeed]
            : selectedTrack
              ? [{href: `/governance/track/${selectedTrack.id}/atom.xml`, title: trackLabel(selectedTrack.name), description: `Referenda lifecycle events in ${trackLabel(selectedTrack.name)}`}, govFeed]
              : [govFeed, treasuryFeed]

    return (
        <div>
            <div className="mt-6 flex items-center justify-between gap-3">
                <h1 className="text-lg font-semibold">Governance</h1>
                <FeedButton feeds={headerFeeds} />
            </div>

            <div className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <StatTile label="Referenda" value={fmtInt(sum.refs.totalCount)} />
                <StatTile label="Ongoing" value={fmtInt(sum.ongoing.length)} chips={ongoingChips} />
                <StatTile label="Treasury pot" value={latest ? <Approx planck={latest.treasuryPot} decimals={chain.decimals} symbol={chain.symbol} breakable /> : '—'} chips={treasuryChips} />
                <StatTile label="Active issuance" value={<Approx planck={activeIssuance} decimals={chain.decimals} symbol={chain.symbol} breakable />} />
            </div>

            <div className="mt-7">
                <TabNav
                    aria-label="Governance"
                    items={[
                        {label: 'Referenda', count: sum.refs.totalCount, href: '/governance?tab=referenda', active: tab === 'referenda'},
                        {label: 'Treasury spends', count: sum.spends.totalCount, href: '/governance?tab=treasury', active: tab === 'treasury'},
                        {label: 'Tracks', count: sum.tracks.totalCount, href: '/governance?tab=tracks', active: tab === 'tracks'},
                        {label: 'Voters', count: sum.voters.totalCount, href: '/governance?tab=voters', active: tab === 'voters'},
                        {label: 'Delegates', count: sum.delegates.totalCount, href: '/governance?tab=delegates', active: tab === 'delegates' || tab === 'delegators'},
                        {label: 'Statistics', href: '/governance?tab=statistics', active: tab === 'statistics'},
                        {label: 'Prime', href: '/governance?tab=prime', active: tab === 'prime' || tab === 'prime-keys'},
                        {label: 'Preimages', count: sum.preimages.totalCount, href: '/governance?tab=preimages', active: tab === 'preimages'},
                        {label: 'Scheduler', count: sum.scheduled.totalCount, href: '/governance?tab=scheduler', active: tab === 'scheduler' || tab === 'scheduler-executed'},
                    ]}
                />
                <div className="mt-4">
                    {referendaFilter}
                    {selectedTrackCard}
                    {referenda}
                    {spendOverview}
                    {spendFilter}
                    {spends && spendPeriod && (
                        <Card size="flush">
                            <TreasuryTable rows={spends.rows} details={spends.stepsById} blockTimes={spends.blockTimes} nextSpend={spendPeriod.next} chain={chain} filtered={spends.all > 0 && !!(kind || status || track)} />
                        </Card>
                    )}
                    {tracks && (
                        <Card size="flush">
                            <TracksTable rows={tracks.tracks} ongoing={byTrack} chain={chain} />
                        </Card>
                    )}
                    {trackCurves}
                    {voters && (
                        <Card size="flush">
                            <VotersTable rows={voters} chain={chain} />
                        </Card>
                    )}
                    {delegationOverview}
                    {delegationTabs}
                    {delegationFilter}
                    {delegates && (
                        <>
                            <Card size="flush">
                                <DelegatesTable rows={delegates.rows} totalVotes={delegates.totalVotes} chain={chain} singleTrack={!!track} filtered={delegates.all > 0 && !!track} />
                            </Card>
                            {delegates.rows.length > 0 && (
                                <Card className="mt-4 gap-3 py-4 [--card-spacing:--spacing(5)]">
                                    <CardHeader>
                                        <CardTitle className="text-sm font-semibold">Votes</CardTitle>
                                    </CardHeader>
                                    <CardContent>
                                        <DelegateVotesMatrix rows={delegates.rows} referenda={delegates.matrixReferenda} ss58={chain.ss58} filtered={sum.refs.totalCount > 0 && !!track} />
                                    </CardContent>
                                </Card>
                            )}
                        </>
                    )}
                    {delegators && (
                        <Card size="flush">
                            <DelegatorsTable rows={delegators.rows} chain={chain} singleTrack={!!track} filtered={delegators.all > 0 && !!track} />
                        </Card>
                    )}
                    {statisticsPanel}
                    {primePanel}
                    {preimages && (sum.preimages.totalCount > 0 || !!(status || query)) && (
                        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                            <FilterSelect label="Status" values={[...PREIMAGE_STATUSES]} counts={preimages.counts} allCount={preimages.all} value={status} href={v => facetHref('status', v)} />
                            <SearchBox placeholder="Search hash" className="w-full sm:w-90" />
                        </div>
                    )}
                    {preimages && (
                        <Card size="flush">
                            <PreimagesTable rows={preimages.rows} chain={chain} filtered={sum.preimages.totalCount > 0 && !!(status || query)} />
                        </Card>
                    )}
                    {schedulerPanel}
                </div>
                {pageTotal != null && <Pager paging={pg} total={pageTotal} href={facetHref('', '')} />}
            </div>
        </div>
    )
}

export default withHeads(GovernancePage)
