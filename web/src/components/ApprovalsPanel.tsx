import Link from 'next/link'
import {X} from 'lucide-react'
import {ApprovalHistoryTable, ApprovalsTable} from '@/components/ApprovalsTables'
import Pager from '@/components/Pager'
import SegmentedControl from '@/components/SegmentedControl'
import {Card} from '@/components/ui/card'
import {EvmLabelsProvider} from '@/components/wellKnown'
import {loadApprovalsFilters} from '@/lib/actionFilters'
import {approvalAssetLabel, approvalsHref, type ApprovalAsset} from '@/lib/approvals'
import type {ChainProps} from '@/lib/chain'
import {isH160} from '@/lib/evm'
import {plainEvmLabel, tokenMapOf, uniqueEvmAddresses} from '@/lib/evmLabels'
import {approvalMeta, tokenApprovalEventsFor, tokenApprovalsFor, type TokenHit} from '@/lib/gql'
import {paging} from '@/lib/paging'
import {runtimePrecompiles} from '@/lib/runtime'

const EMPTY_PAIR = {
    token0: null,
    token1: null,
    token0Symbol: null,
    token1Symbol: null,
    token0Decimals: null,
    token1Decimals: null,
    reserve0: null,
    reserve1: null,
}

export default async function ApprovalsPanel({
    owner,
    chain,
    basePath,
    sp,
}: {
    owner: string
    chain: ChainProps
    basePath: string
    sp: Record<string, string | string[] | undefined>
}) {
    const raw = loadApprovalsFilters(sp)
    const view = raw.view
    const tokenFilter = view === 'history' && isH160(raw.token) ? raw.token.toLowerCase() : ''
    const spenderFilter = view === 'history' && isH160(raw.spender) ? raw.spender.toLowerCase() : ''
    const filtered = tokenFilter !== '' || spenderFilter !== ''
    const pg = paging(sp)

    const [activePage, historyPage] =
        view === 'history'
            ? [null, await tokenApprovalEventsFor(owner, {token: tokenFilter || undefined, spender: spenderFilter || undefined}, pg.size, pg.offset)]
            : [await tokenApprovalsFor(owner, pg.size, pg.offset), null]

    const rowAddresses =
        historyPage != null
            ? historyPage.rows.flatMap(r => [r.token, r.spender])
            : activePage!.rows.flatMap(r => [r.token, r.spender])

    const meta = await approvalMeta(uniqueEvmAddresses([...rowAddresses, tokenFilter, spenderFilter]))

    const assets: Record<string, ApprovalAsset> = {}
    const nativeAddr = chain.nativeErc20.toLowerCase()
    if (nativeAddr) {
        assets[nativeAddr] = {kind: 'native', address: nativeAddr, symbol: chain.symbol, decimals: chain.decimals}
    }
    const seenTokens = new Set<string>()
    for (const t of meta.tokens) {
        const key = t.id.toLowerCase()
        seenTokens.add(key)
        if (!assets[key]) assets[key] = {kind: 'token', token: t}
    }
    for (const n of meta.nfts) {
        const key = n.id.toLowerCase()
        if (!assets[key]) assets[key] = {kind: 'nft', nft: n}
    }

    const labelTokens: TokenHit[] = [
        ...meta.tokens,
        ...meta.nfts.filter(n => !seenTokens.has(n.id.toLowerCase())).map(n => ({id: n.id, name: n.name, symbol: n.symbol, ...EMPTY_PAIR})),
    ]

    const labelCtx = {
        evmChainId: chain.evmChainId,
        nativeErc20: chain.nativeErc20,
        symbol: chain.symbol,
        precompiles: runtimePrecompiles(),
        tokens: tokenMapOf(labelTokens),
    }

    const tokenLabel = tokenFilter ? approvalAssetLabel(tokenFilter, assets[tokenFilter]) : ''
    const spenderLabel = spenderFilter ? plainEvmLabel(spenderFilter, labelCtx) : ''

    const total = historyPage != null ? historyPage.conn.totalCount : activePage!.conn.totalCount
    const currentHref = approvalsHref(basePath, view === 'history' ? {view: 'history', token: tokenFilter, spender: spenderFilter} : {})

    return (
        <>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                <SegmentedControl
                    aria-label="Approvals view"
                    options={[
                        {label: 'Approvals', href: approvalsHref(basePath), active: view === 'approvals'},
                        {label: 'Approval change history', href: approvalsHref(basePath, {view: 'history'}), active: view === 'history'},
                    ]}
                />
                {filtered && (
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="inline-flex max-w-full flex-wrap items-center gap-x-1.5 gap-y-0.5 rounded-full border border-border bg-card py-1 pr-2 pl-3 text-foreground">
                            {tokenFilter && spenderFilter ? (
                                <>
                                    <span className="font-medium">{tokenLabel}</span>
                                    <span className="text-dim" aria-hidden>
                                        →
                                    </span>
                                    <span className="font-medium">{spenderLabel}</span>
                                </>
                            ) : tokenFilter ? (
                                <>
                                    <span className="text-muted-foreground">Token</span>
                                    <span className="font-medium">{tokenLabel}</span>
                                </>
                            ) : (
                                <>
                                    <span className="text-muted-foreground">Spender</span>
                                    <span className="font-medium">{spenderLabel}</span>
                                </>
                            )}
                            <Link
                                href={approvalsHref(basePath, {view: 'history'})}
                                scroll={false}
                                aria-label="Clear filter"
                                className="ml-0.5 inline-flex size-4 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
                            >
                                <X className="size-3" />
                            </Link>
                        </span>
                    </div>
                )}
            </div>
            <Card size="flush">
                <EvmLabelsProvider tokens={labelTokens} contracts={meta.contracts}>
                    {historyPage != null ? (
                        <ApprovalHistoryTable rows={historyPage.rows} assets={assets} filtered={filtered} />
                    ) : (
                        <ApprovalsTable rows={activePage!.rows} assets={assets} basePath={basePath} />
                    )}
                </EvmLabelsProvider>
            </Card>
            <Pager paging={pg} total={total} href={currentHref} />
        </>
    )
}
