import {AmountCell} from '@/components/AmountCell'
import {NONE} from '@/components/Detail'
import Pager from '@/components/Pager'
import Refresh from '@/components/Refresh'
import StatTile from '@/components/StatTile'
import {Card} from '@/components/ui/card'
import {EvmLabelsProvider} from '@/components/wellKnown'
import {withHeads} from '@/components/withHeads'
import {dispatchErrorName} from '@/lib/args'
import {chainDbHead, chainProps} from '@/lib/chain'
import {utcYesterdayBounds} from '@/lib/day'
import {exitDetail} from '@/lib/evm'
import type {EvmTxMethod} from '@/lib/evmCallData'
import {decodeEvmTxMethods} from '@/lib/evmDecode'
import {uniqueEvmAddresses} from '@/lib/evmLabels'
import {fmtCount, fmtInt} from '@/lib/format'
import {evmLabels, evmTxsPage, type EvmTxListRow} from '@/lib/gql'
import {paging} from '@/lib/paging'
import {loadRuntimes} from '@/lib/runtime'
import {buildTxDistribution} from '@/lib/txDistribution'
import TxDistributionCard from './TxDistributionCard'
import {EvmTxsListTable, type EvmTxTableRow} from './table'

export const dynamic = 'force-dynamic'
export const metadata = {title: 'EVM Transactions'}

function YesterdayDelta({value}: {value: number | null}) {
    if (value == null) return <span className="text-dim">{NONE}</span>
    if (value > 0) return <span className="text-good">+{fmtInt(value)}</span>
    return <span className="text-dim">+0</span>
}

function txFee(extrinsic: EvmTxListRow['extrinsic']): string | null {
    if (extrinsic.fee == null && extrinsic.tip == null) return null
    return (BigInt(extrinsic.fee ?? '0') + BigInt(extrinsic.tip ?? '0')).toString()
}

function failureDetail(tx: EvmTxListRow): string | null {
    if (tx.success) return null
    return tx.exitReason != null ? exitDetail(tx.exitReason) : dispatchErrorName(tx.dispatchError, tx.block.specVersion)
}

async function TxsPage(props: PageProps<'/txs'>) {
    const sp = await props.searchParams
    const pg = paging(sp)
    const [chain, head] = await Promise.all([chainProps(), chainDbHead(), loadRuntimes()])
    const yesterday = utcYesterdayBounds(head.timestamp)
    const {rows: rawRows, overview} = await evmTxsPage(pg.size, pg.offset, head.height, yesterday)

    const labelIds = uniqueEvmAddresses(rawRows.flatMap(tx => [tx.from, tx.to, tx.contractAddress]))
    const [labels, methods] = await Promise.all([
        evmLabels(labelIds),
        rawRows.length > 0 ? decodeEvmTxMethods(chain.evmChainId, '', false, rawRows) : Promise.resolve<Record<string, EvmTxMethod>>({}),
    ])

    const rows: EvmTxTableRow[] = rawRows.map(tx => ({
        ...tx,
        method: methods[tx.id],
        fee: txFee(tx.extrinsic),
        errorDetail: failureDetail(tx),
    }))

    const distribution = buildTxDistribution(
        overview.yesterdayTotal == null
            ? null
            : {
                  total: overview.yesterdayTotal,
                  calls: overview.yesterdayCalls ?? 0,
                  transfers: overview.yesterdayTransfers ?? 0,
                  creates: overview.yesterdayCreates ?? 0,
              },
        chain.symbol
    )

    return (
        <EvmLabelsProvider tokens={labels.tokens} contracts={labels.contracts}>
            <div>
                <Refresh ms={chain.blockTime * 1000} />
                <div className="mt-6">
                    <h1 className="text-lg font-semibold">EVM Transactions</h1>
                </div>

                <div className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
                    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
                        <StatTile
                            row
                            className="justify-center"
                            label="Transactions"
                            href="/charts/evm-transactions"
                            value={fmtInt(overview.total)}
                            beside={[{label: 'Yesterday', value: <YesterdayDelta value={overview.yesterdayTotal} />}]}
                        />
                        <StatTile
                            even
                            className="justify-center"
                            label="Fees (Yesterday)"
                            href="/charts/fee-split"
                            value={
                                overview.yesterdayFees != null ? (
                                    <AmountCell planck={overview.yesterdayFees} chain={chain} breakable />
                                ) : (
                                    <span className="text-dim">{NONE}</span>
                                )
                            }
                            beside={[
                                {
                                    label: 'Gas Used (Yesterday)',
                                    href: '/charts/evm-gas-used',
                                    value: overview.yesterdayGasUsed != null ? fmtInt(overview.yesterdayGasUsed) : <span className="text-dim">{NONE}</span>,
                                },
                            ]}
                        />
                    </div>
                    <TxDistributionCard distribution={distribution} />
                </div>

                <div className="mt-4">
                    <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2 text-xs text-muted-foreground">
                        <span>A total of {fmtCount(overview.total, 'transaction')}</span>
                    </div>
                    <Card size="flush">
                        <EvmTxsListTable rows={rows} chain={chain} />
                    </Card>
                    <Pager paging={pg} total={overview.total} href="/txs" />
                </div>
            </div>
        </EvmLabelsProvider>
    )
}

export default withHeads(TxsPage)
