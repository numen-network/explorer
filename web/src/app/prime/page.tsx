import Pager from '@/components/Pager'
import {FilterSelect} from '@/components/pills'
import {TabNav} from '@/components/Tabs'
import {Card} from '@/components/ui/card'
import {withHeads} from '@/components/withHeads'
import {PrimeCallsTable, PrimeKeyChanges, PrimeOverview} from './prime'
import {loadPrimeFilters, PRIME_PALLETS, primeFiltersUrl, type PrimePallet} from '@/lib/actionFilters'
import {chainProps} from '@/lib/chain'
import {primeCallsCount, primeCallsPage, primeKeyChangesPage, primeOverview} from '@/lib/gql'
import {paging} from '@/lib/paging'
import {primeCallViews} from '@/lib/primeCalls'
import {loadRuntimes} from '@/lib/runtime'

export const dynamic = 'force-dynamic'
export const metadata = {title: 'Prime'}

async function PrimePage(props: PageProps<'/prime'>) {
    await loadRuntimes()
    const sp = await props.searchParams
    const raw = loadPrimeFilters(sp)
    const tab = raw.tab ?? 'calls'
    const pg = paging(sp)
    const pallet: PrimePallet | '' = tab === 'calls' && raw.pallet && (PRIME_PALLETS as readonly string[]).includes(raw.pallet) ? (raw.pallet as PrimePallet) : ''
    const [chain, overview] = await Promise.all([chainProps(), primeOverview()])

    const [calls, keys, totalCalls] =
        tab === 'calls'
            ? await primeCallsPage(overview.tenures, pallet, pg.size, pg.offset).then(async page => [
                  {...page, rows: await primeCallViews(page.rows)},
                  null,
                  page.all,
              ] as const)
            : await Promise.all([primeCallsCount(overview.tenures), primeKeyChangesPage(pg.size, pg.offset)]).then(([count, rows]) => [null, rows, count] as const)

    const currentPrimeId = overview.prime?.account.id ?? null
    const pageTotal = tab === 'calls' ? (calls?.total ?? 0) : overview.keyChanges
    const href = (nextPallet: string) =>
        primeFiltersUrl('/prime', {
            tab: tab === 'calls' ? null : tab,
            pallet: nextPallet || null,
        })

    return (
        <div>
            <h1 className="mt-6 text-lg font-semibold">Prime</h1>

            <div className="mt-3">
                <PrimeOverview prime={overview.prime} calls={totalCalls} keyChanges={overview.keyChanges} chain={chain} />
            </div>

            <div className="mt-4">
                <TabNav
                    aria-label="Prime"
                    items={[
                        {label: 'Calls', count: totalCalls, href: '/prime?tab=calls', active: tab === 'calls'},
                        {label: 'Key changes', count: overview.keyChanges, href: '/prime?tab=keys', active: tab === 'keys'},
                    ]}
                />
                <div className="mt-4">
                    {calls && calls.all > 0 && (
                        <div className="mb-4 flex flex-wrap items-center gap-x-6 gap-y-2">
                            <FilterSelect label="Pallet" labelClassName="w-12" values={[...PRIME_PALLETS]} counts={calls.counts} allCount={calls.all} labelOf={v => v} value={pallet} href={href} />
                        </div>
                    )}
                    {calls && (
                        <Card size="flush">
                            <PrimeCallsTable rows={calls.rows} currentPrimeId={currentPrimeId} chain={chain} filtered={!!pallet && calls.all > 0} />
                        </Card>
                    )}
                    {keys && <PrimeKeyChanges rows={keys} currentPrimeId={currentPrimeId} chain={chain} />}
                </div>
                <Pager paging={pg} total={pageTotal} href={href(pallet)} />
            </div>
        </div>
    )
}

export default withHeads(PrimePage)
