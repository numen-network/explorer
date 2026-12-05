'use client'

import {useCallback, useMemo, useState, type KeyboardEvent, type ReactNode} from 'react'
import {ChevronDown, ChevronUp, CircleQuestionMark, Search, X} from 'lucide-react'
import {useQueryStates} from 'nuqs'
import {cn} from 'cn'
import ContractSourceViewer from '@/components/CodeCard'
import ContractReadPanel from '@/components/ContractReadPanel'
import ScrollStrip from '@/components/ScrollStrip'
import SegmentedControl from '@/components/SegmentedControl'
import {Tip} from '@/components/Tip'
import {InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput} from '@/components/ui/input-group'
import {Tabs, TabsContent} from '@/components/ui/tabs'
import {contractViewFilters, type ContractView} from '@/lib/actionFilters'
import {findCodeMatches} from '@/lib/codeNav'
import type {CodeFile, ProxyReadData} from '@/lib/contract'
import type {ReadAbiError, ReadFunction} from '@/lib/evmRead'
import {fmtInt} from '@/lib/format'

const SEARCH_CODE_TIP = 'Press Enter / Down arrow key to find next and Up arrow key for previous'
const EMPTY_SOURCES: readonly CodeFile[] = []

export interface ContractTabsProps {
    address: string
    verified: boolean
    sources?: readonly CodeFile[]
    abi?: CodeFile | null
    readFunctions: ReadFunction[]
    readErrors: ReadAbiError[]
    proxyRead: ProxyReadData | null
    rpcUrl: string | null
    codeContent: ReactNode
    codeFooter?: ReactNode
}

export default function ContractTabs({
    address,
    verified,
    sources = EMPTY_SOURCES,
    abi = null,
    readFunctions,
    readErrors,
    proxyRead,
    rpcUrl,
    codeContent,
    codeFooter,
}: ContractTabsProps) {
    const [{view, func}, setQuery] = useQueryStates(contractViewFilters, {shallow: true, history: 'replace', scroll: false})
    const [methodSearch, setMethodSearch] = useState('')
    const [codeSearch, setCodeSearch] = useState('')
    const [activeMatchIdx, setActiveMatchIdx] = useState(-1)
    const [scrollTick, setScrollTick] = useState(0)

    const options: [ContractView, string][] = [['code', 'Code']]
    if (verified) options.push(['read', 'Read Contract'])
    if (proxyRead) options.push(['proxyread', 'Read as proxy'])

    const activeView: ContractView = options.some(([v]) => v === view) ? view : 'code'

    const searchResult = useMemo(() => findCodeMatches(sources, codeSearch), [sources, codeSearch])
    const totalMatches = searchResult.matches.length

    const stepMatch = useCallback(
        (delta: 1 | -1) => {
            if (totalMatches === 0) return
            setActiveMatchIdx(cur => {
                if (cur < 0) return delta > 0 ? 0 : totalMatches - 1
                return (cur + delta + totalMatches) % totalMatches
            })
            setScrollTick(t => t + 1)
        },
        [totalMatches]
    )

    const handleCodeSearchChange = (value: string) => {
        setCodeSearch(value)
        setActiveMatchIdx(-1)
    }

    const handleCodeSearchKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'Enter') {
            e.preventDefault()
            stepMatch(e.shiftKey ? -1 : 1)
        } else if (e.key === 'ArrowDown') {
            e.preventDefault()
            stepMatch(1)
        } else if (e.key === 'ArrowUp') {
            e.preventDefault()
            stepMatch(-1)
        } else if (e.key === 'Escape' && codeSearch) {
            e.preventDefault()
            handleCodeSearchChange('')
        }
    }

    const changeView = (next: string) => {
        const picked = next as ContractView
        setMethodSearch('')
        setCodeSearch('')
        setActiveMatchIdx(-1)
        void setQuery({view: picked === 'code' ? null : picked, func: null})
    }

    const showCodeSearch = activeView === 'code' && sources.length > 0
    const counterText = `${fmtInt(activeMatchIdx < 0 ? 0 : activeMatchIdx + 1)}/${fmtInt(totalMatches)}${searchResult.truncated ? '+' : ''}`

    return (
        <Tabs value={activeView} onValueChange={changeView} className="gap-3.5">
            <div
                className={cn(
                    'flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between',
                    showCodeSearch &&
                        (codeSearch
                            ? 'sticky top-0 z-10 -mx-1 bg-background/95 px-1 py-1.5 backdrop-blur-xs'
                            : 'sm:sticky sm:top-0 sm:z-10 sm:-mx-1 sm:bg-background/95 sm:px-1 sm:py-1.5 sm:backdrop-blur-xs')
                )}
            >
                <ScrollStrip look="bar" className="max-w-full shrink-0">
                    <SegmentedControl options={options} />
                </ScrollStrip>

                {showCodeSearch ? (
                    <div className="flex min-w-0 items-center gap-1.5 sm:shrink-0">
                        <Tip text={SEARCH_CODE_TIP}>
                            <CircleQuestionMark aria-label={SEARCH_CODE_TIP} className="size-3.5 shrink-0 text-muted-foreground" />
                        </Tip>
                        <InputGroup className="min-w-0 flex-1 bg-card has-disabled:bg-card has-disabled:opacity-100 sm:w-80 sm:flex-initial">
                            <InputGroupAddon className="pr-[3px] pl-3">
                                <Search className="size-[15px] text-dim" />
                            </InputGroupAddon>
                            <InputGroupInput
                                type="text"
                                value={codeSearch}
                                onChange={e => handleCodeSearchChange(e.target.value)}
                                onKeyDown={handleCodeSearchKeyDown}
                                placeholder="Search code"
                                spellCheck={false}
                                className="pr-1 text-sm placeholder:text-dim"
                            />
                            <InputGroupAddon align="inline-end" className="gap-0.5 pr-1.5">
                                {codeSearch && (
                                    <>
                                        <span
                                            data-slot="search-count"
                                            className={cn(
                                                'px-1 text-xs tabular-nums whitespace-nowrap',
                                                totalMatches === 0 ? 'text-dim' : 'text-muted-foreground'
                                            )}
                                        >
                                            {counterText}
                                        </span>
                                        <InputGroupButton
                                            size="icon-xs"
                                            aria-label="Clear search"
                                            className="size-5"
                                            onClick={() => handleCodeSearchChange('')}
                                        >
                                            <X className="size-3.5" />
                                        </InputGroupButton>
                                    </>
                                )}
                                <span aria-hidden className="mx-0.5 h-3.5 w-px bg-border" />
                                <InputGroupButton
                                    size="icon-xs"
                                    aria-label="Previous match"
                                    className="size-5"
                                    disabled={totalMatches === 0}
                                    onClick={() => stepMatch(-1)}
                                >
                                    <ChevronUp className="size-3.5" />
                                </InputGroupButton>
                                <InputGroupButton
                                    size="icon-xs"
                                    aria-label="Next match"
                                    className="size-5"
                                    disabled={totalMatches === 0}
                                    onClick={() => stepMatch(1)}
                                >
                                    <ChevronDown className="size-3.5" />
                                </InputGroupButton>
                            </InputGroupAddon>
                        </InputGroup>
                    </div>
                ) : (
                    activeView !== 'code' && (
                        <InputGroup className="w-full bg-card sm:w-72 sm:shrink-0">
                            <InputGroupAddon className="pr-[3px] pl-3">
                                <Search className="size-[15px] text-dim" />
                            </InputGroupAddon>
                            <InputGroupInput
                                type="text"
                                value={methodSearch}
                                onChange={e => setMethodSearch(e.target.value)}
                                placeholder="Search by Method Name / ID"
                                spellCheck={false}
                                className="pr-2 text-sm placeholder:text-dim"
                            />
                            {methodSearch && (
                                <InputGroupAddon align="inline-end">
                                    <InputGroupButton size="icon-xs" aria-label="Clear search" onClick={() => setMethodSearch('')}>
                                        <X className="size-3.5" />
                                    </InputGroupButton>
                                </InputGroupAddon>
                            )}
                        </InputGroup>
                    )
                )}
            </div>

            <TabsContent value="code">
                {sources.length > 0 || abi || codeFooter ? (
                    <div className="flex flex-col gap-4">
                        {codeContent}
                        {(sources.length > 0 || abi) && (
                            <ContractSourceViewer
                                sources={sources}
                                abi={abi}
                                matches={searchResult.matches}
                                activeMatchIdx={activeMatchIdx}
                                scrollTick={scrollTick}
                            />
                        )}
                        {codeFooter}
                    </div>
                ) : (
                    codeContent
                )}
            </TabsContent>

            {verified && (
                <TabsContent value="read">
                    <ContractReadPanel
                        address={address}
                        view="read"
                        functions={readFunctions}
                        errors={readErrors}
                        rpcUrl={rpcUrl}
                        searchQuery={methodSearch}
                        targetFunc={activeView === 'read' ? func : ''}
                    />
                </TabsContent>
            )}

            {proxyRead && (
                <TabsContent value="proxyread">
                    <ContractReadPanel
                        address={address}
                        view="proxyread"
                        functions={proxyRead.functions}
                        errors={proxyRead.errors}
                        rpcUrl={rpcUrl}
                        proxyImplementations={proxyRead.implementations}
                        proxyVerified={proxyRead.verified}
                        searchQuery={methodSearch}
                        targetFunc={activeView === 'proxyread' ? func : ''}
                    />
                </TabsContent>
            )}
        </Tabs>
    )
}
