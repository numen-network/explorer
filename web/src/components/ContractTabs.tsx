'use client'

import {useState, type ReactNode} from 'react'
import {Search, X} from 'lucide-react'
import {useQueryStates} from 'nuqs'
import ContractReadPanel from '@/components/ContractReadPanel'
import ScrollStrip from '@/components/ScrollStrip'
import SegmentedControl from '@/components/SegmentedControl'
import {InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput} from '@/components/ui/input-group'
import {Tabs, TabsContent} from '@/components/ui/tabs'
import {contractViewFilters, type ContractView} from '@/lib/actionFilters'
import type {ProxyReadData} from '@/lib/contract'
import type {ReadAbiError, ReadFunction} from '@/lib/evmRead'

export interface ContractTabsProps {
    address: string
    verified: boolean
    readFunctions: ReadFunction[]
    readErrors: ReadAbiError[]
    proxyRead: ProxyReadData | null
    rpcUrl: string | null
    codeContent: ReactNode
}

export default function ContractTabs({
    address,
    verified,
    readFunctions,
    readErrors,
    proxyRead,
    rpcUrl,
    codeContent,
}: ContractTabsProps) {
    const [{view, func}, setQuery] = useQueryStates(contractViewFilters, {shallow: true, history: 'replace', scroll: false})
    const [search, setSearch] = useState('')

    const options: [ContractView, string][] = [['code', 'Code']]
    if (verified) options.push(['read', 'Read Contract'])
    if (proxyRead) options.push(['proxyread', 'Read as proxy'])

    const activeView: ContractView = options.some(([v]) => v === view) ? view : 'code'

    const changeView = (next: string) => {
        const picked = next as ContractView
        setSearch('')
        void setQuery({view: picked === 'code' ? null : picked, func: null})
    }

    return (
        <Tabs value={activeView} onValueChange={changeView} className="gap-3.5">
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                <ScrollStrip look="bar" className="max-w-full shrink-0">
                    <SegmentedControl options={options} />
                </ScrollStrip>
                {activeView !== 'code' && (
                    <InputGroup className="w-full bg-card sm:w-72 sm:shrink-0">
                        <InputGroupAddon className="pr-[3px] pl-3">
                            <Search className="size-[15px] text-dim" />
                        </InputGroupAddon>
                        <InputGroupInput
                            type="text"
                            value={search}
                            onChange={e => setSearch(e.target.value)}
                            placeholder="Search by Method Name / ID"
                            spellCheck={false}
                            className="pr-2 text-sm placeholder:text-dim"
                        />
                        {search && (
                            <InputGroupAddon align="inline-end">
                                <InputGroupButton size="icon-xs" aria-label="Clear search" onClick={() => setSearch('')}>
                                    <X className="size-3.5" />
                                </InputGroupButton>
                            </InputGroupAddon>
                        )}
                    </InputGroup>
                )}
            </div>

            <TabsContent value="code">{codeContent}</TabsContent>

            {verified && (
                <TabsContent value="read">
                    <ContractReadPanel
                        address={address}
                        view="read"
                        functions={readFunctions}
                        errors={readErrors}
                        rpcUrl={rpcUrl}
                        searchQuery={search}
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
                        searchQuery={search}
                        targetFunc={activeView === 'proxyread' ? func : ''}
                    />
                </TabsContent>
            )}
        </Tabs>
    )
}
