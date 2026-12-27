import Link from '@/components/Link'
import {notFound, redirect} from 'next/navigation'
import CopyBtn from '@/components/CopyBtn'
import {DetailCard, DetailRow} from '@/components/Detail'
import DotRow from '@/components/DotRow'
import {EventsTable} from '@/components/EventsTable'
import Pager from '@/components/Pager'
import {PrevNextNav} from '@/components/PrevNextNav'
import {RemarkNotes} from '@/components/RemarkNotes'
import {TabNav, panelTabs, type Panel} from '@/components/Tabs'
import {TimeCell} from '@/components/TimeCell'
import {Tip} from '@/components/Tip'
import {ExtrinsicTransfers} from '@/components/TransfersTable'
import AccountLink from '@/components/AccountLink'
import {BlockLink, EvmTxLink} from '@/components/links'
import {ArgsView} from '@/components/ArgsTable'
import {CallTree} from '@/components/CallTree'
import {ClassBadge, ResultBadge} from '@/components/calls'
import {Card} from '@/components/ui/card'
import {Item} from '@/components/ui/item'
import {describeError, describeRemarks, withCallViews, withEventViews} from '@/lib/args'
import {chainProps} from '@/lib/chain'
import {extrinsicPath, fmtBalance, fmtCount, fmtInt, shortHash} from '@/lib/format'
import {extrinsicDetail, extrinsicHashMeta, extrinsicMatches, extrinsicMeta, extrinsicNeighbors, type ExtrinsicHit} from '@/lib/gql'
import {isH256} from '@/lib/evm'
import {formatExtrinsicMeta, pageMeta} from '@/lib/metadata'
import {paging, type Paging} from '@/lib/paging'
import {parseCanonicalId} from '@/lib/route'
import {markArgs} from '@/lib/argMarks'
import {fundsValidatorPot, loadRuntimes} from '@/lib/runtime'
import {ss58Encode} from '@/lib/ss58'
import {withHeads} from '@/components/withHeads'
import {MultisigPanel} from './multisig'

export const dynamic = 'force-dynamic'

export async function generateMetadata(props: PageProps<'/extrinsic/[id]'>) {
    const {id} = await props.params
    const raw = decodeURIComponent(id)
    const fallback = `Extrinsic ${raw.startsWith('0x') ? shortHash(raw) : raw}`
    const canonical = parseCanonicalId(raw)
    try {
        if (canonical) {
            const [chain, {extrinsics}] = await Promise.all([chainProps(), extrinsicMeta(canonical[0], canonical[1])])
            if (extrinsics[0]) return formatExtrinsicMeta(extrinsics[0], chain)
        } else if (isH256(raw)) {
            const [chain, {extrinsics, conn}] = await Promise.all([chainProps(), extrinsicHashMeta(raw)])
            if (conn.totalCount === 1 && extrinsics[0]) return formatExtrinsicMeta(extrinsics[0], chain)
            if (conn.totalCount > 1) return pageMeta(`Extrinsic ${shortHash(raw)}`, `${fmtCount(conn.totalCount, 'extrinsic')} share this hash`)
        }
    } catch {}
    return pageMeta(fallback)
}

// two extrinsics can share a hash, picking one of them silently would be a lie
function Ambiguous({hash, hits, total, pg}: {hash: string; hits: ExtrinsicHit[]; total: number; pg: Paging}) {
    return (
        <div>
            <h1 className="mt-6 text-lg font-semibold">Extrinsic {shortHash(hash)}</h1>
            <p className="mt-1.5 text-sm text-muted-foreground">{fmtCount(total, 'extrinsic')} share this hash, pick the block you meant.</p>
            <Card size="flush" className="mt-3 divide-y">
                {hits.length === 0 && <div className="px-5 py-5 text-sm text-muted-foreground">None</div>}
                {hits.map(h => (
                    <Item key={h.id} className="justify-between gap-4 rounded-none border-0 px-5 py-3 [a]:hover:bg-background/60" render={<Link href={`/extrinsic/${h.block.height}-${h.indexInBlock}`} />}>
                        <span className="font-mono text-sm text-primary">
                            {h.block.height}-{h.indexInBlock}
                        </span>
                        <span className="text-sm text-muted-foreground">
                            {h.pallet}.{h.method}
                        </span>
                        <span className="text-xs text-muted-foreground">
                            <TimeCell iso={h.block.timestamp} />
                        </span>
                    </Item>
                ))}
            </Card>
            <Pager paging={pg} total={total} href={`/extrinsic/${hash}`} />
        </div>
    )
}

async function ExtrinsicPage(props: PageProps<'/extrinsic/[id]'>) {
    await loadRuntimes()
    const [{id}, sp] = await Promise.all([props.params, props.searchParams])
    const raw = decodeURIComponent(id)
    const pg = paging(sp)
    const chain = await chainProps()

    const canonical = parseCanonicalId(raw)
    if (!canonical) {
        if (!/^0x[0-9a-fA-F]{64}$/.test(raw)) notFound()
        const {extrinsics, conn} = await extrinsicMatches(raw, {limit: pg.size, offset: pg.offset})
        if (conn.totalCount === 0) notFound()
        if (conn.totalCount === 1) {
            const hit = extrinsics[0] ?? (await extrinsicMatches(raw, {limit: 1, offset: 0})).extrinsics[0]
            if (!hit) notFound()
            redirect(`/extrinsic/${extrinsicPath(hit.id)}`)
        }
        return <Ambiguous hash={raw} hits={extrinsics} total={conn.totalCount} pg={pg} />
    }

    const tab = typeof sp.tab === 'string' ? sp.tab : ''
    const data = await extrinsicDetail(canonical[0], canonical[1], {limit: pg.size, offset: pg.offset}, tab)
    const x = data.extrinsics[0]
    if (!x) notFound()
    const paysPot = x.validatorPotFee !== '0' || (x.fee === '0' && fundsValidatorPot(x.block.specVersion))
    const path = `/extrinsic/${x.block.height}-${x.indexInBlock}`
    const callRows = withCallViews(data.calls)
    const eventRows = withEventViews(data.events)
    const notes = describeRemarks(data.remarks)
    const multisigOps = data.multisigOps
    const [, neighbors] = await Promise.all([
        markArgs([...callRows, ...eventRows].map(r => r.view)),
        x.signer ? extrinsicNeighbors(x.signer.id, x.id) : null,
    ])

    const transfers = (
        <>
            <ExtrinsicTransfers rows={data.transfers} chain={chain} totalVolume={x.transferVolume} />
            <Pager paging={pg} total={x.transferCount} href={`${path}?tab=transfers`} />
        </>
    )

    const multisig = <MultisigPanel ops={multisigOps} extrinsicId={x.id} specVersion={x.block.specVersion} chain={chain} />

    const calls = (
        <>
            <CallTree calls={callRows} chain={chain} signer={x.signer} />
            <Pager paging={pg} total={data.callCount.totalCount} href={`${path}?tab=calls`} />
        </>
    )

    const events = (
        <>
            <Card size="flush">
                <EventsTable rows={eventRows} view="extrinsic" parent={{pallet: x.pallet, method: x.method}} chain={chain} />
            </Card>
            <Pager paging={pg} total={data.eventCount.totalCount} href={`${path}?tab=events`} />
        </>
    )

    const tabs = panelTabs([
        ...(x.transferCount > 0 ? ([{slug: 'transfers', label: 'Transfers', count: x.transferCount, body: () => transfers}] as Panel[]) : []),
        ...(multisigOps.length > 0 ? ([{slug: 'multisig', label: 'Multisig', count: multisigOps.length, body: () => multisig}] as Panel[]) : []),
        {slug: 'calls', label: 'Calls', count: data.callCount.totalCount, body: () => calls},
        {slug: 'events', label: 'Events', count: data.eventCount.totalCount, body: () => events},
    ], typeof sp.tab === 'string' ? sp.tab : undefined, slug => `${path}?tab=${slug}`)

    return (
        <div>
            <div className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-2">
                <h1 className="text-lg font-semibold">
                    Extrinsic{' '}
                    <span className="font-mono">
                        {x.block.height}-{x.indexInBlock}
                    </span>
                </h1>
                <ResultBadge success={x.success} />
                {neighbors && (
                    <PrevNextNav
                        label="Signer extrinsics"
                        prevHref={neighbors.prev ? `/extrinsic/${extrinsicPath(neighbors.prev)}` : null}
                        nextHref={neighbors.next ? `/extrinsic/${extrinsicPath(neighbors.next)}` : null}
                        prevTip={neighbors.prev ? 'View previous extrinsic by signer' : 'No previous extrinsic found by signer'}
                        nextTip={neighbors.next ? 'View next extrinsic by signer' : 'No new extrinsic found by signer'}
                    />
                )}
            </div>

            <div className="mt-3">
                <DetailCard>
                    <DetailRow label="Call">
                        <span className="font-mono">
                            {x.pallet}.{x.method}
                        </span>
                    </DetailRow>
                    <DetailRow label="Hash">
                        {x.hash}
                        <CopyBtn text={x.hash} />
                    </DetailRow>
                    <DetailRow label="Block">
                        <BlockLink height={x.block.height} />
                    </DetailRow>
                    <DetailRow label="Timestamp">
                        <TimeCell iso={x.block.timestamp} cycle />
                    </DetailRow>
                    <DetailRow label="Signer">
                        {x.signer ? <AccountLink full addr={ss58Encode(x.signer.id, chain.ss58)} acc={x.signer} /> : <span className="text-dim">unsigned</span>}
                    </DetailRow>
                    <DetailRow label="Fee">
                        {x.fee ? (
                            <>
                                {fmtBalance(x.fee, chain.decimals, chain.symbol)}
                                <div className="mt-0.5 text-xs text-muted-foreground">to miner {fmtBalance(x.minerFee, chain.decimals, chain.symbol)}</div>
                                <div className="text-xs text-muted-foreground">
                                    {paysPot
                                        ? `to validator pot ${fmtBalance(x.validatorPotFee, chain.decimals, chain.symbol)}`
                                        : `to treasury ${fmtBalance(x.treasuryFee, chain.decimals, chain.symbol)}`}
                                </div>
                            </>
                        ) : (
                            '—'
                        )}
                    </DetailRow>
                    <DetailRow label="Tip">
                        {x.tip && x.tip !== '0' ? (
                            <>
                                {fmtBalance(x.tip, chain.decimals, chain.symbol)}
                                <div className="mt-0.5 text-xs text-muted-foreground">to miner</div>
                            </>
                        ) : (
                            '—'
                        )}
                    </DetailRow>
                    <DetailRow label="Weight">
                        <Tip text="Weight consumed by this extrinsic">
                            <div className="w-fit max-w-full">
                                <DotRow className="gap-y-0.5">
                                    <span>
                                        {fmtInt(x.refTime)}
                                        <span className="text-muted-foreground"> ref_time</span>
                                    </span>
                                    <span>
                                        {fmtInt(x.proofSize)}
                                        <span className="text-muted-foreground"> proof_size</span>
                                    </span>
                                </DotRow>
                            </div>
                        </Tip>
                    </DetailRow>
                    <DetailRow label="Class">
                        <ClassBadge kind={x.dispatchClass} />
                        {x.paysFee === 'No' && (!x.fee || x.fee === '0') && <span className="ml-2 font-sans text-xs text-muted-foreground">Pays no fee</span>}
                    </DetailRow>
                    {data.evm[0] && (
                        <DetailRow label="EVM view">
                            <EvmTxLink hash={data.evm[0].id} full />
                        </DetailRow>
                    )}
                    {notes.length > 0 && (
                        <DetailRow label="Note" tip="Message along with the extrinsic">
                            <RemarkNotes notes={notes} />
                        </DetailRow>
                    )}
                    {!x.success && (
                        <DetailRow label="Error">
                            <ArgsView node={describeError(x.error, x.block.specVersion)} raw={x.error} chain={chain} />
                        </DetailRow>
                    )}
                </DetailCard>
            </div>

            <div className="mt-7">
                <TabNav aria-label="Extrinsic" items={tabs.items} />
                <div className="mt-4">{tabs.active.body()}</div>
            </div>
        </div>
    )
}

export default withHeads(ExtrinsicPage)
