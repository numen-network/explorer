'use client'

import {Fragment, useCallback, useEffect, useMemo, useRef, useState} from 'react'
import {AlertCircle, Check, ChevronDown, ChevronsRight, Copy, Link2, Loader2} from 'lucide-react'
import {cn} from 'cn'
import AddZeroesDialog from '@/components/AddZeroesDialog'
import CopyBtn from '@/components/CopyBtn'
import {EvmValue} from '@/components/EvmValue'
import {Tip} from '@/components/Tip'
import {EvmAddrLink, Jump} from '@/components/links'
import {Button} from '@/components/ui/button'
import {Card} from '@/components/ui/card'
import {Collapsible, CollapsibleContent, CollapsibleTrigger} from '@/components/ui/collapsible'
import {DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger} from '@/components/ui/dropdown-menu'
import {Input} from '@/components/ui/input'
import {appendZeroes, callReadFunction, matchesMethodSearch, type ReadAbiError, type ReadCallOutcome, type ReadFunction, type ReadOutputValue} from '@/lib/evmRead'
import {fmtCount} from '@/lib/format'

const VERIFY_GUIDE = 'https://docs.sourcify.dev/docs/how-to-verify/'
const EXPAND_CONCURRENCY = 4
const LONG_SCALAR_LEN = 200
const COPY_MIN_LEN = 16

export interface ContractReadPanelProps {
    address: string
    view: 'read' | 'proxyread'
    functions: ReadFunction[]
    errors: ReadAbiError[]
    rpcUrl: string | null
    proxyImplementations?: string[]
    proxyVerified?: boolean
    searchQuery: string
    targetFunc: string
}

function copyText(text: string): Promise<boolean> {
    return navigator.clipboard?.writeText(text).then(
        () => true,
        () => false
    ) ?? Promise.resolve(false)
}

function TruncatedScalar({text}: {text: string}) {
    const [expanded, setExpanded] = useState(false)
    if (text.length <= LONG_SCALAR_LEN) return <span>{text}</span>
    return (
        <span>
            {expanded ? text : `${text.slice(0, LONG_SCALAR_LEN)}…`}{' '}
            <button type="button" onClick={() => setExpanded(v => !v)} className="cursor-pointer text-primary hover:underline">
                {expanded ? 'Less' : 'More'}
            </button>
        </span>
    )
}

function OutputRow({output}: {output: ReadOutputValue}) {
    const label = output.name ? <span className="mr-1.5 text-muted-foreground">{output.name}:</span> : null
    const typeTag = <span className="text-xs whitespace-nowrap italic text-muted-foreground">{output.type}</span>
    const v = output.value

    if (v.kind === 'list' || v.kind === 'tuple') {
        return (
            <div className="flex items-start gap-2 text-sm leading-5">
                <ChevronsRight className="mt-[3px] size-3.5 shrink-0 text-good" />
                <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-baseline gap-x-2">
                        {label}
                        {typeTag}
                    </div>
                    <EvmValue value={v} />
                </div>
            </div>
        )
    }

    if (v.kind === 'address') {
        return (
            <div className="flex items-start gap-2 text-sm leading-5">
                <ChevronsRight className="mt-[3px] size-3.5 shrink-0 text-good" />
                <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 gap-y-0.5 wrap-anywhere">
                    <span>
                        {label}
                        <EvmAddrLink addr={v.address} full copy={false} />
                        <CopyBtn text={v.address} />
                    </span>
                    {typeTag}
                </div>
            </div>
        )
    }

    const showCopy = v.text.length >= COPY_MIN_LEN || v.text.startsWith('0x')
    return (
        <div className="flex items-start gap-2 text-sm leading-5">
            <ChevronsRight className="mt-[3px] size-3.5 shrink-0 text-good" />
            <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 gap-y-0.5 wrap-anywhere">
                <span>
                    {label}
                    {v.text === '' ? <span className="text-dim">&quot;&quot;</span> : <TruncatedScalar text={v.text} />}
                    {showCopy && <CopyBtn text={v.text} />}
                </span>
                {typeTag}
            </div>
        </div>
    )
}

function ReadResultView({outcome}: {outcome: ReadCallOutcome}) {
    if (!outcome.ok) {
        return (
            <div role="alert" className="flex items-start gap-2 rounded-lg border border-destructive/20 bg-destructive-soft px-3 py-2 text-xs leading-5 text-destructive wrap-anywhere">
                <AlertCircle className="mt-0.5 size-3.5 shrink-0" />
                <span>{outcome.error}</span>
            </div>
        )
    }
    if (outcome.outputs.length === 0) {
        return <div className="text-sm text-muted-foreground">No value return</div>
    }
    return (
        <div className="space-y-1.5 pt-0.5">
            {outcome.outputs.map((out, i) => (
                <OutputRow key={`${out.name}-${i}`} output={out} />
            ))}
        </div>
    )
}

function ReadFunctionCard({
    fn,
    view,
    open,
    highlighted,
    inputs,
    loading,
    outcome,
    rpcConfigured,
    onToggle,
    onInputChange,
    onOpenAddZeroes,
    onCall,
}: {
    fn: ReadFunction
    view: 'read' | 'proxyread'
    open: boolean
    highlighted: boolean
    inputs: readonly string[]
    loading: boolean
    outcome: ReadCallOutcome | undefined
    rpcConfigured: boolean
    onToggle: (next: boolean) => void
    onInputChange: (paramIndex: number, value: string) => void
    onOpenAddZeroes: (paramIndex: number) => void
    onCall: () => void
}) {
    const [copiedKind, setCopiedKind] = useState<'copy' | 'link' | null>(null)

    const flashCopied = (kind: 'copy' | 'link') => {
        setCopiedKind(kind)
        setTimeout(() => setCopiedKind(cur => (cur === kind ? null : cur)), 1200)
    }

    const copyItem = (text: string, kind: 'copy' | 'link') => {
        copyText(text).then(ok => {
            if (ok) flashCopied(kind)
        })
    }

    const copyPermalink = () => {
        const url = new URL(window.location.href)
        url.searchParams.set('tab', 'contract')
        url.searchParams.set('view', view)
        url.searchParams.set('func', fn.selector)
        copyItem(url.toString(), 'link')
    }

    return (
        <Collapsible open={open} onOpenChange={onToggle}>
            <Card
                size="flush"
                id={`read-${view}-${fn.selector}`}
                className={cn('transition-colors', highlighted && 'border-primary ring-2 ring-primary/30')}
            >
                <div className={cn('flex items-center justify-between gap-2 px-4 py-2.5 sm:px-5', open && 'border-b bg-background/50')}>
                    <CollapsibleTrigger
                        render={<button type="button" />}
                        className="min-w-0 flex-1 cursor-pointer text-left text-sm leading-5 wrap-anywhere outline-none focus-visible:text-primary"
                    >
                        <span className="mr-1.5 text-muted-foreground tabular-nums">{fn.index}.</span>
                        <span className="font-medium text-foreground">{fn.name}</span>
                        <span className="ml-1.5 inline-block whitespace-nowrap text-xs text-muted-foreground">({fn.selector})</span>
                    </CollapsibleTrigger>

                    <div className="flex shrink-0 items-center gap-0.5">
                        <DropdownMenu>
                            <DropdownMenuTrigger
                                render={
                                    <button
                                        type="button"
                                        aria-label={`Copy ${fn.name}`}
                                        className="inline-flex size-7 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
                                    />
                                }
                            >
                                {copiedKind === 'copy' ? <Check className="size-3.5 text-good" /> : <Copy className="size-3.5" />}
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-auto min-w-40 border shadow-lg ring-0">
                                <DropdownMenuItem className="cursor-pointer text-xs" onClick={() => copyItem(fn.name, 'copy')}>
                                    Copy Function Name
                                </DropdownMenuItem>
                                <DropdownMenuItem className="cursor-pointer text-xs" onClick={() => copyItem(fn.selector, 'copy')}>
                                    Copy Method ID
                                </DropdownMenuItem>
                            </DropdownMenuContent>
                        </DropdownMenu>

                        <Tip text={copiedKind === 'link' ? 'Copied' : 'Copy Permalink'}>
                            <button
                                type="button"
                                aria-label={`Copy permalink for ${fn.name}`}
                                onClick={copyPermalink}
                                className="inline-flex size-7 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
                            >
                                {copiedKind === 'link' ? <Check className="size-3.5 text-good" /> : <Link2 className="size-3.5" />}
                            </button>
                        </Tip>

                        <CollapsibleTrigger
                            render={<button type="button" aria-label={open ? `Collapse ${fn.name}` : `Expand ${fn.name}`} />}
                            className="inline-flex size-7 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
                        >
                            <ChevronDown className={cn('size-4 transition-transform', open && 'rotate-180')} />
                        </CollapsibleTrigger>
                    </div>
                </div>

                <CollapsibleContent>
                    <form
                        onSubmit={e => {
                            e.preventDefault()
                            onCall()
                        }}
                        className="space-y-3 bg-card px-4 py-3.5 sm:px-5"
                    >
                        {fn.inputs.map((param, idx) => {
                            const inputId = `read-${view}-${fn.selector}-arg-${idx}`
                            const placeholder = param.name ? `${param.name} (${param.displayType})` : param.displayType
                            return (
                                <div key={`${param.name}-${idx}`} className="space-y-1.5">
                                    <div className="flex flex-wrap items-center gap-2 text-[13px] leading-[18px]">
                                        <label htmlFor={inputId} className="wrap-anywhere">
                                            {param.name ? (
                                                <>
                                                    <span className="font-medium text-foreground">{param.name}</span>{' '}
                                                    <span className="text-muted-foreground">({param.displayType})</span>
                                                </>
                                            ) : (
                                                <span className="text-muted-foreground">{param.displayType}</span>
                                            )}
                                        </label>
                                        {param.type === 'uint256' && (
                                            <button
                                                type="button"
                                                onClick={() => onOpenAddZeroes(idx)}
                                                className="inline-flex h-5 cursor-pointer items-center justify-center rounded-[5px] border border-primary/40 bg-primary-soft px-1.5 text-[11px] font-medium text-primary transition-colors hover:bg-primary/15"
                                            >
                                                + 0
                                            </button>
                                        )}
                                    </div>
                                    <Input
                                        id={inputId}
                                        type="text"
                                        autoComplete="off"
                                        spellCheck={false}
                                        value={inputs[idx] ?? ''}
                                        onChange={e => onInputChange(idx, e.target.value)}
                                        placeholder={placeholder}
                                        className="h-9 border-foreground/15 bg-background px-3 text-sm placeholder:text-dim"
                                    />
                                </div>
                            )
                        })}

                        <div>
                            <Button
                                type="submit"
                                variant="outline"
                                size="sm"
                                disabled={loading || !rpcConfigured}
                                className="h-8 border-foreground/20 bg-background px-4 text-[13px] font-medium hover:border-primary hover:text-primary"
                            >
                                {loading && <Loader2 className="size-3.5 animate-spin" />}
                                Call
                            </Button>
                        </div>

                        {outcome && <ReadResultView outcome={outcome} />}
                    </form>
                </CollapsibleContent>
            </Card>
        </Collapsible>
    )
}

function ProxyNoticeBar({
    implementations,
    showControls,
    allOpen,
    onToggleAll,
    onReset,
}: {
    implementations: readonly string[]
    showControls: boolean
    allOpen: boolean
    onToggleAll: () => void
    onReset: () => void
}) {
    return (
        <Card size="flush" className="flex-col gap-2.5 px-4 py-2.5 text-[13px] sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-x-4 sm:gap-y-2 sm:px-5">
            <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 gap-y-1">
                <span className="text-muted-foreground">ABI for the implementation contract at:</span>
                <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 wrap-anywhere">
                    {implementations.map((impl, i) => (
                        <Fragment key={impl}>
                            {i > 0 && <span className="text-dim">,</span>}
                            <span className="inline-flex min-w-0 items-center wrap-anywhere">
                                <EvmAddrLink addr={impl} full copy={false} />
                                <CopyBtn text={impl} />
                            </span>
                        </Fragment>
                    ))}
                </span>
            </div>
            {showControls && (
                <div className="flex shrink-0 items-center justify-end gap-1.5">
                    <Button type="button" variant="outline" size="sm" onClick={onToggleAll} className="h-7 bg-background px-2.5 text-xs hover:border-primary hover:text-primary">
                        {allOpen ? 'Collapse' : 'Expand'}
                    </Button>
                    <Button type="button" variant="outline" size="sm" onClick={onReset} className="h-7 bg-background px-2.5 text-xs hover:border-primary hover:text-primary">
                        Reset
                    </Button>
                </div>
            )}
        </Card>
    )
}

export default function ContractReadPanel({
    address,
    view,
    functions,
    errors,
    rpcUrl,
    proxyImplementations,
    proxyVerified = true,
    searchQuery,
    targetFunc,
}: ContractReadPanelProps) {
    const [openMap, setOpenMap] = useState<Record<string, boolean>>({})
    const [inputsMap, setInputsMap] = useState<Record<string, string[]>>({})
    const [loadingMap, setLoadingMap] = useState<Record<string, boolean>>({})
    const [outcomesMap, setOutcomesMap] = useState<Record<string, ReadCallOutcome>>({})
    const [highlighted, setHighlighted] = useState<string | null>(null)
    const [addZeroTarget, setAddZeroTarget] = useState<{selector: string; paramIndex: number} | null>(null)

    const controllers = useRef<Map<string, AbortController>>(new Map())
    const inputsRef = useRef(inputsMap)
    inputsRef.current = inputsMap
    const outcomesRef = useRef(outcomesMap)
    outcomesRef.current = outcomesMap
    const loadingRef = useRef(loadingMap)
    loadingRef.current = loadingMap
    const expandBatch = useRef<AbortController | null>(null)
    const scrolledTarget = useRef<string | null>(null)

    const abortAll = useCallback(() => {
        expandBatch.current?.abort()
        expandBatch.current = null
        for (const c of controllers.current.values()) c.abort()
        controllers.current.clear()
    }, [])

    useEffect(() => abortAll, [abortAll])

    const runCall = useCallback(
        async (fn: ReadFunction, batchSignal?: AbortSignal) => {
            if (!rpcUrl) return
            controllers.current.get(fn.selector)?.abort()
            const ctrl = new AbortController()
            controllers.current.set(fn.selector, ctrl)
            const onBatchAbort = () => ctrl.abort()
            batchSignal?.addEventListener('abort', onBatchAbort, {once: true})

            setLoadingMap(prev => ({...prev, [fn.selector]: true}))
            try {
                const outcome = await callReadFunction({
                    rpcUrl,
                    contractAddress: address,
                    fn,
                    rawArgs: inputsRef.current[fn.selector] ?? [],
                    errors,
                    signal: ctrl.signal,
                })
                if (!ctrl.signal.aborted) {
                    setOutcomesMap(prev => ({...prev, [fn.selector]: outcome}))
                }
            } finally {
                batchSignal?.removeEventListener('abort', onBatchAbort)
                if (controllers.current.get(fn.selector) === ctrl) {
                    controllers.current.delete(fn.selector)
                    setLoadingMap(prev => ({...prev, [fn.selector]: false}))
                }
            }
        },
        [address, errors, rpcUrl]
    )

    const visibleFunctions = useMemo(() => functions.filter(fn => matchesMethodSearch(fn, searchQuery)), [functions, searchQuery])
    const allOpen = visibleFunctions.length > 0 && visibleFunctions.every(fn => Boolean(openMap[fn.selector]))

    const handleToggleOne = useCallback(
        (fn: ReadFunction, next: boolean) => {
            setOpenMap(prev => ({...prev, [fn.selector]: next}))
            if (next && fn.inputs.length === 0 && rpcUrl && !outcomesRef.current[fn.selector] && !loadingRef.current[fn.selector]) {
                void runCall(fn)
            }
        },
        [rpcUrl, runCall]
    )

    const handleToggleAll = useCallback(() => {
        if (allOpen) {
            expandBatch.current?.abort()
            expandBatch.current = null
            setOpenMap(prev => {
                const next = {...prev}
                for (const fn of visibleFunctions) next[fn.selector] = false
                return next
            })
            return
        }

        setOpenMap(prev => {
            const next = {...prev}
            for (const fn of visibleFunctions) next[fn.selector] = true
            return next
        })

        if (!rpcUrl) return
        const queue = visibleFunctions.filter(fn => fn.inputs.length === 0 && !outcomesRef.current[fn.selector] && !loadingRef.current[fn.selector])
        if (queue.length === 0) return

        expandBatch.current?.abort()
        const batch = new AbortController()
        expandBatch.current = batch
        let cursor = 0
        const worker = async () => {
            while (!batch.signal.aborted && cursor < queue.length) {
                const fn = queue[cursor++]
                await runCall(fn, batch.signal)
            }
        }
        const workers = Math.min(EXPAND_CONCURRENCY, queue.length)
        for (let i = 0; i < workers; i++) void worker()
    }, [allOpen, rpcUrl, runCall, visibleFunctions])

    const handleReset = useCallback(() => {
        abortAll()
        setOpenMap({})
        setInputsMap({})
        setLoadingMap({})
        setOutcomesMap({})
    }, [abortAll])

    useEffect(() => {
        const needle = targetFunc.trim().toLowerCase()
        if (!needle || scrolledTarget.current === `${view}:${needle}`) return
        const match = functions.find(fn => fn.selector === needle || fn.selector.slice(2) === needle)
        if (!match) return
        scrolledTarget.current = `${view}:${needle}`
        setOpenMap(prev => ({...prev, [match.selector]: true}))
        setHighlighted(match.selector)
        if (match.inputs.length === 0 && rpcUrl && !outcomesRef.current[match.selector] && !loadingRef.current[match.selector]) {
            void runCall(match)
        }
        const scrollTimer = setTimeout(() => {
            document.getElementById(`read-${view}-${match.selector}`)?.scrollIntoView({behavior: 'smooth', block: 'center'})
        }, 50)
        const clearTimer = setTimeout(() => setHighlighted(cur => (cur === match.selector ? null : cur)), 2500)
        return () => {
            clearTimeout(scrollTimer)
            clearTimeout(clearTimer)
        }
    }, [functions, rpcUrl, runCall, targetFunc, view])

    const updateInput = useCallback((selector: string, paramIndex: number, value: string) => {
        setInputsMap(prev => {
            const cur = [...(prev[selector] ?? [])]
            cur[paramIndex] = value
            return {...prev, [selector]: cur}
        })
    }, [])

    const applyAddZeroes = useCallback(
        (zeroes: number) => {
            if (!addZeroTarget) return
            const {selector, paramIndex} = addZeroTarget
            setInputsMap(prev => {
                const cur = [...(prev[selector] ?? [])]
                cur[paramIndex] = appendZeroes(cur[paramIndex] ?? '', zeroes)
                return {...prev, [selector]: cur}
            })
        },
        [addZeroTarget]
    )

    const isProxy = view === 'proxyread' && proxyImplementations && proxyImplementations.length > 0
    const showControls = functions.length > 0 && visibleFunctions.length > 0

    return (
        <div className="flex flex-col gap-3">
            {isProxy ? (
                <ProxyNoticeBar
                    implementations={proxyImplementations}
                    showControls={showControls}
                    allOpen={allOpen}
                    onToggleAll={handleToggleAll}
                    onReset={handleReset}
                />
            ) : (
                functions.length > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs text-muted-foreground">
                            {searchQuery.trim()
                                ? `${visibleFunctions.length} of ${fmtCount(functions.length, 'function')}`
                                : fmtCount(functions.length, 'function')}
                        </span>
                        {showControls && (
                            <div className="flex items-center gap-1.5">
                                <Button type="button" variant="outline" size="sm" onClick={handleToggleAll} className="h-7 bg-card px-2.5 text-xs hover:border-primary hover:text-primary">
                                    {allOpen ? 'Collapse' : 'Expand'}
                                </Button>
                                <Button type="button" variant="outline" size="sm" onClick={handleReset} className="h-7 bg-card px-2.5 text-xs hover:border-primary hover:text-primary">
                                    Reset
                                </Button>
                            </div>
                        )}
                    </div>
                )
            )}

            {!rpcUrl && functions.length > 0 && (
                <div className="flex items-center gap-2 rounded-xl border border-warn/30 bg-warn-soft px-4 py-2.5 text-xs text-foreground">
                    <AlertCircle className="size-3.5 shrink-0 text-warn" />
                    <span>RPC endpoint is not configured.</span>
                </div>
            )}

            {isProxy && !proxyVerified ? (
                <Card size="flush" className="px-5 py-6 text-sm text-muted-foreground">
                    <span>Implementation contract is not verified.</span>{' '}
                    <a href={VERIFY_GUIDE} target="_blank" rel="noreferrer" className="text-primary hover:underline">
                        How to verify <Jump />
                    </a>
                </Card>
            ) : visibleFunctions.length === 0 ? (
                <Card size="flush" className="px-5 py-8 text-center text-sm text-muted-foreground">
                    No Data
                </Card>
            ) : (
                <div className="flex flex-col gap-2.5">
                    {visibleFunctions.map(fn => (
                        <ReadFunctionCard
                            key={fn.selector}
                            fn={fn}
                            view={view}
                            open={Boolean(openMap[fn.selector])}
                            highlighted={highlighted === fn.selector}
                            inputs={inputsMap[fn.selector] ?? []}
                            loading={Boolean(loadingMap[fn.selector])}
                            outcome={outcomesMap[fn.selector]}
                            rpcConfigured={rpcUrl != null}
                            onToggle={next => handleToggleOne(fn, next)}
                            onInputChange={(idx, value) => updateInput(fn.selector, idx, value)}
                            onOpenAddZeroes={idx => setAddZeroTarget({selector: fn.selector, paramIndex: idx})}
                            onCall={() => void runCall(fn)}
                        />
                    ))}
                </div>
            )}

            <AddZeroesDialog open={addZeroTarget != null} onOpenChange={open => !open && setAddZeroTarget(null)} onAdd={applyAddZeroes} />
        </div>
    )
}
