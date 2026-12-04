import Pager from '@/components/Pager'
import {FilterSelect} from '@/components/pills'
import {Card} from '@/components/ui/card'
import {EvmLabelsProvider} from '@/components/wellKnown'
import {contractEventsFiltersUrl, loadContractEventsFilters, parseBlockFilter} from '@/lib/actionFilters'
import type {ChainProps} from '@/lib/chain'
import {datedOrGenesis} from '@/lib/config'
import {isH256} from '@/lib/evm'
import {extractAbiEvents} from '@/lib/evmAbi'
import type {EvmTxMethod} from '@/lib/evmCallData'
import {decodeContractLogs, decodeEvmTxMethods, resolveContractEventTypes} from '@/lib/evmDecode'
import {collectDecodedLogAddresses, uniqueEvmAddresses} from '@/lib/evmLabels'
import {shortHash} from '@/lib/format'
import {contractEventsPage, contractEventTopics, contractTokens} from '@/lib/gql'
import {paging} from '@/lib/paging'
import {sourcifyAbi} from '@/lib/sourcify'
import {ContractEventsBlockInput, ContractEventsTable, type ContractEventRow} from './events'

const ANONYMOUS = 'anonymous'

export default async function ContractEventsPanel({
    address,
    chain,
    totalLogCount,
    sp,
}: {
    address: string
    chain: ChainProps
    totalLogCount: number
    sp: Record<string, string | string[] | undefined>
}) {
    const raw = loadContractEventsFilters(sp)
    const pg = paging(sp)
    const blockFilter = parseBlockFilter(raw.block)
    const rawEvent = raw.event.trim().toLowerCase()
    const eventValue = rawEvent === ANONYMOUS ? ANONYMOUS : isH256(rawEvent) ? rawEvent : ''
    const filtered = !!eventValue || !!raw.block.trim()

    const [discovered, selfAbi] = await Promise.all([
        contractEventTopics(address, totalLogCount),
        sourcifyAbi(chain.evmChainId, address),
    ])

    const abiTopics = selfAbi ? extractAbiEvents(selfAbi).map(e => e.topic0) : []
    const optionTopicSet = new Set<string>([...abiTopics, ...discovered.topics])
    if (eventValue && eventValue !== ANONYMOUS) optionTopicSet.add(eventValue)
    const optionTopics = [...optionTopicSet]
    const includeAnonymous = discovered.hasAnonymous || eventValue === ANONYMOUS

    const [page, resolved] = await Promise.all([
        blockFilter.invalid
            ? Promise.resolve({
                  rows: [],
                  total: 0,
                  all: 0,
                  counts: Object.fromEntries(optionTopics.map(t => [t, 0])),
                  anonCount: 0,
              })
            : contractEventsPage(
                  address,
                  pg.size,
                  pg.offset,
                  {
                      topic0: eventValue && eventValue !== ANONYMOUS ? eventValue : null,
                      anonymous: eventValue === ANONYMOUS,
                      block: blockFilter.height,
                  },
                  optionTopics,
                  includeAnonymous
              ),
        resolveContractEventTypes(selfAbi, optionTopics),
    ])

    const uniqueTxs = [
        ...new Map(
            page.rows
                .filter((r): r is typeof r & {transaction: NonNullable<typeof r.transaction>} => r.transaction != null)
                .map(r => [r.transaction.id, r.transaction])
        ).values(),
    ]

    const [decodedLogs, methods] = await Promise.all([
        decodeContractLogs(
            selfAbi,
            page.rows.map(r => ({id: r.id, logIndex: r.logIndex, address: r.address, topics: r.topics, data: r.data})),
            resolved.fourByteEvents
        ),
        uniqueTxs.length > 0 ? decodeEvmTxMethods(chain.evmChainId, address, true, uniqueTxs) : Promise.resolve<Record<string, EvmTxMethod>>({}),
    ])
    const labelTokens = await contractTokens(uniqueEvmAddresses(collectDecodedLogAddresses(decodedLogs), [chain.nativeErc20]))

    const rows: ContractEventRow[] = page.rows.map((r, i) => ({
        id: r.id,
        logIndex: r.logIndex,
        blockHeight: r.block.height,
        timestamp: datedOrGenesis(r.block.timestamp, r.block.height, chain.evmChainId),
        txHash: r.transaction?.id ?? null,
        extrinsic: r.extrinsic,
        method: r.transaction ? methods[r.transaction.id] : undefined,
        log: decodedLogs[i],
    }))

    // include a short topic0 suffix when overloaded events share the same name,
    // keeping Dropdown's trailing count intact
    const nameFreq = new Map<string, number>()
    for (const topic0 of optionTopics) {
        const name = resolved.types.get(topic0)?.name
        if (name) nameFreq.set(name, (nameFreq.get(name) ?? 0) + 1)
    }

    const labelOf = (v: string) => {
        if (v === ANONYMOUS) return 'Anonymous'
        const name = resolved.types.get(v)?.name
        if (!name) return shortHash(v)
        return (nameFreq.get(name) ?? 0) > 1 ? `${name} (${shortHash(v)})` : name
    }

    const counts: Record<string, number> = {...page.counts}
    if (includeAnonymous) counts[ANONYMOUS] = page.anonCount

    const optionValues = [...optionTopics, ...(includeAnonymous ? [ANONYMOUS] : [])].sort((a, b) => {
        const diff = (counts[b] ?? 0) - (counts[a] ?? 0)
        return diff !== 0 ? diff : labelOf(a).localeCompare(labelOf(b))
    })

    const href = (patch: {event?: string; block?: string}) =>
        contractEventsFiltersUrl(`/address/${address}`, {
            tab: 'events',
            event: (patch.event ?? eventValue) || null,
            block: (patch.block ?? raw.block.trim()) || null,
        })

    const showFilterBar = totalLogCount > 0 || optionValues.length > 0 || filtered

    return (
        <>
            {showFilterBar && (
                <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
                    {optionValues.length > 0 ? (
                        <FilterSelect
                            label="Event"
                            values={optionValues}
                            counts={counts}
                            allCount={page.all}
                            labelOf={labelOf}
                            value={eventValue}
                            href={v => href({event: v})}
                        />
                    ) : (
                        <div />
                    )}
                    <ContractEventsBlockInput />
                </div>
            )}
            <Card size="flush">
                <EvmLabelsProvider tokens={labelTokens}>
                    <ContractEventsTable rows={rows} address={address} chain={chain} filtered={filtered} />
                </EvmLabelsProvider>
            </Card>
            <Pager paging={pg} total={page.total} href={href({})} />
        </>
    )
}
