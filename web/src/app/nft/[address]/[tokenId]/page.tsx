import Link from '@/components/Link'
import {notFound} from 'next/navigation'
import ContractPanel from '@/components/ContractPanel'
import CopyBtn from '@/components/CopyBtn'
import {DetailCard, DetailRow, NONE} from '@/components/Detail'
import {BlockLink, EvmAddrLink, EvmTxLink} from '@/components/links'
import NftItemMediaSection from '@/components/NftItemMediaSection'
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
import {chainProps} from '@/lib/chain'
import {datedOrGenesis, tokenProfile} from '@/lib/config'
import {contractData} from '@/lib/contract'
import {isH160} from '@/lib/evm'
import {collectDecodedParamAddresses, uniqueEvmAddresses} from '@/lib/evmLabels'
import {fmtInt, shortHash} from '@/lib/format'
import {blockTime, evmLabels, nftItemDetail, nftItemMeta} from '@/lib/gql'
import {formatNftItemMeta, pageMeta} from '@/lib/metadata'
import {
    NFT_HOLDERS_TIP,
    NFT_HOLDER_TIP,
    NFT_ISSUER_TIP,
    NFT_ISSUING_TIME_TIP,
    NFT_TOKEN_HOLDERS_TIP,
    NFT_TOTAL_SUPPLY_TIP,
    NFT_TRANSFERS_TOTAL_TIP,
    PROXY_KIND,
    nftContractTip,
    nftTokenIdTip,
    parseUint256,
    proxyUpgradeable,
    shortTokenId,
} from '@/lib/nft'
import {nftMetadataConfig} from '@/lib/nftMetadata'
import {paging} from '@/lib/paging'
import {sourcifyIsVerified} from '@/lib/sourcify'
import {hasTokenLinks, TOKEN_LINKS_TIP} from '@/lib/tokenProfile'
import {NftItemInventoryTable} from './tables'

export const dynamic = 'force-dynamic'

export async function generateMetadata(props: PageProps<'/nft/[address]/[tokenId]'>) {
    const {address: rawAddr, tokenId: rawId} = await props.params
    const fallback = `NFT ${shortHash(rawAddr)} #${shortTokenId(rawId)}`
    if (!isH160(rawAddr)) return pageMeta(fallback)
    const tokenId = parseUint256(rawId)
    if (tokenId == null) return pageMeta(fallback)
    try {
        const meta = formatNftItemMeta(await nftItemMeta(rawAddr.toLowerCase(), tokenId))
        if (meta) return meta
    } catch {}
    return pageMeta(fallback)
}

async function NftItemPage(props: PageProps<'/nft/[address]/[tokenId]'>) {
    const {address: rawAddr, tokenId: rawId} = await props.params
    const sp = await props.searchParams
    const tab = String(sp.tab ?? '')
    const pg = paging(sp)

    if (!isH160(rawAddr)) notFound()
    const tokenId = parseUint256(rawId)
    if (tokenId == null) notFound()
    const address = rawAddr.toLowerCase()

    const [chain, data] = await Promise.all([chainProps(), nftItemDetail(address, tokenId, {limit: pg.size, offset: pg.offset})])
    const col = data.nftCollectionById
    const item = data.nftTokenById
    if (!col || !item) notFound()

    const is721 = col.standard === 'ERC721'
    const activeTab = tab === 'inventory' || tab === 'contract' ? tab : 'transfers'
    const deploy = col.deployTx
    const contractDeploy = data.contract
    const deployBlock = deploy?.block.height ?? contractDeploy?.deployBlock ?? null
    const deployer = deploy?.from ?? contractDeploy?.deployer ?? null
    const deployTxId = deploy?.id ?? contractDeploy?.deployTx?.id ?? null
    const deployed = deployBlock != null
    const shownBlock = deployBlock ?? col.firstBlock
    const knownTime = deploy?.timestamp ?? (deployBlock != null ? (contractDeploy?.deployTimestamp ?? null) : null)
    const kind = col.proxyType
    const impls = col.implementations ?? []

    const [contract, checkedVerified, fetchedBlockTime] = await Promise.all([
        activeTab === 'contract' ? contractData(address, impls) : null,
        activeTab !== 'contract' ? sourcifyIsVerified(chain.evmChainId, address) : false,
        knownTime == null ? blockTime(shownBlock) : null,
    ])
    const contractVerified = activeTab === 'contract' ? contract?.lookup.status === 'verified' : checkedVerified
    const shownTime = datedOrGenesis(knownTime ?? fetchedBlockTime, shownBlock, chain.evmChainId)
    const verifiedImpls =
        contract?.lookup.status === 'verified' && contract.lookup.contract.proxyResolution?.isProxy
            ? contract.lookup.contract.proxyResolution.implementations.map(i => i.address)
            : []

    const labelIds = uniqueEvmAddresses(
        [
            deployer,
            item.owner,
            ...impls,
            ...verifiedImpls,
            ...collectDecodedParamAddresses(contract?.constructorArgs?.params),
            ...data.nftTransfers.flatMap(t => [t.from, t.to]),
            ...data.nftBalances.map(b => b.owner),
        ],
        [col.id]
    )
    const fetchedLabels = await evmLabels(labelIds)
    const labelContracts = [col.id, ...fetchedLabels.contracts]

    const baseHref = `/nft/${address}/${tokenId}`
    const {rpcUrl, ipfsGateway} = nftMetadataConfig()
    const profile = tokenProfile(address, chain.evmChainId)
    const transfers = (
        <>
            <Card size="flush">
                <NftTransfersTable rows={data.nftTransfers} view="item" standard={col.standard} />
            </Card>
            <Pager paging={pg} total={item.transferCount} href={`${baseHref}?tab=transfers`} />
        </>
    )

    const balanceTotal = data.nftBalanceCount.totalCount
    const inventory = (
        <>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm text-muted-foreground">
                    A total of <span className="font-medium text-foreground">{fmtInt(balanceTotal)}</span> {balanceTotal === 1 ? 'holder' : 'holders'}
                </p>
            </div>
            <Card size="flush">
                <NftItemInventoryTable rows={data.nftBalances} offset={pg.offset} standard={col.standard} />
            </Card>
            <Pager paging={pg} total={balanceTotal} href={`${baseHref}?tab=inventory`} />
        </>
    )

    const panels: Panel[] = [
        {slug: 'transfers', label: 'Transfers', count: item.transferCount, body: () => transfers},
        {slug: 'inventory', label: 'Inventory', count: item.holderCount, body: () => inventory},
        {slug: 'contract', label: 'Contract', verified: contractVerified, body: () => contract && <ContractPanel address={address} data={contract} />},
    ]
    const tabs = panelTabs(panels, activeTab, s => `${baseHref}?tab=${s}`)

    return (
        <EvmLabelsProvider tokens={fetchedLabels.tokens} contracts={labelContracts}>
            <div>
                <div className="mt-6">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <h1 className="min-w-0 text-lg font-semibold wrap-anywhere">
                            <Link href={`/nft/${col.id}`} className="text-primary hover:underline">
                                <TokenIcon addr={col.id} />
                                {col.name ?? 'NFT Collection'}
                            </Link>
                            {col.symbol && <span className="ml-1.5 text-sm font-normal text-muted-foreground">{col.symbol}</span>}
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
                        Token ID <span className="font-medium text-foreground">#{item.tokenId}</span>
                    </div>
                </div>

                <NftItemMediaSection
                    contract={col.id}
                    tokenId={item.tokenId}
                    standard={col.standard}
                    collectionName={col.name ?? 'NFT Collection'}
                    rpcUrl={rpcUrl}
                    ipfsGateway={ipfsGateway}
                >
                    <DetailCard title="Overview" className="sm:[--detail-label:9rem]">
                        <DetailRow label="Token ID" tip={nftTokenIdTip(col.standard)}>
                            {item.tokenId}
                            <CopyBtn text={item.tokenId} />
                        </DetailRow>
                        {is721 && (
                            <DetailRow label="Holder" tip={NFT_HOLDER_TIP}>
                                {item.owner != null ? (
                                    <>
                                        <EvmAddrLink addr={item.owner} copy={false} />
                                        <CopyBtn text={item.owner} />
                                    </>
                                ) : (
                                    NONE
                                )}
                            </DetailRow>
                        )}
                        <DetailRow label="Holders" tip={is721 ? NFT_HOLDERS_TIP : NFT_TOKEN_HOLDERS_TIP}>
                            {fmtInt(item.holderCount)}
                        </DetailRow>
                        <DetailRow label="Transfers" tip={NFT_TRANSFERS_TOTAL_TIP}>
                            {fmtInt(item.transferCount)}
                        </DetailRow>
                        {!is721 && item.totalSupply != null && (
                            <DetailRow label="Total Supply" tip={NFT_TOTAL_SUPPLY_TIP}>
                                {fmtInt(item.totalSupply)}
                            </DetailRow>
                        )}
                    </DetailCard>
                    <DetailCard title="Basic Info" className="sm:[--detail-label:9rem]">
                        <DetailRow label="Contract" tip={nftContractTip(col.standard)}>
                            <EvmAddrLink addr={col.id} plain contract copy={false} />
                            <CopyBtn text={col.id} />
                        </DetailRow>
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
                </NftItemMediaSection>

                <div className="mt-7">
                    <TabNav aria-label="NFT" items={tabs.items} />
                    <div className="mt-4">{tabs.active.body()}</div>
                </div>
            </div>
        </EvmLabelsProvider>
    )
}

export default withHeads(NftItemPage)
