'use client'

import Link from '@/components/Link'
import {useEffect, useMemo, useState} from 'react'
import {ArrowDown, ArrowUp} from 'lucide-react'
import {useQueryStates} from 'nuqs'
import {NONE} from '@/components/Detail'
import {EvmAddrLink} from '@/components/links'
import NftMedia from '@/components/NftMedia'
import NftTokenId from '@/components/NftTokenId'
import Pager from '@/components/Pager'
import SearchBox from '@/components/SearchBox'
import SegmentedControl from '@/components/SegmentedControl'
import {Card} from '@/components/ui/card'
import {Tabs, TabsContent} from '@/components/ui/tabs'
import {nftInventoryViewFilter, type NftInventoryOrder, type NftInventoryView} from '@/lib/actionFilters'
import {fmtInt} from '@/lib/format'
import type {NftTokenRow} from '@/lib/gql'
import {
    NFT_METADATA_CONCURRENCY,
    fetchNftMetadata,
    peekNftMetadata,
    runWithConcurrency,
    type NftMetadataResult,
} from '@/lib/nftMetadata'
import type {Paging} from '@/lib/paging'
import {NftInventoryTable} from '@/app/nft/[address]/tables'

const VIEW_OPTIONS: [NftInventoryView, string][] = [
    ['grid', 'Grid'],
    ['list', 'List'],
]

function inventoryHref(address: string, order: NftInventoryOrder, q: string, view: NftInventoryView = 'grid') {
    const qs = new URLSearchParams({tab: 'inventory'})
    if (order === 'asc') qs.set('order', 'asc')
    if (q) qs.set('q', q)
    if (view === 'list') qs.set('view', 'list')
    return `/nft/${address}?${qs}`
}

function GridSortLink({href, order}: {href: string; order: NftInventoryOrder}) {
    const Icon = order === 'asc' ? ArrowUp : ArrowDown
    return (
        <Link
            href={href}
            scroll={false}
            className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border bg-card px-2.5 text-xs font-medium text-foreground hover:text-primary"
        >
            Token ID
            <Icon aria-hidden="true" className="size-3 text-primary" />
        </Link>
    )
}

function readCachedResults(
    rows: readonly NftTokenRow[],
    rpcUrl: string | null,
    ipfsGateway: string,
    collection: string,
    standard: string
): Record<string, NftMetadataResult> {
    const out: Record<string, NftMetadataResult> = {}
    for (const row of rows) {
        const hit = peekNftMetadata({rpcUrl, ipfsGateway, contract: collection, tokenId: row.tokenId, standard})
        if (hit) out[row.tokenId] = hit
    }
    return out
}

export interface NftInventoryPanelProps {
    collection: string
    standard: string
    rows: NftTokenRow[]
    total: number
    paging: Paging
    order: NftInventoryOrder
    query: string
    empty: string
    rpcUrl: string | null
    ipfsGateway: string
}

export default function NftInventoryPanel({
    collection,
    standard,
    rows,
    total,
    paging,
    order,
    query,
    empty,
    rpcUrl,
    ipfsGateway,
}: NftInventoryPanelProps) {
    const is721 = standard === 'ERC721'
    const [{view}, setViewQuery] = useQueryStates(nftInventoryViewFilter, {shallow: true, history: 'replace', scroll: false})
    const activeView: NftInventoryView = view === 'list' ? 'list' : 'grid'

    const rowKey = useMemo(() => rows.map(r => r.tokenId).join(','), [rows])
    const [fetched, setFetched] = useState<{scope: string; results: Record<string, NftMetadataResult>}>(() => ({
        scope: `${rpcUrl ?? ''}|${ipfsGateway}|${collection}|${standard}|${rowKey}`,
        results: readCachedResults(rows, rpcUrl, ipfsGateway, collection, standard),
    }))

    const scope = `${rpcUrl ?? ''}|${ipfsGateway}|${collection}|${standard}|${rowKey}`
    const results = useMemo(() => {
        if (fetched.scope === scope) return fetched.results
        return readCachedResults(rows, rpcUrl, ipfsGateway, collection, standard)
    }, [fetched, scope, rows, rpcUrl, ipfsGateway, collection, standard])

    useEffect(() => {
        if (!rpcUrl || rows.length === 0) return
        const initial = readCachedResults(rows, rpcUrl, ipfsGateway, collection, standard)
        const pending = rows.filter(r => !(r.tokenId in initial))
        if (pending.length === 0) {
            setFetched({scope, results: initial})
            return
        }
        setFetched({scope, results: initial})
        const controller = new AbortController()
        void runWithConcurrency(pending, NFT_METADATA_CONCURRENCY, controller.signal, async row => {
            const res = await fetchNftMetadata({
                rpcUrl,
                ipfsGateway,
                contract: collection,
                tokenId: row.tokenId,
                standard,
                signal: controller.signal,
            })
            if (controller.signal.aborted) return
            setFetched(prev => {
                const base = prev.scope === scope ? prev.results : initial
                return {scope, results: {...base, [row.tokenId]: res}}
            })
        })
        return () => controller.abort()
    }, [scope, rpcUrl, ipfsGateway, collection, standard, rows])

    const changeView = (next: string) => {
        const picked: NftInventoryView = next === 'list' ? 'list' : 'grid'
        void setViewQuery({view: picked === 'grid' ? null : picked})
    }

    const nextOrder: NftInventoryOrder = order === 'desc' ? 'asc' : 'desc'
    const sortHref = inventoryHref(collection, nextOrder, query, activeView)
    const pagerHref = inventoryHref(collection, order, query, activeView)

    return (
        <div>
            <Tabs value={activeView} onValueChange={changeView} className="gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm text-muted-foreground">
                        A total of <span className="font-medium text-foreground">{fmtInt(total)}</span> {total === 1 ? 'token ID' : 'token IDs'}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 max-md:w-full max-md:justify-between">
                        <SearchBox
                            placeholder={is721 ? 'Search by Token Holder / Token ID' : 'Search by Token ID'}
                            className="w-full sm:w-72"
                        />
                        <div className="flex items-center gap-2">
                            {activeView === 'grid' && <GridSortLink href={sortHref} order={order} />}
                            <SegmentedControl options={VIEW_OPTIONS} />
                        </div>
                    </div>
                </div>

                <TabsContent value="grid">
                    {rows.length === 0 ? (
                        <Card className="px-5 py-10 text-center text-sm text-muted-foreground">{empty}</Card>
                    ) : (
                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                            {rows.map(row => {
                                const res = results[row.tokenId]
                                const loading = rpcUrl != null && res === undefined
                                const meta = res?.status === 'ok' ? res.metadata : null
                                const failed = res?.status === 'error'
                                const itemHref = `/nft/${collection}/${row.tokenId}`
                                return (
                                    <Card key={row.id} size="flush" className="flex flex-col overflow-hidden transition-colors hover:border-primary/40">
                                        <Link href={itemHref} tabIndex={-1} aria-hidden="true" className="block border-b">
                                            <NftMedia
                                                variant="card"
                                                src={meta?.image?.url ?? null}
                                                alt={meta?.name ?? `#${row.tokenId}`}
                                                loading={loading}
                                                failed={failed}
                                            />
                                        </Link>
                                        <div className="flex min-w-0 flex-1 flex-col gap-1 p-2.5 sm:p-3">
                                            {loading ? (
                                                <div className="h-5 w-3/4 animate-pulse rounded bg-muted" />
                                            ) : meta?.name ? (
                                                <Link
                                                    href={itemHref}
                                                    title={meta.name}
                                                    className="block truncate text-sm font-medium text-foreground hover:text-primary"
                                                >
                                                    {meta.name}
                                                </Link>
                                            ) : (
                                                <div className="truncate text-sm text-dim">—</div>
                                            )}
                                            <div className="min-w-0 text-xs">
                                                <NftTokenId
                                                    tokenId={row.tokenId}
                                                    href={itemHref}
                                                    className="block truncate font-mono font-medium text-primary hover:underline"
                                                />
                                            </div>
                                            <div className="mt-auto flex flex-col gap-0.5 border-t pt-1.5 text-xs">
                                                {is721 ? (
                                                    <div className="flex flex-wrap items-baseline justify-between gap-x-1.5 gap-y-0.5">
                                                        <span className="shrink-0 text-muted-foreground">Holder</span>
                                                        <span className="min-w-0 truncate">
                                                            {row.owner ? <EvmAddrLink addr={row.owner} /> : NONE}
                                                        </span>
                                                    </div>
                                                ) : (
                                                    <>
                                                        <div className="flex flex-wrap items-baseline justify-between gap-x-1.5 gap-y-0.5">
                                                            <span className="shrink-0 text-muted-foreground">Holders</span>
                                                            <Link
                                                                href={`${itemHref}?tab=inventory`}
                                                                className="font-mono text-primary hover:underline"
                                                            >
                                                                {fmtInt(row.holderCount)}
                                                            </Link>
                                                        </div>
                                                        {row.totalSupply != null && (
                                                            <div className="flex flex-wrap items-baseline justify-between gap-x-1.5 gap-y-0.5">
                                                                <span className="shrink-0 text-muted-foreground">Amount</span>
                                                                <span className="min-w-0 truncate font-mono text-foreground">
                                                                    {fmtInt(row.totalSupply)}
                                                                </span>
                                                            </div>
                                                        )}
                                                    </>
                                                )}
                                            </div>
                                        </div>
                                    </Card>
                                )
                            })}
                        </div>
                    )}
                </TabsContent>

                <TabsContent value="list">
                    <Card size="flush">
                        <NftInventoryTable
                            rows={rows}
                            collection={collection}
                            standard={standard}
                            order={order}
                            sortHref={sortHref}
                            metadataById={results}
                            rpcEnabled={rpcUrl != null}
                            empty={empty}
                        />
                    </Card>
                </TabsContent>
            </Tabs>

            <Pager paging={paging} total={total} href={pagerHref} />
        </div>
    )
}
