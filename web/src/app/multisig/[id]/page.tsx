import Link from '@/components/Link'
import {notFound} from 'next/navigation'
import {Fragment, type ReactNode} from 'react'
import AccountLink from '@/components/AccountLink'
import {CallTree} from '@/components/CallTree'
import {qualified} from '@/components/calls'
import CopyBtn from '@/components/CopyBtn'
import {DetailCard, DetailRow, NONE} from '@/components/Detail'
import DotRow from '@/components/DotRow'
import {BlockLink, ExtrinsicLink, Jump} from '@/components/links'
import {ApprovalProgress, MultisigStatusBadge} from '@/components/multisig'
import {MultisigSignatories} from '@/components/MultisigSignatories'
import {TabNav, panelTabs} from '@/components/Tabs'
import {TimeCell} from '@/components/TimeCell'
import {CROSS, RING, StepLinks, TICK, TimelineItem, TimelineList, TimelineRows, type Tone} from '@/components/timeline'
import {Tip} from '@/components/Tip'
import {Badge} from '@/components/ui/badge'
import {Card, CardAction, CardContent, CardHeader, CardTitle} from '@/components/ui/card'
import {withHeads} from '@/components/withHeads'
import {markArgs} from '@/lib/argMarks'
import {dispatchErrorDoc, dispatchErrorName, withCallViews} from '@/lib/args'
import {chainProps} from '@/lib/chain'
import {camelLabel, extrinsicPath, fmtBalance, fmtCount, fmtInt, shortHash} from '@/lib/format'
import {accountRefs, eventsByIds, multisigCalls, multisigOpDetail, multisigOpMeta, specVersionAt, type AccountRef, type MultisigStep} from '@/lib/gql'
import {formatMultisigMeta, pageMeta} from '@/lib/metadata'
import {isMultisigOpen, multisigStateOf, normalizeMultisigOpId} from '@/lib/multisig'
import {loadRuntimes} from '@/lib/runtime'
import {ss58Encode} from '@/lib/ss58'
import {variantValue} from '@/lib/variant'

export const dynamic = 'force-dynamic'

const STEP_LABEL: Record<string, string> = {
    'Multisig.NewMultisig': 'Opened',
    'Multisig.MultisigApproval': 'Approved',
    'Multisig.MultisigExecuted': 'Executed',
    'Multisig.MultisigCancelled': 'Cancelled',
}

const ACTOR_LABEL: Record<string, string> = {
    'Multisig.NewMultisig': 'Depositor',
    'Multisig.MultisigApproval': 'Approving',
    'Multisig.MultisigExecuted': 'Executed by',
    'Multisig.MultisigCancelled': 'Cancelled by',
}

function multisigSteps(timeline: unknown): MultisigStep[] {
    if (!Array.isArray(timeline)) return []
    return (timeline as MultisigStep[]).filter(
        s => typeof s?.event === 'string' && typeof s?.name === 'string' && typeof s?.account === 'string' && typeof s?.block === 'number' && typeof s?.timestamp === 'string'
    )
}

// a pallet error wraps after the pallet rather than inside a word
function ErrorName({name, doc}: {name: string; doc?: string | null}) {
    const label = (
        <span className="font-mono">
            {name.split('.').map((part, i) => (i > 0 ? <Fragment key={i}>.<wbr />{part}</Fragment> : part))}
        </span>
    )
    return doc ? <Tip text={doc}>{label}</Tip> : label
}

export async function generateMetadata(props: PageProps<'/multisig/[id]'>) {
    const {id} = await props.params
    const opId = normalizeMultisigOpId(decodeURIComponent(id))
    const fallback = 'Multisig'
    if (!opId) return pageMeta(fallback)
    try {
        const [chain, {multisigOpById}] = await Promise.all([chainProps(), multisigOpMeta(opId)])
        if (multisigOpById) return formatMultisigMeta(multisigOpById, chain)
    } catch {}
    return pageMeta(fallback)
}

async function MultisigOpPage(props: PageProps<'/multisig/[id]'>) {
    await loadRuntimes()
    const [{id}, sp] = await Promise.all([props.params, props.searchParams])
    const opId = normalizeMultisigOpId(decodeURIComponent(id))
    if (!opId) notFound()
    const tab = String(sp.tab ?? '')

    const [chain, {multisigOpById: op}] = await Promise.all([chainProps(), multisigOpDetail(opId)])
    if (!op) notFound()

    const trail = multisigSteps(op.timeline)
    const state = multisigStateOf(op)
    const open = isMultisigOpen(op.status)
    const failed = state === 'failed'

    const known = new Map<string, AccountRef>([
        [op.multisig.id, op.multisig],
        [op.depositor.id, op.depositor],
    ])
    const needed = [...new Set([...op.signatories, ...op.approvals, ...trail.map(s => s.account)])].filter(who => !known.has(who))

    const [trees, refs, evs, spec] = await Promise.all([
        op.call ? multisigCalls([op.call.id]) : Promise.resolve([]),
        needed.length > 0 ? accountRefs(needed) : Promise.resolve({accounts: []}),
        eventsByIds(trail.map(s => s.event)),
        failed && !op.call ? specVersionAt(op.updatedBlock) : Promise.resolve(op.call?.block.specVersion ?? null),
    ])

    for (const a of refs.accounts) known.set(a.id, a)
    const ref = (who: string): AccountRef => known.get(who) ?? {id: who, identityDisplay: null}

    const rawTree = trees[0]
    const viewed = rawTree ? withCallViews(rawTree.calls) : []
    await markArgs(viewed.map(c => c.view))
    // the tree draws depth from the address, which counts from the extrinsic root
    const depth = viewed[0]?.address.length ?? 0
    const calls = viewed.map(c => ({...c, address: c.address.slice(depth)}))
    const hidden = (rawTree?.total ?? 0) - calls.length

    const errVal = failed ? variantValue(op.result) : null
    const errName = failed && spec != null ? dispatchErrorName(errVal, spec) : null
    const errDoc = failed && spec != null ? dispatchErrorDoc(errVal, spec) : null

    const msigAddr = ss58Encode(op.multisig.id, chain.ss58)
    const depAddr = ss58Encode(op.depositor.id, chain.ss58)
    const opened = trail.find(s => s.name === 'Multisig.NewMultisig') ?? trail[0]

    const approvedSet = new Set(op.approvals)
    const orderedSignatories = [...op.approvals, ...op.signatories.filter(s => !approvedSet.has(s))]
    const signatoryEntries = orderedSignatories.map(who => ({
        id: who,
        addr: ss58Encode(who, chain.ss58),
        acc: ref(who),
        approved: approvedSet.has(who),
    }))

    const overview = (
        <DetailCard className="min-w-0">
            <DetailRow label="Call">{op.call ? qualified(op.call) : NONE}</DetailRow>
            <DetailRow label="Call hash">
                {op.callHash}
                <CopyBtn text={op.callHash} />
            </DetailRow>
            <DetailRow label="Multisig address">
                <AccountLink full addr={msigAddr} acc={op.multisig} />
            </DetailRow>
            <DetailRow label="Depositor">
                <AccountLink full addr={depAddr} acc={op.depositor} />
            </DetailRow>
            {op.deposit != null && <DetailRow label="Deposit">{fmtBalance(op.deposit, chain.decimals, chain.symbol)}</DetailRow>}
            <DetailRow label="Threshold">
                {fmtInt(op.threshold)} of {fmtInt(op.signatories.length)}
            </DetailRow>
            <DetailRow label="Timepoint">
                <DotRow className="gap-y-0.5">
                    {opened?.extrinsic ? <ExtrinsicLink id={opened.extrinsic} /> : <BlockLink height={op.createdBlock} />}
                    {opened && (
                        <span className="font-sans text-muted-foreground">
                            <TimeCell iso={opened.timestamp} cycle />
                        </span>
                    )}
                </DotRow>
            </DetailRow>
            {op.status === 'MultisigExecuted' && (
                <DetailRow label="Result">
                    <span className="inline-flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                        <MultisigStatusBadge state={state} errorName={errName} errorDoc={errDoc} />
                        {errName && <span className="text-xs text-muted-foreground">{errName}</span>}
                    </span>
                </DetailRow>
            )}
        </DetailCard>
    )

    const approvalsCard = (
        <Card className="gap-3 py-4 [--card-spacing:--spacing(5)]">
            <CardHeader>
                <CardTitle className="text-[15px] leading-normal font-semibold">Approvals</CardTitle>
                <CardAction className="font-mono text-sm text-muted-foreground">
                    {fmtInt(op.approvals.length)}/{fmtInt(op.threshold)}
                </CardAction>
            </CardHeader>
            <CardContent>
                <ApprovalProgress approved={op.approvals.length} threshold={op.threshold} state={state} />
                <div className="mt-4">
                    <MultisigSignatories entries={signatoryEntries} open={open} />
                </div>
                <div className="mt-2 border-t pt-3">
                    <Link href={`/account/${msigAddr}?tab=multisig&mtab=signatories`} className="text-xs font-medium text-primary hover:underline">
                        Check all signatories <Jump />
                    </Link>
                </div>
            </CardContent>
        </Card>
    )

    const callPanel = rawTree ? (
        <>
            <CallTree calls={calls} chain={chain} signer={op.multisig} />
            {hidden > 0 && op.call?.extrinsic && (
                <Link href={`/extrinsic/${extrinsicPath(op.call.extrinsic.id)}?tab=calls`} className="mt-2 inline-block text-xs text-primary hover:underline">
                    {fmtCount(hidden, 'more call')} on the extrinsic page <Jump />
                </Link>
            )}
        </>
    ) : (
        <DetailCard>
            <DetailRow label="Call">
                <span className="text-dim">Call data not submitted on chain</span>
            </DetailRow>
        </DetailCard>
    )

    const stepOf = new Map(trail.map(s => [s.event, s]))
    const rail = evs.events.filter(e => stepOf.has(e.id))

    const timelinePanel = (
        <TimelineList empty={rail.length === 0}>
            {rail.map(e => {
                const s = stepOf.get(e.id)!
                const executed = s.name === 'Multisig.MultisigExecuted'
                const cancelled = s.name === 'Multisig.MultisigCancelled'
                const stepFailed = executed && failed
                const tone: Tone = stepFailed ? 'neg' : executed ? 'pos' : 'idle'
                const icon = stepFailed || cancelled ? CROSS : executed ? TICK : RING
                const label = STEP_LABEL[s.name] ?? camelLabel(s.name.split('.')[1] ?? s.name)
                const rows: [string, ReactNode][] = [
                    [ACTOR_LABEL[s.name] ?? 'By', <AccountLink key="actor" addr={ss58Encode(s.account, chain.ss58)} acc={ref(s.account)} />],
                ]
                if (executed) {
                    if (stepFailed) {
                        if (errName) rows.push(['Error', <ErrorName key="error" name={errName} doc={errDoc} />])
                    } else {
                        rows.push(['Result', <span key="result" className="font-medium text-good">Success</span>])
                    }
                }
                return (
                    <TimelineItem
                        key={e.id}
                        tone={tone}
                        icon={icon}
                        title={
                            stepFailed ? (
                                <span className="flex flex-wrap items-center gap-x-2">
                                    {label}
                                    <Badge variant="neg">Failed</Badge>
                                </span>
                            ) : (
                                label
                            )
                        }
                        iso={s.timestamp}
                        links={<StepLinks block={s.block} event={e} />}
                        detail={<TimelineRows rows={rows} />}
                    />
                )
            })}
        </TimelineList>
    )

    const tabs = panelTabs(
        [
            {slug: 'call', label: 'Call', body: () => callPanel},
            {slug: 'timeline', label: 'Timeline', count: trail.length, body: () => timelinePanel},
        ],
        tab,
        s => `/multisig/${encodeURIComponent(op.id)}?tab=${s}`
    )

    return (
        <div>
            <div className="mt-6 flex flex-wrap items-center gap-3">
                <h1 className="text-lg font-semibold">
                    Multisig <span className="font-mono">{shortHash(op.callHash)}</span>
                </h1>
                <MultisigStatusBadge state={state} errorName={errName} errorDoc={errDoc} />
            </div>

            <div className="mt-3 grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-[minmax(0,1fr)_380px] lg:grid-rows-[auto_1fr]">
                {overview}

                <div className="space-y-4 lg:row-span-2">{approvalsCard}</div>

                <div className="min-w-0 lg:mt-3">
                    <TabNav aria-label="Multisig" items={tabs.items} />
                    <div className="mt-4">{tabs.active.body()}</div>
                </div>
            </div>
        </div>
    )
}

export default withHeads(MultisigOpPage)
