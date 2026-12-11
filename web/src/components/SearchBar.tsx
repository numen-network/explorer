'use client'

import {Autocomplete} from '@base-ui/react/autocomplete'
import {
    ArrowRightLeft,
    AtSign,
    BadgeCheck,
    Box,
    ChartLine,
    CheckCircle2,
    Clock,
    Code2,
    Compass,
    Cpu,
    FileCode2,
    Landmark,
    Layers,
    Loader2,
    ScrollText,
    Search,
    Shield,
    SlidersHorizontal,
    Terminal,
    Users,
    Wallet,
    X,
    Zap,
} from 'lucide-react'
import Link from '@/components/Link'
import {usePathname, useRouter} from 'next/navigation'
import {type FormEvent, type MouseEvent, useEffect, useRef, useState} from 'react'
import {useDebouncedCallback} from 'use-debounce'
import AddressText from '@/components/AddressText'
import Approx from '@/components/Approx'
import HashText from '@/components/HashText'
import Highlighted from '@/components/Highlighted'
import Identicon from '@/components/Identicon'
import {JudgementBadge} from '@/components/JudgementBadge'
import TokenIcon from '@/components/TokenIcon'
import {bountyStatusTone} from '@/components/bounties'
import {StatusTag} from '@/components/referenda'
import {Badge} from '@/components/ui/badge'
import {InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput} from '@/components/ui/input-group'
import {camelLabel, fmtInt} from '@/lib/format'
import {shortTokenId} from '@/lib/nft'
import type {SearchSuggestResponse, SuggestGroup, SuggestItem} from '@/lib/searchSuggest'

export const SUGGEST_PAUSE_MS = 300

const EMPTY_GROUPS: SuggestGroup[] = []

function isEditable(el: EventTarget | null): boolean {
    if (!(el instanceof HTMLElement)) return false
    if (el.isContentEditable) return true
    return el.closest('input, textarea, select, [contenteditable="true"], [contenteditable=""]') !== null
}

function Keycap({children}: {children: string}) {
    return (
        <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded border border-border bg-card px-1 font-mono text-[11px] leading-none font-medium text-muted-foreground select-none">
            {children}
        </kbd>
    )
}

function SuggestionRow({item, query, decimals, symbol}: {item: SuggestItem; query: string; decimals: number; symbol: string}) {
    switch (item.kind) {
        case 'block':
            return (
                <div className="flex w-full min-w-0 items-center gap-2.5">
                    <Box className="size-4 shrink-0 text-dim" aria-hidden />
                    <span className="min-w-0 truncate font-medium text-foreground">Block #{fmtInt(item.height)}</span>
                    {item.note && (
                        <Badge variant="idle" className="shrink-0 font-normal group-data-highlighted/item:bg-card">
                            {item.note}
                        </Badge>
                    )}
                    <span className="ml-auto shrink-0 font-mono text-xs text-muted-foreground">
                        <HashText hash={item.hash} />
                    </span>
                </div>
            )
        case 'extrinsic':
            return (
                <div className="flex w-full min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
                    <span className="flex min-w-0 flex-1 items-center gap-2.5">
                        <ScrollText className="size-4 shrink-0 text-dim" aria-hidden />
                        <span className="shrink-0 font-mono font-medium text-foreground">
                            {item.height}-{item.indexInBlock}
                        </span>
                        <span className="min-w-0 truncate text-xs text-muted-foreground">
                            {item.pallet}.{item.method}
                        </span>
                    </span>
                    {!item.success && (
                        <Badge variant="neg" className="shrink-0">
                            Failed
                        </Badge>
                    )}
                </div>
            )
        case 'event':
            return (
                <div className="flex w-full min-w-0 items-center gap-2.5">
                    <Zap className="size-4 shrink-0 text-dim" aria-hidden />
                    <span className="shrink-0 font-mono font-medium text-foreground">
                        {item.height}-{item.indexInBlock}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
                        {item.pallet}.{item.method}
                    </span>
                    <span className="ml-auto hidden shrink-0 text-xs text-dim sm:inline">{item.phase}</span>
                </div>
            )
        case 'evmTx':
            return (
                <div className="flex w-full min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
                    <span className="flex min-w-0 flex-1 items-center gap-2.5">
                        <ArrowRightLeft className="size-4 shrink-0 text-dim" aria-hidden />
                        <span className="shrink-0 font-mono font-medium text-foreground">
                            <HashText hash={item.hash} />
                        </span>
                        {item.method && <span className="hidden min-w-0 flex-1 truncate font-mono text-xs text-muted-foreground sm:inline">{item.method}</span>}
                    </span>
                    <span className="ml-auto flex shrink-0 items-center gap-2">
                        <span className="font-mono text-xs text-muted-foreground">Block #{fmtInt(item.height)}</span>
                        {!item.success && <Badge variant="neg">Failed</Badge>}
                    </span>
                </div>
            )
        case 'account':
            return (
                <div className="flex w-full min-w-0 flex-col gap-0.5">
                    <div className="flex w-full min-w-0 items-center gap-2.5">
                        {item.emoji ? (
                            <span className="inline-flex size-5 shrink-0 items-center justify-center text-sm" aria-hidden>
                                {item.emoji}
                            </span>
                        ) : (
                            <Identicon hex={item.hex} className="size-5" />
                        )}
                        <span className="flex min-w-0 flex-1 items-center gap-1.5">
                            {item.verdict && <JudgementBadge verdict={item.verdict} />}
                            {item.label ? (
                                <span className="min-w-0 truncate font-medium text-foreground">
                                    <Highlighted text={item.label} query={query} />
                                </span>
                            ) : (
                                <span className="min-w-0 truncate font-mono font-medium text-foreground">
                                    <AddressText addr={item.addr} />
                                </span>
                            )}
                            {item.username && (
                                <span className="hidden min-w-0 truncate text-xs text-muted-foreground sm:inline">
                                    <Highlighted text={item.username} query={query} />
                                </span>
                            )}
                            {item.note && (
                                <Badge variant="idle" className="shrink-0 font-normal group-data-highlighted/item:bg-card">
                                    {item.note}
                                </Badge>
                            )}
                        </span>
                        {item.label && (
                            <span className="ml-auto shrink-0 font-mono text-xs text-muted-foreground">
                                <AddressText addr={item.addr} />
                            </span>
                        )}
                    </div>
                    {item.matchedField && (
                        <p className="line-clamp-1 pl-7.5 text-xs text-muted-foreground">
                            <span className="text-dim">{item.matchedField.label}</span> · <Highlighted text={item.matchedField.value} query={query} />
                        </p>
                    )}
                </div>
            )
        case 'usernameAuthority':
            return (
                <div className="flex w-full min-w-0 items-center gap-2.5">
                    <AtSign className="size-4 shrink-0 text-dim" aria-hidden />
                    <span className="min-w-0 truncate font-medium text-foreground">
                        .<Highlighted text={item.suffix} query={query.replace(/^\./, '')} />
                    </span>
                    <Badge variant="idle" className="shrink-0 font-normal group-data-highlighted/item:bg-card">
                        Authority
                    </Badge>
                    <span className="ml-auto shrink-0 text-xs text-muted-foreground">{fmtInt(item.usernameCount)} usernames</span>
                </div>
            )
        case 'evmAddress':
            return (
                <div className="flex w-full min-w-0 items-center gap-2.5">
                    {item.isContract ? (
                        <span className="inline-flex shrink-0 items-center justify-center rounded-[5px] bg-dim/38 px-1 py-[3px] font-sans text-[10px] leading-none font-semibold tracking-tight text-foreground select-none">
                            SC
                        </span>
                    ) : (
                        <Wallet className="size-4 shrink-0 text-dim" aria-hidden />
                    )}
                    {item.label ? (
                        <>
                            <span className="flex min-w-0 flex-1 items-center gap-1.5">
                                {item.emoji && (
                                    <span className="shrink-0 text-xs" aria-hidden>
                                        {item.emoji}
                                    </span>
                                )}
                                <span className="min-w-0 truncate font-medium text-foreground">
                                    <Highlighted text={item.label} query={query} />
                                </span>
                                {item.verified && <CheckCircle2 className="size-3.5 shrink-0 text-good" aria-label="Verified" />}
                                {item.note && (
                                    <Badge variant="idle" className="hidden min-w-0 shrink truncate font-normal group-data-highlighted/item:bg-card sm:inline-flex">
                                        {item.note}
                                    </Badge>
                                )}
                            </span>
                            <span className="ml-auto shrink-0 font-mono text-xs text-muted-foreground">
                                <HashText hash={item.address} />
                            </span>
                        </>
                    ) : (
                        <>
                            <span className="shrink-0 font-mono font-medium text-foreground">
                                <HashText hash={item.address} />
                            </span>
                            {item.note && (
                                <Badge variant="idle" className="ml-auto min-w-0 shrink truncate font-normal group-data-highlighted/item:bg-card">
                                    {item.note}
                                </Badge>
                            )}
                        </>
                    )}
                </div>
            )
        case 'token':
            return (
                <div className="flex w-full min-w-0 items-center gap-2.5">
                    <span className="flex min-w-0 flex-1 items-center gap-1.5">
                        <span className="min-w-0 truncate font-medium text-foreground">
                            <TokenIcon addr={item.address} />
                            <Highlighted text={item.name ?? 'Unknown'} query={query} />
                        </span>
                        {item.symbol && (
                            <span className="min-w-0 shrink truncate text-xs text-muted-foreground">
                                <Highlighted text={item.symbol} query={query} />
                            </span>
                        )}
                        {item.pairLabel && (
                            <Badge variant="idle" className="hidden min-w-0 max-w-36 shrink overflow-hidden font-normal group-data-highlighted/item:bg-card sm:inline-flex">
                                <span className="truncate">
                                    <Highlighted text={item.pairLabel} query={query} />
                                </span>
                            </Badge>
                        )}
                    </span>
                    <span className="ml-auto shrink-0 font-mono text-xs text-muted-foreground">
                        <HashText hash={item.address} />
                    </span>
                </div>
            )
        case 'nft':
            return (
                <div className="flex w-full min-w-0 items-center gap-2.5">
                    <span className="flex min-w-0 flex-1 items-center gap-1.5">
                        <span className="min-w-0 truncate font-medium text-foreground">
                            <TokenIcon addr={item.address} />
                            <Highlighted text={item.name ?? 'Unknown'} query={query} />
                        </span>
                        {item.symbol && (
                            <span className="hidden shrink-0 text-xs text-muted-foreground sm:inline">
                                <Highlighted text={item.symbol} query={query} />
                            </span>
                        )}
                        <Badge variant="idle" className="shrink-0 font-normal group-data-highlighted/item:bg-card">
                            {item.standard}
                        </Badge>
                    </span>
                    <span className="ml-auto shrink-0 font-mono text-xs text-muted-foreground">
                        <HashText hash={item.address} />
                    </span>
                </div>
            )
        case 'nftItem':
            return (
                <div className="flex w-full min-w-0 items-center gap-2.5">
                    <span className="flex min-w-0 flex-1 items-center gap-1.5">
                        <span className="min-w-0 truncate font-medium text-foreground">
                            <TokenIcon addr={item.address} />
                            {item.collectionName ?? 'NFT Collection'}
                        </span>
                        <span className="min-w-0 shrink truncate font-mono text-xs text-muted-foreground">#{shortTokenId(item.tokenId)}</span>
                        <Badge variant="idle" className="hidden shrink-0 font-normal group-data-highlighted/item:bg-card sm:inline-flex">
                            {item.standard}
                        </Badge>
                    </span>
                    <span className="ml-auto shrink-0 font-mono text-xs text-muted-foreground">
                        <HashText hash={item.address} />
                    </span>
                </div>
            )
        case 'referendum':
            return (
                <div className="flex w-full min-w-0 flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                        <span className="flex min-w-0 basis-full items-baseline gap-1.5 sm:basis-0 sm:grow">
                            <span className="shrink-0 font-mono text-muted-foreground">#{fmtInt(item.index)}</span>
                            <span className="shrink-0 text-dim">·</span>
                            <span className="min-w-0 truncate font-medium text-foreground">
                                <Highlighted text={item.title} query={query} />
                            </span>
                        </span>
                        <span className="flex shrink-0 items-center gap-1.5 sm:ml-auto">
                            <Badge variant="secondary" className="hidden rounded-full font-normal text-muted-foreground group-data-highlighted/item:bg-card sm:inline-flex">
                                {item.track}
                            </Badge>
                            {item.note && (
                                <Badge variant="idle" className="font-normal group-data-highlighted/item:bg-card">
                                    {item.note}
                                </Badge>
                            )}
                            <StatusTag phase={item.phase} plain />
                        </span>
                    </div>
                    {item.excerpt && (
                        <p className="line-clamp-1 text-xs text-muted-foreground">
                            <Highlighted text={item.excerpt} query={query} />
                        </p>
                    )}
                </div>
            )
        case 'bounty':
            return (
                <div className="flex w-full min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
                    <span className="flex min-w-0 basis-full items-baseline gap-1.5 sm:basis-0 sm:grow">
                        <span className="shrink-0 font-mono text-muted-foreground">
                            #{fmtInt(item.index)}
                            {item.childIndex != null ? `-${fmtInt(item.childIndex)}` : ''}
                        </span>
                        <span className="shrink-0 text-dim">·</span>
                        <span className="min-w-0 truncate font-medium text-foreground">
                            <Highlighted text={item.label} query={query} />
                        </span>
                        {item.childIndex != null && (
                            <Badge variant="idle" className="shrink-0 font-normal group-data-highlighted/item:bg-card">
                                Child
                            </Badge>
                        )}
                    </span>
                    <span className="flex shrink-0 items-center gap-2 sm:ml-auto">
                        <span className="font-mono text-xs whitespace-nowrap text-muted-foreground">
                            <Approx planck={item.value} decimals={decimals} symbol={symbol} />
                        </span>
                        <Badge variant={bountyStatusTone(item.status)}>{camelLabel(item.status)}</Badge>
                    </span>
                </div>
            )
        case 'spend':
            return (
                <div className="flex w-full min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
                    <span className="flex min-w-0 flex-1 items-center gap-2">
                        <Landmark className="size-4 shrink-0 text-dim" aria-hidden />
                        <span className="shrink-0 font-mono font-medium text-foreground">{item.spendId}</span>
                        {item.referendumIndex != null && <span className="hidden text-xs text-muted-foreground sm:inline">Ref #{fmtInt(item.referendumIndex)}</span>}
                    </span>
                    <span className="ml-auto flex shrink-0 items-center gap-2">
                        <span className="font-mono text-xs whitespace-nowrap text-muted-foreground">
                            <Approx planck={item.amount} decimals={decimals} symbol={symbol} />
                        </span>
                        <Badge variant="idle" className="font-normal group-data-highlighted/item:bg-card">
                            {camelLabel(item.status)}
                        </Badge>
                    </span>
                </div>
            )
        case 'preimage':
            return (
                <div className="flex w-full min-w-0 items-center gap-2.5">
                    <FileCode2 className="size-4 shrink-0 text-dim" aria-hidden />
                    {item.title ? (
                        <>
                            <span className="min-w-0 flex-1 truncate font-medium text-foreground">
                                <Highlighted text={item.title} query={query} />
                            </span>
                            <span className="ml-auto shrink-0 font-mono text-xs text-muted-foreground">
                                <HashText hash={item.hash} />
                            </span>
                        </>
                    ) : (
                        <>
                            <span className="min-w-0 truncate font-mono font-medium text-foreground">
                                <HashText hash={item.hash} />
                            </span>
                            <span className="ml-auto shrink-0 text-xs text-muted-foreground">{item.status ?? 'Preimage'}</span>
                        </>
                    )}
                </div>
            )
        case 'scheduledTask':
            return (
                <div className="flex w-full min-w-0 items-center gap-2.5">
                    <Clock className="size-4 shrink-0 text-dim" aria-hidden />
                    <span className="shrink-0 font-mono font-medium text-foreground">Block #{fmtInt(item.when)}</span>
                    <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
                        {item.call ?? (item.referendumIndex != null ? `Referendum #${fmtInt(item.referendumIndex)}` : 'Scheduled task')}
                    </span>
                    <Badge variant="idle" className="ml-auto shrink-0 font-normal group-data-highlighted/item:bg-card">
                        {camelLabel(item.status)}
                    </Badge>
                </div>
            )
        case 'multisigOp':
            return (
                <div className="flex w-full min-w-0 items-center gap-2.5">
                    <Users className="size-4 shrink-0 text-dim" aria-hidden />
                    <span className="min-w-0 flex-1 truncate font-medium text-foreground">{item.call ?? <HashText hash={item.opId.slice(0, 66)} />}</span>
                    <span className="ml-auto flex shrink-0 items-center gap-2">
                        <span className="font-mono text-xs text-muted-foreground">
                            {item.approvals}/{item.threshold}
                        </span>
                        <Badge variant="idle" className="font-normal group-data-highlighted/item:bg-card">
                            {camelLabel(item.status)}
                        </Badge>
                    </span>
                </div>
            )
        case 'track':
            return (
                <div className="flex w-full min-w-0 items-center gap-2.5">
                    <Layers className="size-4 shrink-0 text-dim" aria-hidden />
                    <span className="shrink-0 font-mono text-muted-foreground">#{fmtInt(item.index)}</span>
                    <span className="min-w-0 flex-1 truncate font-medium text-foreground">
                        <Highlighted text={item.name} query={query} />
                    </span>
                    {item.maxSpend && (
                        <span className="ml-auto hidden shrink-0 font-mono text-xs text-muted-foreground sm:inline">
                            <Approx planck={item.maxSpend} decimals={decimals} symbol={symbol} />
                        </span>
                    )}
                </div>
            )
        case 'session':
            return (
                <div className="flex w-full min-w-0 items-center gap-2.5">
                    <Shield className="size-4 shrink-0 text-dim" aria-hidden />
                    <span className="shrink-0 font-medium text-foreground">Session #{fmtInt(item.index)}</span>
                    <span className="min-w-0 flex-1 truncate font-mono text-xs text-muted-foreground">
                        #{fmtInt(item.startBlock)}
                        {item.endBlock != null ? `–#${fmtInt(item.endBlock)}` : '+'}
                    </span>
                    <span className="ml-auto shrink-0 text-xs text-muted-foreground">{fmtInt(item.validatorCount)} validators</span>
                </div>
            )
        case 'registrar':
            return (
                <div className="flex w-full min-w-0 items-center gap-2.5">
                    <BadgeCheck className="size-4 shrink-0 text-dim" aria-hidden />
                    <span className="shrink-0 font-medium text-foreground">Registrar #{fmtInt(item.index)}</span>
                    {item.accountLabel ? (
                        <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{item.accountLabel}</span>
                    ) : item.addr ? (
                        <span className="min-w-0 flex-1 truncate font-mono text-xs text-muted-foreground">
                            <AddressText addr={item.addr} />
                        </span>
                    ) : null}
                    {item.retired && (
                        <Badge variant="idle" className="ml-auto shrink-0 font-normal group-data-highlighted/item:bg-card">
                            Retired
                        </Badge>
                    )}
                </div>
            )
        case 'callKind':
            return (
                <div className="flex w-full min-w-0 items-center gap-2.5">
                    <Terminal className="size-4 shrink-0 text-dim" aria-hidden />
                    <span className="min-w-0 flex-1 truncate font-mono font-medium text-foreground">
                        <Highlighted text={`${item.pallet}.${item.method}`} query={query} />
                    </span>
                    <span className="ml-auto shrink-0 text-xs text-muted-foreground">Call</span>
                </div>
            )
        case 'eventKind':
            return (
                <div className="flex w-full min-w-0 items-center gap-2.5">
                    <Zap className="size-4 shrink-0 text-dim" aria-hidden />
                    <span className="min-w-0 flex-1 truncate font-mono font-medium text-foreground">
                        <Highlighted text={`${item.pallet}.${item.method}`} query={query} />
                    </span>
                    <span className="ml-auto shrink-0 text-xs text-muted-foreground">Event</span>
                </div>
            )
        case 'runtimeVersion':
            return (
                <div className="flex w-full min-w-0 items-center gap-2.5">
                    <Cpu className="size-4 shrink-0 text-dim" aria-hidden />
                    <span className="min-w-0 truncate font-medium text-foreground">
                        <Highlighted text={item.specName} query={query} /> <span className="font-mono">v{item.specVersion}</span>
                    </span>
                    {item.note && (
                        <Badge variant="idle" className="shrink-0 font-normal group-data-highlighted/item:bg-card">
                            {item.note}
                        </Badge>
                    )}
                    {item.firstBlock != null && <span className="ml-auto shrink-0 font-mono text-xs text-muted-foreground">Block #{fmtInt(item.firstBlock)}</span>}
                </div>
            )
        case 'runtimeConstant':
            return (
                <div className="flex w-full min-w-0 items-center gap-2.5">
                    <SlidersHorizontal className="size-4 shrink-0 text-dim" aria-hidden />
                    <span className="min-w-0 flex-1 truncate font-mono font-medium text-foreground">
                        <Highlighted text={`${item.pallet}.${item.name}`} query={query} />
                    </span>
                    <span className="ml-auto hidden max-w-44 shrink-0 truncate font-mono text-xs text-muted-foreground sm:inline">{item.value}</span>
                </div>
            )
        case 'chart':
            return (
                <div className="flex w-full min-w-0 items-center gap-2.5">
                    <ChartLine className="size-4 shrink-0 text-dim" aria-hidden />
                    <span className="min-w-0 flex-1 truncate font-medium text-foreground">
                        <Highlighted text={item.title} query={query} />
                    </span>
                    <Badge variant="secondary" className="ml-auto shrink-0 rounded-full font-normal text-muted-foreground group-data-highlighted/item:bg-card">
                        {item.group}
                    </Badge>
                </div>
            )
        case 'page':
            return (
                <div className="flex w-full min-w-0 items-center gap-2.5">
                    <Compass className="size-4 shrink-0 text-dim" aria-hidden />
                    <span className="min-w-0 flex-1 truncate font-medium text-foreground">
                        <Highlighted text={item.title} query={query} />
                    </span>
                    <span className="ml-auto shrink-0 text-xs text-muted-foreground">{item.section}</span>
                </div>
            )
        case 'decodeTool':
            return (
                <div className="flex w-full min-w-0 items-center gap-2.5">
                    <Code2 className="size-4 shrink-0 text-dim" aria-hidden />
                    <span className="min-w-0 flex-1 truncate font-medium text-foreground">Decode hex in Tools</span>
                    <span className="ml-auto shrink-0 font-mono text-xs text-muted-foreground">
                        <HashText hash={item.hex} />
                    </span>
                </div>
            )
    }
}

export default function SearchBar() {
    const router = useRouter()
    const pathname = usePathname()
    const inputRef = useRef<HTMLInputElement>(null)
    const abortRef = useRef<AbortController | null>(null)
    const [q, setQ] = useState('')
    const [open, setOpen] = useState(false)
    const [data, setData] = useState<SearchSuggestResponse | null>(null)
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState(false)

    const fetchSuggestions = useDebouncedCallback(async (trimmed: string) => {
        abortRef.current?.abort()
        const ac = new AbortController()
        abortRef.current = ac
        setError(false)
        setLoading(true)
        setOpen(true)
        try {
            const res = await fetch(`/api/search?q=${encodeURIComponent(trimmed)}`, {signal: ac.signal, cache: 'no-store'})
            if (!res.ok) throw new Error(String(res.status))
            const json = (await res.json()) as SearchSuggestResponse
            if (ac.signal.aborted) return
            setData(json)
            setError(false)
            setLoading(false)
        } catch {
            if (ac.signal.aborted) return
            setData(null)
            setError(true)
            setLoading(false)
        }
    }, SUGGEST_PAUSE_MS)

    useEffect(() => {
        setOpen(false)
    }, [pathname])

    useEffect(
        () => () => {
            abortRef.current?.abort()
            fetchSuggestions.cancel()
        },
        [fetchSuggestions]
    )

    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key !== '/' || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return
            if (isEditable(e.target) || isEditable(document.activeElement)) return
            if (document.querySelector('[role="dialog"]')) return
            const input = inputRef.current
            if (!input) return
            e.preventDefault()
            input.focus()
            if (input.value) {
                input.select()
                if (input.value.trim()) setOpen(true)
            }
        }
        window.addEventListener('keydown', onKeyDown)
        return () => window.removeEventListener('keydown', onKeyDown)
    }, [])

    const trimmed = q.trim()
    const groups = trimmed ? (data?.groups ?? EMPTY_GROUPS) : EMPTY_GROUPS
    const showEmpty = !loading && !error && data !== null && data.query === trimmed && groups.length === 0

    const handleValueChange = (next: string, details: Autocomplete.Root.ChangeEventDetails) => {
        if (details.reason === 'item-press') {
            details.cancel()
            return
        }
        setQ(next)
        const s = next.trim()
        if (!s) {
            fetchSuggestions.cancel()
            abortRef.current?.abort()
            setData(null)
            setLoading(false)
            setError(false)
            setOpen(false)
            return
        }
        setError(false)
        fetchSuggestions(s)
    }

    const handleOpenChange = (next: boolean, details: Autocomplete.Root.OpenChangeEventDetails) => {
        if (next && details.reason === 'input-change' && !data && !loading) return
        setOpen(next && trimmed.length > 0)
    }

    const clear = () => {
        fetchSuggestions.cancel()
        abortRef.current?.abort()
        setQ('')
        setData(null)
        setLoading(false)
        setError(false)
        setOpen(false)
        inputRef.current?.focus()
    }

    const selectItem = (item: SuggestItem, e: MouseEvent) => {
        fetchSuggestions.cancel()
        abortRef.current?.abort()
        setOpen(false)
        if (e.metaKey || e.ctrlKey) {
            window.open(item.href, '_blank', 'noopener')
            return
        }
        router.push(item.href)
    }

    const submit = (e: FormEvent) => {
        e.preventDefault()
        if (!trimmed) return
        fetchSuggestions.cancel()
        abortRef.current?.abort()
        setOpen(false)
        router.push(`/search?q=${encodeURIComponent(trimmed)}`)
    }

    const showPopup = open && trimmed.length > 0

    return (
        <form onSubmit={submit}>
            <Autocomplete.Root
                items={groups}
                filter={null}
                value={q}
                onValueChange={handleValueChange}
                open={showPopup}
                onOpenChange={handleOpenChange}
                openOnInputClick={trimmed.length > 0}
                itemToStringValue={(item: SuggestItem) => item.id}
            >
                <Autocomplete.InputGroup
                    render={
                        <InputGroup className="h-auto overflow-hidden rounded-lg bg-card shadow-[0_1px_2px_rgb(20_24_33/0.04)] has-[[data-slot=input-group-control]:focus-visible]:border-ring has-[[data-slot=input-group-control]:focus-visible]:ring-0 has-[>[data-align=inline-end]]:[&>input]:pr-2" />
                    }
                >
                    <InputGroupAddon className="pr-1.5 pl-4">
                        <Search className="size-[15px] text-dim" />
                    </InputGroupAddon>
                    <Autocomplete.Input
                        ref={inputRef}
                        render={
                            <InputGroupInput
                                placeholder="Search block, extrinsic, event, tx, hash, address, identity, username, token, contract, governance"
                                spellCheck={false}
                                className="h-12 text-sm placeholder:text-dim"
                            />
                        }
                    />
                    <InputGroupAddon align="inline-end" className="gap-1.5 self-stretch py-0 pr-0 has-[>button]:mr-0">
                        {loading && trimmed && <Loader2 className="mr-0.5 size-3.5 shrink-0 animate-spin text-muted-foreground" aria-label="Searching" />}
                        {q ? (
                            <button
                                type="button"
                                aria-label="Clear search"
                                onMouseDown={e => e.preventDefault()}
                                onClick={clear}
                                className="mr-1.5 inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                            >
                                <X className="size-4" />
                            </button>
                        ) : (
                            <kbd
                                aria-hidden
                                className="mr-3 hidden h-[22px] min-w-[22px] items-center justify-center rounded-[5px] border border-border bg-background px-1.5 font-mono text-xs leading-none font-medium text-muted-foreground sm:inline-flex"
                            >
                                /
                            </kbd>
                        )}
                        <InputGroupButton type="submit" variant="default" size="sm" className="h-full w-20 rounded-none border-0 px-0 text-sm font-medium shadow-none hover:bg-primary-hover sm:w-28">
                            Search
                        </InputGroupButton>
                    </InputGroupAddon>
                </Autocomplete.InputGroup>

                <Autocomplete.Portal>
                    <Autocomplete.Positioner sideOffset={6} align="start" className="z-50 outline-hidden">
                        <Autocomplete.Popup
                            aria-busy={loading || undefined}
                            className="w-(--anchor-width) max-w-(--available-width) overflow-hidden rounded-lg border border-border bg-popover text-popover-foreground shadow-lg outline-hidden"
                        >
                            {groups.length > 0 && (
                                <Autocomplete.List className="max-h-[min(28rem,var(--available-height))] overflow-y-auto overscroll-contain outline-0">
                                    {(group: SuggestGroup) => (
                                        <Autocomplete.Group key={group.key} items={group.items} className="border-t border-border pb-1 first:border-t-0">
                                            <div className="flex items-center justify-between gap-2 px-4 pt-2.5 pb-1">
                                                <Autocomplete.GroupLabel className="text-xs font-medium text-muted-foreground select-none">{group.label}</Autocomplete.GroupLabel>
                                                {group.moreHref && (
                                                    <Link
                                                        href={group.moreHref}
                                                        onMouseDown={e => e.preventDefault()}
                                                        onClick={() => setOpen(false)}
                                                        className="shrink-0 text-xs font-medium text-primary hover:underline"
                                                    >
                                                        View all ({fmtInt(group.total)})
                                                    </Link>
                                                )}
                                            </div>
                                            <Autocomplete.Collection>
                                                {(item: SuggestItem) => (
                                                    <Autocomplete.Item
                                                        key={item.id}
                                                        value={item}
                                                        onClick={e => selectItem(item, e)}
                                                        className="group/item flex cursor-pointer items-center px-4 py-2.5 text-sm outline-hidden select-none data-highlighted:bg-muted"
                                                    >
                                                        <SuggestionRow item={item} query={data?.highlight ?? ''} decimals={data?.decimals ?? 0} symbol={data?.symbol ?? ''} />
                                                    </Autocomplete.Item>
                                                )}
                                            </Autocomplete.Collection>
                                        </Autocomplete.Group>
                                    )}
                                </Autocomplete.List>
                            )}

                            {groups.length === 0 && loading && (
                                <div className="flex items-center justify-center gap-2 px-4 py-6 text-sm text-muted-foreground">
                                    <Loader2 className="size-4 animate-spin" aria-hidden />
                                    Searching…
                                </div>
                            )}

                            {groups.length === 0 && error && <div className="px-4 py-6 text-center text-sm text-muted-foreground">Failed to load suggestions.</div>}

                            {showEmpty && <div className="px-4 py-8 text-center text-sm text-muted-foreground">No Results Found</div>}

                            {groups.length > 0 && (
                                <div className={`items-center justify-between border-t border-border bg-background/70 px-4 py-2 text-xs text-muted-foreground ${data?.allHref ? 'flex' : 'hidden sm:flex'}`}>
                                    <div className="hidden items-center gap-4 sm:flex">
                                        <span className="inline-flex items-center gap-1">
                                            <Keycap>↑</Keycap>
                                            <Keycap>↓</Keycap>
                                            <span className="ml-0.5">To Navigate</span>
                                        </span>
                                        <span className="inline-flex items-center gap-1.5">
                                            <Keycap>↵</Keycap>
                                            To Enter
                                        </span>
                                        <span className="inline-flex items-center gap-1.5">
                                            <Keycap>Esc</Keycap>
                                            To Cancel
                                        </span>
                                    </div>
                                    {data?.allHref && (
                                        <Link
                                            href={data.allHref}
                                            onMouseDown={e => e.preventDefault()}
                                            onClick={() => setOpen(false)}
                                            className="ml-auto font-medium text-primary hover:underline"
                                        >
                                            View all {fmtInt(data.total)} results
                                        </Link>
                                    )}
                                </div>
                            )}
                        </Autocomplete.Popup>
                    </Autocomplete.Positioner>
                </Autocomplete.Portal>
            </Autocomplete.Root>
        </form>
    )
}
