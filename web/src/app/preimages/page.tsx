import {qualified} from '@/components/calls'
import Pager from '@/components/Pager'
import {FilterSelect} from '@/components/pills'
import SearchBox from '@/components/SearchBox'
import {Card} from '@/components/ui/card'
import {withHeads} from '@/components/withHeads'
import {PreimagesTable} from '@/app/governance/tables'
import {loadPreimageFilters, PREIMAGE_STATUSES, preimageFiltersUrl} from '@/lib/actionFilters'
import {markArgs} from '@/lib/argMarks'
import {describePreimage} from '@/lib/args'
import {chainProps} from '@/lib/chain'
import {fmtInt, shortHash} from '@/lib/format'
import {preimagesPage, specVersionAt} from '@/lib/gql'
import {paging} from '@/lib/paging'
import {loadRuntimes} from '@/lib/runtime'

export const dynamic = 'force-dynamic'
export const metadata = {title: 'Preimages'}

async function PreimagesPage(props: PageProps<'/preimages'>) {
    await loadRuntimes()
    const sp = await props.searchParams
    const raw = loadPreimageFilters(sp)
    const pg = paging(sp)
    const status = raw.status && (PREIMAGE_STATUSES as readonly string[]).includes(raw.status) ? raw.status : ''
    const query = raw.q.trim()

    const [chain, page] = await Promise.all([chainProps(), preimagesPage(status, query, pg.size, pg.offset)])
    const rows = await Promise.all(
        page.rows.map(async ({bytes, calls, ...p}) => {
            const view = bytes ? describePreimage(p.id, bytes, await specVersionAt(p.notedBlock!)) : null
            const body = view?.kind === 'fields' ? view.fields[0][1] : null
            return {
                ...p,
                call: calls?.[0] ? qualified(calls[0]) : null,
                raw: p.kind === 'Raw' && bytes ? shortHash(bytes) : null,
                view,
                text: body?.kind === 'hex' && body.text ? {text: body.text.text, full: body.text.full} : null,
                download: bytes ? `/api/bytes?preimage=${p.id}&hash=${p.hash}` : null,
            }
        })
    )
    await markArgs(rows.map(p => p.view))

    const href = (nextStatus: string) =>
        preimageFiltersUrl('/preimages', {
            status: nextStatus || null,
            q: query || '',
        })

    return (
        <div>
            <div className="mt-6 flex items-baseline justify-between gap-3">
                <h1 className="text-lg font-semibold">Preimages</h1>
                <span className="text-xs text-muted-foreground">{fmtInt(page.total)} total</span>
            </div>

            {page.any > 0 && (
                <div className="mt-4 mb-3 flex flex-wrap items-center justify-between gap-2">
                    <FilterSelect label="Status" values={[...PREIMAGE_STATUSES]} counts={page.counts} allCount={page.all} value={status} href={href} />
                    <SearchBox placeholder="Search hash" className="w-full sm:w-90" />
                </div>
            )}

            <Card size="flush" className={page.any > 0 ? undefined : 'mt-4'}>
                <PreimagesTable rows={rows} chain={chain} filtered={page.any > 0 && !!(status || query)} />
            </Card>
            <Pager paging={pg} total={page.total} href={href(status)} />
        </div>
    )
}

export default withHeads(PreimagesPage)
