'use client'

import Link from '@/components/Link'
import {useEffect, useState} from 'react'
import {CallTree} from '@/components/CallTree'
import {ClassBadge, ResultBadge} from '@/components/calls'
import DotRow from '@/components/DotRow'
import HashText from '@/components/HashText'
import HelpTip from '@/components/HelpTip'
import {EvmAddrLink, EvmTxLink, Jump} from '@/components/links'
import {PoisoningMark, poisoningRow} from '@/components/Poisoning'
import {RemarkNotes} from '@/components/RemarkNotes'
import {SplitRow, SplitRows} from '@/components/SplitRows'
import TokenIcon from '@/components/TokenIcon'
import {ExtrinsicTransfers} from '@/components/TransfersTable'
import {Badge} from '@/components/ui/badge'
import {Button} from '@/components/ui/button'
import {EvmLabelsProvider} from '@/components/wellKnown'
import type {ChainProps} from '@/lib/chain'
import type {ExtrinsicPreviewData} from '@/lib/extrinsicPreview'
import {extrinsicPath, fmtBalance, fmtCount, fmtInt} from '@/lib/format'
import type {ExtrinsicRow} from '@/lib/gql'

type LoadState =
    | {kind: 'loading'}
    | {kind: 'ready'; data: ExtrinsicPreviewData}
    | {kind: 'not_found'}
    | {kind: 'error'}

function usePreview(path: string, cache: Map<string, ExtrinsicPreviewData>, attempt: number): LoadState {
    const cached = cache.get(path)
    const [state, setState] = useState<LoadState>(() => (cached ? {kind: 'ready', data: cached} : {kind: 'loading'}))

    useEffect(() => {
        const hit = cache.get(path)
        if (hit) {
            setState(prev => (prev.kind === 'ready' && prev.data === hit ? prev : {kind: 'ready', data: hit}))
            return
        }
        const ac = new AbortController()
        setState({kind: 'loading'})
        fetch(`/api/extrinsic/${path}`, {signal: ac.signal})
            .then(async res => {
                if (res.status === 404) return setState({kind: 'not_found'})
                if (!res.ok) return setState({kind: 'error'})
                const data = (await res.json()) as ExtrinsicPreviewData
                cache.set(path, data)
                setState({kind: 'ready', data})
            })
            .catch(() => {
                if (!ac.signal.aborted) setState({kind: 'error'})
            })
        return () => ac.abort()
    }, [path, cache, attempt])

    return state
}

export function ExtrinsicPreview({row, chain, cache}: {row: ExtrinsicRow; chain: ChainProps; cache: Map<string, ExtrinsicPreviewData>}) {
    const path = extrinsicPath(row.id)
    const [attempt, setAttempt] = useState(0)
    const state = usePreview(path, cache, attempt)

    if (state.kind === 'not_found') {
        return <div className="bg-[#fafaf9] px-5 py-5 text-center text-sm text-muted-foreground">Extrinsic not found</div>
    }

    const data = state.kind === 'ready' ? state.data : null
    const fee = data ? data.fee : row.fee
    const tip = data ? data.tip : row.tip
    const minerFee = data ? data.minerFee : row.minerFee
    const treasuryFee = data ? data.treasuryFee : row.treasuryFee
    const potFee = data ? data.validatorPotFee : row.validatorPotFee
    const errorName = row.success === false ? (row.errorName ?? data?.errorName ?? null) : null
    const errorDoc = row.success === false ? (row.errorDoc ?? data?.errorDoc ?? null) : null
    const parentFailed = row.success === null && data != null && !data.success
    const evmFailed = data?.evm != null && !data.evm.success
    const hasFee = fee != null && fee !== '0'
    const hasTip = tip != null && tip !== '0'
    const showCalls = data != null && !data.evm && data.calls.length > 0

    return (
        <EvmLabelsProvider tokens={data?.evmTokens ?? []} contracts={data?.evmContracts ?? []}>
            <div className="divide-y bg-[#fafaf9] px-5 py-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
                <h3 className="text-[13px] font-semibold">Additional Information</h3>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                    {data?.evm && (
                        <span className="text-muted-foreground">
                            EVM view <EvmTxLink hash={data.evm.id} />
                        </span>
                    )}
                    <Link href={`/extrinsic/${path}`} className="inline-flex items-center gap-0.5 font-medium text-primary hover:underline">
                        See more details <Jump />
                    </Link>
                </div>
            </div>

            <div className="grid grid-cols-1 gap-x-8 gap-y-3 py-3.5 last:pb-0 md:grid-cols-2">
                <div className="min-w-0">
                    <div className="text-xs text-muted-foreground">Result</div>
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                        <ResultBadge success={row.success} />
                        {errorName && <span className="font-mono text-xs font-medium text-destructive wrap-anywhere">{errorName}</span>}
                        {parentFailed && (
                            <span className="font-mono text-xs font-medium text-destructive wrap-anywhere">
                                Extrinsic failed{data.errorName ? ` · ${data.errorName}` : ''}
                            </span>
                        )}
                        {evmFailed && row.success !== false && <Badge variant="neg">EVM failed</Badge>}
                        {evmFailed && data.evm!.error && data.evm!.error !== errorName && (
                            <span className="font-mono text-xs font-medium text-destructive wrap-anywhere">{data.evm!.error}</span>
                        )}
                    </div>
                    {errorDoc && <div className="mt-1 text-xs text-muted-foreground wrap-anywhere">{errorDoc}</div>}
                    {parentFailed && data.errorDoc && <div className="mt-1 text-xs text-muted-foreground wrap-anywhere">{data.errorDoc}</div>}

                    {data && data.notes.length > 0 && (
                        <>
                            <div className="mt-3 text-xs text-muted-foreground">
                                Note
                                <HelpTip text="Message along with the extrinsic" />
                            </div>
                            <div className="mt-1 text-sm">
                                <RemarkNotes notes={data.notes} />
                            </div>
                        </>
                    )}

                    {data?.evm && (
                        <>
                            <div className="mt-3 text-xs text-muted-foreground">EVM transaction</div>
                            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                                <EvmAddrLink addr={data.evm.from} />
                                <span className="text-muted-foreground">→</span>
                                {data.evm.to ? (
                                    <EvmAddrLink addr={data.evm.to} />
                                ) : data.evm.contractAddress ? (
                                    <>
                                        <span className="text-muted-foreground">Created</span>
                                        <EvmAddrLink addr={data.evm.contractAddress} />
                                    </>
                                ) : (
                                    <span className="text-muted-foreground">Contract creation</span>
                                )}
                                {data.evm.value !== '0' && (
                                    <span className="font-mono text-foreground">· {fmtBalance(data.evm.value, chain.decimals, chain.symbol)}</span>
                                )}
                            </div>
                        </>
                    )}
                </div>

                <div className="min-w-0 border-t pt-3 md:border-t-0 md:pt-0">
                    <div className="text-xs text-muted-foreground">
                        Resources Consumed &amp; Fee
                        <HelpTip text="The weight and fees consumed by this extrinsic" />
                    </div>
                    <div className="mt-1 space-y-1">
                        {hasFee ? (
                            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-sm">
                                <span className="font-mono">{fmtBalance(fee, chain.decimals, chain.symbol)}</span>
                                <DotRow className="gap-y-0.5 text-xs text-muted-foreground">
                                    <span>to miner {fmtBalance(minerFee, chain.decimals, chain.symbol)}</span>
                                    {potFee !== '0' ? (
                                        <span>to validator pot {fmtBalance(potFee, chain.decimals, chain.symbol)}</span>
                                    ) : (
                                        <span>to treasury {fmtBalance(treasuryFee, chain.decimals, chain.symbol)}</span>
                                    )}
                                </DotRow>
                            </div>
                        ) : (
                            <div className="text-xs text-muted-foreground">Pays no fee</div>
                        )}
                        {hasTip && (
                            <div className="flex flex-wrap items-baseline gap-x-2 text-xs text-muted-foreground">
                                <span className="font-mono text-foreground">Tip {fmtBalance(tip, chain.decimals, chain.symbol)}</span>
                                <span>to miner</span>
                            </div>
                        )}
                        {data && (
                            <DotRow className="gap-y-1 text-xs text-muted-foreground">
                                {data.evm && (
                                    <span>
                                        <span className="font-mono text-foreground">{fmtInt(data.evm.gasUsed)}</span> gas
                                    </span>
                                )}
                                <span>
                                    <span className="font-mono text-foreground">{fmtInt(data.refTime)}</span> ref_time
                                </span>
                                <span>
                                    <span className="font-mono text-foreground">{fmtInt(data.proofSize)}</span> proof_size
                                </span>
                                <ClassBadge kind={data.dispatchClass} />
                            </DotRow>
                        )}
                    </div>
                </div>
            </div>

            {state.kind === 'loading' && (
                <div className="space-y-2 py-3.5 last:pb-0">
                    <div className="text-xs text-muted-foreground">Loading extrinsic…</div>
                    <div className="h-9 animate-pulse rounded-lg bg-muted" />
                </div>
            )}

            {state.kind === 'error' && (
                <div className="flex flex-wrap items-center justify-between gap-2 py-3.5 text-xs text-muted-foreground last:pb-0">
                    <span>Could not load extrinsic details.</span>
                    <Button variant="outline" size="xs" onClick={() => setAttempt(n => n + 1)}>
                        Retry
                    </Button>
                </div>
            )}

            {data && data.transfers.length > 0 && (
                <div className="py-3.5 last:pb-0">
                    <ExtrinsicTransfers
                        rows={data.transfers}
                        chain={chain}
                        totalVolume={data.transferVolume}
                        heading={
                            <h4 className="text-xs font-semibold">
                                Transfers <span className="font-normal text-muted-foreground">({fmtInt(data.transferCount)})</span>
                            </h4>
                        }
                    />
                    {data.transferCount > data.transfers.length && (
                        <Link href={`/extrinsic/${path}?tab=transfers`} className="mt-2 inline-block text-xs text-primary hover:underline">
                            {fmtCount(data.transferCount - data.transfers.length, 'more transfer')} on the extrinsic page <Jump />
                        </Link>
                    )}
                </div>
            )}

            {data && data.tokenTransfers.length > 0 && (
                <div className="py-3.5 last:pb-0">
                    <h4 className="mb-2 text-xs font-semibold">
                        Token transfers <span className="font-normal text-muted-foreground">({fmtInt(data.tokenTransferCount)})</span>
                    </h4>
                    <SplitRows>
                        {data.tokenTransfers.map(t => (
                            <SplitRow
                                key={t.id}
                                className={poisoningRow(t)}
                                lead={
                                    <>
                                        <EvmAddrLink addr={t.from} />
                                        <span className="text-muted-foreground">→</span>
                                        <EvmAddrLink addr={t.to} />
                                    </>
                                }
                            >
                                <PoisoningMark t={t}>
                                    <span className="font-mono">{fmtBalance(t.amount, t.token.decimals ?? 0, t.token.symbol ?? undefined)}</span>
                                </PoisoningMark>
                                <Link href={`/token/${t.token.id}`} className="font-mono text-xs text-primary hover:underline">
                                    <TokenIcon addr={t.token.id} />
                                    <HashText hash={t.token.id} />
                                </Link>
                            </SplitRow>
                        ))}
                    </SplitRows>
                    {data.tokenTransferCount > data.tokenTransfers.length && (
                        <Link href={data.evm ? `/tx/${data.evm.id}?tab=transfers` : `/extrinsic/${path}`} className="mt-2 inline-block text-xs text-primary hover:underline">
                            {fmtCount(data.tokenTransferCount - data.tokenTransfers.length, 'more transfer')} on the {data.evm ? 'tx' : 'extrinsic'} page <Jump />
                        </Link>
                    )}
                </div>
            )}

            {showCalls && (
                <div className="py-3.5 last:pb-0">
                    <h4 className="mb-2 text-xs font-semibold">
                        {data.callCount > 1 ? (
                            <>
                                Calls <span className="font-normal text-muted-foreground">({fmtInt(data.callCount)})</span>
                            </>
                        ) : (
                            'Call'
                        )}
                    </h4>
                    <CallTree calls={data.calls} chain={chain} signer={data.signer} defaultOpen={data.transfers.length === 0} />
                    {data.callCount > data.calls.length && (
                        <Link href={`/extrinsic/${path}?tab=calls`} className="mt-2 inline-block text-xs text-primary hover:underline">
                            {fmtCount(data.callCount - data.calls.length, 'more call')} on the extrinsic page <Jump />
                        </Link>
                    )}
                </div>
            )}
            </div>
        </EvmLabelsProvider>
    )
}
