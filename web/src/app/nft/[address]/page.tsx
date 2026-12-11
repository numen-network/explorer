import Link from '@/components/Link'
import {notFound} from 'next/navigation'
import {AddrMark} from '@/components/addrHot'
import {ContractMark} from '@/components/ContractMark'
import ContractPanel from '@/components/ContractPanel'
import CopyBtn from '@/components/CopyBtn'
import {DetailCard, DetailRow, NONE} from '@/components/Detail'
import HolderDistribution from '@/components/HolderDistribution'
import HolderSearchInput from '@/components/HolderSearchInput'
import {BlockLink, EvmAddrLink, EvmTxLink} from '@/components/links'
import NftInventoryPanel from '@/components/NftInventoryPanel'
import {NftTransfersTable} from '@/components/NftTransfersTable'
import Pager from '@/components/Pager'
import {TabNav, panelTabs, type Panel} from '@/components/Tabs'
import {TimeCell} from '@/components/TimeCell'
import TokenIcon from '@/components/TokenIcon'
import TokenLinks from '@/components/TokenLinks'
import {Badge} from '@/components/ui/badge'
import {Card} from '@/components/ui/card'
import {EvmLabelsProvider} from '@/components/wellKnown'
import {withHeads} from '@/components/withHeads'
import YesterdayTransfers from '@/components/YesterdayTransfers'
import {loadNftInventoryFilters, loadSearch, type NftInventoryOrder} from '@/lib/actionFilters'
import {chainDbHead, chainProps} from '@/lib/chain'
import {datedOrGenesis, tokenProfile} from '@/lib/config'
import {contractData} from '@/lib/contract'
import {isH160} from '@/lib/evm'
import {collectDecodedParamAddresses, uniqueEvmAddresses} from '@/lib/evmLabels'
import {fmtInt, shortHash} from '@/lib/format'
import {
    blockTime,
    evmLabels,
    nftCollectionDetail,
    nftCollectionHolderBalances,
    nftCollectionHolders,
    nftCollectionInventory,
    nftCollectionMeta,
    nftCollectionTransfers,
    nftHolderLookup,
} from '@/lib/gql'
import {formatNftCollectionMeta, pageMeta} from '@/lib/metadata'
import {
    NFT_HOLDERS_TIP,
    NFT_ISSUER_TIP,
    NFT_ISSUING_TIME_TIP,
    NFT_TOKEN_IDS_TIP,
    NFT_TOTAL_SUPPLY_TIP,
    NFT_TRANSFERS_TOTAL_TIP,
    NFT_TRANSFERS_YESTERDAY_TIP,
    PROXY_KIND,
    parseNftInventorySearch,
    proxyUpgradeable,
    utcYesterdayWindows,
} from '@/lib/nft'
import {nftMetadataConfig} from '@/lib/nftMetadata'
import {paging} from '@/lib/paging'
import {sourcifyIsVerified} from '@/lib/sourcify'
import {hasTokenLinks, TOKEN_LINKS_TIP} from '@/lib/tokenProfile'
import {NftHoldersTable} from './tables'

export const dynamic = 'force-dynamic'

export async function generateMetadata(props: PageProps<'/nft/[address]'>) {
    const {address: raw} = await props.params
    const fallback = `NFT ${shortHash(raw)}`
    if (!isH160(raw)) return pageMeta(fallback)
    try {
        const [chain, {nftCollectionById}] = await Promise.all([chainProps(), nftCollectionMeta(raw.toLowerCase())])
        if (nftCollectionById) return formatNftCollectionMeta(nftCollectionById, chain)
    } catch {}
    return pageMeta(fallback)
}

function holdersHref(address: string, q: string) {
    const qs = new URLSearchParams({tab: 'holders'})
    if (q) qs.set('q', q)
    return `/nft/${address}?${qs}`
}

async function NftCollectionPage(props: PageProps<'/nft/[address]'>) {
    const {address: raw} = await props.params
    const sp = await props.searchParams
    const tab = String(sp.tab ?? '')
    const pg = paging(sp)
    if (!isH160(raw)) notFound()
    const address = raw.toLowerCase()

    const [chain, head] = await Promise.all([chainProps(), chainDbHead()])
    const dayWindow = utcYesterdayWindows(head.timestamp)
    const detail = await nftCollectionDetail(address, dayWindow)
    const col = detail.nftCollectionById
    if (!col) notFound()

    const is721 = col.standard === 'ERC721'
    const activeTab = tab === 'holders' || tab === 'inventory' || tab === 'contract' ? tab : 'transfers'
    const deploy = col.deployTx
    const contractDeploy = detail.contract
    const deployBlock = deploy?.block.height ?? contractDeploy?.deployBlock ?? null
    const deployer = deploy?.from ?? contractDeploy?.deployer ?? null
    const deployTxId = deploy?.id ?? contractDeploy?.deployTx?.id ?? null
    const deployed = deployBlock != null
    const shownBlock = deployBlock ?? col.firstBlock
    const knownTime = deploy?.timestamp ?? (deployBlock != null ? (contractDeploy?.deployTimestamp ?? null) : null)
    const kind = col.proxyType
    const impls = col.implementations ?? []
    const effectiveSupply = is721 ? (col.totalSupply ?? (col.tokenCount > 0 ? String(col.tokenCount) : null)) : null

    const holderQuery = activeTab === 'holders' ? loadSearch(sp).q.trim() : ''
    const holderLookupAddr = holderQuery && isH160(holderQuery) ? holderQuery.toLowerCase() : null
    const invFilters = activeTab === 'inventory' ? loadNftInventoryFilters(sp) : {q: '', order: 'desc' as NftInventoryOrder}
    const invQuery = invFilters.q.trim()
    const invSearch = activeTab === 'inventory' ? parseNftInventorySearch(invQuery, col.standard) : {kind: 'empty' as const}

    const [transfersData, holdersData, holderLookup, topHolders, inventoryData, contract, checkedVerified, fetchedBlockTime] = await Promise.all([
        activeTab === 'transfers' ? nftCollectionTransfers(address, {limit: pg.size, offset: pg.offset}) : null,
        activeTab === 'holders' && !holderQuery ? nftCollectionHolders(address, col.standard, {limit: pg.size, offset: pg.offset}) : null,
        holderLookupAddr ? nftHolderLookup(address, col.standard, holderLookupAddr) : null,
        activeTab === 'holders' && is721 && col.holderCount > 0 && effectiveSupply != null && BigInt(effectiveSupply) > 0n
            ? nftCollectionHolderBalances(address)
            : null,
        activeTab === 'inventory' && invSearch.kind !== 'invalid'
            ? nftCollectionInventory(
                  address,
                  invFilters.order,
                  {limit: pg.size, offset: pg.offset},
                  invSearch.kind === 'owner' ? {owner: invSearch.owner} : invSearch.kind === 'tokenId' ? {tokenId: invSearch.tokenId} : {}
              )
            : null,
        activeTab === 'contract' ? contractData(address, impls) : null,
        activeTab !== 'contract' ? sourcifyIsVerified(chain.evmChainId, address) : false,
        knownTime == null ? blockTime(shownBlock) : null,
    ])
    const contractVerified = activeTab === 'contract' ? contract?.lookup.status === 'verified' : checkedVerified

    const holderRows = holderQuery
        ? holderLookup
            ? [{...holderLookup.holder, rank: holderLookup.rank}]
            : []
        : (holdersData?.nftHolders ?? [])
    const holderTotal = holderQuery ? holderRows.length : (holdersData?.conn.totalCount ?? col.holderCount)

    const shownTime = datedOrGenesis(knownTime ?? fetchedBlockTime, shownBlock, chain.evmChainId)
    const verifiedImpls =
        contract?.lookup.status === 'verified' && contract.lookup.contract.proxyResolution?.isProxy
            ? contract.lookup.contract.proxyResolution.implementations.map(i => i.address)
            : []

    const labelIds = uniqueEvmAddresses(
        [
            deployer,
            ...impls,
            ...verifiedImpls,
            ...collectDecodedParamAddresses(contract?.constructorArgs?.params),
            ...(transfersData?.nftTransfers.flatMap(t => [t.from, t.to]) ?? []),
            ...holderRows.map(h => h.address),
            ...(inventoryData?.nftTokens.map(t => t.owner) ?? []),
        ],
        [col.id]
    )
    const fetchedLabels = await evmLabels(labelIds)
    const labelContracts = [col.id, ...fetchedLabels.contracts]

    const yesterdayTransfers = detail.yesterdayTransfers?.totalCount ?? null
    const dayBeforeTransfers = detail.dayBeforeTransfers?.totalCount ?? null
    const profile = tokenProfile(address, chain.evmChainId)

    const transfers = (
        <>
            <Card size="flush">
                <NftTransfersTable rows={transfersData?.nftTransfers ?? []} view="collection" standard={col.standard} />
            </Card>
            <Pager paging={pg} total={col.transferCount} href={`/nft/${address}?tab=transfers`} />
        </>
    )

    const holders = (
        <div className="flex flex-col gap-3">
            {topHolders && effectiveSupply && (
                <HolderDistribution
                    balances={topHolders.nftHolders.map(h => ({balance: h.balance ?? String(h.tokenTypeCount)}))}
                    holderCount={col.holderCount}
                    totalSupply={effectiveSupply}
                    decimals={0}
                />
            )}
            <div>
                <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
                    <p className="flex min-h-8 items-center text-sm text-muted-foreground">
                        <span>
                            A total of <span className="font-medium text-foreground">{fmtInt(holderTotal)}</span> {holderTotal === 1 ? 'holder' : 'holders'}
                        </span>
                    </p>
                    <HolderSearchInput placeholder="Search by Token Holder" />
                </div>
                <Card size="flush">
                    <NftHoldersTable rows={holderRows} offset={pg.offset} standard={col.standard} supply={effectiveSupply} />
                </Card>
                <Pager paging={pg} total={holderTotal} href={holdersHref(address, holderQuery)} />
            </div>
        </div>
    )

    const invRows = inventoryData?.nftTokens ?? []
    const invTotal = invSearch.kind === 'invalid' ? 0 : (inventoryData?.conn.totalCount ?? col.tokenCount)
    const invEmpty =
        invSearch.kind === 'invalid'
            ? is721
                ? 'Please enter a valid Token Holder or Token ID.'
                : 'Please enter a valid Token ID.'
            : invQuery
              ? 'No matching token IDs.'
              : 'No token IDs held.'
    const {rpcUrl, ipfsGateway} = nftMetadataConfig()

    const inventory = (
        <NftInventoryPanel
            collection={address}
            standard={col.standard}
            rows={invRows}
            total={invTotal}
            paging={pg}
            order={invFilters.order}
            query={invQuery}
            empty={invEmpty}
            rpcUrl={rpcUrl}
            ipfsGateway={ipfsGateway}
        />
    )

    const panels: Panel[] = [
        {slug: 'transfers', label: 'Transfers', count: col.transferCount, body: () => transfers},
        {slug: 'holders', label: 'Holders', count: col.holderCount, body: () => holders},
        {slug: 'inventory', label: 'Inventory', count: col.tokenCount, body: () => inventory},
        {slug: 'contract', label: 'Contract', verified: contractVerified, body: () => contract && <ContractPanel address={address} data={contract} />},
    ]
    const tabs = panelTabs(panels, activeTab, s => `/nft/${address}?tab=${s}`)

    return (
        <EvmLabelsProvider tokens={fetchedLabels.tokens} contracts={labelContracts}>
            <div>
                <div className="mt-6 flex items-start gap-3.5">
                    {profile?.logo && <TokenIcon addr={col.id} size="lg" />}
                    <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <h1 className="min-w-0 text-lg font-semibold wrap-anywhere">
                                {col.name ?? 'NFT Collection'}{' '}
                                {col.symbol && <span className="text-sm font-normal text-muted-foreground">{col.symbol}</span>}
                            </h1>
                            <Badge variant="idle" className="font-normal">
                                {col.standard}
                            </Badge>
                            {kind && (
                                <Badge variant="idle" className="font-normal">
                                    Proxy
                                </Badge>
                            )}
                        </div>
                        <div className="mt-1 font-mono text-[13px] break-all text-muted-foreground">
                            <ContractMark size="lg" inline />
                            {'\u00a0'}
                            <AddrMark addr={col.id} className="ml-0" render={<Link href={`/address/${col.id}`} className="text-primary hover:underline" />}>
                                {col.id}
                            </AddrMark>
                            <CopyBtn text={col.id} />
                        </div>
                        {profile?.description && <p className="mt-2 max-w-[72ch] text-sm leading-[22px] text-muted-foreground">{profile.description}</p>}
                    </div>
                </div>

                <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
                    <DetailCard title="Overview" className="sm:[--detail-label:11.5rem]">
                        {is721 && (
                            <DetailRow label="Total Supply" tip={NFT_TOTAL_SUPPLY_TIP}>
                                {col.totalSupply != null ? fmtInt(col.totalSupply) : NONE}
                            </DetailRow>
                        )}
                        <DetailRow label="Token IDs" tip={NFT_TOKEN_IDS_TIP}>
                            {fmtInt(col.tokenCount)}
                        </DetailRow>
                        <DetailRow label="Holders" tip={NFT_HOLDERS_TIP}>
                            {fmtInt(col.holderCount)}
                        </DetailRow>
                        <DetailRow label="Transfers (Total)" tip={NFT_TRANSFERS_TOTAL_TIP}>
                            {fmtInt(col.transferCount)}
                        </DetailRow>
                        <DetailRow label="Transfers (Yesterday)" tip={NFT_TRANSFERS_YESTERDAY_TIP}>
                            <YesterdayTransfers count={yesterdayTransfers} prev={dayBeforeTransfers} />
                        </DetailRow>
                    </DetailCard>
                    <DetailCard title="Basic Info" className="sm:[--detail-label:9rem]">
                        {deployer != null && (
                            <DetailRow label="Issuer" tip={NFT_ISSUER_TIP}>
                                <EvmAddrLink addr={deployer} />
                            </DetailRow>
                        )}
                        <DetailRow label={deployed ? 'Issuing Time' : 'First Seen'} tip={deployed ? NFT_ISSUING_TIME_TIP : undefined}>
                            <span className="inline-flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                                <BlockLink height={shownBlock} />
                                {shownTime != null && (
                                    <span className="min-w-0 text-muted-foreground">
                                        <TimeCell iso={shownTime} cycle />
                                    </span>
                                )}
                            </span>
                        </DetailRow>
                        {deployTxId != null && (
                            <DetailRow label="Creation Tx">
                                <EvmTxLink hash={deployTxId} />
                            </DetailRow>
                        )}
                        {kind && (
                            <DetailRow label="Implementation">
                                <span className="inline-flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                                    {impls.length === 1 ? <EvmAddrLink addr={impls[0]} /> : <span>{`${fmtInt(impls.length)} facets`}</span>}
                                    <span className="text-xs text-muted-foreground">
                                        {PROXY_KIND[kind] ?? kind} · {proxyUpgradeable(kind)}
                                    </span>
                                </span>
                            </DetailRow>
                        )}
                        {hasTokenLinks(profile?.links) && (
                            <DetailRow label="Links" tip={TOKEN_LINKS_TIP}>
                                <TokenLinks links={profile?.links} />
                            </DetailRow>
                        )}
                    </DetailCard>
                </div>

                <div className="mt-7">
                    <TabNav aria-label="NFT Collection" items={tabs.items} />
                    <div className="mt-4">{tabs.active.body()}</div>
                </div>
            </div>
        </EvmLabelsProvider>
    )
}

export default withHeads(NftCollectionPage)
