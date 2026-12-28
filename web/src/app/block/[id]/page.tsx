import Link from '@/components/Link'
import {notFound} from 'next/navigation'
import Asteroid from '@/components/Asteroid'
import {BreakdownBar} from '@/components/BreakdownBar'
import {DetailCard, DetailRow} from '@/components/Detail'
import CopyBtn from '@/components/CopyBtn'
import DotRow from '@/components/DotRow'
import DownloadObj from '@/components/DownloadObj'
import {EventsTable} from '@/components/EventsTable'
import {ExtrinsicsTable} from '@/components/ExtrinsicsTable'
import Pager from '@/components/Pager'
import {PrevNextNav} from '@/components/PrevNextNav'
import {TabStrips, panelTabs} from '@/components/Tabs'
import {TimeCell} from '@/components/TimeCell'
import {Tip} from '@/components/Tip'
import {NftTransfersTable} from '@/components/NftTransfersTable'
import {TokenTransfersTable} from '@/components/TokenTransfersTable'
import {TransfersTable} from '@/components/TransfersTable'
import {UsageBar} from '@/components/UsageBar'
import AccountLink from '@/components/AccountLink'
import {FinalityBadge} from '@/components/blockStatus'
import {Card} from '@/components/ui/card'
import {EvmLabelsProvider} from '@/components/wellKnown'
import {withEventViews, withExtrinsicErrors} from '@/lib/args'
import {chainProps, type ChainProps} from '@/lib/chain'
import {datedOrGenesis} from '@/lib/config'
import {parseDigest} from '@/lib/digest'
import {isH256} from '@/lib/evm'
import {uniqueEvmAddresses} from '@/lib/evmLabels'
import {fmtBalance, fmtCount, fmtInt, fmtPct, shortHash} from '@/lib/format'
import {blockDetail, blockMeta, evmLabels} from '@/lib/gql'
import {rewardEraAt} from '@/lib/halving'
import {formatBlockMeta, pageMeta} from '@/lib/metadata'
import {paging} from '@/lib/paging'
import {parseInt32} from '@/lib/route'
import {markArgs} from '@/lib/argMarks'
import {blockMaxLength, blockMaxRefTime, fundsValidatorPot, loadRuntimes} from '@/lib/runtime'
import {ss58Encode} from '@/lib/ss58'
import {DigestTable} from './tables'
import {withHeads} from '@/components/withHeads'

export const dynamic = 'force-dynamic'

export async function generateMetadata(props: PageProps<'/block/[id]'>) {
    const {id} = await props.params
    const height = parseInt32(id)
    const fallback = height != null ? `Block #${fmtInt(height)}` : `Block ${shortHash(id)}`
    if (height == null && !isH256(id)) return pageMeta(fallback)
    try {
        const [chain, {blocks}] = await Promise.all([chainProps(), blockMeta(id)])
        if (blocks[0]) return formatBlockMeta(blocks[0], chain)
    } catch {}
    return pageMeta(fallback)
}

function Allocation({miner, pot, chain, gross}: {miner: string; pot: string; chain: ChainProps; gross?: bigint}) {
    const amount = (value: string | bigint) => fmtBalance(value, chain.decimals, chain.symbol)
    const paid = BigInt(miner) + BigInt(pot)
    return (
        <>
            <div className="font-medium">{amount(gross ?? paid)}</div>
            <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                <span><span className="text-foreground">{amount(miner)}</span> to miner</span>
                <span><span className="text-foreground">{amount(pot)}</span> to validator pot</span>
                {gross != null && <span><span className="text-foreground">{amount(gross - paid)}</span> burned</span>}
            </div>
        </>
    )
}

async function BlockPage(props: PageProps<'/block/[id]'>) {
    const {id} = await props.params
    if (parseInt32(id) == null && !isH256(id)) notFound()
    const sp = await props.searchParams
    const tab = String(sp.tab ?? '')
    const pg = paging(sp)
    const [chain, data] = await Promise.all([chainProps(), blockDetail(id, {limit: pg.size, offset: pg.offset}, tab)])
    const block = data.blocks[0]
    if (!block) notFound()
    await loadRuntimes(block.specVersion)
    const eventRows = withEventViews(data.events)
    const [, tokenLabels] = await Promise.all([
        markArgs(eventRows.map(r => r.view)),
        evmLabels(uniqueEvmAddresses([...data.tokenTransfers.flatMap(t => [t.from, t.to]), ...data.nftTransfers.flatMap(t => [t.from, t.to, t.collection.id])])),
    ])
    const callMix = data.callMix
    const callItems = callMix.pallets.map(({pallet, count}) => ({label: pallet, count}))
    const totalCalls = callMix.pallets.reduce((sum, p) => sum + p.count, 0)
    const object = data.minedObjects[0]
    // a block with no extrinsics pays the miner nothing beyond the mint
    const minerTake = [block.reward, block.minerFees].filter(v => v !== '0')
    const logs = parseDigest(block.logs ?? [])
    const maxRefTime = blockMaxRefTime(block.specVersion)
    const maxLength = blockMaxLength(block.specVersion)
    const weightByClass = [
        ['Normal', BigInt(block.weightNormalRefTime)],
        ['Operational', BigInt(block.weightOperationalRefTime)],
        ['Mandatory', BigInt(block.weightMandatoryRefTime)],
    ] as const
    const totalRefTime = weightByClass.reduce((sum, [, v]) => sum + v, 0n)
    const totalProofSize = BigInt(block.weightNormalProofSize) + BigInt(block.weightOperationalProofSize) + BigInt(block.weightMandatoryProofSize)
    const weightParts = [
        ...weightByClass.filter(([, v]) => v > 0n).map(([name, v]) => `${name} ${fmtInt(v)}`),
        ...(totalProofSize > 0n ? [`${fmtInt(totalProofSize)} proof_size`] : []),
    ]

    const extrinsics = (
        <>
            <Card size="flush">
                <ExtrinsicsTable rows={withExtrinsicErrors(data.extrinsics)} chain={chain} view="block" />
            </Card>
            <Pager paging={pg} total={block.extrinsicCount} href={`/block/${id}?tab=extrinsics`} />
        </>
    )

    const transfers = (
        <>
            <Card size="flush">
                <TransfersTable rows={data.transfers} chain={chain} view="block" />
            </Card>
            <Pager paging={pg} total={data.transferCount.totalCount} href={`/block/${id}?tab=transfers`} />
        </>
    )

    const tokens = (
        <>
            <Card size="flush">
                <EvmLabelsProvider tokens={tokenLabels.tokens} contracts={tokenLabels.contracts}>
                    <TokenTransfersTable rows={data.tokenTransfers} view="block" />
                </EvmLabelsProvider>
            </Card>
            <Pager paging={pg} total={data.tokenTransferCount.totalCount} href={`/block/${id}?tab=tokens`} />
        </>
    )

    const nfts = (
        <>
            <Card size="flush">
                <EvmLabelsProvider tokens={tokenLabels.tokens} contracts={tokenLabels.contracts}>
                    <NftTransfersTable rows={data.nftTransfers} view="block" />
                </EvmLabelsProvider>
            </Card>
            <Pager paging={pg} total={data.nftTransferCount.totalCount} href={`/block/${id}?tab=nfts`} />
        </>
    )

    const events = (
        <>
            <Card size="flush">
                <EventsTable rows={eventRows} view="block" chain={chain} />
            </Card>
            <Pager paging={pg} total={block.eventCount} href={`/block/${id}?tab=events`} />
        </>
    )

    const digest = (
        <Card size="flush">
            <DigestTable rows={logs} />
        </Card>
    )

    const tabs = panelTabs(
        [
            {slug: 'extrinsics', label: 'Extrinsics', count: block.extrinsicCount, body: () => extrinsics},
            ...(data.transferCount.totalCount > 0 ? [{slug: 'transfers', label: 'Native', group: 'Transfers', count: data.transferCount.totalCount, body: () => transfers}] : []),
            ...(data.tokenTransferCount.totalCount > 0 ? [{slug: 'tokens', label: 'ERC20', group: 'Transfers', count: data.tokenTransferCount.totalCount, body: () => tokens}] : []),
            ...(data.nftTransferCount.totalCount > 0 ? [{slug: 'nfts', label: 'NFTs', group: 'Transfers', count: data.nftTransferCount.totalCount, body: () => nfts}] : []),
            {slug: 'events', label: 'Events', count: block.eventCount, body: () => events},
            {slug: 'logs', label: 'Logs', count: logs.length, body: () => digest},
        ],
        tab,
        s => `/block/${id}?tab=${s}`
    )

    return (
        <div>
            <div className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-2">
                <h1 className="text-lg font-semibold">Block #{fmtInt(block.height)}</h1>
                <FinalityBadge height={block.height} />
                <PrevNextNav
                    label="Block"
                    prevHref={block.height > 0 ? `/block/${block.height - 1}` : null}
                    nextHref={`/block/${block.height + 1}`}
                    prevTip={block.height > 0 ? 'Previous block' : 'No previous block'}
                    nextTip="Next block"
                />
            </div>

            <div className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[340px_minmax(0,1fr)]">
                <Card size="flush" className="min-w-0 items-center px-5 py-5">
                    {object ? (
                        <>
                            <Asteroid vertices={object.vertices} faces={object.topology.faces} size={290} interactive />
                            <div className="mt-auto pt-3 text-center font-mono text-[11px] text-muted-foreground">
                                <div className="flex items-center justify-center gap-1">
                                    OBJ {shortHash(block.workHash!)}
                                    <CopyBtn text={block.workHash!} />
                                    <DownloadObj vertices={object.vertices} faces={object.topology.faces} name={`block-${block.height}.obj`} />
                                </div>
                                <div className="mt-1 text-dim">
                                    {object.protocol} · {fmtCount(object.vertexCount, 'vertex', 'vertices')}
                                </div>
                            </div>
                        </>
                    ) : (
                        <div className="grid aspect-square w-full max-w-[290px] place-items-center text-sm text-dim">object not indexed</div>
                    )}
                </Card>

                <DetailCard>
                    <DetailRow label="Hash">
                        {block.hash}
                        <CopyBtn text={block.hash} />
                    </DetailRow>
                    <DetailRow label="Parent">
                        {block.height > 0 ? (
                            <>
                                <Link href={`/block/${block.height - 1}`} className="text-primary hover:underline">
                                    {block.parentHash}
                                </Link>
                                <CopyBtn text={block.parentHash} />
                            </>
                        ) : (
                            '—'
                        )}
                    </DetailRow>
                    <DetailRow label="Timestamp">
                        <TimeCell iso={datedOrGenesis(block.timestamp, block.height, chain.evmChainId)} cycle />
                    </DetailRow>
                    <DetailRow label="Miner">
                        {block.author ? <AccountLink full addr={ss58Encode(block.author.id, chain.ss58)} acc={block.author} /> : '—'}
                    </DetailRow>
                    {fundsValidatorPot(block.specVersion) ? (
                        <>
                            <DetailRow label="Block reward" tip="The gross reward includes the burn. Only the miner and validator pot shares are minted.">
                                <Allocation miner={block.reward} pot={block.validatorPotReward} chain={chain} gross={block.height === 0 ? 0n : rewardEraAt(block.height, block.specVersion).gross} />
                            </DetailRow>
                            <DetailRow label="Fees &amp; tips" tip="The miner’s share includes tips.">
                                <Allocation miner={block.minerFees} pot={block.validatorPotFees} chain={chain} />
                            </DetailRow>
                        </>
                    ) : (
                        <>
                            <DetailRow label="Reward">
                                <Tip text="minted reward plus the miner's cut of any fees and tips paid here">
                                    <span>{minerTake.length > 0 ? minerTake.map(v => fmtBalance(v, chain.decimals, chain.symbol)).join(' + ') : '—'}</span>
                                </Tip>
                            </DetailRow>
                            {block.treasuryFees !== '0' && (
                                <DetailRow label="Fees to treasury">{fmtBalance(block.treasuryFees, chain.decimals, chain.symbol)}</DetailRow>
                            )}
                        </>
                    )}
                    <DetailRow label="Difficulty">{fmtInt(block.difficulty)}</DetailRow>
                    <DetailRow label="Nonce">
                        {block.nonce ? (
                            <>
                                {block.nonce}
                                <CopyBtn text={block.nonce} />
                            </>
                        ) : (
                            '—'
                        )}
                    </DetailRow>
                    <DetailRow label="Work hash">
                        {block.workHash ? (
                            <>
                                {block.workHash}
                                <CopyBtn text={block.workHash} />
                            </>
                        ) : (
                            '—'
                        )}
                    </DetailRow>
                    <DetailRow label="Spec version">{block.specVersion ?? '—'}</DetailRow>
                    <DetailRow label="Calls">
                        <Tip text="Calls contained in this block">
                            <div className="w-fit max-w-full">
                                <DotRow className="gap-y-0.5">
                                    <span>{fmtCount(totalCalls, 'call')}</span>
                                    <span className="text-muted-foreground">
                                        {fmtCount(block.extrinsicCount, 'extrinsic')}
                                        {callMix.failed > 0 && (
                                            <>
                                                {' '}
                                                <span className="inline-block max-w-full text-destructive">(Failed {fmtInt(callMix.failed)})</span>
                                            </>
                                        )}
                                    </span>
                                    <span className="text-muted-foreground">{fmtCount(block.eventCount, 'event')}</span>
                                </DotRow>
                            </div>
                        </Tip>
                        <BreakdownBar items={callItems} label="Calls by pallet" />
                    </DetailRow>
                    <DetailRow label="Weight">
                        <Tip text="Total weight consumed in this block">
                            <div className="w-fit max-w-full">
                                <DotRow className="gap-y-0.5">
                                    <span>
                                        {fmtInt(totalRefTime)}
                                        <span className="text-muted-foreground"> ref_time</span>
                                    </span>
                                    <span className="text-muted-foreground">
                                        {fmtPct(totalRefTime, maxRefTime)} <span className="inline-block max-w-full">(Upper limit {fmtInt(maxRefTime)})</span>
                                    </span>
                                </DotRow>
                            </div>
                        </Tip>
                        <UsageBar used={totalRefTime} limit={maxRefTime} label="Block weight" />
                        {weightParts.length > 0 && (
                            <DotRow className="mt-1 gap-y-0.5 text-xs text-muted-foreground">
                                {weightParts.map(part => (
                                    <span key={part}>{part}</span>
                                ))}
                            </DotRow>
                        )}
                    </DetailRow>
                    <DetailRow label="Block size">
                        <Tip text="Bytes contained in this block">
                            <div className="w-fit max-w-full">
                                <DotRow className="gap-y-0.5">
                                    <span>{fmtCount(block.size, 'byte')}</span>
                                    <span className="text-muted-foreground">
                                        {fmtPct(block.size, maxLength)} <span className="inline-block max-w-full">(Upper limit {fmtCount(maxLength, 'byte')})</span>
                                    </span>
                                </DotRow>
                            </div>
                        </Tip>
                        <UsageBar used={BigInt(block.size)} limit={BigInt(maxLength)} label="Block size" />
                    </DetailRow>
                </DetailCard>
            </div>

            <div className="mt-7">
                <TabStrips aria-label="Block contents" tabs={tabs} />
                <div className="mt-4">{tabs.active.body()}</div>
            </div>
        </div>
    )
}

export default withHeads(BlockPage)
