'use client'

import Link from '@/components/Link'
import {useMemo} from 'react'
import {KeyRound} from 'lucide-react'
import AccountLink from '@/components/AccountLink'
import {ArgsView} from '@/components/ArgsTable'
import {CallCell, ResultBadge} from '@/components/calls'
import CopyBtn from '@/components/CopyBtn'
import {columnsFor, DataTable, expander} from '@/components/DataTable'
import {NONE} from '@/components/Detail'
import {emptyText} from '@/components/EmptyList'
import HashText from '@/components/HashText'
import IdentityName from '@/components/IdentityName'
import {BlockLink, ExtrinsicLink} from '@/components/links'
import RegistrarSeat from '@/components/RegistrarSeat'
import RetiredBadge from '@/components/RetiredBadge'
import {TimeCell, TimeModeButton} from '@/components/TimeCell'
import {Tip} from '@/components/Tip'
import {StepLinks, TimelineItem, TimelineList, TimelineRows} from '@/components/timeline'
import {Badge} from '@/components/ui/badge'
import {Card, CardContent} from '@/components/ui/card'
import type {ChainProps} from '@/lib/chain'
import {datedOrGenesis} from '@/lib/config'
import {fmtInt} from '@/lib/format'
import type {AccountRef, PrimeKeyChangeRow, PrimeOverview as PrimeOverviewData} from '@/lib/gql'
import {identityLabel} from '@/lib/identity'
import type {PrimeCallTarget, PrimeCallView} from '@/lib/primeCalls'
import {ss58Encode} from '@/lib/ss58'

function PrimeAccount({id, acc, ss58, currentPrimeId, full = false, plain = id === currentPrimeId}: {id: string; acc?: AccountRef; ss58: number; currentPrimeId: string | null; full?: boolean; plain?: boolean}) {
    return (
        <span className="inline-flex max-w-full min-w-0 items-center align-middle" onClick={e => e.stopPropagation()}>
            <AccountLink full={full} plain={plain} addr={ss58Encode(id, ss58)} acc={acc} className="min-w-0" />
        </span>
    )
}

function ClampedNumberedLink({href, number, title}: {href: string; number: string; title: string | null}) {
    const inner = (
        <Link href={href} onClick={e => e.stopPropagation()} className="inline-block max-w-68 truncate align-bottom text-primary hover:underline">
            <span className="font-mono">#{number}</span>
            {title && <span className="text-foreground"> · {title}</span>}
        </Link>
    )
    return title ? <Tip text={title}>{inner}</Tip> : inner
}

function TargetCell({target, currentPrimeId, chain}: {target: PrimeCallTarget; currentPrimeId: string | null; chain: ChainProps}) {
    switch (target.kind) {
        case 'none':
            return NONE
        case 'referendum':
            return <ClampedNumberedLink href={`/referendum/${target.index}`} number={fmtInt(target.index)} title={target.title} />
        case 'bounty':
            return <ClampedNumberedLink href={`/bounty/${target.index}`} number={fmtInt(target.index)} title={target.title} />
        case 'childBounty':
            return (
                <ClampedNumberedLink
                    href={`/bounty/${target.parentIndex}?tab=children`}
                    number={`${fmtInt(target.parentIndex)}-${fmtInt(target.childIndex)}`}
                    title={target.parentTitle}
                />
            )
        case 'spend':
            return (
                <span className="inline-flex max-w-68 min-w-0 items-baseline">
                    <span className="shrink-0 font-mono">#{fmtInt(target.index)}</span>
                    {target.referendum && (
                        <>
                            <span className="shrink-0 whitespace-pre text-dim">{' · '}</span>
                            <Tip text={target.referendum.title}>
                                <Link href={`/referendum/${target.referendum.index}`} onClick={e => e.stopPropagation()} className="min-w-0 truncate text-primary hover:underline">
                                    {target.referendum.title ?? `Referendum #${fmtInt(target.referendum.index)}`}
                                </Link>
                            </Tip>
                        </>
                    )}
                </span>
            )
        case 'registrar':
            if (target.index != null) {
                return (
                    <span onClick={e => e.stopPropagation()}>
                        <RegistrarSeat index={target.index} account={target.account} ss58={chain.ss58} />
                    </span>
                )
            }
            return target.account ? <PrimeAccount id={target.account.id} acc={target.account} ss58={chain.ss58} currentPrimeId={currentPrimeId} /> : <RetiredBadge />
        case 'exempt':
            return (
                <span className="inline-flex items-center gap-2">
                    <PrimeAccount id={target.id} acc={target.acc} ss58={chain.ss58} currentPrimeId={currentPrimeId} />
                    <Badge variant={target.exempt ? 'pos' : 'idle'}>{target.exempt ? 'Exemption granted' : 'Exemption revoked'}</Badge>
                </span>
            )
        case 'authority':
            return (
                <span className="inline-flex items-center gap-2">
                    <PrimeAccount id={target.id} acc={target.acc} ss58={chain.ss58} currentPrimeId={currentPrimeId} />
                    {target.suffix && <span className="font-mono text-xs text-muted-foreground">.{target.suffix}</span>}
                </span>
            )
        case 'account':
            return <PrimeAccount id={target.id} acc={target.acc} ss58={chain.ss58} currentPrimeId={currentPrimeId} />
        case 'username':
            return <span className="font-mono text-xs">{target.name}</span>
        case 'code':
            return (
                <span className="font-code text-xs">
                    <HashText hash={target.hash} />
                </span>
            )
    }
}

export function PrimeOverview({prime, calls, keyChanges, chain}: {prime: PrimeOverviewData['prime']; calls: number; keyChanges: number; chain: ChainProps}) {
    const addr = prime ? ss58Encode(prime.account.id, chain.ss58) : null
    const label = prime ? identityLabel(prime.account) : undefined
    const sinceIso = prime ? datedOrGenesis(prime.sinceTimestamp, prime.since, chain.evmChainId) : null
    return (
        <Card className="mb-4 gap-0 py-4 [--card-spacing:--spacing(5)]">
            <CardContent data-slot="prime-overview" className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2 lg:items-center lg:gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
                <div className="min-w-0">
                    <div className="text-xs text-muted-foreground">Prime key</div>
                    {prime && addr ? (
                        <div className="mt-1.5 min-w-0">
                            {label && (
                                <div className="mb-0.5 flex min-w-0 items-center gap-1 text-sm">
                                    <IdentityName acc={prime.account} />
                                </div>
                            )}
                            <div className="flex min-w-0 flex-wrap items-center gap-1 text-sm">
                                <AccountLink full plain copy={false} addr={addr} acc={prime.account} className="min-w-0" />
                                <CopyBtn text={addr} />
                            </div>
                        </div>
                    ) : (
                        <div className="mt-1.5 text-[17px] leading-7 font-semibold">{NONE}</div>
                    )}
                </div>
                <div className="min-w-0 border-t pt-3.5 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-6">
                    <div className="grid grid-cols-2 gap-x-5 gap-y-3 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:gap-x-6 xl:gap-x-8">
                        <div className="col-span-2 min-w-0 sm:col-span-1">
                            <div className="text-xs text-muted-foreground">Since</div>
                            {prime ? (
                                <>
                                    <div className="mt-1 text-[17px] leading-7 font-semibold">
                                        <BlockLink height={prime.since} />
                                    </div>
                                    {sinceIso && (
                                        <div className="mt-0.5 text-xs text-muted-foreground">
                                            <TimeCell iso={sinceIso} cycle />
                                        </div>
                                    )}
                                </>
                            ) : (
                                <div className="mt-1 text-[17px] leading-7 font-semibold">{NONE}</div>
                            )}
                        </div>
                        <div className="min-w-0">
                            <div className="text-xs text-muted-foreground">Calls</div>
                            <div className="mt-1 font-mono text-[17px] leading-7 font-semibold">{fmtInt(calls)}</div>
                        </div>
                        <div className="min-w-0">
                            <div className="text-xs text-muted-foreground">Key changes</div>
                            <div className="mt-1 font-mono text-[17px] leading-7 font-semibold">{fmtInt(keyChanges)}</div>
                        </div>
                    </div>
                </div>
            </CardContent>
        </Card>
    )
}

const pcol = columnsFor<PrimeCallView>()

export function PrimeCallsTable({rows, currentPrimeId, chain, filtered}: {rows: PrimeCallView[]; currentPrimeId: string | null; chain: ChainProps; filtered?: boolean}) {
    const columns = useMemo(
        () =>
            pcol.columns([
                pcol.display({
                    id: 'extrinsic',
                    header: 'Extrinsic',
                    cell: ({row}) => (row.original.extrinsicId ? <span onClick={e => e.stopPropagation()}><ExtrinsicLink id={row.original.extrinsicId} /></span> : NONE),
                }),
                pcol.display({
                    id: 'time',
                    header: () => <TimeModeButton />,
                    meta: {cellClassName: 'text-muted-foreground'},
                    cell: ({row}) => <TimeCell iso={row.original.timestamp} />,
                }),
                pcol.display({
                    id: 'call',
                    header: 'Call',
                    cell: ({row}) => <CallCell call={row.original} leaves={null} within={row.original.within} />,
                }),
                pcol.display({
                    id: 'target',
                    header: 'Target',
                    meta: {className: 'w-full'},
                    cell: ({row}) => <TargetCell target={row.original.target} currentPrimeId={currentPrimeId} chain={chain} />,
                }),
                pcol.display({
                    id: 'signer',
                    header: 'Signer',
                    cell: ({row}) =>
                        row.original.signer ? (
                            <PrimeAccount id={row.original.signer.id} acc={row.original.signer} ss58={chain.ss58} currentPrimeId={currentPrimeId} />
                        ) : (
                            <span className="text-dim">unsigned</span>
                        ),
                }),
                pcol.display({
                    id: 'result',
                    header: 'Result',
                    cell: ({row}) => <ResultBadge success={row.original.success} />,
                }),
                expander(pcol),
            ]),
        [chain, currentPrimeId]
    )
    return (
        <DataTable
            columns={columns}
            rows={rows}
            empty={emptyText('calls', filtered)}
            getRowId={r => r.id}
            canExpand={() => true}
            expand={r => (
                <div className="px-5 pt-2 pb-2.5">
                    <ArgsView node={r.view} raw={r.args} chain={chain} />
                </div>
            )}
        />
    )
}

export function PrimeKeyChanges({rows, currentPrimeId, chain}: {rows: PrimeKeyChangeRow[]; currentPrimeId: string | null; chain: ChainProps}) {
    return (
        <TimelineList empty={rows.length === 0}>
            {rows.map(r => (
                <TimelineItem
                    key={r.id}
                    tone="primary"
                    icon={KeyRound}
                    title="Key changed"
                    iso={r.block.timestamp}
                    links={<StepLinks block={r.block.height} event={r} />}
                    detail={
                        <TimelineRows
                            rows={[
                                ['Old', <PrimeAccount key="old" id={r.old.id} acc={r.old} ss58={chain.ss58} currentPrimeId={currentPrimeId} full plain />],
                                ['New', <PrimeAccount key="new" id={r.next.id} acc={r.next} ss58={chain.ss58} currentPrimeId={currentPrimeId} full plain />],
                            ]}
                        />
                    }
                />
            ))}
        </TimelineList>
    )
}
