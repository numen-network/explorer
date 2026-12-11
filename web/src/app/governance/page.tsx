import type {Metadata} from 'next'
import Link from '@/components/Link'
import {redirect} from 'next/navigation'
import type {ReactNode} from 'react'
import {FileText} from 'lucide-react'
import {PARTICIPATION_DAYS, participationFrom} from '@/components/account/shared'
import Approx from '@/components/Approx'
import {NONE} from '@/components/Detail'
import EmptyList from '@/components/EmptyList'
import FeedButton, {type FeedItem} from '@/components/FeedButton'
import Pager from '@/components/Pager'
import StatTile, {type StatChip} from '@/components/StatTile'
import {TabNav} from '@/components/Tabs'
import {Tip} from '@/components/Tip'
import {FilterSelect} from '@/components/pills'
import {GovernanceStatsOverview, GovernanceTurnoutCharts, ThresholdChart} from '@/components/charts'
import {FinalTally, ReferendumByline, ThresholdBar, TrackDeciding, TrackPhaseCount} from '@/components/referenda'
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card'
import {Separator} from '@/components/ui/separator'
import {governanceFiltersUrl, loadGovernanceFilters, REFERENDUM_SORTS, type ReferendumSort} from '@/lib/actionFilters'
import {chainDbHead, chainProps, windowStart} from '@/lib/chain'
import {fmtBalance, fmtCount, fmtInt, fmtSpan, trackLabel, truncFixed} from '@/lib/format'
import type {Curve} from '@/lib/curves'
import {buildGovernanceStats} from '@/lib/governanceStats'
import {activeIssuanceOf, EMPTY_TRACK_OCCUPANCY, needsNow, ONGOING_PHASES, PHASE_LABEL, phaseOf, REFERENDUM_STATUSES, REFERENDUM_TYPE_LABEL, REFERENDUM_TYPES, referendumCountdown, trackOccupancy, type Phase, type ReferendumType} from '@/lib/referendum'
import {firstBlockSince, governanceStats, governanceSummary, referendaPage, trackList, tracksPage, votersPage} from '@/lib/gql'
import {atomAlternates} from '@/lib/metadata'
import {paging} from '@/lib/paging'
import {blockTimeAt, blocksConstant, loadRuntimes} from '@/lib/runtime'
import {TracksTable, VotersTable} from './tables'
import {withHeads} from '@/components/withHeads'

export const dynamic = 'force-dynamic'

function legacyRedirect(sp: Record<string, string | string[] | undefined>): string | null {
    const tab = typeof sp.tab === 'string' ? sp.tab : ''
    const pick = (...keys: string[]) => {
        const q = new URLSearchParams()
        for (const k of keys) {
            const v = sp[k]
            if (typeof v === 'string' && v) q.set(k, v)
        }
        return q
    }
    const to = (base: string, q: URLSearchParams) => (q.size ? `${base}?${q}` : base)
    switch (tab) {
        case 'delegates':
            return to('/delegation', pick('track', 'page', 'size'))
        case 'delegators': {
            const q = pick('track', 'page', 'size')
            q.set('tab', 'delegators')
            return to('/delegation', q)
        }
        case 'treasury':
            return to('/treasury', pick('kind', 'status', 'track', 'page', 'size'))
        case 'prime':
            return to('/prime', pick('pallet', 'page', 'size'))
        case 'prime-keys': {
            const q = pick('page', 'size')
            q.set('tab', 'keys')
            return to('/prime', q)
        }
        case 'preimages':
            return to('/preimages', pick('status', 'q', 'page', 'size'))
        case 'scheduler':
            return to('/scheduler', pick('page', 'size'))
        case 'scheduler-executed': {
            const q = pick('status', 'pallet', 'page', 'size')
            q.set('tab', 'executed')
            return to('/scheduler', q)
        }
        default:
            return null
    }
}

export async function generateMetadata(props: PageProps<'/governance'>): Promise<Metadata> {
    const raw = loadGovernanceFilters(await props.searchParams)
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

async function GovernancePage(props: PageProps<'/governance'>) {
    const sp = await props.searchParams
    const target = legacyRedirect(sp)
    if (target) redirect(target)

    await loadRuntimes()
    const raw = loadGovernanceFilters(sp)
    const tab = raw.tab ?? 'referenda'
    const pg = paging(sp)
    const [chain, head, sum] = await Promise.all([chainProps(), chainDbHead(), governanceSummary()])
    const trackIds = sum.trackList.map(t => t.id)
    const chosen = (v: string | null, values: readonly string[]) => (v && values.includes(v) ? v : '')
    const track = chosen(raw.track, trackIds)
    const type = tab === 'referenda' ? (raw.type ?? '') : ''
    const sort = tab === 'referenda' ? (raw.sort ?? '') : ''
    const status = chosen(raw.status, tab === 'referenda' ? REFERENDUM_STATUSES : [])
    const on: Record<string, string> = tab === 'referenda' ? {status, type, track} : tab === 'statistics' ? {track} : {}

    const [refs, tracks, voters, statRows] = await Promise.all([
        tab === 'referenda' ? referendaPage(pg.size, pg.offset, {status: [...REFERENDUM_STATUSES], type: [...REFERENDUM_TYPES], track: trackIds}, on, sort) : null,
        tab === 'tracks' ? tracksPage(pg.size, pg.offset) : null,
        tab === 'voters' ? firstBlockSince(windowStart(head, PARTICIPATION_DAYS)).then(windowBlock => votersPage(pg.size, pg.offset, head.height, first => participationFrom(first, windowBlock))) : null,
        tab === 'statistics' ? governanceStats(head.height) : null,
    ])

    const stats = statRows ? buildGovernanceStats(sum.trackList, statRows, track) : null
    const latest = sum.dailyStats[0]
    const activeIssuance = latest ? BigInt(latest.issuanceTotal) - BigInt(latest.issuanceInactive) : 0n
    const pageTotal = {referenda: refs?.total ?? 0, tracks: sum.tracks.totalCount, voters: sum.voters.totalCount, statistics: null}[tab]

    const phaseCounts: Partial<Record<Phase, number>> = {}
    let requesting = 0n
    let confirming = 0n
    for (const r of sum.ongoing) {
        const phase = phaseOf(r)
        phaseCounts[phase] = (phaseCounts[phase] ?? 0) + 1
        if (r.proposalAmount != null) {
            const amount = BigInt(r.proposalAmount)
            requesting += amount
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

    const facetHref = (field: string, value: string) => {
        const next: Record<string, string> = {...on, ...(sort ? {sort} : {}), ...(field ? {[field]: value} : {})}
        return governanceFiltersUrl('/governance', {
            tab,
            status: next.status || null,
            type: (next.type || null) as ReferendumType | null,
            track: next.track || null,
            sort: (next.sort || null) as ReferendumSort | null,
        })
    }
    const FacetRow = ({label, field, values, counts, labelOf}: {label: string; field: string; values: string[]; counts: Record<string, number>; labelOf: (v: string) => string}) => (
        <FilterSelect label={label} labelClassName="w-12" values={values} counts={counts} labelOf={labelOf} value={on[field] ?? ''} href={v => facetHref(field, v)} />
    )
    const trackName = (id: string) => trackLabel(sum.trackList.find(t => t.id === id)?.name ?? id)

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
                            <span className="ml-auto min-w-0 max-w-full text-right text-sm wrap-anywhere sm:shrink-0">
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
    const headerFeeds: FeedItem[] = selectedTrack
        ? [{href: `/governance/track/${selectedTrack.id}/atom.xml`, title: trackLabel(selectedTrack.name), description: `Referenda lifecycle events in ${trackLabel(selectedTrack.name)}`}, govFeed]
        : [govFeed, treasuryFeed]

    return (
        <div>
            <div className="mt-6 flex items-center justify-between gap-3">
                <h1 className="text-lg font-semibold">Referenda</h1>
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
                    aria-label="Referenda"
                    items={[
                        {label: 'Referenda', count: sum.refs.totalCount, href: '/governance?tab=referenda', active: tab === 'referenda'},
                        {label: 'Tracks', count: sum.tracks.totalCount, href: '/governance?tab=tracks', active: tab === 'tracks'},
                        {label: 'Voters', count: sum.voters.totalCount, href: '/governance?tab=voters', active: tab === 'voters'},
                        {label: 'Statistics', href: '/governance?tab=statistics', active: tab === 'statistics'},
                    ]}
                />
                <div className="mt-4">
                    {referendaFilter}
                    {selectedTrackCard}
                    {referenda}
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
                    {statisticsPanel}
                </div>
                {pageTotal != null && <Pager paging={pg} total={pageTotal} href={facetHref('', '')} />}
            </div>
        </div>
    )
}

export default withHeads(GovernancePage)
