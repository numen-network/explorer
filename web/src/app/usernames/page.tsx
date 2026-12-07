import {emptyText} from '@/components/EmptyList'
import Pager from '@/components/Pager'
import {FilterSelect} from '@/components/pills'
import SearchBox from '@/components/SearchBox'
import StatTile from '@/components/StatTile'
import {TabNav} from '@/components/Tabs'
import {Card} from '@/components/ui/card'
import {withHeads} from '@/components/withHeads'
import {loadUsernameFilters, USERNAME_STATUSES, usernameFiltersUrl, type UsernameStatus} from '@/lib/actionFilters'
import {chainProps} from '@/lib/chain'
import {fmtInt} from '@/lib/format'
import {accountSearch, usernameAuthoritiesPage, usernamesCounts, usernamesPage} from '@/lib/gql'
import {paging} from '@/lib/paging'
import {UsernameAuthoritiesTable, UsernamesTable} from './tables'

export const dynamic = 'force-dynamic'
export const metadata = {title: 'Usernames'}

async function UsernamesPage(props: PageProps<'/usernames'>) {
    const sp = await props.searchParams
    const raw = loadUsernameFilters(sp)
    const tab = raw.tab ?? 'usernames'
    const pg = paging(sp)
    const query = raw.q.trim()
    const search = accountSearch(query)
    const status = tab === 'usernames' ? (raw.status ?? '') : ''
    const suffix = tab === 'usernames' ? raw.suffix : ''

    const [chain, counts, usernames, authorities] = await Promise.all([
        chainProps(),
        usernamesCounts(),
        tab === 'usernames' ? usernamesPage(suffix, status, search, pg.size, pg.offset) : null,
        tab === 'authorities' ? usernameAuthoritiesPage(search, pg.size, pg.offset) : null,
    ])

    const filterHref = (patch: {status?: string; suffix?: string} = {}) => {
        const nextStatus = patch.status !== undefined ? patch.status : (usernames?.status ?? '')
        const nextSuffix = patch.suffix !== undefined ? patch.suffix : (usernames?.suffix ?? '')
        return usernameFiltersUrl('/usernames', {
            status: (nextStatus || null) as UsernameStatus | null,
            suffix: nextSuffix || '',
            q: query || '',
        })
    }

    const total = tab === 'usernames' ? (usernames?.total ?? 0) : (authorities?.total ?? 0)
    const pagerHref = tab === 'usernames' ? filterHref() : usernameFiltersUrl('/usernames', {tab: 'authorities', q: query || ''})

    return (
        <div>
            <div className="mt-6">
                <h1 className="text-lg font-semibold">Usernames</h1>
            </div>

            <div className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2">
                <StatTile
                    label="Usernames"
                    value={fmtInt(counts.usernames)}
                    chips={[
                        {text: fmtInt(counts.active), note: 'active', tone: 'pos', href: usernameFiltersUrl('/usernames', {status: 'Active'})},
                        {text: fmtInt(counts.pending), note: 'pending', tone: 'idle', href: usernameFiltersUrl('/usernames', {status: 'Pending'})},
                        {text: fmtInt(counts.unbinding), note: 'unbinding', tone: 'warn', href: usernameFiltersUrl('/usernames', {status: 'Unbinding'})},
                    ]}
                />
                <StatTile label="Authorities" value={fmtInt(counts.authorities)} chips={[{text: fmtInt(counts.allocationLeft), note: 'allocation left', tone: 'idle'}]} />
            </div>

            <div className="mt-7">
                <TabNav
                    aria-label="Usernames"
                    items={[
                        {label: 'Usernames', count: counts.usernames, href: '/usernames', active: tab === 'usernames'},
                        {label: 'Authorities', count: counts.authorities, href: '/usernames?tab=authorities', active: tab === 'authorities'},
                    ]}
                />
                {usernames && (
                    <>
                        <div className="mt-4 mb-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
                            <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
                                <FilterSelect
                                    label="Status"
                                    labelClassName="w-14 sm:w-auto"
                                    values={[...USERNAME_STATUSES]}
                                    counts={usernames.perStatus}
                                    allCount={usernames.allStatus}
                                    value={usernames.status}
                                    href={s => filterHref({status: s})}
                                />
                                <FilterSelect
                                    label="Authority"
                                    labelClassName="w-14 sm:w-auto"
                                    values={usernames.suffixes}
                                    labelOf={s => `.${s}`}
                                    counts={usernames.perSuffix}
                                    allCount={usernames.allSuffix}
                                    value={usernames.suffix}
                                    href={s => filterHref({suffix: s})}
                                />
                            </div>
                            <SearchBox placeholder="Search username or account" className="w-full sm:w-90" />
                        </div>
                        <Card size="flush">
                            <UsernamesTable rows={usernames.rows} chain={chain} empty={emptyText('usernames', usernames.suffix !== '' || usernames.status !== '' || query !== '')} />
                        </Card>
                    </>
                )}
                {authorities && (
                    <>
                        <div className="mt-4 mb-3 flex flex-wrap items-center justify-end gap-2">
                            <SearchBox placeholder="Search suffix or authority" className="w-full sm:w-90" />
                        </div>
                        <Card size="flush">
                            <UsernameAuthoritiesTable rows={authorities.rows} chain={chain} empty={emptyText('authorities', query !== '')} />
                        </Card>
                    </>
                )}
                <Pager paging={pg} total={total} href={pagerHref} />
            </div>
        </div>
    )
}

export default withHeads(UsernamesPage)
