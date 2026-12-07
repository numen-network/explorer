import {schedules, vestingSplit} from '@/components/account/shared'
import Pager from '@/components/Pager'
import SearchBox from '@/components/SearchBox'
import {Card} from '@/components/ui/card'
import {withHeads} from '@/components/withHeads'
import {loadVestingFilters, vestingFiltersUrl, type VestingOrder} from '@/lib/actionFilters'
import {chainDbHead, chainProps} from '@/lib/chain'
import {fmtInt} from '@/lib/format'
import {accountSearch, vestingPage} from '@/lib/gql'
import {paging} from '@/lib/paging'
import {VestingListTable} from './table'
import type {VestingListRow} from './types'

export const dynamic = 'force-dynamic'
export const metadata = {title: 'Vesting'}

async function VestingPage(props: PageProps<'/vesting'>) {
    const sp = await props.searchParams
    const raw = loadVestingFilters(sp)
    const pg = paging(sp)
    const query = raw.q.trim()
    const order: VestingOrder = raw.order

    const [chain, head, page] = await Promise.all([chainProps(), chainDbHead(), vestingPage(accountSearch(query), order, pg.size, pg.offset)])

    const rows: VestingListRow[] = page.rows.map(a => {
        const vest = schedules(a.vestingJson)
        const inLock = BigInt(a.vestingLocked)
        const splits = vestingSplit(vest, inLock, head.height)
        const total = vest.reduce((n, s) => n + s.locked, 0n)
        const stillVesting = splits.reduce((n, s) => n + s.stillVesting, 0n)
        const unlockable = inLock > stillVesting ? inLock - stillVesting : 0n
        return {
            id: a.id,
            account: a,
            inLock: String(inLock),
            total: String(total),
            unlockable: String(unlockable),
            stillVesting: String(stillVesting),
            schedules: vest.map((v, i) => ({
                locked: String(v.locked),
                perBlock: String(v.perBlock),
                start: v.start,
                end: v.end,
                unlocked: String(splits[i].unlocked),
                unlockable: String(splits[i].unlockable),
                stillVesting: String(splits[i].stillVesting),
            })),
        }
    })

    const href = (nextOrder: VestingOrder) =>
        vestingFiltersUrl('/vesting', {
            q: query || '',
            order: nextOrder === 'desc' ? null : nextOrder,
        })
    const showControls = page.any > 0 || !!query

    return (
        <div>
            <div className="mt-6 flex items-baseline justify-between gap-3">
                <h1 className="text-lg font-semibold">Vesting</h1>
                <span className="text-xs text-muted-foreground">{fmtInt(page.total)} total</span>
            </div>

            {showControls && (
                <div className="mt-4 mb-3 flex flex-wrap items-center justify-end gap-2">
                    <SearchBox placeholder="Search by identity name or address" className="w-full sm:w-90" />
                </div>
            )}

            <Card size="flush" className={showControls ? undefined : 'mt-4'}>
                <VestingListTable rows={rows} chain={chain} order={order} sortHref={href(order === 'desc' ? 'asc' : 'desc')} filtered={page.any > 0 && !!query} />
            </Card>
            {rows.length > 0 && <div className="mt-2 px-1 text-xs text-dim">* computed from on-chain data, not raw on-chain data</div>}
            <Pager paging={pg} total={page.total} href={href(order)} />
        </div>
    )
}

export default withHeads(VestingPage)
