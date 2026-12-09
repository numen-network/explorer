import type {ReactNode} from 'react'
import Link from '@/components/Link'
import {notFound} from 'next/navigation'
import ApprovalsPanel from '@/components/ApprovalsPanel'
import CallingOverviewCard from '@/components/CallingOverviewCard'
import ContractAnalysis from '@/components/ContractAnalysis'
import {ContractMark} from '@/components/ContractMark'
import ContractPanel from '@/components/ContractPanel'
import ContractTags from '@/components/ContractTags'
import CopyBtn from '@/components/CopyBtn'
import {DetailCard, DetailRow, NONE} from '@/components/Detail'
import DotRow from '@/components/DotRow'
import HoldingsTable from '@/components/HoldingsTable'
import Pager from '@/components/Pager'
import {AddrMark} from '@/components/addrHot'
import {TabNav, panelTabs, type Panel} from '@/components/Tabs'
import {TimeCell} from '@/components/TimeCell'
import {Tip} from '@/components/Tip'
import PairBadge from '@/components/PairBadge'
import TokenIcon from '@/components/TokenIcon'
import TokenTransfersPanel, {type TokenTransfersFilter} from '@/components/TokenTransfersPanel'
import {BlockLink, EvmAddrLink, Jump} from '@/components/links'
import NumenOnlyBadge from '@/components/NumenOnlyBadge'
import {Badge} from '@/components/ui/badge'
import {Card} from '@/components/ui/card'
import {EvmLabelsProvider} from '@/components/wellKnown'
import {chainDbHead, chainProps} from '@/lib/chain'
import {datedOrGenesis, tokenProfile, wellKnownAccount} from '@/lib/config'
import {contractData} from '@/lib/contract'
import {aggregateMethodDistribution, aggregateTopCallers, callingOverviewWindow} from '@/lib/contractAnalysis'
import {evmMappedAccount, isH160, isRevivePaddedAccount} from '@/lib/evm'
import {decodeEvmTxMethods, resolveContractMethods} from '@/lib/evmDecode'
import {collectDecodedParamAddresses, resolveEvmLabel, uniqueEvmAddresses} from '@/lib/evmLabels'
import {blockTimes, contractCallingOverview, evmAddressData, evmAddressMeta, evmLabels} from '@/lib/gql'
import {formatEvmAddressMeta, pageMeta} from '@/lib/metadata'
import {fmtBalance, fmtCount, fmtInt, shortHash} from '@/lib/format'
import {paging} from '@/lib/paging'
import {loadRuntimes, runsRevive, runtimePrecompiles} from '@/lib/runtime'
import {sourcifyAbi, sourcifyIsVerified} from '@/lib/sourcify'
import {ss58Encode} from '@/lib/ss58'
import {OFFICIAL_WEBSITE_TIP, safeWebUrl} from '@/lib/tokenProfile'
import {EvmTxsTable} from './tables'
import ContractEventsPanel from './ContractEventsPanel'
import PublishedContractsPanel from './PublishedContractsPanel'
import {withHeads} from '@/components/withHeads'

export const dynamic = 'force-dynamic'

const TX_COUNT_TIP = 'The number of transactions related to this address, including transactions initiated, received, or created by it.'
const DEPLOY_INFO_TIP = "Displays the contract's deployer address, deployment block, deployment time, and the deployment transaction"
const CONTRACT_BALANCE_TIP = "Balance held by this contract's mapped substrate account"
const ACCOUNT_BALANCE_TIP = 'Balance of the mapped substrate account'
const CONTRACT_ACTIVITY_TIP = 'Latest block in which this contract was called'
const ACCOUNT_ACTIVITY_TIP = 'Latest block in which this address sent an EVM transaction'
const ACTIVE_DAYS_TIP = 'Total days with contract calls, based on UTC time'

function BlockAt({height, iso}: {height: number; iso: string | null}) {
    return (
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
            <BlockLink height={height} />
            {iso != null && (
                <span className="min-w-0 text-muted-foreground">
                    <TimeCell iso={iso} cycle />
                </span>
            )}
        </div>
    )
}

export async function generateMetadata(props: PageProps<'/address/[address]'>) {
    const {address: raw} = await props.params
    const fallback = `EVM ${shortHash(raw)}`
    if (!isH160(raw)) return pageMeta(fallback)
    const address = raw.toLowerCase()
    try {
        const [chain, head] = await Promise.all([chainProps(), chainDbHead(), loadRuntimes()])
        const revive = runsRevive(head.specVersion)
        const data = await evmAddressMeta(address, evmMappedAccount(address, revive))
        return formatEvmAddressMeta(address, data, revive, chain, runtimePrecompiles())
    } catch {
        return pageMeta(fallback)
    }
}

async function EvmAddressPage(props: PageProps<'/address/[address]'>) {
    const {address: raw} = await props.params
    const sp = await props.searchParams
    const tab = String(sp.tab ?? '')
    if (!isH160(raw)) notFound()
    const address = raw.toLowerCase()
    const pg = paging(sp)
    const [chain, head] = await Promise.all([chainProps(), chainDbHead(), loadRuntimes()])
    const revive = runsRevive(head.specVersion)
    const fallbackHex = evmMappedAccount(address, revive)
    const data = await evmAddressData(address, fallbackHex, {limit: pg.size, offset: pg.offset})
    const mappedAccount = revive ? (data.mapped[0] ?? data.fallback) : data.fallback
    const owner = revive ? data.mapped[0]?.id : undefined
    const numenOnly = owner != null && !isRevivePaddedAccount(owner)
    const mapped = ss58Encode(owner ?? fallbackHex, chain.ss58)
    const contractInfo = data.contract
    const isContract = data.evmAddress?.isContract || contractInfo != null || data.asToken != null || data.asNft != null || data.logCount.totalCount > 0
    const known = wellKnownAccount(address, chain.evmChainId)
    const profile = data.asToken || data.asNft ? tokenProfile(address, chain.evmChainId) : null
    const knownSite = known && !known.project ? safeWebUrl(known.website) : null
    const description = known?.description ?? profile?.description ?? null
    const headerLabel =
        !known && !data.asToken && !data.asNft
            ? resolveEvmLabel(address, {evmChainId: chain.evmChainId, nativeErc20: chain.nativeErc20, symbol: chain.symbol, precompiles: runtimePrecompiles()})
            : null

    const deployBlock =
        contractInfo?.deployBlock ?? data.asToken?.deployTx?.block.height ?? data.asNft?.deployTx?.block.height ?? data.evmAddress?.deployTx?.block.height ?? null
    const deployer = contractInfo?.deployer ?? data.asToken?.deployTx?.from ?? data.asNft?.deployTx?.from ?? data.evmAddress?.creator ?? null
    const deployTx = contractInfo?.deployTx?.id ?? data.asToken?.deployTx?.id ?? data.asNft?.deployTx?.id ?? data.evmAddress?.deployTx?.id ?? null
    const hasDeployment = isContract && (deployer != null || deployBlock != null || deployTx != null)

    const firstSeenBlock = data.evmAddress?.firstSeenBlock ?? null
    const showFirstSeen = !hasDeployment || (firstSeenBlock != null && firstSeenBlock !== deployBlock)
    const lastActiveBlock = isContract ? (contractInfo?.lastCallBlock ?? null) : (data.evmAddress?.lastActiveBlock ?? null)

    const missingHeights: number[] = []
    if (hasDeployment && deployBlock != null && contractInfo?.deployTimestamp == null) missingHeights.push(deployBlock)
    if (showFirstSeen && firstSeenBlock != null && (firstSeenBlock !== deployBlock || contractInfo?.deployTimestamp == null)) {
        missingHeights.push(firstSeenBlock)
    }
    if (lastActiveBlock != null && !(isContract && contractInfo?.lastCallTimestamp != null)) missingHeights.push(lastActiveBlock)

    const hasPublished = data.publishedCount.totalCount > 0
    const hasApprovals = data.approvalCount.totalCount > 0 || data.approvalEventCount.totalCount > 0
    const showTxs =
        tab !== 'transfers' &&
        !(tab === 'holdings' && data.holdingCount.totalCount > 0) &&
        !(tab === 'approvals' && hasApprovals) &&
        !(tab === 'contract' && isContract) &&
        !(tab === 'events' && isContract) &&
        !(tab === 'analysis' && isContract) &&
        !(tab === 'contracts' && hasPublished)
    const overviewWin = isContract ? callingOverviewWindow(head) : null
    const baseLabelIds = uniqueEvmAddresses(
        [deployer, ...(showTxs ? data.txs.flatMap(t => [t.from, t.to, t.contractAddress]) : [])],
        [data.asToken?.id]
    )
    const [contract, checkedVerified, methods, times, baseLabels, overviewData] = await Promise.all([
        isContract && tab === 'contract' ? contractData(address, data.asToken?.implementations ?? data.asNft?.implementations ?? []) : Promise.resolve(null),
        isContract && tab !== 'contract' ? sourcifyIsVerified(chain.evmChainId, address) : Promise.resolve(false),
        showTxs ? decodeEvmTxMethods(chain.evmChainId, address, isContract, data.txs) : Promise.resolve({}),
        blockTimes(missingHeights),
        evmLabels(baseLabelIds),
        overviewWin ? contractCallingOverview(address, overviewWin.since, overviewWin.until) : Promise.resolve({methods: [], callers: []}),
    ])
    const contractVerified = tab === 'contract' ? contract?.lookup.status === 'verified' : checkedVerified
    const overviewSelectors = [...new Set(overviewData.methods.flatMap(r => (r.selector ? [r.selector] : [])))]
    const resolvedMethods =
        overviewSelectors.length > 0
            ? await resolveContractMethods(
                  contract?.lookup.status === 'verified' ? contract.lookup.contract.abi : await sourcifyAbi(chain.evmChainId, address),
                  overviewSelectors
              )
            : new Map()
    const methodDist = aggregateMethodDistribution(overviewData.methods, resolvedMethods)
    const topCallers = aggregateTopCallers(overviewData.callers, methodDist.totalCalls)
    const verifiedImpls =
        contract?.lookup.status === 'verified' && contract.lookup.contract.proxyResolution?.isProxy
            ? contract.lookup.contract.proxyResolution.implementations.map(i => i.address)
            : []
    const implIds = uniqueEvmAddresses(
        [
            ...(contract?.proxyRead?.implementations ?? []),
            ...verifiedImpls,
            ...collectDecodedParamAddresses(contract?.constructorArgs?.params),
            ...topCallers.items.map(c => c.caller),
        ],
        [data.asToken?.id, ...baseLabelIds]
    )
    const implLabels = await evmLabels(implIds)
    const labelTokens = [...(data.asToken ? [data.asToken] : []), ...baseLabels.tokens, ...implLabels.tokens]
    const labelContracts = [...baseLabels.contracts, ...implLabels.contracts, ...(isContract ? [address] : []), ...data.holdings.map(h => h.token.id)]

    const timeAt = (height: number, knownTs?: string | null) => datedOrGenesis(knownTs ?? times.get(height) ?? null, height, chain.evmChainId)
    const deployTime = deployBlock != null ? timeAt(deployBlock, contractInfo?.deployTimestamp) : null
    const firstSeenTime = firstSeenBlock != null ? timeAt(firstSeenBlock, firstSeenBlock === deployBlock ? contractInfo?.deployTimestamp : null) : null
    const lastActiveTime = lastActiveBlock != null ? timeAt(lastActiveBlock, isContract ? contractInfo?.lastCallTimestamp : null) : null

    const deploymentParts: ReactNode[] = []
    if (deployer != null) deploymentParts.push(<EvmAddrLink key="deployer" addr={deployer} />)
    if (deployBlock != null) {
        deploymentParts.push(
            <span key="block" className="inline-flex min-w-0 flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                <BlockLink height={deployBlock} />
                {deployTime != null && (
                    <span className="min-w-0 text-muted-foreground">
                        <TimeCell iso={deployTime} cycle />
                    </span>
                )}
            </span>
        )
    }
    if (deployTx != null) {
        deploymentParts.push(
            <Tip key="tx" text={deployTx}>
                <Link href={`/tx/${deployTx}`} className="whitespace-nowrap text-primary hover:underline">
                    Transaction Details
                </Link>
            </Tip>
        )
    }

    const txs = (
        <>
            <Card size="flush">
                <EvmTxsTable rows={data.txs} addr={address} chain={chain} methods={methods} />
            </Card>
            <Pager paging={pg} total={data.txCount.totalCount} href={`/address/${address}?tab=txs`} />
        </>
    )

    const holdings = (
        <>
            <Card size="flush">
                <HoldingsTable rows={data.holdings} />
            </Card>
            <Pager paging={pg} total={data.holdingCount.totalCount} href={`/address/${address}?tab=holdings`} />
        </>
    )

    const transfersHref = ({dir, hide}: TokenTransfersFilter) => {
        const q = new URLSearchParams({tab: 'transfers'})
        if (dir) q.set('dir', dir)
        if (hide) q.set('hide', hide)
        return `/address/${address}?${q}`
    }

    const panels: Panel[] = [
        {slug: 'txs', label: 'Transactions', count: data.txCount.totalCount, body: () => txs},
        {slug: 'transfers', label: 'Transfers', count: data.transferCount.totalCount, body: () => <TokenTransfersPanel evm={address} sp={sp} href={transfersHref} />},
    ]
    if (data.holdingCount.totalCount > 0) panels.push({slug: 'holdings', label: 'Tokens', count: data.holdingCount.totalCount, body: () => holdings})
    if (hasApprovals) {
        panels.push({
            slug: 'approvals',
            label: 'Approvals',
            count: data.approvalCount.totalCount,
            body: () => <ApprovalsPanel owner={address} chain={chain} basePath={`/address/${address}`} sp={sp} />,
        })
    }
    if (isContract) {
        panels.push({slug: 'contract', label: 'Contract', verified: contractVerified, body: () => contract && <ContractPanel address={address} data={contract} />})
        panels.push({
            slug: 'events',
            label: 'Events',
            count: data.logCount.totalCount,
            body: () => <ContractEventsPanel address={address} chain={chain} totalLogCount={data.logCount.totalCount} sp={sp} />,
        })
        panels.push({
            slug: 'analysis',
            label: 'Analysis',
            body: () => <ContractAnalysis address={address} chain={chain} head={head} sp={sp} />,
        })
    }
    if (hasPublished) {
        panels.push({
            slug: 'contracts',
            label: 'Contracts Published',
            count: data.publishedCount.totalCount,
            body: () => <PublishedContractsPanel address={address} chain={chain} revive={revive} sp={sp} />,
        })
    }

    const tabs = panelTabs(panels, tab, s => `/address/${address}?tab=${s}`)

    return (
        <EvmLabelsProvider tokens={labelTokens} contracts={labelContracts}>
            <div>
                <div className="mt-6">
                    <div className="flex flex-wrap items-center gap-2.5">
                        <h1 className="text-lg font-semibold">{numenOnly ? '0x address' : 'EVM address'}</h1>
                        {numenOnly && <NumenOnlyBadge />}
                        {known && <ContractTags known={known} />}
                        {headerLabel && headerLabel.kind !== 'wellKnown' && (
                            <Badge variant="idle" className="bg-card font-normal">
                                {headerLabel.text}
                            </Badge>
                        )}
                        {isContract && <Badge variant="primary">Contract</Badge>}
                    {data.asToken && (
                        <Link href={`/token/${address}`} className="text-sm text-primary hover:underline">
                            <TokenIcon addr={address} />
                            {data.asToken.name ?? 'Token'} {data.asToken.symbol ? `(${data.asToken.symbol})` : ''} <Jump />
                        </Link>
                    )}
                    {data.asToken && <PairBadge token={data.asToken} />}
                    {data.asNft && (
                        <>
                            <Link href={`/nft/${address}`} className="text-sm text-primary hover:underline">
                                <TokenIcon addr={address} />
                                {data.asNft.name ?? 'NFT Collection'} {data.asNft.symbol ? `(${data.asNft.symbol})` : ''} <Jump />
                            </Link>
                            <Badge variant="idle" className="font-normal">
                                {data.asNft.standard}
                            </Badge>
                        </>
                    )}
                </div>
                <div className="mt-1 font-mono text-[13px] break-all text-muted-foreground">
                    {isContract && (
                        <>
                            <ContractMark size="lg" inline />
                            {'\u00a0'}
                        </>
                    )}
                    <AddrMark addr={address} className={isContract ? 'ml-0' : undefined}>
                        {address}
                    </AddrMark>
                    <CopyBtn text={address} />
                </div>
                <div className="mt-1 text-[13px] text-muted-foreground">
                    <span className="mr-2">{numenOnly ? 'Derived from' : 'Mapped substrate account'}</span>
                    <AddrMark addr={mapped} render={<Link href={`/account/${mapped}`} className="font-mono break-all text-primary hover:underline" />}>
                        {mapped}
                    </AddrMark>
                    <span className="ml-2 text-xs text-dim">{numenOnly ? 'balances live there' : `${revive ? 'both ways' : 'one way'}, balances live there`}</span>
                </div>
                {description && <p className="mt-2 max-w-[72ch] text-sm leading-[22px] text-muted-foreground">{description}</p>}
            </div>

            <div className={isContract ? 'mt-4 grid grid-cols-1 items-start gap-4 lg:grid-cols-2' : 'mt-4'}>
                <DetailCard title="Overview" className="sm:[--detail-label:12rem]">
                    <DetailRow label={`${chain.symbol} Balance`} tip={isContract ? CONTRACT_BALANCE_TIP : ACCOUNT_BALANCE_TIP}>
                        {fmtBalance(mappedAccount?.balance ?? '0', chain.decimals, chain.symbol)}
                    </DetailRow>
                    <DetailRow label="Transactions" tip={TX_COUNT_TIP}>
                        {fmtInt(data.txCount.totalCount)}
                    </DetailRow>
                    <DetailRow label="Tokens">
                        {data.holdingCount.totalCount > 0 ? (
                            <Link href={`/address/${address}?tab=holdings`} className="text-primary hover:underline">
                                {fmtCount(data.holdingCount.totalCount, 'token')} <Jump />
                            </Link>
                        ) : (
                            '0'
                        )}
                    </DetailRow>
                    {isContract && (
                        <DetailRow label="Active Days" tip={ACTIVE_DAYS_TIP}>
                            {fmtInt(contractInfo?.activeDays ?? 0)}
                        </DetailRow>
                    )}
                    {hasDeployment && (
                        <DetailRow label="Deployment Information" tip={DEPLOY_INFO_TIP}>
                            <DotRow className="gap-y-1">{deploymentParts}</DotRow>
                        </DetailRow>
                    )}
                    {showFirstSeen && <DetailRow label="First Seen">{firstSeenBlock != null ? <BlockAt height={firstSeenBlock} iso={firstSeenTime} /> : NONE}</DetailRow>}
                    <DetailRow label="Latest Activity" tip={isContract ? CONTRACT_ACTIVITY_TIP : ACCOUNT_ACTIVITY_TIP}>
                        {lastActiveBlock != null ? <BlockAt height={lastActiveBlock} iso={lastActiveTime} /> : NONE}
                    </DetailRow>
                    {knownSite && (
                        <DetailRow label="Official Website" tip={OFFICIAL_WEBSITE_TIP}>
                            <a href={knownSite} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                                {knownSite.replace(/\/$/, '')} <Jump />
                            </a>
                        </DetailRow>
                    )}
                </DetailCard>
                {isContract && <CallingOverviewCard address={address} methods={methodDist} topCallers={topCallers} />}
            </div>

            <div className="mt-7">
                <TabNav aria-label="Address" items={tabs.items} />
                <div className="mt-4">{tabs.active.body()}</div>
            </div>
        </div>
        </EvmLabelsProvider>
    )
}

export default withHeads(EvmAddressPage)
