'use client'

import {Fragment, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties} from 'react'
import {Check, ChevronDown, Code2, Copy, FileCode, FileText, Link2, Maximize2, Minimize2} from 'lucide-react'
import {cn} from 'cn'
import {Tip} from '@/components/Tip'
import {Badge} from '@/components/ui/badge'
import {Button} from '@/components/ui/button'
import {Card} from '@/components/ui/card'
import {DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger} from '@/components/ui/dropdown-menu'
import {highlightCodeHtml, parseFileAnchor, parseSolidityOutline, type CodeMatch, type OutlineEntry} from '@/lib/codeNav'
import type {CodeFile} from '@/lib/contract'
import {fmtCount} from '@/lib/format'

const ACTION_BTN =
    'inline-flex size-7 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none'

function copyText(text: string): Promise<boolean> {
    return (
        navigator.clipboard?.writeText(text).then(
            () => true,
            () => false
        ) ?? Promise.resolve(false)
    )
}

function prefersReducedMotion(): boolean {
    return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

// a narrow card breaks a long path after a slash before it splits a name
function Path({path}: {path: string}) {
    const parts = path.split('/')
    return parts.map((part, i) => (
        <Fragment key={i}>
            {part}
            {i < parts.length - 1 && (
                <>
                    /<wbr />
                </>
            )}
        </Fragment>
    ))
}

function scrollLineIntoView(fileIndex: number, line: number) {
    const card = document.getElementById(`F${fileIndex + 1}`)
    if (!card) return
    const behavior: ScrollBehavior = prefersReducedMotion() ? 'auto' : 'smooth'
    const lineEl = card.querySelectorAll<HTMLElement>('.source-code .line')[line - 1]
    if (lineEl) {
        lineEl.scrollIntoView({behavior, block: 'center', inline: 'nearest'})
        return
    }
    card.scrollIntoView({behavior, block: 'start'})
}

function OutlineDropdown({
    sources,
    matchesByFile,
    singleOutline,
    onJumpFile,
    onJumpLine,
}: {
    sources: readonly CodeFile[]
    matchesByFile: ReadonlyMap<number, readonly CodeMatch[]>
    singleOutline: readonly OutlineEntry[]
    onJumpFile: (index: number) => void
    onJumpLine: (line: number) => void
}) {
    const multi = sources.length > 1
    if (!multi && singleOutline.length === 0) return null

    return (
        <DropdownMenu>
            <Tip text="View contract outline">
                <DropdownMenuTrigger
                    render={
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-7 bg-card px-2.5 text-xs hover:border-primary hover:text-primary"
                        />
                    }
                >
                    <FileText className="size-3.5 text-muted-foreground" />
                    <span>Outline</span>
                    <ChevronDown className="size-3 text-muted-foreground" />
                </DropdownMenuTrigger>
            </Tip>
            <DropdownMenuContent align="end" className="max-h-72 w-80 max-w-[calc(100vw-3rem)] overflow-y-auto border shadow-lg ring-0">
                {multi
                    ? sources.map((f, i) => {
                          const count = matchesByFile.get(i)?.length ?? 0
                          return (
                              <DropdownMenuItem
                                  key={f.title}
                                  className="cursor-pointer justify-between gap-2 text-xs"
                                  onClick={() => onJumpFile(i)}
                              >
                                  <span className="min-w-0 truncate">
                                      <span className="mr-1.5 text-muted-foreground tabular-nums">{i + 1}.</span>
                                      <span className="font-medium text-foreground">{f.title}</span>
                                  </span>
                                  {count > 0 && (
                                      <Badge variant="warn" className="shrink-0 px-1.5 py-0 text-[10px] font-medium tabular-nums">
                                          {count}
                                      </Badge>
                                  )}
                              </DropdownMenuItem>
                          )
                      })
                    : singleOutline.map(entry => (
                          <DropdownMenuItem
                              key={entry.key}
                              className={cn('cursor-pointer gap-2 text-xs', !entry.isMain && 'pl-6 text-muted-foreground')}
                              onClick={() => onJumpLine(entry.line)}
                          >
                              {entry.isMain &&
                                  (entry.kind === 'contract' ? (
                                      <FileCode className="size-3.5 shrink-0 text-primary" />
                                  ) : (
                                      <Code2 className="size-3.5 shrink-0 text-muted-foreground" />
                                  ))}
                              <span className={cn('min-w-0 truncate', entry.isMain && 'font-medium text-foreground')}>
                                  {entry.isMain ? entry.text : `- ${entry.text}`}
                              </span>
                          </DropdownMenuItem>
                      ))}
            </DropdownMenuContent>
        </DropdownMenu>
    )
}

function SourceFileCard({
    file,
    index,
    total,
    matches,
    activeGlobalIdx,
    highlighted,
    expanded,
    onToggleExpand,
    onPermalink,
}: {
    file: CodeFile
    index: number
    total: number
    matches: readonly CodeMatch[]
    activeGlobalIdx: number
    highlighted: boolean
    expanded: boolean
    onToggleExpand: () => void
    onPermalink: (index: number) => void
}) {
    const [copied, setCopied] = useState<'link' | 'code' | null>(null)
    const digits = String(file.lines).length
    const renderedHtml = useMemo(() => highlightCodeHtml(file.html, matches, activeGlobalIdx), [file.html, matches, activeGlobalIdx])

    const flash = (kind: 'link' | 'code') => {
        setCopied(kind)
        setTimeout(() => setCopied(cur => (cur === kind ? null : cur)), 1200)
    }

    const handleCopyPermalink = () => {
        const url = new URL(window.location.href)
        url.searchParams.set('tab', 'contract')
        url.searchParams.delete('view')
        url.searchParams.delete('func')
        url.searchParams.delete('file')
        url.hash = `F${index + 1}`
        window.history.replaceState(null, '', `#F${index + 1}`)
        onPermalink(index)
        copyText(url.toString()).then(ok => {
            if (ok) flash('link')
        })
    }

    const handleCopyCode = () => {
        copyText(file.code).then(ok => {
            if (ok) flash('code')
        })
    }

    return (
        <Card
            id={`F${index + 1}`}
            size="flush"
            className={cn('scroll-mt-16 divide-y transition-colors', highlighted && 'border-primary ring-2 ring-primary/30')}
        >
            <div className="flex items-start justify-between gap-2 px-4 py-2.5 text-sm sm:items-center sm:px-5">
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 leading-5">
                    <span data-slot="code-title" className="min-w-0 wrap-anywhere">
                        <span className="font-normal text-muted-foreground">{`File ${index + 1} (of ${total}): `}</span>
                        <span className="font-mono font-semibold">
                            <Path path={file.title} />
                        </span>
                    </span>
                    {matches.length > 0 && (
                        <Badge variant="warn" className="font-medium tabular-nums">
                            {fmtCount(matches.length, 'match', 'matches')}
                        </Badge>
                    )}
                </div>
                <div className="flex shrink-0 items-center gap-0.5">
                    <Tip text={copied === 'link' ? 'Copied' : 'Copy Permalink'}>
                        <button type="button" aria-label={`Copy permalink for File ${index + 1}`} onClick={handleCopyPermalink} className={ACTION_BTN}>
                            {copied === 'link' ? <Check className="size-3.5 text-good" /> : <Link2 className="size-3.5" />}
                        </button>
                    </Tip>
                    <Tip text={copied === 'code' ? 'Copied' : 'Copy'}>
                        <button type="button" aria-label={`Copy File ${index + 1}`} onClick={handleCopyCode} className={ACTION_BTN}>
                            {copied === 'code' ? <Check className="size-3.5 text-good" /> : <Copy className="size-3.5" />}
                        </button>
                    </Tip>
                    <Tip text={expanded ? 'Cancel Fullscreen' : 'Toggle Fullscreen'}>
                        <button
                            type="button"
                            aria-label={expanded ? `Cancel Fullscreen for File ${index + 1}` : `Toggle Fullscreen for File ${index + 1}`}
                            onClick={onToggleExpand}
                            className={ACTION_BTN}
                        >
                            {expanded ? <Minimize2 className="size-3.5" /> : <Maximize2 className="size-3.5" />}
                        </button>
                    </Tip>
                </div>
            </div>
            <div
                tabIndex={0}
                className={cn('source-code overflow-auto', !expanded && 'max-h-112')}
                style={{'--digits': digits} as CSSProperties}
                dangerouslySetInnerHTML={{__html: renderedHtml}}
            />
        </Card>
    )
}

function AbiCard({file}: {file: CodeFile}) {
    const [copied, setCopied] = useState(false)
    const [expanded, setExpanded] = useState(false)
    const digits = String(file.lines).length

    const handleCopy = () => {
        copyText(file.code).then(ok => {
            if (!ok) return
            setCopied(true)
            setTimeout(() => setCopied(false), 1200)
        })
    }

    return (
        <Card id="abi-container" size="flush" className="divide-y">
            <div className="flex items-center justify-between gap-2 px-4 py-2.5 text-sm font-semibold sm:px-5">
                <span data-slot="code-title" className="min-w-0 wrap-anywhere">
                    {file.title}
                </span>
                <div className="flex shrink-0 items-center gap-0.5">
                    <Tip text={copied ? 'Copied' : 'Copy'}>
                        <button type="button" aria-label="Copy Contract ABI" onClick={handleCopy} className={ACTION_BTN}>
                            {copied ? <Check className="size-3.5 text-good" /> : <Copy className="size-3.5" />}
                        </button>
                    </Tip>
                    <Tip text={expanded ? 'Cancel Fullscreen' : 'Toggle Fullscreen'}>
                        <button
                            type="button"
                            aria-label={expanded ? 'Cancel Fullscreen for Contract ABI' : 'Toggle Fullscreen for Contract ABI'}
                            onClick={() => setExpanded(v => !v)}
                            className={ACTION_BTN}
                        >
                            {expanded ? <Minimize2 className="size-3.5" /> : <Maximize2 className="size-3.5" />}
                        </button>
                    </Tip>
                </div>
            </div>
            <div
                tabIndex={0}
                className={cn('source-code overflow-auto', !expanded && 'max-h-112')}
                style={{'--digits': digits} as CSSProperties}
                dangerouslySetInnerHTML={{__html: file.html}}
            />
        </Card>
    )
}

export interface ContractSourceViewerProps {
    sources: readonly CodeFile[]
    abi: CodeFile | null
    matches: readonly CodeMatch[]
    activeMatchIdx: number
    scrollTick: number
}

export default function ContractSourceViewer({sources, abi, matches, activeMatchIdx, scrollTick}: ContractSourceViewerProps) {
    const [expanded, setExpanded] = useState<Record<number, boolean>>({})
    const [highlightedFile, setHighlightedFile] = useState<number | null>(null)
    const highlightTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

    const matchesByFile = useMemo(() => {
        const map = new Map<number, CodeMatch[]>()
        for (const m of matches) {
            const list = map.get(m.fileIndex)
            if (list) list.push(m)
            else map.set(m.fileIndex, [m])
        }
        return map
    }, [matches])

    const singleOutline = useMemo(() => (sources.length === 1 ? parseSolidityOutline(sources[0].code) : []), [sources])

    const flashFile = useCallback((index: number) => {
        setHighlightedFile(index)
        if (highlightTimer.current) clearTimeout(highlightTimer.current)
        highlightTimer.current = setTimeout(() => {
            setHighlightedFile(cur => (cur === index ? null : cur))
        }, 2500)
    }, [])

    useEffect(
        () => () => {
            if (highlightTimer.current) clearTimeout(highlightTimer.current)
        },
        []
    )

    const jumpToFile = useCallback(
        (index: number, line: number | null = null) => {
            if (index < 0 || index >= sources.length) return
            window.history.replaceState(null, '', `#F${index + 1}`)
            flashFile(index)
            if (line != null) {
                scrollLineIntoView(index, line)
                return
            }
            const behavior: ScrollBehavior = prefersReducedMotion() ? 'auto' : 'smooth'
            document.getElementById(`F${index + 1}`)?.scrollIntoView({behavior, block: 'start'})
        },
        [flashFile, sources.length]
    )

    useEffect(() => {
        const applyAnchor = () => {
            const target = parseFileAnchor(window.location.hash, window.location.search)
            if (!target || target.fileIndex >= sources.length) return
            flashFile(target.fileIndex)
            setTimeout(() => {
                if (target.line != null) scrollLineIntoView(target.fileIndex, target.line)
                else {
                    const behavior: ScrollBehavior = prefersReducedMotion() ? 'auto' : 'smooth'
                    document.getElementById(`F${target.fileIndex + 1}`)?.scrollIntoView({behavior, block: 'start'})
                }
            }, 50)
        }
        applyAnchor()
        window.addEventListener('hashchange', applyAnchor)
        return () => window.removeEventListener('hashchange', applyAnchor)
    }, [flashFile, sources.length])

    useEffect(() => {
        if (scrollTick === 0 || activeMatchIdx < 0) return
        const active = matches[activeMatchIdx]
        if (!active) return
        const card = document.getElementById(`F${active.fileIndex + 1}`)
        const mark = card?.querySelector<HTMLElement>('mark[data-match-active="true"]')
        if (!mark) return
        const behavior: ScrollBehavior = prefersReducedMotion() ? 'auto' : 'smooth'
        mark.scrollIntoView({behavior, block: 'center', inline: 'nearest'})
    }, [activeMatchIdx, matches, scrollTick])

    const activeGlobalIdx = activeMatchIdx >= 0 ? (matches[activeMatchIdx]?.globalIdx ?? -1) : -1

    return (
        <>
            {sources.length > 0 && (
                <div className="flex flex-col gap-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <h2 className="text-sm font-semibold text-foreground">Contract Code</h2>
                        <OutlineDropdown
                            sources={sources}
                            matchesByFile={matchesByFile}
                            singleOutline={singleOutline}
                            onJumpFile={i => jumpToFile(i)}
                            onJumpLine={line => {
                                flashFile(0)
                                scrollLineIntoView(0, line)
                            }}
                        />
                    </div>
                    <div className="flex flex-col gap-4">
                        {sources.map((file, i) => (
                            <SourceFileCard
                                key={file.title}
                                file={file}
                                index={i}
                                total={sources.length}
                                matches={matchesByFile.get(i) ?? []}
                                activeGlobalIdx={activeGlobalIdx}
                                highlighted={highlightedFile === i}
                                expanded={Boolean(expanded[i])}
                                onToggleExpand={() => setExpanded(prev => ({...prev, [i]: !prev[i]}))}
                                onPermalink={flashFile}
                            />
                        ))}
                    </div>
                </div>
            )}
            {abi && <AbiCard file={abi} />}
        </>
    )
}
