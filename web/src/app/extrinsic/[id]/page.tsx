import Link from 'next/link'
import {notFound, redirect} from 'next/navigation'
import ClampedText from '@/components/ClampedText'
import CopyBtn from '@/components/CopyBtn'
import {DetailCard, DetailRow} from '@/components/Detail'
import DotRow from '@/components/DotRow'
import DownloadBtn from '@/components/DownloadBtn'
import {EventsTable} from '@/components/EventsTable'
import HashText from '@/components/HashText'
import Pager from '@/components/Pager'
import {PrevNextNav} from '@/components/PrevNextNav'
import {TabNav, panelTabs, type Panel} from '@/components/Tabs'
import {TimeCell} from '@/components/TimeCell'
import {Tip} from '@/components/Tip'
import {TransfersTable} from '@/components/TransfersTable'
import AccountLink from '@/components/AccountLink'
import {BlockLink, EvmTxLink} from '@/components/links'
import {ArgsView} from '@/components/ArgsTable'
import {CallTree} from '@/components/CallTree'
import {ResultBadge} from '@/components/calls'
import {Badge} from '@/components/ui/badge'
import {Card} from '@/components/ui/card'
import {Item} from '@/components/ui/item'
import {describeError, describeRemarks, withCallViews, withEventViews, type RemarkNote} from '@/lib/args'
import {chainProps} from '@/lib/chain'
import {extrinsicPath, fmtBalance, fmtCount, fmtInt, shortHash} from '@/lib/format'
import {extrinsicDetail, extrinsicMatches, extrinsicMultisigOps, extrinsicNeighbors, type ExtrinsicHit} from '@/lib/gql'
import {paging, type Paging} from '@/lib/paging'
import {markArgs} from '@/lib/argMarks'
import {loadRuntimes} from '@/lib/runtime'
import {ss58Encode} from '@/lib/ss58'
import {withHeads} from '@/components/withHeads'
import {MultisigPanel} from './multisig'

export const dynamic = 'force-dynamic'

export async function generateMetadata(props: PageProps<'/extrinsic/[id]'>) {
    const {id} = await props.params
    return {title: `Extrinsic ${decodeURIComponent(id).startsWith('0x') ? shortHash(id) : id}`}
}

const CANONICAL = /^(\d+)-(\d+)$/

const CLASS_META: Record<string, {variant: 'idle' | 'primary' | 'muted'; tip: string}> = {
    Normal: {variant: 'idle', tip: 'User extrinsic capped at the normal share of block weight and size'},
    Operational: {variant: 'primary', tip: 'System operation allowed to use the full block limits including reserved capacity'},
    Mandatory: {variant: 'muted', tip: 'Block inherent required to run in every block'},
}

function ClassBadge({kind}: {kind: string}) {
    const meta = CLASS_META[kind]
    const badge = (
        <Badge variant={meta?.variant ?? 'idle'} className="font-sans">
            {kind}
        </Badge>
    )
    return meta ? <Tip text={meta.tip}>{badge}</Tip> : badge
}

function NoteItem({note}: {note: RemarkNote}) {
    if (note.kind === 'text') {
        if (note.full) return <ClampedText text={note.text} bytes={note.bytes} full={note.full} />
        return <div className="max-h-48 overflow-y-auto font-sans whitespace-pre-wrap wrap-anywhere">{note.text}</div>
    }
    if (note.download) {
        return (
            <>
                <HashText hash={note.hex} /> <span className="text-xs text-muted-foreground">({fmtCount(note.bytes, 'byte')})</span>
                <DownloadBtn href={note.download} />
            </>
        )
    }
    return (
        <>
            <HashText hash={note.hex} full />
            <CopyBtn text={note.hex} />
        </>
    )
}

// two extrinsics can share a hash, picking one of them silently would be a lie
function Ambiguous({hash, hits, total, pg}: {hash: string; hits: ExtrinsicHit[]; total: number; pg: Paging}) {
    return (
        <div>
            <h1 className="mt-6 text-lg font-semibold">Extrinsic {shortHash(hash)}</h1>
            <p className="mt-1.5 text-sm text-muted-foreground">{fmtCount(total, 'extrinsic')} share this hash, pick the block you meant.</p>
            <Card size="flush" className="mt-3 divide-y">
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

    const canonical = CANONICAL.exec(raw)
    if (!canonical) {
        if (!/^0x[0-9a-fA-F]{64}$/.test(raw)) notFound()
        const {extrinsics, conn} = await extrinsicMatches(raw, {limit: pg.size, offset: pg.offset})
        if (extrinsics.length === 0) notFound()
        if (conn.totalCount === 1) redirect(`/extrinsic/${extrinsicPath(extrinsics[0].id)}`)
        return <Ambiguous hash={raw} hits={extrinsics} total={conn.totalCount} pg={pg} />
    }

    const data = await extrinsicDetail(Number(canonical[1]), Number(canonical[2]), {limit: pg.size, offset: pg.offset})
    const x = data.extrinsics[0]
    if (!x) notFound()
    const path = `/extrinsic/${x.block.height}-${x.indexInBlock}`
    const callRows = withCallViews(data.calls)
    const eventRows = withEventViews(data.events)
    const notes = describeRemarks(data.remarks)
    const [multisigOps, , neighbors] = await Promise.all([
        extrinsicMultisigOps(x, data.msigEvents),
        markArgs([...callRows, ...eventRows].map(r => r.view)),
        x.signer ? extrinsicNeighbors(x.signer.id, x.id) : null,
    ])

    const transfers = (
        <>
            <Card size="flush">
                <TransfersTable rows={data.transfers} chain={chain} view="extrinsic" />
            </Card>
            <Pager paging={pg} total={data.transferCount.totalCount} href={`${path}?tab=transfers`} />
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
        ...(data.transferCount.totalCount > 0 ? ([{slug: 'transfers', label: 'Transfers', count: data.transferCount.totalCount, body: () => transfers}] as Panel[]) : []),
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
                                <div className="text-xs text-muted-foreground">to treasury {fmtBalance(x.treasuryFee, chain.decimals, chain.symbol)}</div>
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
                            {notes.length === 1 ? (
                                <NoteItem note={notes[0]} />
                            ) : (
                                <div className="divide-y">
                                    {notes.map(note => (
                                        <div key={note.id} className="py-1.5 first:pt-0 last:pb-0">
                                            <NoteItem note={note} />
                                        </div>
                                    ))}
                                </div>
                            )}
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
