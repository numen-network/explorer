import Link from '@/components/Link'
import {notFound} from 'next/navigation'
import AccountLink from '@/components/AccountLink'
import HashText from '@/components/HashText'
import BytesToggle from '@/components/BytesToggle'
import CopyBtn from '@/components/CopyBtn'
import {DetailCard, DetailRow, NONE} from '@/components/Detail'
import {EventLogs} from '@/components/EventLogs'
import {MethodCalling} from '@/components/MethodCalling'
import NftTokenId from '@/components/NftTokenId'
import Pager from '@/components/Pager'
import {PrevNextNav} from '@/components/PrevNextNav'
import {SplitRow, SplitRows} from '@/components/SplitRows'
import {TabNav, panelTabs, type Panel} from '@/components/Tabs'
import {TimeCell} from '@/components/TimeCell'
import TokenIcon from '@/components/TokenIcon'
import {Badge} from '@/components/ui/badge'
import {BlockLink, EvmAddrLink, ExtrinsicLink} from '@/components/links'
import {ResultBadge} from '@/components/calls'
import {PoisoningMark, poisoningRow} from '@/components/Poisoning'
import {EvmLabelsProvider} from '@/components/wellKnown'
import {chainProps} from '@/lib/chain'
import {dispatchErrorName} from '@/lib/args'
import {evmFailure, evmRevertReason, evmTxTypeLabel, exitDetail, isH256} from '@/lib/evm'
import {decodeEvmTx} from '@/lib/evmDecode'
import {collectDecodedCallAddresses, collectDecodedLogAddresses, uniqueEvmAddresses} from '@/lib/evmLabels'
import {fmtBalance, fmtInt, shortHash} from '@/lib/format'
import {evmLabels, evmTxDetail, evmTxMeta, evmTxNeighbors} from '@/lib/gql'
import {formatEvmTxMeta, pageMeta} from '@/lib/metadata'
import {paging} from '@/lib/paging'
import {loadRuntimes} from '@/lib/runtime'
import {ss58Encode} from '@/lib/ss58'
import {withHeads} from '@/components/withHeads'

export const dynamic = 'force-dynamic'

export async function generateMetadata(props: PageProps<'/tx/[hash]'>) {
    const {hash} = await props.params
    const fallback = `EVM Tx ${shortHash(hash)}`
    if (!isH256(hash)) return pageMeta(fallback)
    try {
        const [chain, {evmTransactionById}] = await Promise.all([chainProps(), evmTxMeta(hash)])
        if (evmTransactionById) return formatEvmTxMeta(evmTransactionById, chain)
    } catch {}
    return pageMeta(fallback)
}

async function EvmTxPage(props: PageProps<'/tx/[hash]'>) {
    const {hash} = await props.params
    const sp = await props.searchParams
    const tab = String(sp.tab ?? '')
    const pg = paging(sp)
    const [chain, data] = await Promise.all([chainProps(), evmTxDetail(hash.toLowerCase(), {limit: pg.size, offset: pg.offset}), loadRuntimes()])
    const tx = data.evmTransactionById
    if (!tx) notFound()
    const isCall = tx.to != null && tx.inputSelector != null
    const hasNative = tx.extrinsic.transfers.length > 0
    const hasTokenTransfers = data.tokenTransferCount.totalCount > 0
    const hasNftTransfers = data.nftTransferCount.totalCount > 0
    const activeTab =
        tab === 'logs' || tab === 'transfers' || tab === 'nfts' || tab === 'native'
            ? tab
            : hasNative
              ? 'native'
              : hasTokenTransfers
                ? 'transfers'
                : hasNftTransfers
                  ? 'nfts'
                  : 'logs'
    const [neighbors, decoded] = await Promise.all([
        evmTxNeighbors(tx.from, tx.timestamp, tx.extrinsic.id),
        decodeEvmTx(chain.evmChainId, tx, activeTab === 'logs' ? data.evmLogs : []),
    ])
    const labels = await evmLabels(
        uniqueEvmAddresses([
            tx.from,
            tx.to,
            tx.contractAddress,
            ...data.tokenTransfers.flatMap(t => [t.from, t.to]),
            ...data.nftTransfers.flatMap(t => [t.from, t.to, t.collection.id]),
            ...collectDecodedCallAddresses(decoded.call),
            ...collectDecodedLogAddresses(decoded.logs),
        ])
    )
    const detail = tx.exitReason != null ? exitDetail(tx.exitReason) : dispatchErrorName(tx.dispatchError, tx.block.specVersion)
    const error = tx.success ? null : (evmRevertReason(tx.extrinsic.calls?.[0]?.events[0]?.args?.extraData) ?? `${evmFailure(tx)}${detail ? ` · ${detail}` : ''}`)
    // the fee the chain charged, which under revive leaves out the storage deposit its gas also covers
    const fee = BigInt(tx.extrinsic.fee!) + BigInt(tx.extrinsic.tip!)

    const logs = (
        <>
            <EventLogs logs={decoded.logs} />
            <Pager paging={pg} total={data.logCount.totalCount} href={`/tx/${hash}?tab=logs`} />
        </>
    )

    const transfers = (
        <SplitRows>
            {tx.extrinsic.transfers.map(t => (
                <SplitRow
                    key={t.id}
                    lead={
                        <>
                            <AccountLink addr={ss58Encode(t.from.id, chain.ss58)} acc={t.from} />
                            <span className="text-muted-foreground">→</span>
                            <AccountLink addr={ss58Encode(t.to.id, chain.ss58)} acc={t.to} />
                        </>
                    }
                >
                    <span className="font-mono">{fmtBalance(t.amount, chain.decimals, chain.symbol)}</span>
                </SplitRow>
            ))}
        </SplitRows>
    )

    const tokenTransfers = (
        <>
            <SplitRows>
                {data.tokenTransfers.map(t => (
                    <SplitRow
                        key={t.id}
                        className={poisoningRow(t)}
                        lead={
                            <>
                                <EvmAddrLink addr={t.from} />
                                <span className="text-muted-foreground">→</span>
                                <EvmAddrLink addr={t.to} />
                            </>
                        }
                    >
                        <PoisoningMark t={t}>
                            <span className="font-mono">{fmtBalance(t.amount, t.token.decimals ?? 0, t.token.symbol ?? undefined)}</span>
                        </PoisoningMark>
                        <Link href={`/token/${t.token.id}`} className="font-mono text-xs text-primary hover:underline">
                            <TokenIcon addr={t.token.id} />
                            <HashText hash={t.token.id} />
                        </Link>
                    </SplitRow>
                ))}
            </SplitRows>
            <Pager paging={pg} total={data.tokenTransferCount.totalCount} href={`/tx/${hash}?tab=transfers`} />
        </>
    )

    const nftTransfers = (
        <>
            <SplitRows>
                {data.nftTransfers.map(t => (
                    <SplitRow
                        key={t.id}
                        lead={
                            <>
                                <EvmAddrLink addr={t.from} />
                                <span className="text-muted-foreground">→</span>
                                <EvmAddrLink addr={t.to} />
                            </>
                        }
                    >
                        <NftTokenId tokenId={t.tokenId} href={`/nft/${t.collection.id}/${t.tokenId}`} />
                        {t.standard === 'ERC1155' && <span className="font-mono text-xs text-muted-foreground">× {fmtInt(t.amount)}</span>}
                        <Link href={`/nft/${t.collection.id}`} className="text-xs text-primary hover:underline">
                            {t.collection.symbol ?? t.collection.name ?? <HashText hash={t.collection.id} />}
                        </Link>
                        <Badge variant="idle" className="font-normal">
                            {t.standard}
                        </Badge>
                    </SplitRow>
                ))}
            </SplitRows>
            <Pager paging={pg} total={data.nftTransferCount.totalCount} href={`/tx/${hash}?tab=nfts`} />
        </>
    )

    const panels: Panel[] = [{slug: 'logs', label: 'Event Logs', count: data.logCount.totalCount, body: () => logs}]
    if (data.nftTransferCount.totalCount > 0) panels.unshift({slug: 'nfts', label: 'NFT transfers', count: data.nftTransferCount.totalCount, body: () => nftTransfers})
    if (data.tokenTransferCount.totalCount > 0) panels.unshift({slug: 'transfers', label: 'ERC20 transfers', count: data.tokenTransferCount.totalCount, body: () => tokenTransfers})
    if (tx.extrinsic.transfers.length > 0) panels.unshift({slug: 'native', label: 'Native transfers', count: tx.extrinsic.transfers.length, body: () => transfers})

    const tabs = panelTabs(panels, tab, s => `/tx/${hash}?tab=${s}`)

    return (
        <EvmLabelsProvider tokens={labels.tokens} contracts={labels.contracts}>
            <div>
                <div className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-2">
                <h1 className="text-lg font-semibold">EVM Transaction</h1>
                <ResultBadge success={tx.success} />
                <PrevNextNav
                    label="Sender transactions"
                    prevHref={neighbors.prev ? `/tx/${neighbors.prev}` : null}
                    nextHref={neighbors.next ? `/tx/${neighbors.next}` : null}
                    prevTip={neighbors.prev ? 'View previous txn by sender' : 'No previous txn found by sender'}
                    nextTip={neighbors.next ? 'View next txn by sender' : 'No new txn found by sender'}
                />
            </div>

            <div className="mt-3">
                <DetailCard>
                    <DetailRow label="Hash">
                        {tx.id}
                        <CopyBtn text={tx.id} />
                    </DetailRow>
                    <DetailRow label="Block">
                        <BlockLink height={tx.block.height} /> <span className="text-muted-foreground">· index {tx.txIndex}</span>
                    </DetailRow>
                    <DetailRow label="Timestamp">
                        <TimeCell iso={tx.timestamp} cycle />
                    </DetailRow>
                    <DetailRow label="From">
                        <EvmAddrLink addr={tx.from} full />
                    </DetailRow>
                    {tx.to && (
                        <DetailRow label="To">
                            <EvmAddrLink addr={tx.to} full />
                        </DetailRow>
                    )}
                    {tx.to == null && <DetailRow label="Contract created">{tx.contractAddress ? <EvmAddrLink addr={tx.contractAddress} full /> : NONE}</DetailRow>}
                    <DetailRow label="Value">{fmtBalance(tx.value, chain.decimals, chain.symbol)}</DetailRow>
                    <DetailRow label="Fee">{fmtBalance(fee, chain.decimals, chain.symbol)}</DetailRow>
                    <DetailRow label="Gas">
                        {fmtInt(tx.gasUsed)} used / {fmtInt(tx.gasLimit)} limit · {fmtInt(tx.gasPrice)} wei
                    </DetailRow>
                    <DetailRow label="Type">
                        {evmTxTypeLabel(tx.txType)} · nonce {fmtInt(tx.nonce)}
                    </DetailRow>
                    <DetailRow label="Substrate view">
                        <ExtrinsicLink id={tx.extrinsic.id} />
                    </DetailRow>
                    {isCall ? (
                        <DetailRow label="Method Calling" tip="The method(s) used to trigger the smart contract">
                            <MethodCalling input={tx.input} decoded={decoded.call} />
                        </DetailRow>
                    ) : (
                        <DetailRow label="Input">{tx.input === '0x' ? '0x' : <BytesToggle hex={tx.input} lead={tx.inputSelector ?? '0x'} />}</DetailRow>
                    )}
                    {error && <DetailRow label="Error">{error}</DetailRow>}
                </DetailCard>
            </div>

            <div className="mt-7">
                <TabNav aria-label="Transaction" items={tabs.items} />
                <div className="mt-4">{tabs.active.body()}</div>
            </div>
        </div>
        </EvmLabelsProvider>
    )
}

export default withHeads(EvmTxPage)
