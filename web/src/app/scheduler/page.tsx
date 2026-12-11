import Approx from '@/components/Approx'
import Pager from '@/components/Pager'
import {FilterSelect} from '@/components/pills'
import StatTile from '@/components/StatTile'
import {TabNav} from '@/components/Tabs'
import {Card} from '@/components/ui/card'
import {withHeads} from '@/components/withHeads'
import {ExecutedTasksTable, ScheduledTasksTable} from './scheduler'
import {loadSchedulerFilters, SCHEDULER_RESULT_LABEL, SCHEDULER_RESULTS, schedulerFiltersUrl, type SchedulerResult} from '@/lib/actionFilters'
import {chainProps} from '@/lib/chain'
import {fmtInt} from '@/lib/format'
import {executedTasksPage, scheduledTasksPage} from '@/lib/gql'
import {paging} from '@/lib/paging'
import {callPallets, loadRuntimes} from '@/lib/runtime'
import {scheduledTaskViews} from '@/lib/scheduler'

export const dynamic = 'force-dynamic'
export const metadata = {title: 'Scheduler'}

async function SchedulerPage(props: PageProps<'/scheduler'>) {
    await loadRuntimes()
    const sp = await props.searchParams
    const raw = loadSchedulerFilters(sp)
    const tab = raw.tab ?? 'scheduled'
    const pg = paging(sp)
    const allPallets = tab === 'executed' ? callPallets() : []
    const status: SchedulerResult | '' = tab === 'executed' && raw.status && (SCHEDULER_RESULTS as readonly string[]).includes(raw.status) ? (raw.status as SchedulerResult) : ''
    const pallet = tab === 'executed' && raw.pallet && allPallets.includes(raw.pallet) ? raw.pallet : ''

    const [chain, scheduledData, executedData] = await Promise.all([
        chainProps(),
        tab === 'scheduled' ? scheduledTasksPage(pg.size, pg.offset).then(async d => ({...d, rows: await scheduledTaskViews(d.rows)})) : null,
        tab === 'executed' ? executedTasksPage(status, pallet, allPallets, pg.size, pg.offset).then(async d => ({...d, rows: await scheduledTaskViews(d.rows)})) : null,
    ])

    const scheduledCount = scheduledData?.total ?? executedData?.scheduled ?? 0
    const executedCount = scheduledData?.executed ?? executedData?.all ?? 0
    const pageTotal = tab === 'scheduled' ? (scheduledData?.total ?? 0) : (executedData?.total ?? 0)

    const href = (patch: {status?: string; pallet?: string} = {}) => {
        const nextStatus = patch.status !== undefined ? patch.status : status
        const nextPallet = patch.pallet !== undefined ? patch.pallet : pallet
        return schedulerFiltersUrl('/scheduler', {
            tab: tab === 'scheduled' ? null : tab,
            status: nextStatus || null,
            pallet: nextPallet || null,
        })
    }

    return (
        <div>
            <h1 className="mt-6 text-lg font-semibold">Scheduler</h1>

            <div className="mt-4">
                <TabNav
                    aria-label="Scheduler"
                    items={[
                        {label: 'Scheduled', count: scheduledCount, href: '/scheduler?tab=scheduled', active: tab === 'scheduled'},
                        {label: 'Executed', count: executedCount, href: '/scheduler?tab=executed', active: tab === 'executed'},
                    ]}
                />
                <div className="mt-4">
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
                            <FilterSelect
                                label="Result"
                                labelClassName="w-12"
                                values={[...SCHEDULER_RESULTS]}
                                counts={executedData.counts.status}
                                allCount={executedData.allFor.status}
                                labelOf={v => SCHEDULER_RESULT_LABEL[v as SchedulerResult]}
                                value={status}
                                href={v => href({status: v})}
                            />
                            {executedData.pallets.length > 0 && (
                                <FilterSelect label="Pallet" labelClassName="w-12" values={executedData.pallets} counts={executedData.counts.pallet} allCount={executedData.allFor.pallet} value={pallet} href={v => href({pallet: v})} />
                            )}
                        </div>
                    )}
                    {executedData && (
                        <Card size="flush">
                            <ExecutedTasksTable rows={executedData.rows} chain={chain} filtered={executedData.all > 0 && !!(status || pallet)} />
                        </Card>
                    )}
                </div>
                <Pager paging={pg} total={pageTotal} href={href()} />
            </div>
        </div>
    )
}

export default withHeads(SchedulerPage)
