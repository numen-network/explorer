import {chainDbHead, chainProps} from '@/lib/chain'
import {chartBySlug, chartCsv, chartFetchBounds, chartGranularity, chartView, chartWindow, countBucketMiners, groupLockDays, groupPalletDays, rewardChart, shiftDay, type ChartContext} from '@/lib/charts'
import {chartActiveAccountPeriods, chartCsvDays, chartLockDays, chartMinerDays, chartPalletDays, genesisIssuance} from '@/lib/gql'

export async function GET(request: Request, context: {params: Promise<{slug: string}>}) {
    const {slug} = await context.params
    const definition = chartBySlug(slug)
    if (!definition) return new Response('not found', {status: 404})
    const sp = Object.fromEntries(new URL(request.url).searchParams)
    const [chain, head] = await Promise.all([chainProps(), chainDbHead()])
    const rawDef = rewardChart(definition, chain.burnUntil)
    const {def: baseDef, view} = chartView(rawDef, sp.by)
    const byParam = view && view.key !== rawDef.views?.[0].key ? view.key : ''
    const win = chartWindow(sp, head)
    const granularity = chartGranularity(sp.g)
    const isDaily = granularity === 'day'
    const bounds = chartFetchBounds(win, granularity)
    const isActiveAccounts = slug === 'active-accounts'
    const isPallets = slug === 'calls-by-pallet'
    const isLocks = slug === 'supply-composition' && view?.key === 'locks'
    const needsGenesis = baseDef.diffGenesis === 'issuance'
    const auxAfter = bounds.priorAfter || (bounds.after ? shiftDay(bounds.after, -1) : '')
    const [{days, prior, priorClose}, minerRows, activePeriodRows, palletRows, lockRows, genesis] = await Promise.all([
        chartCsvDays(bounds.after, bounds.before, bounds.priorAfter, slug === 'validator-bonds'),
        slug === 'miners' && !isDaily ? chartMinerDays(bounds.priorAfter || bounds.after, bounds.before) : Promise.resolve([]),
        isActiveAccounts && granularity !== 'day' ? chartActiveAccountPeriods(granularity, bounds.priorAfter || bounds.after, bounds.before) : Promise.resolve([]),
        isPallets ? chartPalletDays(auxAfter, bounds.before) : Promise.resolve([]),
        isLocks ? chartLockDays(auxAfter, bounds.before) : Promise.resolve([]),
        needsGenesis ? genesisIssuance() : Promise.resolve(null),
    ])
    const distinct =
        slug === 'miners' && !isDaily
            ? countBucketMiners(minerRows, granularity)
            : isActiveAccounts && !isDaily
              ? new Map(activePeriodRows.map(r => [r.period, r.accountsActive]))
              : undefined
    const ctx: ChartContext | undefined =
        needsGenesis || isPallets || isLocks
            ? {
                  ...(needsGenesis ? {genesisIssuance: genesis} : {}),
                  ...(isPallets ? {palletCalls: groupPalletDays(palletRows)} : {}),
                  ...(isLocks ? {lockDays: groupLockDays(lockRows)} : {}),
              }
            : undefined
    const def = isLocks ? chartView(rawDef, sp.by, ctx).def : baseDef
    const csv = chartCsv(def, days, [...(priorClose ?? []), ...(prior ?? [])], chain.decimals, chain.symbol, granularity, distinct, ctx)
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
