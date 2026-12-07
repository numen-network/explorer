import {PARTICIPATION_DAYS, participationFrom} from '@/components/account/shared'
import Approx from '@/components/Approx'
import {TrackDelegationCharts} from '@/components/charts'
import Pager from '@/components/Pager'
import {FilterSelect} from '@/components/pills'
import StatTile from '@/components/StatTile'
import {TabNav} from '@/components/Tabs'
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card'
import {withHeads} from '@/components/withHeads'
import {DelegatesTable, DelegateVotesMatrix, DelegatorsTable} from '@/app/governance/tables'
import {delegationFiltersUrl, loadDelegationFilters} from '@/lib/actionFilters'
import {chainDbHead, chainProps, windowStart} from '@/lib/chain'
import {fmtInt, trackLabel} from '@/lib/format'
import {delegatesPage, delegationSummary, delegatorsPage, firstBlockSince} from '@/lib/gql'
import {paging} from '@/lib/paging'

export const dynamic = 'force-dynamic'
export const metadata = {title: 'Delegation'}

async function DelegationPage(props: PageProps<'/delegation'>) {
    const sp = await props.searchParams
    const raw = loadDelegationFilters(sp)
    const tab = raw.tab ?? 'delegates'
    const pg = paging(sp)
    const [chain, head, sum] = await Promise.all([chainProps(), chainDbHead(), delegationSummary()])
    const trackIds = sum.trackList.map(t => t.id)
    const track = raw.track && trackIds.includes(raw.track) ? raw.track : ''

    const [delegates, delegators] = await Promise.all([
        tab === 'delegates'
            ? Promise.all([firstBlockSince(windowStart(head, 7)), firstBlockSince(windowStart(head, PARTICIPATION_DAYS))]).then(([from7d, windowBlock]) =>
                  delegatesPage(pg.size, pg.offset, trackIds, track, head.height, from7d, first => participationFrom(first, windowBlock))
              )
            : null,
        tab === 'delegators' ? delegatorsPage(pg.size, pg.offset, trackIds, track) : null,
    ])

    const data = delegates ?? delegators!
    const total = data.total
    const trackDelegationById = new Map(data.trackDelegations.map(t => [t.id, t]))
    const delegationTracks = sum.trackList.map(t => {
        const d = trackDelegationById.get(t.id)
        return {name: trackLabel(t.name), delegators: d?.delegators ?? 0, delegates: d?.delegates ?? 0, capital: d?.capital ?? '0', votes: d?.votes ?? '0'}
    })
    const summary = data.summary
    const trackName = (id: string) => trackLabel(sum.trackList.find(t => t.id === id)?.name ?? id)
    const href = (nextTrack: string) =>
        delegationFiltersUrl('/delegation', {
            tab: tab === 'delegates' ? null : tab,
            track: nextTrack || null,
        })

    return (
        <div>
            <h1 className="mt-6 text-lg font-semibold">Delegation</h1>

            {data.all > 0 && summary && (
                <div className="mt-3">
                    <StatTile
                        label="Delegates"
                        value={fmtInt(summary.delegates)}
                        beside={[
                            {label: 'Delegators', value: fmtInt(summary.delegators)},
                            {label: 'Capital', value: <Approx planck={summary.capital} decimals={chain.decimals} symbol={chain.symbol} breakable />},
                            {label: 'Max delegations', value: <Approx planck={summary.maxTrackVotes} decimals={chain.decimals} symbol={chain.symbol} breakable />},
                        ]}
                        pairs
                        className="mb-4"
                    />
                    <TrackDelegationCharts tracks={delegationTracks} decimals={chain.decimals} symbol={chain.symbol} />
                </div>
            )}

            <div className="mt-4">
                <TabNav
                    aria-label="Delegation"
                    items={[
                        {label: 'Delegates', count: sum.delegates.totalCount, href: '/delegation?tab=delegates', active: tab === 'delegates'},
                        {label: 'Delegators', count: sum.delegations.totalCount, href: '/delegation?tab=delegators', active: tab === 'delegators'},
                    ]}
                />
                <div className="mt-4">
                    {data.all > 0 && (
                        <div className="mb-4 flex flex-wrap items-center gap-x-6 gap-y-2">
                            <FilterSelect label="Track" labelClassName="w-12" values={trackIds} counts={data.counts.track} allCount={data.all} labelOf={trackName} value={track} href={href} />
                        </div>
                    )}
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
                                        <DelegateVotesMatrix rows={delegates.rows} referenda={delegates.matrixReferenda} ss58={chain.ss58} filtered={!!track} />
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
                </div>
                <Pager paging={pg} total={total} href={href(track)} />
            </div>
        </div>
    )
}

export default withHeads(DelegationPage)
