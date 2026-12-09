import Link from '@/components/Link'
import {ExtrinsicsTable} from '@/components/ExtrinsicsTable'
import Pager from '@/components/Pager'
import {Jump} from '@/components/links'
import {Card} from '@/components/ui/card'
import {withExtrinsicErrors} from '@/lib/args'
import {extrinsicsPage} from '@/lib/gql'
import {paging} from '@/lib/paging'
import {loadRuntimes} from '@/lib/runtime'
import {tabHref, type TabCtx} from './shared'


export default async function Extrinsics({hex, addr, chain, sp}: TabCtx) {
    const pg = paging(sp)
    const [{rows, total}] = await Promise.all([extrinsicsPage(pg.size, pg.offset, {signer: hex}, []), loadRuntimes()])

    return (
        <>
            <Card size="flush">
                <ExtrinsicsTable rows={withExtrinsicErrors(rows)} chain={chain} view="account" />
            </Card>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-sm">
                <Link href={`/extrinsics?signer=${addr}`} className="text-primary hover:underline">
                    Search all extrinsics from this account <Jump />
                </Link>
                <Pager className="" paging={pg} total={total} href={tabHref(addr, 'extrinsics')} />
            </div>
        </>
    )
}
