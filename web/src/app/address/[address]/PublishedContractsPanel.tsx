import Pager from '@/components/Pager'
import {Card} from '@/components/ui/card'
import {EvmLabelsProvider} from '@/components/wellKnown'
import {loadPublishedContractsOrder, type PublishedContractsOrder} from '@/lib/actionFilters'
import type {ChainProps} from '@/lib/chain'
import {datedOrGenesis} from '@/lib/config'
import {evmMappedAccount} from '@/lib/evm'
import {publishedContractsMeta, publishedContractsPage} from '@/lib/gql'
import {paging} from '@/lib/paging'
import {sourcifyContractSummaries, sourcifyVerifiedContracts, type SourcifyVerifiedEntry} from '@/lib/sourcify'
import {PublishedContractsTable, type PublishedContractEntry, type PublishedContractVerification} from './publishedContracts'

function contractsHref(address: string, order: PublishedContractsOrder): string {
    return order === 'asc' ? `/address/${address}?tab=contracts&order=asc` : `/address/${address}?tab=contracts`
}

export default async function PublishedContractsPanel({
    address,
    chain,
    revive,
    sp,
}: {
    address: string
    chain: ChainProps
    revive: boolean
    sp: Record<string, string | string[] | undefined>
}) {
    const {order} = loadPublishedContractsOrder(sp)
    const pg = paging(sp)

    const [page, verifiedList] = await Promise.all([
        publishedContractsPage(address, order, {limit: pg.size, offset: pg.offset}),
        sourcifyVerifiedContracts(chain.evmChainId),
    ])

    const ids = page.rows.map(r => r.id.toLowerCase())
    const fallbackByAddr = new Map(ids.map(id => [id, evmMappedAccount(id, revive)]))
    const missingHeights = [
        ...new Set(
            page.rows
                .filter(r => r.deployTimestamp == null && r.deployBlock != null)
                .map(r => r.deployBlock!)
        ),
    ]

    const verifiedByAddr = new Map<string, SourcifyVerifiedEntry>()
    if (verifiedList.status === 'ok') {
        for (const entry of verifiedList.entries) verifiedByAddr.set(entry.address, entry)
    }
    const pageVerifiedEntries = ids.map(id => verifiedByAddr.get(id)).filter((e): e is SourcifyVerifiedEntry => e != null)

    const [meta, summaries] = await Promise.all([
        publishedContractsMeta(ids, [...fallbackByAddr.values()], revive, missingHeights),
        sourcifyContractSummaries(chain.evmChainId, pageVerifiedEntries),
    ])

    const tokenById = new Map(meta.tokens.map(t => [t.id.toLowerCase(), t]))
    const txCountById = new Map(meta.evmAddresses.map(a => [a.id.toLowerCase(), a.txCount]))
    const mappedBalByEvm = new Map(
        meta.mapped.filter(a => a.evmAddress != null).map(a => [a.evmAddress!.toLowerCase(), a.balance])
    )
    const fallbackBalById = new Map(meta.fallback.map(a => [a.id.toLowerCase(), a.balance]))
    const blockTimeByHeight = new Map(meta.blocks.map(b => [b.height, b.timestamp]))

    const rows: PublishedContractEntry[] = page.rows.map(r => {
        const id = r.id.toLowerCase()
        const fallbackId = fallbackByAddr.get(id)!
        const balance = (revive ? mappedBalByEvm.get(id) : undefined) ?? fallbackBalById.get(fallbackId) ?? '0'
        const rawTs = r.deployTimestamp ?? (r.deployBlock != null ? (blockTimeByHeight.get(r.deployBlock) ?? null) : null)
        const deployTimestamp = r.deployBlock != null ? datedOrGenesis(rawTs, r.deployBlock, chain.evmChainId) : rawTs

        let verification: PublishedContractVerification
        if (verifiedList.status === 'unavailable') {
            verification = {status: 'unavailable', reason: verifiedList.reason}
        } else {
            const hit = verifiedByAddr.get(id)
            verification = hit
                ? {status: 'verified', match: hit.match, verifiedAt: hit.verifiedAt, summary: summaries.get(id) ?? null}
                : {status: 'unverified'}
        }

        return {
            id,
            deployTimestamp,
            token: tokenById.get(id) ?? null,
            balance,
            txCount: txCountById.get(id) ?? 0,
            verification,
        }
    })

    const currentHref = contractsHref(address, order)
    const sortHref = contractsHref(address, order === 'desc' ? 'asc' : 'desc')

    return (
        <EvmLabelsProvider tokens={meta.tokens} contracts={ids}>
            <Card size="flush">
                <PublishedContractsTable rows={rows} chain={chain} order={order} sortHref={sortHref} />
            </Card>
            <Pager paging={pg} total={page.conn.totalCount} href={currentHref} />
        </EvmLabelsProvider>
    )
}
