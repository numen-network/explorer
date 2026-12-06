import type {Metadata} from 'next'
import {BountyTable} from '@/components/BountyTable'
import FeedButton from '@/components/FeedButton'
import Pager from '@/components/Pager'
import {Card} from '@/components/ui/card'
import {chainProps} from '@/lib/chain'
import {fmtInt} from '@/lib/format'
import {bountiesPage} from '@/lib/gql'
import {atomAlternates} from '@/lib/metadata'
import {paging} from '@/lib/paging'
import {withHeads} from '@/components/withHeads'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = {
    title: 'Bounties',
    ...atomAlternates([{url: '/treasury/atom.xml', title: 'Treasury & Bounties'}]),
}

async function BountiesPage(props: PageProps<'/bounties'>) {
    const pg = paging(await props.searchParams)
    const [chain, data] = await Promise.all([chainProps(), bountiesPage(pg.size, pg.offset, {status: []}, {})])
    return (
        <div>
            <div className="mt-6 flex items-center justify-between gap-3">
                <h1 className="text-lg font-semibold">Bounties</h1>
                <div className="flex items-center gap-3">
                    <span className="text-xs text-muted-foreground">{fmtInt(data.total)} total</span>
                    <FeedButton feeds={[{href: '/treasury/atom.xml', title: 'Treasury & Bounties', description: 'Treasury spends, bounties, and child bounties'}]} />
                </div>
            </div>
            <Card size="flush" className="mt-3">
                <BountyTable rows={data.rows} chain={chain} />
            </Card>
            <Pager paging={pg} total={data.total} href="/bounties" />
        </div>
    )
}

export default withHeads(BountiesPage)
