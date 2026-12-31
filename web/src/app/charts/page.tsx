import ChartCard, {type ChartCardSeries} from '@/components/ChartCard'
import ChartList from '@/components/ChartList'
import {TabNav, type TabItem} from '@/components/Tabs'
import {withHeads} from '@/components/withHeads'
import {chainDbHead, chainProps} from '@/lib/chain'
import {CHARTS, GROUPS, rewardChart, chartKpis, chartOverviewDays, chartView, groupBySlug, groupPalletDays, groupSlug, type ChartDef, type ChartInput} from '@/lib/charts'
import {fmtInt, fmtPct, pctToNum, planckToNum} from '@/lib/format'
import {chartOverview, chartPalletDays, genesisIssuance} from '@/lib/gql'

export const dynamic = 'force-dynamic'
export const metadata = {title: 'Charts'}

async function ChartsPage(props: PageProps<'/charts'>) {
    const sp = await props.searchParams
    const activeGroup = groupBySlug(typeof sp.tab === 'string' ? sp.tab : undefined)
    const [chain, head] = await Promise.all([chainProps(), chainDbHead()])
    const headDay = head.timestamp?.slice(0, 10) ?? null
    const [data, genesis] = await Promise.all([chartOverview(headDay ?? ''), genesisIssuance()])
    const {history, window: windowDays} = chartOverviewDays(data.recent, headDay)
    const earliestDay = data.earliest[0]?.id ?? null
    const needPallets = (!activeGroup || activeGroup === 'Transactions') && history.length > 0
    const palletCalls = needPallets ? groupPalletDays(await chartPalletDays(history[0].id, history[history.length - 1].id)) : undefined

    const input: ChartInput = {
        days: windowDays,
        decimals: chain.decimals,
        symbol: chain.symbol,
        history,
        genesisIssuance: genesis,
        earliestDay,
        ...(palletCalls ? {palletCalls} : {}),
    }
    const dates = windowDays.map(d => d.id)
    const labels = dates.map(d => d.slice(5))

    const tabs: TabItem[] = [
        {label: 'All', count: CHARTS.length, href: '/charts', active: activeGroup == null},
        ...GROUPS.map(g => ({
            label: g,
            count: CHARTS.filter(c => c.group === g).length,
            href: `/charts?tab=${groupSlug(g)}`,
            active: activeGroup === g,
        })),
    ]
    const visibleGroups = activeGroup ? [activeGroup] : GROUPS

    const seriesOf = (def: ChartDef): ChartCardSeries => {
        if (def.slug === 'validator-bonds') {
            const days = windowDays.filter(d => d.totalBondedEscrow != null)
            const ratios = def.values({...input, days})
            return {dates: days.map(d => d.id), labels: days.map(d => d.id.slice(5)), values: ratios.map(r => def.plot(r, input)), planck: ratios.map(r => String(r[0]))}
        }
        const ratios = def.values(input)
        const values = ratios.map(r => def.plot(r, input))
        if (def.parts) {
            const isAmount = def.kpiUnit === 'amount'
            const isPercent = def.kpiUnit === 'percent'
            return {
                dates,
                labels,
                values,
                ...(isAmount ? {planck: ratios.map(r => String(r[0]))} : {}),
                ...(isPercent ? {tips: ratios.map(r => def.format(r, input))} : {}),
                parts: def.parts.map(p => {
                    const raw = windowDays.map(d => p.pick(d, input))
                    return {
                        name: p.label,
                        color: p.color,
                        values: raw.map((v, i) => (isAmount ? planckToNum(v, chain.decimals) : isPercent ? pctToNum(v, ratios[i][1]) : Number(v))),
                        ...(isAmount ? {planck: raw.map(String)} : {}),
                        ...(isPercent ? {tips: raw.map((v, i) => fmtPct(v, ratios[i][1]))} : {}),
                        shares: raw.map((v, i) => fmtPct(v, ratios[i][0])),
                    }
                }),
            }
        }
        if (def.overlay) {
            const ov = def.overlay
            const raw = windowDays.map(d => ov.pick(d))
            const isAmount = def.kpiUnit === 'amount'
            const ovAmount = ov.kind !== 'count'
            return {
                dates,
                labels,
                values,
                ...(isAmount ? {planck: ratios.map(r => String(r[0]))} : {tips: ratios.map(r => def.format(r, input))}),
                overlay: {
                    name: ov.label,
                    color: ov.color,
                    values: raw.map(v => (ovAmount ? planckToNum(v, chain.decimals) : Number(v))),
                    ...(ovAmount ? {planck: raw.map(String)} : {tips: raw.map(v => fmtInt(v))}),
                    ...(ov.dualAxis ? {dualAxis: true} : {}),
                },
            }
        }
        if (def.range) {
            const lowRaw = windowDays.map(d => (d.blocks > 0 ? def.range!.low(d) : null))
            const highRaw = windowDays.map(d => (d.blocks > 0 ? def.range!.high(d) : null))
            return {
                dates,
                labels,
                values,
                tips: ratios.map(r => def.format(r, input)),
                range: {
                    lows: lowRaw.map(v => (v != null ? Number(v) : null)),
                    highs: highRaw.map(v => (v != null ? Number(v) : null)),
                    lowTips: lowRaw.map(v => (v != null ? fmtInt(v) : '—')),
                    highTips: highRaw.map(v => (v != null ? fmtInt(v) : '—')),
                },
            }
        }
        if (def.kpiUnit === 'amount') {
            return {dates, labels, values, planck: ratios.map(r => String(r[0]))}
        }
        return {
            dates,
            labels,
            values,
            tips: ratios.map(r => (def.kpiUnit === 'seconds' && r[1] > 0n ? `${def.format(r, input)}s` : def.format(r, input))),
        }
    }

    return (
        <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
            <ChartList className="hidden lg:block" />
            <div className="min-w-0">
                <h1 className="text-lg font-semibold">Charts</h1>
                <TabNav aria-label="Chart groups" items={tabs} className="mt-4" />
                {visibleGroups.map(group => {
                    const items = CHARTS.filter(c => c.group === group)
                    return (
                        <section key={group} className={activeGroup ? 'mt-4' : 'mt-6 first-of-type:mt-4'}>
                            {!activeGroup && <h2 className="mb-3 text-[15px] font-semibold">{group}</h2>}
                            <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2">
                                {items.map(raw => {
                                    const def = chartView(rewardChart(raw, chain.burnUntil)).def
                                    return (
                                        <ChartCard
                                            key={def.slug}
                                            def={def}
                                            latest={chartKpis(def, def.slug === 'validator-bonds' ? history.filter(d => d.totalBondedEscrow != null) : history, headDay, earliestDay, chain.decimals, chain.symbol, {history, genesisIssuance: genesis, earliestDay, ...(palletCalls ? {palletCalls} : {})})[0]}
                                            series={seriesOf(def)}
                                            decimals={chain.decimals}
                                            symbol={chain.symbol}
                                        />
                                    )
                                })}
                            </div>
                        </section>
                    )
                })}
            </div>
        </div>
    )
}

export default withHeads(ChartsPage)
