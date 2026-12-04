import {cn} from 'cn'
import Link from 'next/link'
import {notFound} from 'next/navigation'
import Approx from '@/components/Approx'
import {AddrMark} from '@/components/addrHot'
import ContractPanel from '@/components/ContractPanel'
import CopyBtn from '@/components/CopyBtn'
import HolderDistribution from '@/components/HolderDistribution'
import Pager from '@/components/Pager'
import {FilterChip} from '@/components/pills'
import StatTile from '@/components/StatTile'
import {TabNav, panelTabs} from '@/components/Tabs'
import {BlockLink, EvmAddrLink, EvmTxLink} from '@/components/links'
import PairBadge from '@/components/PairBadge'
import TokenIcon from '@/components/TokenIcon'
import {TokenTransfersTable} from '@/components/TokenTransfersTable'
import {Badge} from '@/components/ui/badge'
import {Card} from '@/components/ui/card'
import {EvmLabelsProvider} from '@/components/wellKnown'
import {contractData} from '@/lib/contract'
import {isH160} from '@/lib/evm'
import {uniqueEvmAddresses} from '@/lib/evmLabels'
import {fmtInt, shortHash} from '@/lib/format'
import {contractTokens, evmActivity, tokenDetail, tokenHolderBalances} from '@/lib/gql'
import {paging} from '@/lib/paging'
import {HoldersTable} from './tables'
import {withHeads} from '@/components/withHeads'

export const dynamic = 'force-dynamic'

// evm-proxy-detection's names for the kinds it tells apart, any other shows as stored
const PROXY_KIND: Record<string, string> = {
    Eip1167: 'EIP-1167',
    Eip1967Direct: 'EIP-1967',
    Eip1967Beacon: 'EIP-1967 beacon',
    Eip1822: 'EIP-1822',
    Eip2535Diamond: 'EIP-2535',
    Eip897: 'EIP-897',
}

// an EIP-1167 clone has its target baked into its code
const upgradeable = (kind: string) => (kind === 'Eip1167' ? 'fixed' : 'upgradeable')

export async function generateMetadata(props: PageProps<'/token/[address]'>) {
    const {address} = await props.params
    return {title: `Token ${shortHash(address)}`}
}

async function TokenPage(props: PageProps<'/token/[address]'>) {
    const {address: raw} = await props.params
    const sp = await props.searchParams
    const tab = String(sp.tab ?? '')
    const hide = tab === 'transfers' && sp.hide === 'risky' ? 'risky' : ''
    const pg = paging(sp)
    if (!isH160(raw)) notFound()
    const address = raw.toLowerCase()
    const data = await tokenDetail(address, {limit: pg.size, offset: pg.offset}, !!hide)
    const token = data.tokenById
    if (!token) notFound()
    const dec = token.decimals ?? 0
    const symbol = token.symbol ?? undefined
    const deploy = token.deployTx
    const kind = token.proxyType
    const impls = token.implementations ?? []
    const labelIds = uniqueEvmAddresses(
        [deploy?.from, ...impls, ...data.tokenHolders.map(h => h.address), ...data.tokenTransfers.flatMap(t => [t.from, t.to])],
        [token.id]
    )
    const activeTab = tab === 'transfers' || tab === 'contract' ? tab : 'holders'
    // every holder took part in a transfer, so the index tallied each one's activity
    const [{evmAddresses}, contract, fetchedTokens, topHolders] = await Promise.all([
        evmActivity(data.tokenHolders.map(h => h.address)),
        tab === 'contract' ? contractData(address) : null,
        contractTokens(labelIds),
        activeTab === 'holders' && token.holderCount > 0 && token.totalSupply != null && BigInt(token.totalSupply) > 0n
            ? tokenHolderBalances(address)
            : null,
    ])
    const extraImplIds =
        contract?.lookup.status === 'verified' && contract.lookup.contract.proxyResolution?.isProxy
            ? uniqueEvmAddresses(
                  contract.lookup.contract.proxyResolution.implementations.map(i => i.address),
                  [token.id, ...fetchedTokens.map(t => t.id)]
              )
            : []
    const extraImplTokens = await contractTokens(extraImplIds)
    const labelTokens = [token, ...fetchedTokens, ...extraImplTokens]
    const activity = new Map(evmAddresses.map(a => [a.id, a]))
    // a fifth tile turns two rows of two into three over two
    const third = kind ? 'sm:col-span-2 lg:col-span-1' : undefined
    const half = kind ? 'sm:col-span-3 lg:col-span-1' : undefined

    const holders = (
        <div className="flex flex-col gap-3">
            {topHolders && (
                <HolderDistribution
                    balances={topHolders.tokenHolders}
                    holderCount={token.holderCount}
                    totalSupply={token.totalSupply}
                    decimals={dec}
                    symbol={symbol}
                />
            )}
            <div>
                <Card size="flush">
                    <HoldersTable rows={data.tokenHolders.map(h => ({...h, activity: activity.get(h.address)!}))} offset={pg.offset} supply={token.totalSupply} decimals={dec} symbol={symbol} />
                </Card>
                <Pager paging={pg} total={token.holderCount} href={`/token/${address}?tab=holders`} />
            </div>
        </div>
    )

    const transfersHref = `/token/${address}?tab=transfers${hide ? '&hide=risky' : ''}`
    const transfers = (
        <>
            <div className="mb-3 flex flex-wrap items-center gap-2">
                <FilterChip label="Hide risky txns" href={`/token/${address}?tab=transfers${hide ? '' : '&hide=risky'}`} active={!!hide} />
            </div>
            <Card size="flush">
                <TokenTransfersTable rows={data.tokenTransfers} view="token" symbol={symbol} />
            </Card>
            <Pager paging={pg} total={data.tokenTransferCount?.totalCount ?? token.transferCount} href={transfersHref} />
        </>
    )

    const tabs = panelTabs([
        {slug: 'holders', label: 'Holders', count: token.holderCount, body: () => holders},
        {slug: 'transfers', label: 'Transfers', count: token.transferCount, body: () => transfers},
        {slug: 'contract', label: 'Contract', body: () => contract && <ContractPanel address={address} data={contract} />},
    ], tab, s => `/token/${address}?tab=${s}`)

    return (
        <EvmLabelsProvider tokens={labelTokens}>
            <div>
                <div className="mt-6">
                <h1 className="text-lg font-semibold">
                    <TokenIcon addr={token.id} />
                    {token.name ?? 'Token'} {token.symbol && <span className="text-sm font-normal text-muted-foreground">{token.symbol}</span>}
                    <PairBadge token={token} className="ml-2" />
                    {kind && (
                        <Badge variant="idle" className="ml-2 font-normal">
                            Proxy
                        </Badge>
                    )}
                </h1>
                <div className="mt-1 font-mono text-[13px] break-all text-muted-foreground">
                    <AddrMark addr={token.id} render={<Link href={`/address/${token.id}`} className="text-primary hover:underline" />}>
                        {token.id}
                    </AddrMark>
                    <CopyBtn text={token.id} />
                </div>
            </div>

            <div className={cn('mt-4 grid grid-cols-[minmax(0,1fr)] gap-4', kind ? 'sm:grid-cols-6 lg:grid-cols-5' : 'sm:grid-cols-2 lg:grid-cols-4')}>
                <StatTile className={third} label="Total supply" value={token.totalSupply != null ? <Approx planck={token.totalSupply} decimals={dec} symbol={symbol} breakable /> : '—'} />
                <StatTile className={third} label="Holders" value={fmtInt(token.holderCount)} />
                <StatTile className={third} label="Transfers" value={fmtInt(token.transferCount)} />
                <StatTile
                    className={half}
                    label={deploy ? 'Deployed at' : 'First seen'}
                    value={<BlockLink height={deploy?.block.height ?? token.firstBlock} />}
                    chips={
                        deploy
                            ? [
                                  {text: <EvmAddrLink addr={deploy.from} />, note: 'creator', tone: 'idle'},
                                  {text: <EvmTxLink hash={deploy.id} />, note: 'tx', tone: 'idle'},
                              ]
                            : undefined
                    }
                />
                {kind && (
                    <StatTile
                        className={half}
                        label="Implementation"
                        value={impls.length === 1 ? <EvmAddrLink addr={impls[0]} /> : `${fmtInt(impls.length)} facets`}
                        chips={[{text: PROXY_KIND[kind] ?? kind, note: upgradeable(kind), tone: 'idle'}]}
                    />
                )}
            </div>

            <div className="mt-7">
                <TabNav aria-label="Token" items={tabs.items} />
                <div className="mt-4">{tabs.active.body()}</div>
            </div>
        </div>
        </EvmLabelsProvider>
    )
}

export default withHeads(TokenPage)
