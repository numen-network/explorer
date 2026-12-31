import {Download} from 'lucide-react'
import Link from '@/components/Link'
import {notFound} from 'next/navigation'
import {cn} from 'cn'
import Approx from '@/components/Approx'
import ChartDataTable from '@/components/ChartDataTable'
import {ChartFrame, ChartMenu, ChartStage} from '@/components/ChartFrame'
import ChartList from '@/components/ChartList'
import ChartMobileNav from '@/components/ChartMobileNav'
import ChartRange, {chartWindow} from '@/components/ChartRange'
import DotRow from '@/components/DotRow'
import HalvingProgress from '@/components/HalvingProgress'
import KeyIndicators, {StockKeyIndicators} from '@/components/KeyIndicators'
import KpiValueView from '@/components/KpiValueView'
import {BlockLink, Jump} from '@/components/links'
import Pager from '@/components/Pager'
import SegmentedControl from '@/components/SegmentedControl'
import StatList, {type StatItem} from '@/components/StatList'
import StatTile from '@/components/StatTile'
import {TimeCell} from '@/components/TimeCell'
import SupplyProjection from '@/components/SupplyProjection'
import {OverlaySeriesChart, RangeSeriesChart, SeriesChart, StackedSeriesChart, type OverlaySeries, type RangeSeries, type StackedPart} from '@/components/charts'
import {buttonVariants} from '@/components/ui/button'
import {Card, CardContent, CardHeader} from '@/components/ui/card'
import {Empty, EmptyDescription} from '@/components/ui/empty'
import {chainDbHead, chainProps} from '@/lib/chain'
import {
    CHARTS,
    GRANULARITIES,
    KPI_TONE,
    bucketDays,
    bucketOverlay,
    bucketParts,
    bucketRange,
    bucketReading,
    chartBySlug,
    chartFetchBounds,
    chartGranularity,
    chartIndicators,
    chartKpis,
    chartTableRows,
    chartUnit,
    chartValueHeader,
    chartView,
    chartWindowQuery,
    countBucketMiners,
    groupLockDays,
    groupPalletDays,
    rewardChart,
    shiftDay,
    stockIndicators,
    type ChartContext,
    type ChartInput,
    type Ratio,
} from '@/lib/charts'
import {fmtInt, fmtPct, pctToNum, planckToNum} from '@/lib/format'
import {blockTime, chartActiveAccountPeriods, chartLockDays, chartMinerDays, chartPalletDays, chartSeries, genesisIssuance, issuanceHistory, minedRewardsTotal, type DailyRow} from '@/lib/gql'
import {halvingAt} from '@/lib/halving'
import {pageMeta} from '@/lib/metadata'
import {paging} from '@/lib/paging'
import {firstRewardRuntime, loadRuntimes} from '@/lib/runtime'
import {buildSupplyProjection} from '@/lib/supplyProjection'
import {withHeads} from '@/components/withHeads'

export const dynamic = 'force-dynamic'

export async function generateMetadata(props: PageProps<'/charts/[slug]'>) {
    const {slug} = await props.params
    const def = chartBySlug(slug)
    return pageMeta(def?.title ?? 'Charts', def?.about)
}

export function generateStaticParams() {
    return CHARTS.map(c => ({slug: c.slug}))
}

function bondIndicators(days: DailyRow[], today: string | null, chain: {decimals: number; symbol: string}): StatItem[] {
    if (!today || !days.length) return []
    return [today, shiftDay(today, -1)].flatMap((date, i) => {
        const day = days.find(d => d.id === date)
        const amount = day?.totalBondedEscrow
        return [
            {label: i ? 'Yesterday' : 'Total bonded', value: amount == null ? '—' : <Approx planck={amount} decimals={chain.decimals} symbol={chain.symbol} breakable />},
            {label: i ? 'Yesterday’s share' : 'Bonded share', value: amount == null ? '—' : fmtPct(amount, day!.issuanceTotal)},
        ]
    })
}

async function ChartPage(props: PageProps<'/charts/[slug]'>) {
    const {slug} = await props.params
    const definition = chartBySlug(slug)
    if (!definition) notFound()
    const sp = await props.searchParams
    const [chain, head] = await Promise.all([chainProps(), chainDbHead()])
    const rawDef = rewardChart(definition, chain.burnUntil)
    const {def: baseDef, view} = chartView(rawDef, sp.by)
    const byParam = view && view.key !== rawDef.views?.[0].key ? view.key : ''
    const pg = paging(sp)
    const isRewards = slug === 'block-rewards'
    const isSplit = chain.burnUntil != null && (isRewards || slug === 'fee-split')
    const isBonds = slug === 'validator-bonds'
    const isIssuance = slug === 'issuance'
    const isMiners = slug === 'miners'
    const isActiveAccounts = slug === 'active-accounts'
    const isPallets = slug === 'calls-by-pallet'
    const isLocks = slug === 'supply-composition' && view?.key === 'locks'
    const granularity = chartGranularity(sp.g)
    const isDaily = granularity === 'day'
    if (isRewards || isIssuance || isSplit) await loadRuntimes(head.specVersion)
    const activation = isSplit ? firstRewardRuntime(head.specVersion) : undefined
    const win = chartWindow(sp, head)
    const bounds = chartFetchBounds(win, granularity)
    const headDay = head.timestamp?.slice(0, 10) ?? null
    const kpiUntil = headDay ? shiftDay(headDay, -1) : ''
    const kpiSince = kpiUntil ? shiftDay(kpiUntil, -730) : ''
    const tableAuxAfter = bounds.priorAfter || (bounds.after ? shiftDay(bounds.after, -1) : '')
    const auxAfter = !tableAuxAfter || !kpiSince ? '' : tableAuxAfter < kpiSince ? tableAuxAfter : kpiSince
    const auxBefore = !bounds.before || !kpiUntil ? '' : bounds.before > kpiUntil ? bounds.before : kpiUntil
    const [data, minerRows, activePeriodRows, palletRows, lockRows, mined, supplyHistory, genesis, activationTime] = await Promise.all([
        chartSeries(bounds.after, bounds.before, kpiSince, isBonds ? headDay ?? '' : kpiUntil, {limit: pg.size, offset: pg.offset}, bounds.priorAfter, !isDaily, isBonds),
        isMiners && !isDaily ? chartMinerDays(bounds.priorAfter || bounds.after, bounds.before) : Promise.resolve([]),
        isActiveAccounts && granularity !== 'day' ? chartActiveAccountPeriods(granularity, bounds.priorAfter || bounds.after, bounds.before) : Promise.resolve([]),
        isPallets ? chartPalletDays(auxAfter, auxBefore) : Promise.resolve([]),
        isLocks ? chartLockDays(auxAfter, auxBefore) : Promise.resolve([]),
        isRewards && chain.burnUntil == null ? minedRewardsTotal() : Promise.resolve(0n),
        isIssuance ? issuanceHistory() : Promise.resolve({days: [], height: null}),
        baseDef.diffGenesis === 'issuance' ? genesisIssuance() : Promise.resolve(null),
        activation && activation.firstBlock > 0 ? blockTime(activation.firstBlock) : null,
    ])
    const supplyHeight = supplyHistory.height ?? head.height
    const halving = isRewards || isIssuance ? halvingAt(isRewards ? head.height : supplyHeight, head.specVersion, chain.burnUntil) : null
    const supplyProjection = isIssuance && halving ? buildSupplyProjection({history: supplyHistory.days, halving, headHeight: supplyHeight, blockTime: chain.blockTime, decimals: chain.decimals}) : null
    const distinct =
        isMiners && !isDaily
            ? countBucketMiners(minerRows, granularity)
            : isActiveAccounts && !isDaily
              ? new Map(activePeriodRows.map(r => [r.period, r.accountsActive]))
              : undefined
    const palletCalls = isPallets ? groupPalletDays(palletRows) : undefined
    const seriesLockDays = isLocks
        ? groupLockDays(lockRows.filter(r => (!tableAuxAfter || r.day >= tableAuxAfter) && (!bounds.before || r.day <= bounds.before)))
        : undefined
    const kpiLockDays = isLocks
        ? groupLockDays(lockRows.filter(r => (!kpiSince || r.day >= kpiSince) && (!kpiUntil || r.day <= kpiUntil)))
        : undefined

    const earliestDay = data.earliest[0]?.id ?? null
    const history = [...(data.priorClose ?? []), ...(data.prior ?? []), ...data.series]
    const chartCtx: ChartContext | undefined =
        baseDef.diff || palletCalls || seriesLockDays
            ? {
                  ...(baseDef.diff ? {history, genesisIssuance: genesis, earliestDay} : {}),
                  ...(palletCalls ? {palletCalls} : {}),
                  ...(seriesLockDays ? {lockDays: seriesLockDays} : {}),
              }
            : undefined
    const kpiCtx: ChartContext | undefined =
        baseDef.diff || palletCalls || kpiLockDays
            ? {
                  ...(baseDef.diff ? {history: data.kpiPrior, genesisIssuance: genesis, earliestDay} : {}),
                  ...(palletCalls ? {palletCalls} : {}),
                  ...(kpiLockDays ? {lockDays: kpiLockDays} : {}),
              }
            : undefined
    const def = isLocks ? chartView(rawDef, sp.by, chartCtx).def : baseDef
    const kpiDef = isLocks ? chartView(rawDef, sp.by, kpiCtx).def : def
    const unit = chartUnit(def, chain.decimals, chain.symbol)
    const feePriceDay = slug === 'fee-split' ? ((headDay ? data.recent.filter(d => d.id < headDay) : data.recent).at(-1) ?? null) : null
    const feePriceLinks = feePriceDay
        ? (['base-fee', 'fee-multiplier'] as const).map(s => {
              const target = chartBySlug(s)!
              return {
                  slug: s,
                  title: target.title,
                  planck: target.values({days: [feePriceDay], decimals: chain.decimals, symbol: chain.symbol})[0][0],
                  decimals: target.unitDecimals!,
                  symbol: target.unitSymbol!,
              }
          })
        : null

    const input: ChartInput = {
        days: data.series,
        decimals: chain.decimals,
        symbol: chain.symbol,
        ...(chartCtx ?? {}),
    }
    const buckets = bucketDays(data.series, granularity)
    const values: Ratio[] = isDaily
        ? def.values(input)
        : buckets.map(b => bucketReading(def, b, chain.decimals, chain.symbol, granularity, distinct, chartCtx) ?? [0n, 0n])
    const periodTotal = isSplit ? values.reduce((sum, [v]) => sum + v, 0n) : 0n
    const labels = isDaily ? input.days.map(d => d.id) : buckets.map(b => b.label)
    const sublabels = granularity === 'week' ? buckets.map(b => b.sublabel!) : undefined
    const partMeta = def.parts?.map(p => ({key: p.key, label: p.label, ...(p.tip ? {tip: p.tip} : {})}))
    const hasIndicators = Boolean(kpiDef.keyIndicators && kpiDef.parts)
    const isStockIndicators = hasIndicators && kpiDef.kpiMode === 'stock'
    const stockIndicatorData = isStockIndicators ? stockIndicators(kpiDef, data.recent, headDay, earliestDay, chain.decimals, chain.symbol, kpiCtx) : null
    const indicators = hasIndicators && !isStockIndicators ? chartIndicators(kpiDef, data.recent, headDay, earliestDay) : []
    const kpis: StatItem[] = isBonds
        ? bondIndicators(data.recent, headDay, chain)
        : hasIndicators
        ? []
        : chartKpis(kpiDef, data.recent, headDay, earliestDay, chain.decimals, chain.symbol, kpiCtx).map(k => ({
              label: k.label,
              tip: k.tip,
              value: <KpiValueView value={k.value} decimals={unit.decimals} symbol={unit.symbol} />,
              foot: <span className={KPI_TONE[k.tone]}>{k.note ?? k.change}</span>,
          }))
    const fiveKpis = kpis.length === 5
    const isAmountParts = def.kpiUnit === 'amount'
    const isPercentParts = def.kpiUnit === 'percent'
    const bucketedParts = !isDaily && def.parts ? buckets.map(b => bucketParts(def, b, chartCtx)!) : null
    const stackedParts: StackedPart[] | null = def.parts
        ? def.parts.map((p, partIndex) => {
              const raw = isDaily ? input.days.map(d => p.pick(d, chartCtx)) : bucketedParts!.map(parts => parts[partIndex])
              return {
                  name: p.label,
                  color: p.color,
                  values: raw.map((v, i) => (isAmountParts ? planckToNum(v, chain.decimals) : isPercentParts ? pctToNum(v, values[i][1]) : Number(v))),
                  ...(isAmountParts ? {planck: raw.map(String)} : {}),
                  ...(isPercentParts ? {tips: raw.map((v, i) => fmtPct(v, values[i][1]))} : {}),
                  shares: raw.map((v, i) => fmtPct(v, values[i][0])),
              }
          })
        : null
    const overlaySeries: OverlaySeries | null = def.overlay
        ? (() => {
              const ov = def.overlay
              const raw = isDaily ? input.days.map(d => ov.pick(d)) : buckets.map(b => bucketOverlay(def, b)!)
              const ovAmount = ov.kind !== 'count'
              return {
                  name: ov.label,
                  color: ov.color,
                  values: raw.map(v => (ovAmount ? planckToNum(v, chain.decimals) : Number(v))),
                  ...(ovAmount ? {planck: raw.map(String)} : {tips: raw.map(v => fmtInt(v))}),
                  ...(ov.dualAxis ? {dualAxis: true} : {}),
              }
          })()
        : null
    const rangeSeries: RangeSeries | null = def.range
        ? (() => {
              const rows = buckets.map(b => bucketRange(def, b))
              return {
                  lows: rows.map(r => (r ? Number(r[0]) : null)),
                  highs: rows.map(r => (r ? Number(r[1]) : null)),
                  lowTips: rows.map(r => (r ? fmtInt(r[0]) : '—')),
                  highTips: rows.map(r => (r ? fmtInt(r[1]) : '—')),
              }
          })()
        : null
    const allTableRows = isDaily
        ? chartTableRows(def, data.table ?? [], history, chain.decimals, chain.symbol, 'day', undefined, chartCtx)
        : chartTableRows(def, data.series, history, chain.decimals, chain.symbol, granularity, distinct, chartCtx)
    const total = isDaily ? (data.tableCount?.totalCount ?? 0) : allTableRows.length
    const tableRows = isDaily ? allTableRows : allTableRows.slice(pg.offset, pg.offset + pg.size)
    const query = chartWindowQuery(win, granularity, byParam)
    const pagerHref = `/charts/${slug}${query}`
    const csvHref = `/api/charts/${slug}/csv${query}`
    const viewBase = byParam ? `${slug}-${byParam}` : slug
    const baseName = isDaily ? viewBase : `${viewBase}-${granularity}`
    const csvName = `${baseName}.csv`
    const totalLabel = def.valueLabel ?? def.title
    const frameTitle = byParam && view ? `${def.title} (${view.label})` : def.title
    const rangeKeep: Record<string, string> = {
        ...(isDaily ? {} : {g: granularity}),
        ...(byParam ? {by: byParam} : {}),
    }
    const rangeHref = (r: string | null) => {
        const q = new URLSearchParams()
        if (r) q.set('r', r)
        if (!isDaily) q.set('g', granularity)
        if (byParam) q.set('by', byParam)
        const s = q.toString()
        return `/charts/${slug}${s ? `?${s}` : ''}`
    }
    const metrics = (
        <>
            {stockIndicatorData && <StockKeyIndicators data={stockIndicatorData} decimals={chain.decimals} symbol={chain.symbol} />}
            {indicators.length > 0 && partMeta && (
                <KeyIndicators
                    totalLabel={totalLabel}
                    totalTip={def.indicatorTip}
                    parts={partMeta}
                    rows={indicators}
                    decimals={chain.decimals}
                    symbol={chain.symbol}
                />
            )}
            {kpis.length > 0 && (
                <div data-slot="chart-kpis" className="mt-3 @container">
                    <StatList items={kpis} className="@min-[480px]:hidden" />
                    <div className={cn('hidden gap-4 @min-[480px]:grid @min-[480px]:grid-cols-2', fiveKpis ? '@min-[640px]:grid-cols-6' : '@min-[860px]:grid-cols-4')}>
                        {kpis.map((item, i) => (
                            <StatTile
                                key={item.label}
                                {...item}
                                className={cn(
                                    'sm:[--card-spacing:--spacing(4)]',
                                    fiveKpis && (i < 2 ? '@min-[640px]:col-span-3' : i === 4 ? 'col-span-2' : '@min-[640px]:col-span-2')
                                )}
                            />
                        ))}
                    </div>
                </div>
            )}
        </>
    )
    const hasTop = isSplit || kpis.length > 0 || indicators.length > 0 || stockIndicatorData != null || halving != null

    return (
        <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
            <ChartList active={slug} className="hidden lg:block" />

            {/* min-w-0 or the grid track widens to fit the date row and takes
                the chart with it */}
            <div className="min-w-0">
                <ChartMobileNav active={slug} className="mb-4 lg:hidden" />
                <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
                    <h1 className="text-lg font-semibold">{def.title}</h1>
                    {rawDef.views && view && (
                        <SegmentedControl
                            aria-label={rawDef.viewsLabel ?? 'Breakdown'}
                            options={rawDef.views.map(v => ({
                                label: v.label,
                                href: `/charts/${slug}${chartWindowQuery(win, granularity, v.key === rawDef.views![0].key ? '' : v.key)}`,
                                active: v.key === view.key,
                            }))}
                        />
                    )}
                </div>
                {feePriceLinks && (
                    <DotRow className="mt-2 text-xs">
                        <span className="text-muted-foreground">Yesterday&apos;s closing</span>
                        {feePriceLinks.map(item => (
                            <Link key={item.slug} href={`/charts/${item.slug}`} className="inline-flex items-baseline gap-1 text-primary hover:underline">
                                <span>{item.title}</span>
                                <span className="font-medium text-foreground">
                                    <Approx planck={item.planck} decimals={item.decimals} symbol={item.symbol} breakable />
                                </span>
                                <Jump />
                            </Link>
                        ))}
                    </DotRow>
                )}
                {isRewards && halving && (
                    <HalvingProgress
                        halving={halving}
                        mined={mined}
                        blockTime={chain.blockTime}
                        decimals={chain.decimals}
                        symbol={chain.symbol}
                        className="mt-3"
                    />
                )}
                {metrics}
                {isSplit && !isRewards && def.parts && (
                    <div className="mt-3 grid grid-cols-1 gap-3 min-[380px]:grid-cols-2 md:grid-cols-4">
                        {def.parts.map(part => {
                            const amount = input.days.reduce((sum, d) => sum + part.pick(d), 0n)
                            const share = (
                                <span className="inline-flex items-center gap-1.5">
                                    <span className="size-2 rounded-full" style={{backgroundColor: part.color}} />
                                    {fmtPct(amount, periodTotal)}
                                </span>
                            )
                            return (
                                <StatTile
                                    key={part.key}
                                    className={view?.key === 'source' ? 'md:col-span-2' : undefined}
                                    label={part.label}
                                    value={<Approx planck={amount} decimals={chain.decimals} symbol={chain.symbol} breakable />}
                                    chips={[{text: share, note: 'of total', tone: 'idle'}]}
                                />
                            )
                        })}
                    </div>
                )}
                {isIssuance && halving && (
                    <SupplyProjection
                        data={supplyProjection}
                        halving={halving}
                        blockTime={chain.blockTime}
                        decimals={chain.decimals}
                        symbol={chain.symbol}
                        className={kpis.length > 0 || indicators.length > 0 ? 'mt-4' : 'mt-3'}
                    />
                )}
                <ChartFrame title={frameTitle} filename={baseName} enabled={buckets.length > 0}>
                    <Card className={`${hasTop ? 'mt-4' : 'mt-3'} min-w-0 gap-3 py-4 [--card-spacing:--spacing(5)] max-sm:[--card-spacing:--spacing(4)]`}>
                        <CardHeader className="flex min-w-0 flex-wrap items-center justify-between gap-3">
                            {isSplit && (
                                <div className="flex flex-wrap items-center gap-2 text-sm">
                                    <span className="font-semibold">{isRewards ? 'Total issued' : 'Total fees'}</span>
                                    <span className="text-muted-foreground"><Approx planck={periodTotal} decimals={chain.decimals} symbol={chain.symbol} breakable /></span>
                                </div>
                            )}
                            <SegmentedControl
                                aria-label="Granularity"
                                options={GRANULARITIES.map(([k, label]) => ({
                                    label: def.granularityLabels?.[k] ?? label,
                                    href: `/charts/${slug}${chartWindowQuery(win, k, byParam)}`,
                                    active: k === granularity,
                                }))}
                            />
                            <ChartRange
                                win={win}
                                head={head}
                                action={`/charts/${slug}`}
                                keep={rangeKeep}
                                href={rangeHref}
                                extra={<ChartMenu />}
                            />
                        </CardHeader>
                        <CardContent>
                            {buckets.length === 0 ? (
                                <Empty className="h-[420px] p-0 text-wrap">
                                    <EmptyDescription className="text-sm text-dim">No data in this range.</EmptyDescription>
                                </Empty>
                            ) : (
                                <ChartStage>
                                    {stackedParts ? (
                                        <StackedSeriesChart
                                            key={view?.key}
                                            labels={labels}
                                            sublabels={sublabels}
                                            totalName={totalLabel}
                                            totalPlanck={isAmountParts ? values.map(v => String(v[0])) : undefined}
                                            totalValues={def.partsKind === 'lines' ? values.map(v => def.plot(v, input) ?? 0) : isAmountParts || isPercentParts ? undefined : values.map(v => Number(v[0]))}
                                            totalTips={isPercentParts ? values.map(v => def.format(v, input)) : undefined}
                                            parts={stackedParts}
                                            decimals={isAmountParts ? chain.decimals : undefined}
                                            symbol={isAmountParts ? chain.symbol : undefined}
                                            integer={def.kpiUnit === 'count'}
                                            percent={isPercentParts}
                                            mode={def.partsKind}
                                            showShares={def.partsShare !== false}
                                        />
                                    ) : overlaySeries ? (
                                        <OverlaySeriesChart
                                            labels={labels}
                                            sublabels={sublabels}
                                            name={def.unit}
                                            values={values.map(v => def.plot(v, input) ?? 0)}
                                            tips={def.kpiUnit === 'amount' ? undefined : values.map(v => def.format(v, input))}
                                            planck={def.kpiUnit === 'amount' ? values.map(v => String(v[0])) : undefined}
                                            overlay={overlaySeries}
                                            decimals={def.kpiUnit === 'amount' ? chain.decimals : undefined}
                                            symbol={def.kpiUnit === 'amount' ? chain.symbol : undefined}
                                            integer={def.kpiUnit === 'count' || def.kpiUnit === 'compact'}
                                            signed={def.signed}
                                        />
                                    ) : rangeSeries && def.range ? (
                                        <RangeSeriesChart
                                            key={view?.key}
                                            labels={labels}
                                            sublabels={sublabels}
                                            values={values.map(v => def.plot(v, input))}
                                            tips={values.map(v => def.format(v, input))}
                                            range={rangeSeries}
                                            name={def.unit}
                                            rangeName={def.range.labels[granularity]}
                                            integer={def.kpiUnit === 'count' || def.kpiUnit === 'compact'}
                                        />
                                    ) : (
                                        <SeriesChart
                                            key={view?.key}
                                            labels={labels}
                                            sublabels={sublabels}
                                            values={values.map(v => def.plot(v, input))}
                                            tips={values.map(v => def.format(v, input))}
                                            planck={def.kpiUnit === 'amount' ? values.map(v => String(v[0])) : undefined}
                                            decimals={def.kpiUnit === 'amount' ? unit.decimals : undefined}
                                            symbol={def.kpiUnit === 'amount' ? unit.symbol : undefined}
                                            name={def.unit}
                                            kind={def.kind}
                                            integer={def.kpiUnit === 'count' || def.kpiUnit === 'compact'}
                                            percent={def.kpiUnit === 'percent'}
                                            ratioDetail={
                                                def.ratioLabels
                                                    ? {
                                                          numLabel: def.ratioLabels[0],
                                                          denLabel: def.ratioLabels[1],
                                                          numPlanck: values.map(v => String(v[0])),
                                                          denPlanck: values.map(v => String(v[1])),
                                                          decimals: chain.decimals,
                                                          symbol: chain.symbol,
                                                      }
                                                    : undefined
                                            }
                                        />
                                    )}
                                </ChartStage>
                            )}
                            {activation && (
                                <div className="mt-2 flex flex-wrap items-center gap-x-1.5 gap-y-1 border-t pt-3 text-xs text-muted-foreground">
                                    <span className="font-medium text-foreground">Runtime {activation.specVersion}</span>
                                    <span>·</span>
                                    <BlockLink height={activation.firstBlock} />
                                    {activationTime && <><span>·</span><TimeCell iso={activationTime} /></>}
                                </div>
                            )}
                            <dl className="mt-4 border-t pt-4 text-sm">
                                <div className="flex gap-4">
                                    <dt className="w-16 shrink-0 text-muted-foreground">About</dt>
                                    <dd>{def.about}</dd>
                                </div>
                            </dl>
                        </CardContent>
                    </Card>
                </ChartFrame>
                <Card size="flush" className="mt-4">
                    {total > 0 && (
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b px-5 py-2.5 max-sm:px-4">
                            <span className="text-xs text-muted-foreground">
                                <strong className="font-medium text-foreground">{fmtInt(total)}</strong> {total === 1 ? 'record' : 'records'} in total
                            </span>
                            <a href={csvHref} download={csvName} className={cn(buttonVariants({variant: 'outline', size: 'sm'}), 'gap-1.5 text-foreground')}>
                                <Download className="size-3.5" />
                                Download CSV File
                            </a>
                        </div>
                    )}
                    <ChartDataTable
                        rows={tableRows}
                        bondedShare={isBonds}
                        valueHeader={chartValueHeader(def, chain.symbol)}
                        valueTip={def.valueTip ?? def.partsTip}
                        parts={partMeta}
                        partsShare={def.partsShare !== false}
                        partsUnit={isAmountParts ? chain.symbol : isPercentParts ? '%' : undefined}
                        ratioCols={def.ratioLabels ? [`${def.ratioLabels[0]} (${chain.symbol})`, `${def.ratioLabels[1]} (${chain.symbol})`] : undefined}
                        rangeCols={def.range ? ['Low', 'High'] : undefined}
                        overlayHeader={def.overlay ? (def.overlay.kind === 'count' ? def.overlay.label : `${def.overlay.label} (${chain.symbol})`) : undefined}
                    />
                </Card>
                {total > 0 && <Pager paging={pg} total={total} href={pagerHref} />}
            </div>
        </div>
    )
}

export default withHeads(ChartPage)
