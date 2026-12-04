import Pager from '@/components/Pager'
import {DirectionFilter, directionOf} from '@/components/pills'
import {Card} from '@/components/ui/card'
import {transfersFor} from '@/lib/gql'
import {paging} from '@/lib/paging'
import {TransfersTable} from './TransfersTable'
import {tabHref, type TabCtx} from './shared'

export default async function Transfers({hex, addr, chain, sp}: TabCtx) {
    const dir = directionOf(sp)
    const pg = paging(sp)
    const {transfers, conn} = await transfersFor(hex, dir, pg.size, pg.offset)

    return (
        <>
            <DirectionFilter className="mb-3" value={dir} href={d => tabHref(addr, 'transfers', {dir: d})} />
            <Card size="flush">
                <TransfersTable rows={transfers} hex={hex} chain={chain} filtered={!!dir} />
            </Card>
            <Pager paging={pg} total={conn.totalCount} href={tabHref(addr, 'transfers', {dir})} />
        </>
    )
}
