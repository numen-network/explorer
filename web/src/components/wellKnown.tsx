'use client'

import Link from 'next/link'
import {createContext, useContext, useMemo, type ReactNode} from 'react'
import {AddrMark} from '@/components/addrHot'
import HashText from '@/components/HashText'
import {Tip} from '@/components/Tip'
import {Badge} from '@/components/ui/badge'
import {CONFIG, wellKnownAccount, type WellKnown} from '@/lib/config'
import {RECEIPT_TOKEN_TIP, resolveEvmLabel, type EvmLabel, type EvmTokenRef} from '@/lib/evmLabels'

const EMPTY_PRECOMPILES: Record<string, string> = {}
const EMPTY_TOKENS: Record<string, EvmTokenRef> = {}

const Ctx = createContext({
    treasury: '',
    prime: '',
    evmChainId: 0,
    nativeErc20: '',
    symbol: '',
    precompiles: EMPTY_PRECOMPILES,
})

const TokenCtx = createContext<Record<string, EvmTokenRef>>(EMPTY_TOKENS)

export function WellKnownProvider({
    treasury,
    prime,
    evmChainId,
    nativeErc20,
    symbol,
    precompiles,
    children,
}: {
    treasury: string
    prime: string
    evmChainId: number
    nativeErc20?: string
    symbol?: string
    precompiles?: Record<string, string>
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
        }),
        [treasury, prime, evmChainId, nativeErc20, symbol, precompiles, parent.nativeErc20, parent.symbol, parent.precompiles]
    )
    return <Ctx value={value}>{children}</Ctx>
}

export function EvmLabelsProvider({tokens, children}: {tokens: readonly EvmTokenRef[]; children: ReactNode}) {
    const parent = useContext(TokenCtx)
    const value = useMemo(() => {
        if (tokens.length === 0) return parent
        const next: Record<string, EvmTokenRef> = {...parent}
        for (const t of tokens) next[t.id.toLowerCase()] = t
        return next
    }, [parent, tokens])
    return <TokenCtx value={value}>{children}</TokenCtx>
}

export function useWellKnown(addr: string): WellKnown | null {
    const {treasury, prime, evmChainId} = useContext(Ctx)
    if (addr === treasury) return CONFIG.wellKnown.treasury
    if (addr === prime) return CONFIG.wellKnown.prime
    return wellKnownAccount(addr, evmChainId)
}

export function useTokenIcon(addr: string): string | undefined {
    return CONFIG.networks[useContext(Ctx).evmChainId]?.tokenIcons[addr.toLowerCase()]
}

export function useEvmLabel(addr: string): EvmLabel | null {
    const {evmChainId, nativeErc20, symbol, precompiles} = useContext(Ctx)
    const tokens = useContext(TokenCtx)
    return resolveEvmLabel(addr, {evmChainId, nativeErc20, symbol, precompiles, tokens})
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

export function WellKnownEvmAddr({addr, full = false, plain = false}: {addr: string; full?: boolean; plain?: boolean}) {
    const resolved = useEvmLabel(addr)
    const icon = useTokenIcon(addr)
    const label = plain ? null : resolved
    if (!label) {
        return (
            <Tip text={full ? undefined : addr}>
                <AddrMark addr={addr} render={<Link href={`/address/${addr}`} className="font-mono text-primary hover:underline" />}>
                    <HashText hash={addr} full={full} />
                </AddrMark>
            </Tip>
        )
    }
    if (label.kind === 'wellKnown') {
        return (
            <span className="inline-flex max-w-full min-w-0 items-center align-top">
                <Tip text={<span className="font-mono">{addr}</span>} align="start" sideOffset={14}>
                    <AddrMark addr={addr} render={<Link href={`/address/${addr}`} className="flex min-w-0 items-center gap-1 hover:text-primary" />}>
                        <span className="shrink-0" aria-hidden>
                            {label.known.emoji}
                        </span>
                        <span className="truncate font-medium">{label.known.label}</span>
                    </AddrMark>
                </Tip>
            </span>
        )
    }
    if (full) {
        const badge = (
            <Badge
                variant="idle"
                className="inline-flex max-w-44 items-center gap-1 align-[0.05em] font-sans leading-tight font-normal in-[.bg-background]:bg-card"
            >
                {label.kind === 'token' && icon && <img src={icon} alt="" className="size-3.5 shrink-0" />}
                <span className="truncate">{label.text}</span>
            </Badge>
        )
        const badgeTip =
            label.kind === 'pair'
                ? RECEIPT_TOKEN_TIP
                : label.kind === 'token'
                  ? (label.name ?? (label.text.length > 20 ? label.text : undefined))
                  : undefined
        return (
            <span>
                <AddrMark addr={addr} render={<Link href={`/address/${addr}`} className="font-mono text-primary hover:underline" />}>
                    <HashText hash={addr} full />
                </AddrMark>{' '}
                {badgeTip ? <Tip text={badgeTip}>{badge}</Tip> : badge}
            </span>
        )
    }
    return (
        <span className="inline-flex max-w-full min-w-0 items-center align-middle">
            <Tip text={<LabelTip label={label} addr={addr} />} align="start">
                <AddrMark
                    addr={addr}
                    className="mx-0 inline-flex max-w-40 min-w-0 items-center gap-1 rounded-md border border-border bg-background px-1.5 py-0.5 font-sans text-xs leading-tight font-medium text-foreground transition-colors hover:border-primary/40 hover:text-primary in-[.bg-background]:bg-card"
                    render={<Link href={`/address/${addr}`} />}
                >
                    {label.kind === 'token' && icon && <img src={icon} alt="" className="size-3.5 shrink-0" />}
                    <span className="truncate">{label.text}</span>
                </AddrMark>
            </Tip>
        </span>
    )
}
