'use client'

import Link from '@/components/Link'
import {createContext, useContext, useMemo, useState, type ReactNode} from 'react'
import {cn} from 'cn'
import {AddrMark} from '@/components/addrHot'
import {ContractMark} from '@/components/ContractMark'
import {InlineCopy} from '@/components/CopyBtn'
import HashText from '@/components/HashText'
import {Tip} from '@/components/Tip'
import {Badge} from '@/components/ui/badge'
import {CONFIG, tokenProfile, wellKnownAccount, type TokenProfile, type WellKnown} from '@/lib/config'
import {RECEIPT_TOKEN_TIP, resolveEvmLabel, type EvmLabel, type EvmTokenRef} from '@/lib/evmLabels'

const EMPTY_PRECOMPILES: Record<string, string> = {}
const EMPTY_TOKENS: Record<string, EvmTokenRef> = {}
const EMPTY_CONTRACTS: ReadonlySet<string> = new Set()

const Ctx = createContext<{
    treasury: string
    prime: string
    evmChainId: number
    nativeErc20: string
    symbol: string
    precompiles: Record<string, string>
    tokenProfiles: Record<string, TokenProfile> | undefined
}>({
    treasury: '',
    prime: '',
    evmChainId: 0,
    nativeErc20: '',
    symbol: '',
    precompiles: EMPTY_PRECOMPILES,
    tokenProfiles: undefined,
})

const TokenCtx = createContext<Record<string, EvmTokenRef>>(EMPTY_TOKENS)
const ContractCtx = createContext<ReadonlySet<string>>(EMPTY_CONTRACTS)

export function WellKnownProvider({
    treasury,
    prime,
    evmChainId,
    nativeErc20,
    symbol,
    precompiles,
    tokenProfiles,
    children,
}: {
    treasury: string
    prime: string
    evmChainId: number
    nativeErc20?: string
    symbol?: string
    precompiles?: Record<string, string>
    tokenProfiles?: Record<string, TokenProfile>
    children: ReactNode
}) {
    const parent = useContext(Ctx)
    const value = useMemo(
        () => ({
            treasury,
            prime,
            evmChainId,
            nativeErc20: (nativeErc20 ?? parent.nativeErc20).toLowerCase(),
            symbol: symbol ?? parent.symbol,
            precompiles: precompiles ?? parent.precompiles,
            tokenProfiles: tokenProfiles ?? (evmChainId === parent.evmChainId ? parent.tokenProfiles : undefined),
        }),
        [
            treasury,
            prime,
            evmChainId,
            nativeErc20,
            symbol,
            precompiles,
            tokenProfiles,
            parent.evmChainId,
            parent.nativeErc20,
            parent.symbol,
            parent.precompiles,
            parent.tokenProfiles,
        ]
    )
    return <Ctx value={value}>{children}</Ctx>
}

export function EvmLabelsProvider({
    tokens = [],
    contracts = [],
    children,
}: {
    tokens?: readonly EvmTokenRef[]
    contracts?: readonly string[]
    children: ReactNode
}) {
    const parentTokens = useContext(TokenCtx)
    const parentContracts = useContext(ContractCtx)
    const tokenValue = useMemo(() => {
        if (tokens.length === 0) return parentTokens
        const next: Record<string, EvmTokenRef> = {...parentTokens}
        for (const t of tokens) next[t.id.toLowerCase()] = t
        return next
    }, [parentTokens, tokens])
    const contractValue = useMemo(() => {
        if (contracts.length === 0) return parentContracts
        const next = new Set(parentContracts)
        for (const c of contracts) next.add(c.toLowerCase())
        return next
    }, [parentContracts, contracts])
    return (
        <TokenCtx value={tokenValue}>
            <ContractCtx value={contractValue}>{children}</ContractCtx>
        </TokenCtx>
    )
}

export function useWellKnown(addr: string): WellKnown | null {
    const {treasury, prime, evmChainId} = useContext(Ctx)
    if (addr === treasury) return CONFIG.wellKnown.treasury
    if (addr === prime) return CONFIG.wellKnown.prime
    return wellKnownAccount(addr, evmChainId)
}

export function useTokenProfile(addr: string): TokenProfile | null {
    const {evmChainId, tokenProfiles} = useContext(Ctx)
    if (tokenProfiles) return tokenProfiles[addr.toLowerCase()] ?? null
    return tokenProfile(addr, evmChainId)
}

export function useTokenIcon(addr: string): string | undefined {
    return useTokenProfile(addr)?.logo
}

export function TokenLogo({src, className}: {src?: string; className?: string}) {
    const [failedSrc, setFailedSrc] = useState<string | null>(null)
    if (!src || failedSrc === src) return null
    // an image that failed before hydration never fires onError, so the ref checks it too
    return (
        <img
            src={src}
            alt=""
            ref={img => {
                if (img?.complete && img.naturalWidth === 0) setFailedSrc(src)
            }}
            onError={() => setFailedSrc(src)}
            className={className}
        />
    )
}

export function useEvmLabel(addr: string): EvmLabel | null {
    const {evmChainId, nativeErc20, symbol, precompiles} = useContext(Ctx)
    const tokens = useContext(TokenCtx)
    return resolveEvmLabel(addr, {evmChainId, nativeErc20, symbol, precompiles, tokens})
}

export function useIsContract(addr: string): boolean {
    return useContext(ContractCtx).has(addr.toLowerCase())
}

function LabelTip({label, addr}: {label: Exclude<EvmLabel, {kind: 'wellKnown'}>; addr: string}) {
    switch (label.kind) {
        case 'pair':
            return (
                <span className="flex flex-col gap-0.5">
                    <span>{RECEIPT_TOKEN_TIP}</span>
                    <span className="font-mono opacity-80">{addr}</span>
                </span>
            )
        case 'token':
            if (label.name) {
                return (
                    <span className="flex flex-col gap-0.5">
                        <span className="font-medium">{label.name}</span>
                        <span className="font-mono opacity-80">{addr}</span>
                    </span>
                )
            }
            return <span className="font-mono">{addr}</span>
        case 'zero':
        case 'native':
        case 'precompile':
            return <span className="font-mono">{addr}</span>
    }
}

function FullEvmAddr({addr, showContract, copy, badge}: {addr: string; showContract: boolean; copy: boolean; badge?: ReactNode}) {
    return (
        <span className="group/addr">
            {showContract && (
                <>
                    <ContractMark inline />
                    {'\u00a0'}
                </>
            )}
            <AddrMark
                addr={addr}
                className={cn(showContract && 'ml-0', badge != null && 'mr-0')}
                render={<Link href={`/address/${addr}`} className="font-mono text-primary hover:underline" />}
            >
                <HashText hash={addr} full />
            </AddrMark>
            {badge != null && (
                <>
                    {' '}
                    {badge}
                </>
            )}
            {copy && <InlineCopy text={addr} inline />}
        </span>
    )
}

export function WellKnownEvmAddr({addr, full = false, plain = false, contract, copy = true}: {addr: string; full?: boolean; plain?: boolean; contract?: boolean; copy?: boolean}) {
    const resolved = useEvmLabel(addr)
    const icon = useTokenIcon(addr)
    const indexedContract = useIsContract(addr)
    const showContract = contract ?? indexedContract
    const label = plain ? null : resolved
    if (!label) {
        if (full) return <FullEvmAddr addr={addr} showContract={showContract} copy={copy} />
        const link = (
            <Tip text={addr}>
                <AddrMark
                    addr={addr}
                    className={showContract ? 'ml-0' : undefined}
                    render={<Link href={`/address/${addr}`} className="font-mono whitespace-nowrap text-primary hover:underline" />}
                >
                    <HashText hash={addr} />
                </AddrMark>
            </Tip>
        )
        if (!showContract && !copy) return link
        return (
            <span className="group/addr inline-flex max-w-full min-w-0 items-center gap-1 align-middle">
                {showContract && (
                    <>
                        <ContractMark />
                        {' '}
                    </>
                )}
                {link}
                {copy && <InlineCopy text={addr} className="ml-0.5" />}
            </span>
        )
    }
    if (label.kind === 'wellKnown') {
        const {known} = label
        const tip =
            known.description || known.label.length > 24 ? (
                <span className="flex flex-col gap-0.5">
                    <span className="font-medium">{known.label}</span>
                    {known.description && <span>{known.description}</span>}
                    <span className="font-mono opacity-80">{addr}</span>
                </span>
            ) : (
                <span className="font-mono">{addr}</span>
            )
        return (
            <span className="group/addr inline-flex max-w-full min-w-0 items-center gap-1 align-middle">
                {showContract && (
                    <>
                        <ContractMark />
                        {' '}
                    </>
                )}
                <Tip text={tip} align="start">
                    <AddrMark
                        addr={addr}
                        className={
                            full
                                ? 'mx-0 inline-flex max-w-full min-w-0 items-center gap-1 rounded-md border border-border bg-background px-1.5 py-0.5 font-sans text-xs leading-tight font-medium text-foreground transition-colors hover:border-primary/40 hover:text-primary in-[.bg-background]:bg-card'
                                : 'mx-0 inline-flex max-w-52 min-w-0 items-center gap-1 rounded-md border border-border bg-background px-1.5 py-0.5 font-sans text-xs leading-tight font-medium text-foreground transition-colors hover:border-primary/40 hover:text-primary in-[.bg-background]:bg-card'
                        }
                        render={<Link href={`/address/${addr}`} />}
                    >
                        {known.emoji && (
                            <span className="shrink-0" aria-hidden>
                                {known.emoji}
                            </span>
                        )}
                        <span className="truncate">{known.label}</span>
                    </AddrMark>
                </Tip>
                {copy && <InlineCopy text={addr} />}
            </span>
        )
    }
    if (full) {
        const badge = (
            <Badge
                variant="idle"
                className="relative top-[calc(0.5ex-0.5cap)] inline-flex max-w-44 items-center gap-1 align-middle font-sans leading-tight font-normal in-[.bg-background]:bg-card"
            >
                {label.kind === 'token' && <TokenLogo src={icon} className="size-3.5 shrink-0" />}
                <span className="truncate">{label.text}</span>
            </Badge>
        )
        const badgeTip =
            label.kind === 'pair'
                ? RECEIPT_TOKEN_TIP
                : label.kind === 'token'
                  ? (label.name ?? (label.text.length > 20 ? label.text : undefined))
                  : undefined
        return <FullEvmAddr addr={addr} showContract={showContract} copy={copy} badge={badgeTip ? <Tip text={badgeTip}>{badge}</Tip> : badge} />
    }
    return (
        <span className="group/addr inline-flex max-w-full min-w-0 items-center gap-1 align-middle">
            {showContract && (
                <>
                    <ContractMark />
                    {' '}
                </>
            )}
            <Tip text={<LabelTip label={label} addr={addr} />} align="start">
                <AddrMark
                    addr={addr}
                    className="mx-0 inline-flex max-w-40 min-w-0 items-center gap-1 rounded-md border border-border bg-background px-1.5 py-0.5 font-sans text-xs leading-tight font-medium text-foreground transition-colors hover:border-primary/40 hover:text-primary in-[.bg-background]:bg-card"
                    render={<Link href={`/address/${addr}`} />}
                >
                    {label.kind === 'token' && <TokenLogo src={icon} className="size-3.5 shrink-0" />}
                    <span className="truncate">{label.text}</span>
                </AddrMark>
            </Tip>
            {copy && <InlineCopy text={addr} />}
        </span>
    )
}
