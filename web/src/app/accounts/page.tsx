import Pager from '@/components/Pager'
import {Card} from '@/components/ui/card'
import {chainProps} from '@/lib/chain'
import {paging} from '@/lib/paging'
import {accountsPage} from '@/lib/gql'
import {AccountsTable} from './table'
import {withHeads} from '@/components/withHeads'

export const dynamic = 'force-dynamic'
export const metadata = {title: 'Accounts'}

async function AccountsPage(props: PageProps<'/accounts'>) {
    const sp = await props.searchParams
    const pg = paging(sp)
    const [chain, {accounts, conn, dailyStats}] = await Promise.all([chainProps(), accountsPage(pg.size, pg.offset)])

    return (
        <div>
            <div className="mt-6">
                <h1 className="text-lg font-semibold">Accounts</h1>
            </div>
            <Card size="flush" className="mt-3">
                <AccountsTable rows={accounts} chain={chain} issuance={dailyStats[0]?.issuanceTotal ?? '0'} />
            </Card>
            <Pager paging={pg} total={conn.totalCount} href="/accounts" />
        </div>
    )
}

export default withHeads(AccountsPage)
