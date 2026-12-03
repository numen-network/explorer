import {chainDbHead, chainProps} from '@/lib/chain'
import {chartBySlug, chartCsv, chartFetchBounds, chartGranularity, chartWindow, countBucketMiners} from '@/lib/charts'
import {chartCsvDays, chartMinerDays, genesisIssuance} from '@/lib/gql'

export async function GET(request: Request, context: {params: Promise<{slug: string}>}) {
    const {slug} = await context.params
    const def = chartBySlug(slug)
    if (!def) return new Response('not found', {status: 404})
    const [chain, head] = await Promise.all([chainProps(), chainDbHead()])
    const sp = Object.fromEntries(new URL(request.url).searchParams)
    const win = chartWindow(sp, head)
    const granularity = chartGranularity(sp.g)
    const isDaily = granularity === 'day'
    const bounds = chartFetchBounds(win, granularity)
    const [{days, prior, priorClose}, minerRows, genesis] = await Promise.all([
        chartCsvDays(bounds.after, bounds.before, bounds.priorAfter),
        slug === 'miners' && !isDaily ? chartMinerDays(bounds.priorAfter || bounds.after, bounds.before) : Promise.resolve([]),
        def.diff ? genesisIssuance() : Promise.resolve(null),
    ])
    const miners = slug === 'miners' && !isDaily ? countBucketMiners(minerRows, granularity) : undefined
    const csv = chartCsv(def, days, [...(priorClose ?? []), ...(prior ?? [])], chain.decimals, chain.symbol, granularity, miners, def.diff ? {genesisIssuance: genesis} : undefined)
    const filename = isDaily ? `${def.slug}.csv` : `${def.slug}-${granularity}.csv`
    return new Response(csv, {
        headers: {
            'content-type': 'text/csv; charset=utf-8',
            'content-disposition': `attachment; filename="${filename}"`,
            'cache-control': 'no-store',
        },
    })
}
