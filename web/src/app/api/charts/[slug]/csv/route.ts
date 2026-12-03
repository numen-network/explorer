import {chainDbHead, chainProps} from '@/lib/chain'
import {chartBySlug, chartCsv, chartWindow} from '@/lib/charts'
import {chartCsvDays} from '@/lib/gql'

export async function GET(request: Request, context: {params: Promise<{slug: string}>}) {
    const {slug} = await context.params
    const def = chartBySlug(slug)
    if (!def) return new Response('not found', {status: 404})
    const [chain, head] = await Promise.all([chainProps(), chainDbHead()])
    const sp = Object.fromEntries(new URL(request.url).searchParams)
    const win = chartWindow(sp, head)
    const {days, prior} = await chartCsvDays(win.since, win.before)
    const csv = chartCsv(def, days, prior ?? [], chain.decimals, chain.symbol)
    return new Response(csv, {
        headers: {
            'content-type': 'text/csv; charset=utf-8',
            'content-disposition': `attachment; filename="${def.slug}.csv"`,
            'cache-control': 'no-store',
        },
    })
}
