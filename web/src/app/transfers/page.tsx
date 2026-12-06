import {AmountCell} from '@/components/AmountCell'
import {NONE} from '@/components/Detail'
import DistributionCard from '@/components/DistributionCard'
import {FilterSwitch} from '@/components/FilterSwitch'
import {NftTransfersTable} from '@/components/NftTransfersTable'
import Pager from '@/components/Pager'
import Refresh from '@/components/Refresh'
import StatTile from '@/components/StatTile'
import {TabNav, panelTabs} from '@/components/Tabs'
import {RISKY_TIP} from '@/components/TokenTransfersPanel'
import {TokenTransfersTable} from '@/components/TokenTransfersTable'
import {TransfersTable} from '@/components/TransfersTable'
import {Card} from '@/components/ui/card'
import {EvmLabelsProvider} from '@/components/wellKnown'
import {withHeads} from '@/components/withHeads'
import {chainDbHead, chainProps, type ChainProps} from '@/lib/chain'
import {utcYesterdayBounds} from '@/lib/day'
import {uniqueEvmAddresses} from '@/lib/evmLabels'
import {fmtCount, fmtInt} from '@/lib/format'
import {evmLabels, transfersPage, type TransfersTab} from '@/lib/gql'
import {paging} from '@/lib/paging'
import {buildTransferDistribution} from '@/lib/transferDistribution'

export const dynamic = 'force-dynamic'
export const metadata = {title: 'Transfers'}

function tabOf(raw: string): TransfersTab {
    if (raw === 'erc20' || raw === 'erc721' || raw === 'erc1155') return raw
    return 'native'
}

function transfersHref(tab: TransfersTab, hide?: '' | 'risky'): string {
    if (tab === 'native') return '/transfers'
    const q = new URLSearchParams({tab})
    if (tab === 'erc20' && hide) q.set('hide', hide)
    return `/transfers?${q}`
}

function YesterdayDelta({value}: {value: number | null}) {
    if (value == null) return <span className="text-dim">{NONE}</span>
    if (value > 0) return <span className="text-good">+{fmtInt(value)}</span>
    return <span className="text-dim">+0</span>
}

function YesterdayVolume({value, chain}: {value: string | null; chain: ChainProps}) {
    if (value == null) return <span className="text-dim">{NONE}</span>
    if (BigInt(value) > 0n) {
        return (
            <span className="text-good">
                <AmountCell planck={value} chain={chain} move breakable />
            </span>
        )
    }
    return <span className="text-dim">+0 {chain.symbol}</span>
}

async function TransfersPage(props: PageProps<'/transfers'>) {
    const sp = await props.searchParams
    const activeTab = tabOf(String(sp.tab ?? ''))
    const hide: '' | 'risky' = activeTab === 'erc20' && sp.hide === 'risky' ? 'risky' : ''
    const pg = paging(sp)
    const [chain, head] = await Promise.all([chainProps(), chainDbHead()])
    const yesterday = utcYesterdayBounds(head.timestamp)
    const {transfers, tokenTransfers, nftTransfers, tabTotal, overview} = await transfersPage(
        activeTab,
        pg.size,
        pg.offset,
        head.height,
        head.timestamp,
        yesterday,
        !!hide
    )

    const labelIds =
        activeTab === 'erc20'
            ? uniqueEvmAddresses(tokenTransfers.flatMap(t => [t.from, t.to]))
            : activeTab === 'erc721' || activeTab === 'erc1155'
              ? uniqueEvmAddresses(nftTransfers.flatMap(t => [t.from, t.to, t.collection.id]))
              : []
    const labels = labelIds.length > 0 ? await evmLabels(labelIds) : {tokens: [], contracts: []}

    const distribution = buildTransferDistribution(
        {
            native: overview.native,
            erc20: overview.erc20,
            erc721: overview.erc721,
            erc1155: overview.erc1155,
        },
        chain.symbol
    )

    const nativeBody = () => (
        <>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-xs text-muted-foreground">
                <span>A total of {fmtCount(tabTotal, `${chain.symbol} transfer`, `${chain.symbol} transfers`)}</span>
            </div>
            <Card size="flush">
                <TransfersTable rows={transfers} chain={chain} />
            </Card>
            <Pager paging={pg} total={tabTotal} href={transfersHref('native')} />
        </>
    )

    const erc20Body = () => (
        <EvmLabelsProvider tokens={labels.tokens} contracts={labels.contracts}>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
                <span className="text-xs text-muted-foreground">A total of {fmtCount(tabTotal, 'ERC20 transfer', 'ERC20 transfers')}</span>
                <FilterSwitch label="Hide risky txns" tip={RISKY_TIP} checked={!!hide} href={transfersHref('erc20', hide ? '' : 'risky')} />
            </div>
            <Card size="flush">
                <TokenTransfersTable rows={tokenTransfers} view="list" filtered={!!hide} />
            </Card>
            <Pager paging={pg} total={tabTotal} href={transfersHref('erc20', hide)} />
        </EvmLabelsProvider>
    )

    const nftBody = (tab: 'erc721' | 'erc1155', standard: 'ERC721' | 'ERC1155') => (
        <EvmLabelsProvider tokens={labels.tokens} contracts={labels.contracts}>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-xs text-muted-foreground">
                <span>A total of {fmtCount(tabTotal, `${standard} transfer`, `${standard} transfers`)}</span>
            </div>
            <Card size="flush">
                <NftTransfersTable rows={nftTransfers} view="list" standard={standard} />
            </Card>
            <Pager paging={pg} total={tabTotal} href={transfersHref(tab)} />
        </EvmLabelsProvider>
    )

    const tabs = panelTabs(
        [
            {slug: 'native', label: chain.symbol, count: overview.native, body: nativeBody},
            {slug: 'erc20', label: 'ERC20', count: overview.erc20, body: erc20Body},
            {slug: 'erc721', label: 'ERC721', count: overview.erc721, body: () => nftBody('erc721', 'ERC721')},
            {slug: 'erc1155', label: 'ERC1155', count: overview.erc1155, body: () => nftBody('erc1155', 'ERC1155')},
        ],
        activeTab,
        slug => transfersHref(slug as TransfersTab)
    )

    return (
        <div>
            <Refresh ms={chain.blockTime * 1000} />
            <div className="mt-6">
                <h1 className="text-lg font-semibold">Transfers</h1>
            </div>

            <div className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
                <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
                    <StatTile
                        row
                        className="justify-center"
                        label="Transfers"
                        tip={`Total transfers across ${chain.symbol}, ERC20, ERC721, and ERC1155`}
                        value={fmtInt(overview.total)}
                        beside={[{label: 'Yesterday', value: <YesterdayDelta value={overview.yesterdayTotal} />}]}
                    />
                    <StatTile
                        even
                        className="justify-center"
                        label={`${chain.symbol} Transfer Volume`}
                        href="/charts/transfer-volume-total"
                        value={<AmountCell planck={overview.totalVolume} chain={chain} breakable />}
                        beside={[
                            {
                                label: 'Yesterday',
                                href: '/charts/transfer-volume',
                                value: <YesterdayVolume value={overview.yesterdayVolume} chain={chain} />,
                            },
                        ]}
                    />
                </div>
                <DistributionCard
                    title="Transfer Type Distribution"
                    typeLabel="Transfer Type"
                    countLabel="Transfers"
                    unit="Transfers"
                    total={distribution.total}
                    items={distribution.items}
                    slot="transfer-distribution"
                />
            </div>

            <div className="mt-4">
                <TabNav aria-label="Transfers" items={tabs.items} />
                <div className="mt-4">{tabs.active.body()}</div>
            </div>
        </div>
    )
}

export default withHeads(TransfersPage)
