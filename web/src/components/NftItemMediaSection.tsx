'use client'

import {useEffect, useState, type ReactNode} from 'react'
import {AlertCircle, Code2, Maximize2, RefreshCw} from 'lucide-react'
import {cn} from 'cn'
import CopyBtn from '@/components/CopyBtn'
import {DetailRow, JsonBlock} from '@/components/Detail'
import {Jump} from '@/components/links'
import NftMedia from '@/components/NftMedia'
import {Tip} from '@/components/Tip'
import {Badge} from '@/components/ui/badge'
import {Button} from '@/components/ui/button'
import {Card} from '@/components/ui/card'
import {Dialog, DialogContent, DialogHeader, DialogTitle} from '@/components/ui/dialog'
import {shortTokenId} from '@/lib/nft'
import {
    fetchNftMetadata,
    peekNftMetadata,
    type MediaSourceKind,
    type NftAttribute,
    type NftMetadataResult,
} from '@/lib/nftMetadata'

const DESC_LIMIT = 260
const URI_PREVIEW_LIMIT = 120

function formatUriPreview(uri: string): string {
    if (uri.length <= URI_PREVIEW_LIMIT) return uri
    if (/^data:/i.test(uri)) {
        const comma = uri.indexOf(',')
        if (comma > 0 && comma < 64) return `${uri.slice(0, comma + 24)}…`
    }
    return `${uri.slice(0, URI_PREVIEW_LIMIT)}…`
}

function DescriptionText({text}: {text: string}) {
    const [expanded, setExpanded] = useState(false)
    const long = text.length > DESC_LIMIT || text.split('\n').length > 4
    return (
        <div className="font-sans leading-relaxed whitespace-pre-wrap wrap-anywhere text-foreground">
            <p className={cn(!expanded && long && 'line-clamp-4')}>{text}</p>
            {long && (
                <button
                    type="button"
                    onClick={() => setExpanded(v => !v)}
                    className="mt-1 cursor-pointer text-xs font-medium text-primary hover:underline"
                >
                    {expanded ? 'Less' : 'More'}
                </button>
            )}
        </div>
    )
}

function AttributesGrid({attributes}: {attributes: readonly NftAttribute[]}) {
    return (
        <div className="px-5 py-3">
            <div className="mb-2.5 flex items-center gap-2 text-sm text-muted-foreground">
                <span>Attributes</span>
                <Badge variant="idle" className="font-normal">
                    {attributes.length}
                </Badge>
            </div>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                {attributes.map((attr, idx) => (
                    <div key={`${attr.traitType}-${idx}`} className="min-w-0 rounded-lg border bg-background px-3 py-2">
                        <div className="truncate text-[11px] font-medium uppercase tracking-wide text-muted-foreground" title={attr.traitType}>
                            {attr.traitType}
                        </div>
                        <div className="mt-0.5 truncate text-sm font-medium text-foreground" title={attr.value}>
                            {attr.value}
                        </div>
                    </div>
                ))}
            </div>
        </div>
    )
}

function TokenUriRow({tokenUri, metadataUrl}: {tokenUri: string; metadataUrl: string | null}) {
    return (
        <DetailRow label="Token URI">
            <span className="inline-flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <span className="wrap-anywhere text-foreground">{formatUriPreview(tokenUri)}</span>
                <CopyBtn text={tokenUri} />
                {metadataUrl && (
                    <a href={metadataUrl} target="_blank" rel="noreferrer" className="font-sans text-xs text-primary hover:underline">
                        Open in New Tab <Jump />
                    </a>
                )}
            </span>
        </DetailRow>
    )
}

export interface NftItemMediaSectionProps {
    contract: string
    tokenId: string
    standard: string
    collectionName: string
    rpcUrl: string | null
    ipfsGateway: string
    children: ReactNode
}

export default function NftItemMediaSection({
    contract,
    tokenId,
    standard,
    collectionName,
    rpcUrl,
    ipfsGateway,
    children,
}: NftItemMediaSectionProps) {
    const scope = `${rpcUrl ?? ''}|${ipfsGateway}|${standard}|${contract}|${tokenId}`
    const [state, setState] = useState<{scope: string; result: NftMetadataResult | null; loading: boolean}>(() => {
        const cached = peekNftMetadata({rpcUrl, ipfsGateway, contract, tokenId, standard})
        return {scope, result: cached ?? null, loading: rpcUrl != null && cached === undefined}
    })
    const [refreshTick, setRefreshTick] = useState(0)
    const [showRaw, setShowRaw] = useState(false)
    const [zoomOpen, setZoomOpen] = useState(false)
    const [brokenImageUrl, setBrokenImageUrl] = useState<string | null>(null)
    const [brokenVideoUrl, setBrokenVideoUrl] = useState<string | null>(null)

    const current =
        state.scope === scope
            ? state
            : (() => {
                  const cached = peekNftMetadata({rpcUrl, ipfsGateway, contract, tokenId, standard})
                  return {scope, result: cached ?? null, loading: rpcUrl != null && cached === undefined}
              })()

    useEffect(() => {
        if (!rpcUrl) {
            setState({scope, result: {status: 'no-rpc'}, loading: false})
            return
        }
        const bypassCache = refreshTick > 0
        if (!bypassCache) {
            const cached = peekNftMetadata({rpcUrl, ipfsGateway, contract, tokenId, standard})
            if (cached) {
                setState({scope, result: cached, loading: false})
                return
            }
        }
        const controller = new AbortController()
        setState(prev => ({scope, result: prev.scope === scope ? prev.result : null, loading: true}))
        void fetchNftMetadata({
            rpcUrl,
            ipfsGateway,
            contract,
            tokenId,
            standard,
            signal: controller.signal,
            bypassCache,
        }).then(result => {
            if (controller.signal.aborted) return
            setState({scope, result, loading: false})
        })
        return () => controller.abort()
    }, [scope, rpcUrl, ipfsGateway, contract, tokenId, standard, refreshTick])

    const handleRefresh = () => {
        if (!rpcUrl || current.loading) return
        setBrokenImageUrl(null)
        setBrokenVideoUrl(null)
        setRefreshTick(n => n + 1)
    }

    const res = current.result
    const loading = current.loading
    const meta = res?.status === 'ok' ? res.metadata : null
    const image = meta?.image ?? null
    const animation = meta?.animation ?? null
    const showVideo = animation?.kind === 'video' && brokenVideoUrl !== animation.url
    const showAudio = animation?.kind === 'audio'
    const imageBroken = image != null && brokenImageUrl === image.url
    const imageDisplayable = image != null && !imageBroken
    const mediaSource: MediaSourceKind | null = showVideo
        ? animation.source
        : image?.source ?? (showAudio ? animation.source : res?.status === 'ok' ? res.source : null)

    const externalMediaHref =
        animation?.url.startsWith('https://')
            ? animation.url
            : image?.url.startsWith('https://')
              ? image.url
              : meta?.externalUrl ?? null

    const alt = meta?.name ?? `${collectionName} #${shortTokenId(tokenId)}`
    const metadataFailed = res?.status === 'error'
    const hasFields =
        meta != null &&
        (meta.name != null ||
            meta.description != null ||
            meta.externalUrl != null ||
            meta.attributes.length > 0 ||
            meta.image != null ||
            meta.animation != null)

    const canZoom = imageDisplayable && !showVideo && !loading
    const showMediaFooter = loading || mediaSource != null || canZoom || externalMediaHref != null

    return (
        <>
            <div className="mt-4 grid grid-cols-[minmax(0,1fr)] items-start gap-4 md:grid-cols-[280px_minmax(0,1fr)] lg:grid-cols-[340px_minmax(0,1fr)]">
                <Card size="flush" className="overflow-hidden">
                    {showVideo ? (
                        <div className="flex aspect-square max-h-[340px] w-full items-center justify-center bg-card md:max-h-none">
                            <video
                                src={animation.url}
                                poster={image?.url}
                                controls
                                playsInline
                                preload="none"
                                className="max-h-full max-w-full object-contain"
                                onError={() => setBrokenVideoUrl(animation.url)}
                            />
                        </div>
                    ) : imageDisplayable && !loading ? (
                        <Tip text="Click on Image to Zoom in">
                            <button
                                type="button"
                                onClick={() => setZoomOpen(true)}
                                aria-label="Click on Image to Zoom in"
                                className="block w-full cursor-zoom-in focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            >
                                <NftMedia
                                    variant="detail"
                                    src={image.url}
                                    alt={alt}
                                    onImageError={url => setBrokenImageUrl(url)}
                                />
                            </button>
                        </Tip>
                    ) : (
                        <NftMedia
                            variant="detail"
                            src={imageBroken ? null : (image?.url ?? null)}
                            alt={alt}
                            loading={loading}
                            failed={metadataFailed || imageBroken}
                            fallbackLabel={imageBroken ? 'Failed to load image' : metadataFailed ? 'Failed to load' : undefined}
                            onImageError={url => setBrokenImageUrl(url)}
                        />
                    )}

                    {showAudio && (
                        <div className="border-t bg-card px-3 py-2">
                            <audio src={animation.url} controls preload="none" className="h-9 w-full" />
                        </div>
                    )}

                    {showMediaFooter && (
                        <div className="flex flex-wrap items-center justify-between gap-2 border-t px-3.5 py-2 text-xs">
                            <div className="flex items-center gap-1.5">
                                {mediaSource ? (
                                    <Badge variant="idle" className="font-normal">
                                        {mediaSource}
                                    </Badge>
                                ) : (
                                    <span className="text-muted-foreground">Loading…</span>
                                )}
                            </div>
                            <div className="flex flex-wrap items-center gap-3">
                                {canZoom && (
                                    <button
                                        type="button"
                                        onClick={() => setZoomOpen(true)}
                                        className="inline-flex cursor-pointer items-center gap-1 rounded text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                                    >
                                        <Maximize2 className="size-3" aria-hidden="true" />
                                        Zoom
                                    </button>
                                )}
                                {externalMediaHref && (
                                    <a
                                        href={externalMediaHref}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="inline-flex items-center gap-1 text-primary hover:underline"
                                    >
                                        Open in New Tab <Jump />
                                    </a>
                                )}
                            </div>
                        </div>
                    )}
                </Card>

                <div className="flex min-w-0 flex-col gap-4">{children}</div>
            </div>

            <Card size="flush" className="mt-4 divide-y sm:[--detail-label:9rem]">
                <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-2.5">
                    <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold">Off-chain Metadata</span>
                        {res?.status === 'ok' && (
                            <Badge variant="idle" className="font-normal">
                                {res.source}
                            </Badge>
                        )}
                    </div>
                    <div className="flex items-center gap-2">
                        {meta && (
                            <Button
                                type="button"
                                variant="outline"
                                size="xs"
                                aria-expanded={showRaw}
                                onClick={() => setShowRaw(v => !v)}
                            >
                                <Code2 className="size-3.5" aria-hidden="true" />
                                Raw Data
                            </Button>
                        )}
                        <Button type="button" variant="outline" size="xs" onClick={handleRefresh} disabled={!rpcUrl || loading}>
                            <RefreshCw className={cn('size-3.5', loading && 'animate-spin')} aria-hidden="true" />
                            Refresh
                        </Button>
                    </div>
                </div>

                {loading && (
                    <div className="space-y-2.5 px-5 py-4" aria-busy="true">
                        <div className="h-4 w-48 animate-pulse rounded bg-muted" />
                        <div className="h-4 w-full max-w-xl animate-pulse rounded bg-muted" />
                        <div className="grid grid-cols-2 gap-2.5 pt-1 sm:grid-cols-4">
                            <div className="h-14 animate-pulse rounded-lg bg-muted" />
                            <div className="h-14 animate-pulse rounded-lg bg-muted" />
                            <div className="h-14 animate-pulse rounded-lg bg-muted" />
                            <div className="h-14 animate-pulse rounded-lg bg-muted" />
                        </div>
                    </div>
                )}

                {!loading && res?.status === 'no-rpc' && (
                    <div className="px-5 py-3 text-sm text-muted-foreground">
                        RPC endpoint is not configured for off-chain metadata lookup.
                    </div>
                )}

                {!loading && res?.status === 'no-uri' && (
                    <div className="px-5 py-3 text-sm text-muted-foreground">{res.reason}.</div>
                )}

                {!loading && res?.status === 'error' && (
                    <>
                        <div className="flex items-start gap-2 px-5 py-3 text-sm text-muted-foreground">
                            <AlertCircle className="mt-0.5 size-4 shrink-0 text-warn" aria-hidden="true" />
                            <div className="min-w-0">
                                <span className="font-medium text-foreground">Failed to load</span>
                                <span className="ml-2 wrap-anywhere">{res.reason}</span>
                            </div>
                        </div>
                        {res.tokenUri && <TokenUriRow tokenUri={res.tokenUri} metadataUrl={res.metadataUrl} />}
                    </>
                )}

                {!loading && res?.status === 'ok' && meta && (
                    <>
                        {meta.name && (
                            <DetailRow label="Name">
                                <span className="font-sans font-medium text-foreground">{meta.name}</span>
                            </DetailRow>
                        )}
                        {meta.description && (
                            <DetailRow label="Description">
                                <DescriptionText text={meta.description} />
                            </DetailRow>
                        )}
                        {meta.externalUrl && (
                            <DetailRow label="External URL">
                                <a href={meta.externalUrl} target="_blank" rel="noreferrer" className="text-primary hover:underline">
                                    {meta.externalUrl} <Jump />
                                </a>
                            </DetailRow>
                        )}
                        {meta.attributes.length > 0 && <AttributesGrid attributes={meta.attributes} />}
                        {!hasFields && (
                            <div className="px-5 py-3 text-sm text-muted-foreground">No displayable metadata fields.</div>
                        )}
                        <TokenUriRow tokenUri={res.tokenUri} metadataUrl={res.metadataUrl} />
                        {showRaw && (
                            <div className="px-5 py-3">
                                <JsonBlock value={meta.raw} />
                            </div>
                        )}
                    </>
                )}
            </Card>

            {image && (
                <Dialog open={zoomOpen} onOpenChange={setZoomOpen}>
                    <DialogContent className="max-h-[90dvh] w-full overflow-auto border p-4 shadow-lg ring-0 sm:max-w-3xl">
                        <DialogHeader>
                            <DialogTitle className="pr-8 wrap-anywhere">{alt}</DialogTitle>
                        </DialogHeader>
                        <div className="flex items-center justify-center rounded-lg bg-background p-2">
                            <img
                                src={image.url}
                                alt={alt}
                                referrerPolicy="no-referrer"
                                className="max-h-[70dvh] max-w-full object-contain"
                            />
                        </div>
                        {image.url.startsWith('https://') && (
                            <div className="flex justify-end text-xs">
                                <a
                                    href={image.url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1 text-primary hover:underline"
                                >
                                    Open in New Tab <Jump />
                                </a>
                            </div>
                        )}
                    </DialogContent>
                </Dialog>
            )}
        </>
    )
}
