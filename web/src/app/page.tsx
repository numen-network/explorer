import type {Metadata} from 'next'
import Link from '@/components/Link'
import {Fragment} from 'react'
import Approx from '@/components/Approx'
import BlocksRail, {type BlockCard} from '@/components/BlocksRail'
import CopyBtn from '@/components/CopyBtn'
import DotRow from '@/components/DotRow'
import EmptyList from '@/components/EmptyList'
import {DetailRow} from '@/components/Detail'
import HashText from '@/components/HashText'
import Refresh from '@/components/Refresh'
import Section from '@/components/Section'
import StatList, {type StatItem} from '@/components/StatList'
import StatTile, {type StatChip} from '@/components/StatTile'
import {TimeCell} from '@/components/TimeCell'
import {Tip} from '@/components/Tip'
import {TabNav, panelTabs, type Panel} from '@/components/Tabs'
import {Badge} from '@/components/ui/badge'
import Upcoming from '@/components/Upcoming'
import HomeChartCard from './HomeChartCard'
import AccountLink from '@/components/AccountLink'
import {EvmAddrLink, EvmTxLink, ExtrinsicLink, Jump, ReferendumLink} from '@/components/links'
import {StatusDot} from '@/components/pills'
import {Card} from '@/components/ui/card'
import {Progress} from '@/components/ui/progress'
import {CallPill} from '@/components/calls'
import {StatusBadge, ThresholdPair} from '@/components/referenda'
import {SpendTag} from '@/components/spends'
import {EvmLabelsProvider} from '@/components/wellKnown'
import {activeIssuanceOf, needsNow, phaseOf} from '@/lib/referendum'
import {chainDbHead, chainHeads, chainProps, windowStart} from '@/lib/chain'
import {CONFIG, uniswapConfig} from '@/lib/config'
import {loadUniswapPools} from '@/lib/uniswap'
import {fmtApprox, fmtBalance, fmtCompact, fmtCount, fmtInt, fmtPctMove, fmtSpan, planckToNum, shortHash, signOf, trackLabel, truncFixed} from '@/lib/format'
import {evmFailure, evmMappedAccount} from '@/lib/evm'
import {uniqueEvmAddresses} from '@/lib/evmLabels'
import {evmLabels, homeData, type HomeEvmTxRow, type BaselineRow, type DailyRow, type HourlyRow} from '@/lib/gql'
import {halvingAt} from '@/lib/halving'
import {atomAlternates} from '@/lib/metadata'
import {blocksConstant, loadRuntimes, runsRevive} from '@/lib/runtime'
import {isBehind} from '@/lib/indexing'
import {SPEND_KIND_LABEL, spendState} from '@/lib/spends'
import {ss58Encode} from '@/lib/ss58'
import {deadlines, rowHidden, upcomingWindow} from '@/lib/upcoming'
import {withHeads} from '@/components/withHeads'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = atomAlternates([
    {url: '/governance/atom.xml', title: 'Governance'},
    {url: '/treasury/atom.xml', title: 'Treasury & Bounties'},
])

// both lists hold five slots so the pair stays level however little data lands
const ROW_H = 'sm:h-[66px]'
const LIST_H = 'min-h-[332px]'
const PAIR_H = 'lg:h-[332px]'

function StatusRow({label, children}: {label: string; children: React.ReactNode}) {
    return (
        <div className="flex items-center justify-between py-[9px] text-sm">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="font-mono">{children}</dd>
        </div>
    )
}

function InfoCell({label, children}: {label: string; children: React.ReactNode}) {
    return (
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 py-1.5 text-sm">
            <dt className="shrink-0 text-muted-foreground">{label}</dt>
            <dd className="ml-auto min-w-0 overflow-x-clip text-right font-mono wrap-anywhere">{children}</dd>
        </div>
    )
}

// phones stack the title, the facts, then the amount beside the status,
// wider rows give the amount the title's line and the status the facts' line
function GovRow({head, mark, amount, facts, status, className}: {head: React.ReactNode; mark?: React.ReactNode; amount: React.ReactNode; facts: React.ReactNode[]; status: React.ReactNode; className: string}) {
    return (
        <div className={`flex flex-wrap items-center gap-x-3 gap-y-1.5 px-5 py-3 ${ROW_H} ${className} sm:flex-col sm:flex-nowrap sm:items-stretch sm:justify-center sm:gap-1 sm:py-0`}>
            <div className="contents sm:flex sm:items-baseline sm:gap-3">
                <div className="flex min-w-0 basis-full items-baseline gap-2 sm:grow sm:basis-0">{head}</div>
                {mark && <div className="order-1 flex self-center">{mark}</div>}
                <div className="order-1 font-mono text-sm whitespace-nowrap">{amount}</div>
            </div>
            <div className="contents sm:flex sm:items-center sm:gap-3">
                <DotRow className="min-w-0 basis-full gap-y-0 text-[11px] text-muted-foreground sm:min-w-min sm:grow sm:basis-0">{facts}</DotRow>
                <div className="order-1 ml-auto flex min-w-0">{status}</div>
            </div>
        </div>
    )
}

// a transfer or an EVM tx, the parties in the middle and the amount over its mark
function ActivityRow({lead, time, from, to, amount, mark}: {lead: React.ReactNode; time: string; from: React.ReactNode; to: React.ReactNode; amount: React.ReactNode; mark: React.ReactNode}) {
    return (
        <div className={`flex flex-col justify-center gap-1.5 px-5 py-3 ${ROW_H} sm:col-span-3 sm:grid sm:grid-cols-subgrid sm:items-center sm:gap-3 sm:py-0`}>
            <div>
                {lead}
                <div className="mt-0.5 text-[11px] text-muted-foreground sm:whitespace-nowrap">
                    <TimeCell iso={time} cycle />
                </div>
            </div>
            <div className="min-w-0 flex-1 text-[12.5px]">
                <div className="flex min-w-0 items-baseline gap-2">
                    <span className="w-9 shrink-0 text-[11px] text-dim">From</span>
                    {from}
                </div>
                <div className="mt-0.5 flex min-w-0 items-baseline gap-2">
                    <span className="w-9 shrink-0 text-[11px] text-dim">To</span>
                    {to}
                </div>
            </div>
            <div className="flex min-w-0 shrink-0 items-baseline justify-between gap-3 sm:block sm:text-right">
                <div data-slot="activity-amount" className="flex min-w-0 items-baseline font-mono text-sm whitespace-nowrap sm:justify-end">{amount}</div>
                <div className="flex min-w-0 justify-end sm:mt-1">{mark}</div>
            </div>
        </div>
    )
}

// what the sender paid, then what it got back, token legs in log order ahead of native ones.
// a call that moved nothing for the sender shows the value it carried
function EvmMoved({tx, chain}: {tx: HomeEvmTxRow; chain: {decimals: number; symbol: string}}) {
    const me = evmMappedAccount(tx.from, runsRevive(tx.block.specVersion))
    const legs = [
        ...tx.tokenTransfers.map(t => ({out: t.from === tx.from, amount: t.amount, decimals: t.token.decimals ?? 0, symbol: t.token.symbol ?? shortHash(t.token.id)})),
        ...tx.extrinsic.transfers.filter(t => t.from.id === me || t.to.id === me).map(t => ({out: t.from.id === me, amount: t.amount, decimals: chain.decimals, symbol: chain.symbol})),
    ]
    const moved = [...legs.filter(l => l.out), ...legs.filter(l => !l.out)]
    const [first, ...rest] = moved.length > 0 ? moved : [{amount: tx.value, decimals: chain.decimals, symbol: chain.symbol}]
    const list = (
        <div className="grid grid-cols-[auto_auto] gap-x-3 gap-y-0.5 font-mono">
            {moved.map((l, i) => (
                <Fragment key={i}>
                    <span className="text-dim">{l.out ? 'Out' : 'In'}</span>
                    <span className="text-right">
                        <Approx planck={l.amount} decimals={l.decimals} symbol={l.symbol} />
                    </span>
                </Fragment>
            ))}
        </div>
    )
    // a symbol is whatever the contract answered, so a long one gives way before the figure does
    return (
        <>
            <Approx planck={first.amount} decimals={first.decimals} />{' '}
            <Tip text={first.symbol}>
                <span className="ml-[0.25em] min-w-0 max-w-[12ch] truncate">{first.symbol}</span>
            </Tip>
            {rest.length > 0 && (
                <Tip text={list}>
                    <span className="ml-1.5 shrink-0 text-xs text-muted-foreground">+{rest.length}</span>
                </Tip>
            )}
        </>
    )
}

const GOV_MORE: Record<string, string> = {referenda: '/governance', spends: '/treasury'}
const ACTIVITY_MORE: Record<string, string> = {transfers: '/transfers', evm: '/txs'}

const chosen = (panels: Panel[], param: string | string[] | undefined) => (panels.find(p => p.slug === param) ?? panels[0]).slug

function Bar({ratio}: {ratio: number}) {
    return <Progress value={Math.min(100, ratio * 100)} className="mt-1.5 h-1.5" />
}

async function Home({searchParams}: PageProps<'/'>) {
    const [sp, props, heads, head] = await Promise.all([searchParams, chainProps(), chainHeads(), chainDbHead()])
    await loadRuntimes(head.specVersion)
    const cut = upcomingWindow(head.height, props.blockTime)
    const data = await homeData(windowStart(head, 1), windowStart(head, 30), head.timestamp, cut)
    const evmLabelData =
        sp.activity === 'evm'
            ? await evmLabels(uniqueEvmAddresses(data.evmTxs.flatMap(tx => [tx.from, tx.to, tx.contractAddress])))
            : {tokens: [], contracts: []}
    const days = data.dailyStats
    const today: DailyRow | undefined = days[0]

    const blockTime = today && today.blocks > 1 ? (Date.parse(today.tsLast) - Date.parse(today.tsFirst)) / ((today.blocks - 1) * 1000) : null

    const sessionIdx = data.sessionHead[0]?.index
    const period = props.sessionLength
    const inSession = period > 0 ? ((head.height - props.sessionOffset) % period) + 1 : 0

    const indexing = isBehind(heads)

    const cards: BlockCard[] = data.minedObjects.map(o => ({
        height: o.block.height,
        hash: o.block.hash,
        timestamp: o.block.timestamp,
        extrinsicCount: o.block.extrinsicCount,
        eventCount: o.block.eventCount,
        workHash: o.block.workHash!,
        minerAddr: o.block.author ? ss58Encode(o.block.author.id, props.ss58) : null,
        minerAcc: o.block.author ?? null,
        protocol: o.protocol,
        vertices: o.vertices,
        faces: o.topology.faces,
    }))
    const halving = data.blocks[0] ? halvingAt(data.blocks[0].height, data.blocks[0].specVersion, props.burnUntil) : null
    const upcoming = data.blocks[0] ? deadlines(data, cut, blocksConstant(data.blocks[0].specVersion, 'Referenda.UndecidingTimeout')) : []
    const external = CONFIG.networks[props.evmChainId]?.external ?? []

    const coins = (planck: string) => `${fmtInt(truncFixed(planck, 0, props.decimals))} ${props.symbol}`
    const referendaList = () => (
        <>
            {data.referendums.length === 0 && <EmptyList what="referenda" />}
            {data.referendums.map((r, i) => {
                const need = needsNow(r, head.height)
                return (
                    <GovRow
                        key={r.id}
                        head={
                            <Tip text={r.title}>
                                <span className="min-w-0 truncate text-[13px]">
                                    <ReferendumLink index={r.index} title={r.title} />
                                </span>
                            </Tip>
                        }
                        mark={need && <ThresholdPair ayes={BigInt(r.ayes)} nays={BigInt(r.nays)} support={BigInt(r.support)} issuance={activeIssuanceOf(r)} need={need} />}
                        amount={r.proposalAmount != null ? coins(r.proposalAmount) : <span className="text-muted-foreground">{r.proposalMethod ?? '—'}</span>}
                        facts={[
                            <span key="track" className="whitespace-nowrap">
                                {trackLabel(r.track.name)}
                            </span>,
                            <span key="time" className="sm:whitespace-nowrap">
                                <TimeCell iso={r.submittedTimestamp} cycle />
                            </span>,
                        ]}
                        status={<StatusBadge phase={phaseOf(r)} />}
                        className={rowHidden(i, upcoming.length)}
                    />
                )
            })}
        </>
    )
    const spendsList = () => (
        <>
            {data.spends.length === 0 && <EmptyList what="spends" />}
            {data.spends.map((s, i) => {
                const index = s.id.split('-')[1]
                const title = s.referendum?.title ?? `Treasury spend #${index}`
                const state = spendState(s, head.height)
                return (
                    <GovRow
                        key={s.id}
                        head={
                            <>
                                <Link href={s.referendum ? `/referendum/${s.referendum.index}` : GOV_MORE.spends} className="shrink-0 font-mono text-primary hover:underline">
                                    #{index}
                                </Link>
                                <Tip text={title}>
                                    <span className="truncate text-[13px]">{title}</span>
                                </Tip>
                            </>
                        }
                        amount={coins(s.amount)}
                        facts={[
                            <span key="kind" className="whitespace-nowrap">
                                {SPEND_KIND_LABEL[s.kind] ?? s.kind}
                            </span>,
                            s.referendum && (
                                <span key="referendum" className="whitespace-nowrap">
                                    Referendum{' '}
                                    <Link href={`/referendum/${s.referendum.index}`} className="text-primary hover:underline">
                                        #{s.referendum.index}
                                    </Link>
                                </span>
                            ),
                            <AccountLink key="beneficiary" addr={ss58Encode(s.beneficiary.id, props.ss58)} acc={s.beneficiary} copy={false} className="min-w-0" />,
                        ]}
                        status={<SpendTag state={state} />}
                        className={rowHidden(i, upcoming.length)}
                    />
                )
            })}
        </>
    )
    const transfersList = () => (
        <>
            {data.transfers.length === 0 && <EmptyList what="transfers" />}
            {data.transfers.map(t => (
                <ActivityRow
                    key={t.id}
                    lead={t.extrinsic ? <ExtrinsicLink id={t.extrinsic.id} /> : <span className="font-mono text-muted-foreground">—</span>}
                    time={t.timestamp}
                    from={<AccountLink addr={ss58Encode(t.from.id, props.ss58)} acc={t.from} className="min-w-0" />}
                    to={<AccountLink addr={ss58Encode(t.to.id, props.ss58)} acc={t.to} className="min-w-0" />}
                    amount={<Approx planck={t.amount} decimals={props.decimals} symbol={props.symbol} />}
                    mark={<CallPill call={t.call} />}
                />
            ))}
        </>
    )
    const evmList = () => (
        <EvmLabelsProvider tokens={evmLabelData.tokens} contracts={evmLabelData.contracts}>
            {data.evmTxs.length === 0 && <EmptyList what="EVM transactions" />}
            {data.evmTxs.map(tx => (
                <ActivityRow
                    key={tx.id}
                    lead={<EvmTxLink hash={tx.id} />}
                    time={tx.timestamp}
                    from={<EvmAddrLink addr={tx.from} />}
                    to={
                        tx.to ? (
                            <EvmAddrLink addr={tx.to} />
                        ) : tx.contractAddress ? (
                            <span className="flex min-w-0 flex-wrap items-center">
                                <span className="shrink-0 whitespace-pre">create → </span>
                                <EvmAddrLink addr={tx.contractAddress} />
                            </span>
                        ) : (
                            <span>create</span>
                        )
                    }
                    amount={<EvmMoved tx={tx} chain={props} />}
                    mark={<Badge variant={tx.success ? 'pos' : 'neg'}>{tx.success ? 'OK' : evmFailure(tx)}</Badge>}
                />
            ))}
        </EvmLabelsProvider>
    )
    const govPanels: Panel[] = [
        {slug: 'referenda', label: 'Referenda', count: data.referendaCount.totalCount, body: referendaList},
        {slug: 'spends', label: 'Spends', count: data.spendsCount.totalCount, body: spendsList},
    ]
    const activityPanels: Panel[] = [
        {slug: 'transfers', label: 'Transfers', count: Number(today?.cumTransfers ?? 0), body: transfersList},
        {slug: 'evm', label: 'EVM txs', count: data.evmTotal.totalCount, body: evmList},
    ]
    const uniswapCfg = uniswapConfig(props.evmChainId)
    const chrono = [...days].reverse().slice(-30)
    const txLabels = chrono.map(d => d.id.slice(5))
    const volSeries = chrono.map(d => planckToNum(d.transferVolume, props.decimals))
    const cntSeries = chrono.map(d => d.transfers)
    const volTips = chrono.map(d => fmtApprox(d.transferVolume, props.decimals))

    // each strip's links keep the other strips' open tab, and a strip's first tab stays out of the url
    const shown = {
        chart: (uniswapCfg && sp.chart === 'uniswap' ? 'uniswap' : 'daily') as 'daily' | 'uniswap',
        tab: chosen(govPanels, sp.tab),
        activity: chosen(activityPanels, sp.activity),
    }
    const poolParam = typeof sp.pool === 'string' ? sp.pool.toLowerCase() : ''
    const firsts = {chart: 'daily', tab: govPanels[0].slug, activity: activityPanels[0].slug}
    const homeHref = (q: typeof shown, pool = q.chart === 'uniswap' ? poolParam : '') => {
        const params = new URLSearchParams()
        for (const [k, v] of Object.entries(q)) {
            if (v !== firsts[k as keyof typeof q]) params.set(k, v)
        }
        if (q.chart === 'uniswap' && pool && pool !== 'all') params.set('pool', pool)
        const query = params.toString()
        return query ? `/?${query}` : '/'
    }
    const gov = panelTabs(govPanels, shown.tab, slug => homeHref({...shown, tab: slug}))
    const activity = panelTabs(activityPanels, shown.activity, slug => homeHref({...shown, activity: slug}))

    const endDay = chrono.at(-1)?.id ?? (head.timestamp ? head.timestamp.slice(0, 10) : new Date().toISOString().slice(0, 10))
    const uniswapData = shown.chart === 'uniswap' && uniswapCfg ? await loadUniswapPools(uniswapCfg, endDay, props.symbol) : null
    const activePool = uniswapData ? (uniswapData.items.find(p => p.id === poolParam) ?? uniswapData.items[0] ?? null) : null


    const toneOf = (v: bigint): StatChip['tone'] => (v > 0n ? 'pos' : v < 0n ? 'neg' : 'idle')
    const chip = (n: number, note: string): StatChip => ({text: `${signOf(n)}${fmtCompact(Math.abs(n))}`, note, tone: toneOf(BigInt(n))})
    const amountChip = (planck: bigint, note: string): StatChip => ({text: <Approx planck={planck} decimals={props.decimals} move />, note, tone: toneOf(planck)})
    const pctChip = (cur: bigint, prev: bigint, note: string): StatChip => {
        const move = prev > 0n ? cur - prev : 0n
        return {text: fmtPctMove(move, prev), note, tone: move > 0n ? 'pos' : move < 0n ? 'neg' : 'idle'}
    }
    const countChip = (n: number, note: string): StatChip => ({text: fmtCompact(n), note, tone: 'idle'})
    const curDifficulty = data.blocks[0] ? BigInt(data.blocks[0].difficulty) : today ? BigInt(today.difficultyClose) : 0n

    const base24 = data.base24[0]
    const base30 = data.base30[0]
    // no baseline means the window opens before the chain did, and zero stands in for no reading
    const at = (r: BaselineRow | undefined, get: (r: BaselineRow) => bigint) => (r ? get(r) : 0n)
    const stockChips = (now: bigint, get: (r: BaselineRow) => bigint) => [amountChip(now - at(base24, get), '24h'), amountChip(now - at(base30, get), '30d')]
    const traAt = (r: HourlyRow | undefined) => (r ? BigInt(r.issuanceTransferable) - BigInt(r.issuanceInactive) : 0n)
    const diffAt = (r: BaselineRow | undefined) => (r ? BigInt(r.difficulty) : 0n)
    const issNow = BigInt(today?.issuanceTotal ?? 0)
    const inactiveNow = BigInt(today?.issuanceInactive ?? 0)
    const traNow = today ? BigInt(today.issuanceTransferable) - inactiveNow : 0n

    const stats: StatItem[] = [
        {
            label: 'Signed extrinsics', href: '/charts/extrinsics-total',
            value: fmtInt(today?.cumExtrinsicsSigned ?? '0'),
            chips: [chip(data.ext24.totalCount, '24h'), chip(data.ext30.totalCount, '30d')],
        },
        {
            label: 'Transfers', href: '/charts/transfers-total',
            value: fmtInt(today?.cumTransfers ?? '0'),
            chips: [chip(data.transfers24.totalCount, '24h'), chip(data.transfers30.totalCount, '30d')],
        },
        {
            label: 'EVM txs', href: '/charts/evm-transactions',
            value: fmtInt(data.evmTotal.totalCount),
            chips: [chip(data.evm24.totalCount, '24h'), chip(data.evm30.totalCount, '30d')],
        },
        {
            label: 'Accounts', href: '/charts/accounts',
            value: fmtInt(data.accounts.totalCount),
            chips: [chip(data.fresh24.totalCount, '24h'), chip(data.fresh30.totalCount, '30d')],
        },
        {
            label: 'Miners', href: '/charts/miners',
            value: fmtInt(data.miners24.totalCount),
            chips: [countChip(data.miners30.totalCount, '30d'), countChip(data.minersTotal.totalCount, 'total')],
        },
        {
            label: 'Total issuance', href: '/charts/issuance',
            value: <Approx planck={today?.issuanceTotal ?? '0'} decimals={props.decimals} symbol={props.symbol} breakable />,
            chips: stockChips(issNow, r => BigInt(r.issuanceTotal)),
        },
        {
            label: 'Active issuance', href: '/charts/active-issuance',
            value: <Approx planck={today ? BigInt(today.issuanceTotal) - BigInt(today.issuanceInactive) : 0n} decimals={props.decimals} symbol={props.symbol} breakable />,
            chips: stockChips(issNow - inactiveNow, r => BigInt(r.issuanceTotal) - BigInt(r.issuanceInactive)),
        },
        {
            label: 'Transferable issuance', href: '/charts/transferable-issuance',
            value: <Approx planck={today ? BigInt(today.issuanceTransferable) - BigInt(today.issuanceInactive) : 0n} decimals={props.decimals} symbol={props.symbol} breakable />,
            chips: [amountChip(traNow - traAt(data.tra24[0]), '24h'), amountChip(traNow - traAt(data.tra30[0]), '30d')],
        },
        {
            label: 'Treasury pot', href: '/charts/treasury',
            value: <Approx planck={today?.treasuryPot ?? '0'} decimals={props.decimals} symbol={props.symbol} breakable />,
            chips: stockChips(BigInt(today?.treasuryPot ?? 0), r => BigInt(r.treasuryPot)),
        },
        {
            label: 'Difficulty', href: '/charts/difficulty',
            value: curDifficulty > 0n ? fmtCompact(curDifficulty) : '—',
            chips: [pctChip(curDifficulty, diffAt(base24), '24h'), pctChip(curDifficulty, diffAt(base30), '30d')],
        },
    ]

    return (
        <div>
            <Refresh ms={props.blockTime * 1000} />

            <div className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
                <HomeChartCard
                    chart={shown.chart}
                    dailyHref={homeHref({...shown, chart: 'daily'}, '')}
                    uniswapHref={uniswapCfg ? homeHref({...shown, chart: 'uniswap'}, '') : null}
                    poolHref={id => homeHref({...shown, chart: 'uniswap'}, id)}
                    daily={{labels: txLabels, volSeries, cntSeries, volTips, symbol: props.symbol}}
                    uniswap={
                        uniswapCfg
                            ? {
                                  data: uniswapData,
                                  active: activePool,
                                  fallbackHref: `https://app.uniswap.org/explore/tokens/${uniswapCfg.network}/${uniswapCfg.token}`,
                              }
                            : undefined
                    }
                />

                <Card size="flush" className="px-5 py-4">
                    <div className="flex items-center justify-between">
                        <h2 className="text-[15px] font-semibold">Network status</h2>
                        <span className="flex items-center gap-1.5 text-xs">
                            <StatusDot tone={indexing ? 'warn' : 'pos'} />
                            <span className={indexing ? 'text-warn' : 'text-good'}>{indexing ? 'Indexing' : 'Operational'}</span>
                        </span>
                    </div>
                    {indexing && (
                        <div className="mt-3">
                            <div className="flex justify-between text-xs text-muted-foreground">
                                <span>Catching up</span>
                                <span className="font-mono">
                                    {fmtInt(head.height)} / {fmtInt(heads.best)}
                                </span>
                            </div>
                            <Bar ratio={head.height / Math.max(1, heads.best)} />
                        </div>
                    )}
                    <dl className="mt-1 divide-y">
                        <StatusRow label="Latest block">
                            <Link href={`/block/${head.height}`} className="text-primary hover:underline">
                                {fmtInt(head.height)}
                            </Link>
                        </StatusRow>
                        <StatusRow label="Finalized">{fmtInt(heads.finalized)}</StatusRow>
                        <StatusRow label="Avg block time">{blockTime ? `${truncFixed(blockTime, 1)}s` : '—'}</StatusRow>
                        <StatusRow label="Validators">{fmtInt(data.validators.totalCount)}</StatusRow>
                        <StatusRow label="Session">{sessionIdx != null ? `#${fmtInt(sessionIdx)}` : '—'}</StatusRow>
                    </dl>
                    {period > 0 && (
                        <div>
                            <div className="flex justify-between text-xs text-muted-foreground">
                                <span>
                                    Block {fmtInt(inSession)} / {fmtInt(period)}
                                </span>
                            </div>
                            <Bar ratio={inSession / period} />
                        </div>
                    )}
                </Card>
            </div>

            {/* a tile needs 256px to keep its figure and its widest chips on one line each,
                a row takes one more each time the box fits another tile and gap, five at most.
                a box too narrow for two folds the tiles into one list */}
            <div className="mt-4 @container">
                <StatList items={stats} className="@min-[528px]:hidden" />
                <div className="hidden gap-4 @min-[528px]:grid @min-[528px]:grid-cols-2 @min-[800px]:grid-cols-3 @min-[1072px]:grid-cols-4 @min-[1344px]:grid-cols-5">
                    {stats.map(s => (
                        <StatTile key={s.label} {...s} className="sm:[--card-spacing:--spacing(4)]" />
                    ))}
                </div>
            </div>

            <Section title="Latest blocks" more="/blocks">
                <BlocksRail cards={cards} />
            </Section>

            <div className="mt-7 grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
                <div className="min-w-0">
                    <div className="mb-3 flex items-baseline justify-between gap-4">
                        <TabNav variant="heading" items={activity.items} aria-label="Activity" />
                        <Link href={ACTIVITY_MORE[activity.active.slug]} className="pr-2 text-sm whitespace-nowrap text-primary hover:underline">
                            View all <Jump />
                        </Link>
                    </div>
                    <Card size="flush" className={`divide-y ${LIST_H} sm:grid sm:grid-cols-[max-content_minmax(0,1fr)_max-content] sm:content-start`}>
                        {activity.active.body()}
                    </Card>
                </div>
                <div className="min-w-0">
                    <div className="mb-3 flex items-baseline justify-between gap-4">
                        <TabNav variant="heading" items={gov.items} aria-label="Governance" />
                        <Link href={GOV_MORE[gov.active.slug]} className="pr-2 text-sm whitespace-nowrap text-primary hover:underline">
                            View all <Jump />
                        </Link>
                    </div>
                    <Upcoming items={upcoming} blockTime={props.blockTime} className={`divide-y ${LIST_H} ${PAIR_H}`}>
                        {gov.active.body()}
                    </Upcoming>
                </div>
            </div>

            <Section title="Network info">
                <Card size="flush" className="py-2">
                    <dl className="grid grid-cols-1 gap-x-10 px-5 py-1 sm:grid-cols-2 lg:grid-cols-3">
                        <InfoCell label="Chain">{props.chain}</InfoCell>
                        <InfoCell label="Token">{props.symbol}</InfoCell>
                        <InfoCell label="Decimals">{props.decimals}</InfoCell>
                        <InfoCell label="SS58 prefix">{props.ss58}</InfoCell>
                        <InfoCell label="Existential deposit">{fmtBalance(props.existentialDeposit, props.decimals, props.symbol)}</InfoCell>
                        <InfoCell label="Target block time">{props.blockTime}s</InfoCell>
                        <InfoCell label="Session length">{fmtCount(props.sessionLength, 'block')}</InfoCell>
                        <InfoCell label="Spec version">{data.blocks[0]?.specVersion ?? '—'}</InfoCell>
                        <InfoCell label="PoScan protocol">{data.minedObjects[0]?.protocol ?? '—'}</InfoCell>
                        <InfoCell label="EVM chain id">{props.evmChainId}</InfoCell>
                        <InfoCell label="Block reward">{halving ? fmtBalance(halving.reward, props.decimals, props.symbol) : '—'}</InfoCell>
                        <InfoCell label="Next halving">
                            {halving?.next ? (
                                <DotRow align="end">
                                    <span>#{fmtInt(halving.next.height)}</span>
                                    <span>in {fmtSpan(halving.next.blocksLeft * props.blockTime)}</span>
                                </DotRow>
                            ) : (
                                '—'
                            )}
                        </InfoCell>
                    </dl>
                    <div className="mt-1 border-t pt-1">
                        <DetailRow label="Native ERC20">
                            <HashText hash={props.nativeErc20} full />
                            <CopyBtn text={props.nativeErc20} />
                        </DetailRow>
                        <DetailRow label="Genesis hash">
                            {props.genesis}
                            <CopyBtn text={props.genesis} />
                        </DetailRow>
                        {external.map(item => (
                            <DetailRow key={item.label} label={item.label}>
                                <a href={item.href} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                                    <HashText hash={item.address} full /> <Jump />
                                </a>
                                <CopyBtn text={item.address} />
                            </DetailRow>
                        ))}
                    </div>
                </Card>
            </Section>
        </div>
    )
}

export default withHeads(Home)
