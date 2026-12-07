import IdentityCards from '@/components/IdentityCards'
import {JudgementEntriesTable} from '@/components/JudgementEntriesTable'
import {BlockLink} from '@/components/links'
import Pager from '@/components/Pager'
import SearchBox from '@/components/SearchBox'
import StatTile from '@/components/StatTile'
import {TabNav} from '@/components/Tabs'
import {Card} from '@/components/ui/card'
import {withHeads} from '@/components/withHeads'
import {identityFiltersUrl, loadIdentityFilters} from '@/lib/actionFilters'
import {chainProps} from '@/lib/chain'
import {fmtInt} from '@/lib/format'
import {accountSearch, identitiesPage, identityCounts, pendingRequestsPage, registrarsPage} from '@/lib/gql'
import {paging} from '@/lib/paging'
import {WALLET_URL} from '@/lib/wallet'
import {RegistrarsTable} from './tables'

export const dynamic = 'force-dynamic'
export const metadata = {title: 'Identity'}

async function IdentityPage(props: PageProps<'/identity'>) {
    const sp = await props.searchParams
    const raw = loadIdentityFilters(sp)
    const tab = raw.tab ?? 'identities'
    const pg = paging(sp)
    const query = raw.q.trim()
    const search = accountSearch(query)

    const [chain, counts, identities, pending, registrars] = await Promise.all([
        chainProps(),
        identityCounts(),
        tab === 'identities' ? identitiesPage(search, pg.size, pg.offset) : null,
        tab === 'pending' ? pendingRequestsPage(pg.size, pg.offset) : null,
        tab === 'registrars' ? registrarsPage(pg.size, pg.offset) : null,
    ])

    const total = {identities: identities?.total ?? 0, pending: counts.requests, registrars: counts.registrars}
    const pagerHref = identityFiltersUrl('/identity', {tab: tab === 'identities' ? null : tab, q: tab === 'identities' ? query : ''})

    return (
        <div>
            <div className="mt-6">
                <h1 className="text-lg font-semibold">Identity</h1>
            </div>

            <div className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2">
                <StatTile
                    label="Direct identities"
                    value={fmtInt(counts.direct)}
                    beside={[{label: 'Sub identities', value: fmtInt(counts.subs)}]}
                    pairs
                    chips={[
                        {text: fmtInt(counts.verified), note: 'verified', tone: 'pos'},
                        {text: fmtInt(counts.direct - counts.verified - counts.flagged), note: 'unverified', tone: 'idle'},
                        {text: fmtInt(counts.flagged), note: 'flagged', tone: 'neg'},
                    ]}
                />
                <StatTile
                    label="Registrars"
                    value={fmtInt(counts.registrars - counts.retired)}
                    beside={[{label: 'Pending requests', value: fmtInt(counts.requests), href: '/identity?tab=pending'}]}
                    pairs
                    chips={[
                        {text: fmtInt(counts.retired), note: 'retired', tone: 'idle'},
                        {text: counts.latestJudgement != null ? <BlockLink height={counts.latestJudgement} /> : '—', note: 'latest judgement', tone: 'idle'},
                    ]}
                />
            </div>

            <div className="mt-7">
                <TabNav
                    aria-label="Identity"
                    items={[
                        {label: 'Identities', count: counts.direct, href: '/identity', active: tab === 'identities'},
                        {label: 'Pending', count: counts.requests, href: '/identity?tab=pending', active: tab === 'pending'},
                        {label: 'Registrars', count: counts.registrars, href: '/identity?tab=registrars', active: tab === 'registrars'},
                    ]}
                />
                {identities && (
                    <>
                        <div className="mt-4 mb-3 flex flex-wrap items-center justify-end gap-2">
                            <SearchBox placeholder="Search by identity name or address" className="w-full sm:w-90" />
                        </div>
                        <IdentityCards rows={identities.accounts} chain={chain} wallet={WALLET_URL} filtered={query !== ''} />
                    </>
                )}
                {pending && (
                    <Card size="flush" className="mt-4">
                        <JudgementEntriesTable rows={pending.identityJudgements} chain={chain} pending />
                    </Card>
                )}
                {registrars && (
                    <Card size="flush" className="mt-4">
                        <RegistrarsTable rows={registrars.registrars} chain={chain} />
                    </Card>
                )}
                <Pager paging={pg} total={total[tab]} href={pagerHref} />
            </div>
        </div>
    )
}

export default withHeads(IdentityPage)
