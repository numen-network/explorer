import {chainDbHead, chainProps} from '@/lib/chain'
import {chartBySlug, chartCsv, chartFetchBounds, chartGranularity, chartView, chartWindow, countBucketMiners, groupPalletDays, shiftDay, type ChartContext} from '@/lib/charts'
import {chartCsvDays, chartMinerDays, chartPalletDays, genesisIssuance} from '@/lib/gql'

export async function GET(request: Request, context: {params: Promise<{slug: string}>}) {
    const {slug} = await context.params
    const rawDef = chartBySlug(slug)
    if (!rawDef) return new Response('not found', {status: 404})
    const [chain, head] = await Promise.all([chainProps(), chainDbHead()])
    const sp = Object.fromEntries(new URL(request.url).searchParams)
    const {def, view} = chartView(rawDef, sp.by)
    const byParam = view && view.key !== rawDef.views?.[0].key ? view.key : ''
    const win = chartWindow(sp, head)
    const granularity = chartGranularity(sp.g)
    const isDaily = granularity === 'day'
    const bounds = chartFetchBounds(win, granularity)
    const isPallets = slug === 'calls-by-pallet'
    const palletAfter = bounds.priorAfter || (bounds.after ? shiftDay(bounds.after, -1) : '')
    const [{days, prior, priorClose}, minerRows, palletRows, genesis] = await Promise.all([
        chartCsvDays(bounds.after, bounds.before, bounds.priorAfter),
        slug === 'miners' && !isDaily ? chartMinerDays(bounds.priorAfter || bounds.after, bounds.before) : Promise.resolve([]),
        isPallets ? chartPalletDays(palletAfter, bounds.before) : Promise.resolve([]),
        def.diff ? genesisIssuance() : Promise.resolve(null),
    ])
    const miners = slug === 'miners' && !isDaily ? countBucketMiners(minerRows, granularity) : undefined
    const ctx: ChartContext | undefined =
        def.diff || isPallets
            ? {
                  ...(def.diff ? {genesisIssuance: genesis} : {}),
                  ...(isPallets ? {palletCalls: groupPalletDays(palletRows)} : {}),
              }
            : undefined
    const csv = chartCsv(def, days, [...(priorClose ?? []), ...(prior ?? [])], chain.decimals, chain.symbol, granularity, miners, ctx)
    const viewBase = byParam ? `${def.slug}-${byParam}` : def.slug
    const filename = isDaily ? `${viewBase}.csv` : `${viewBase}-${granularity}.csv`
    return new Response(csv, {
        headers: {
            'content-type': 'text/csv; charset=utf-8',
            'content-disposition': `attachment; filename="${filename}"`,
            'cache-control': 'no-store',
        },
    })
}
