import Link from 'next/link'
import {notFound} from 'next/navigation'
import ContractPanel from '@/components/ContractPanel'
import CopyBtn from '@/components/CopyBtn'
import HoldingsTable from '@/components/HoldingsTable'
import Pager from '@/components/Pager'
import {AddrMark} from '@/components/addrHot'
import {TabNav, panelTabs, type Panel} from '@/components/Tabs'
import PairBadge from '@/components/PairBadge'
import TokenIcon from '@/components/TokenIcon'
import TokenTransfersPanel, {type TokenTransfersFilter} from '@/components/TokenTransfersPanel'
import {Jump} from '@/components/links'
import NumenOnlyBadge from '@/components/NumenOnlyBadge'
import {Badge} from '@/components/ui/badge'
import {Card} from '@/components/ui/card'
import {chainDbHead, chainProps} from '@/lib/chain'
import {wellKnownAccount} from '@/lib/config'
import {contractData} from '@/lib/contract'
import {evmMappedAccount, isH160, isRevivePaddedAccount} from '@/lib/evm'
import {decodeEvmTxMethods} from '@/lib/evmDecode'
import {evmAddressData} from '@/lib/gql'
import {shortHash} from '@/lib/format'
import {paging} from '@/lib/paging'
import {loadRuntimes, runsRevive} from '@/lib/runtime'
import {ss58Encode} from '@/lib/ss58'
import {EvmTxsTable} from './tables'
import {withHeads} from '@/components/withHeads'

export const dynamic = 'force-dynamic'

export async function generateMetadata(props: PageProps<'/address/[address]'>) {
    const {address} = await props.params
    return {title: `EVM ${shortHash(address)}`}
}

async function EvmAddressPage(props: PageProps<'/address/[address]'>) {
    const {address: raw} = await props.params
    const sp = await props.searchParams
    const tab = String(sp.tab ?? '')
    if (!isH160(raw)) notFound()
    const address = raw.toLowerCase()
    const pg = paging(sp)
    const [chain, head, data] = await Promise.all([chainProps(), chainDbHead(), evmAddressData(address, {limit: pg.size, offset: pg.offset}), loadRuntimes()])
    const revive = runsRevive(head.specVersion)
    const owner = revive ? data.mapped[0]?.id : undefined
    const numenOnly = owner != null && !isRevivePaddedAccount(owner)
    const mapped = ss58Encode(owner ?? evmMappedAccount(address, revive), chain.ss58)
    const isContract = data.created.length > 0 || data.asToken !== null
    const known = wellKnownAccount(address, chain.evmChainId)
    const showTxs = tab !== 'transfers' && !(tab === 'holdings' && data.holdingCount.totalCount > 0) && !(tab === 'contract' && isContract)
    const [contract, methods] = await Promise.all([
        isContract && tab === 'contract' ? contractData(address) : Promise.resolve(null),
        showTxs ? decodeEvmTxMethods(chain.evmChainId, address, isContract, data.txs) : Promise.resolve({}),
    ])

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
    if (isContract) panels.push({slug: 'contract', label: 'Contract', body: () => contract && <ContractPanel address={address} data={contract} />})

    const tabs = panelTabs(panels, tab, s => `/address/${address}?tab=${s}`)

    return (
        <div>
            <div className="mt-6">
                <div className="flex flex-wrap items-center gap-2.5">
                    <h1 className="text-lg font-semibold">{numenOnly ? '0x address' : 'EVM address'}</h1>
                    {numenOnly && <NumenOnlyBadge />}
                    {known && <Badge variant="primary">{known.label}</Badge>}
                    {isContract && <Badge variant="primary">Contract</Badge>}
                    {data.asToken && (
                        <Link href={`/token/${address}`} className="text-sm text-primary hover:underline">
                            <TokenIcon addr={address} />
                            {data.asToken.name ?? 'Token'} {data.asToken.symbol ? `(${data.asToken.symbol})` : ''} <Jump />
                        </Link>
                    )}
                    {data.asToken && <PairBadge token={data.asToken} />}
                </div>
                <div className="mt-1 font-mono text-[13px] break-all text-muted-foreground">
                    <AddrMark addr={address}>{address}</AddrMark>
                    <CopyBtn text={address} />
                </div>
                <div className="mt-1 text-[13px] text-muted-foreground">
                    <span className="mr-2">{numenOnly ? 'Derived from' : 'Mapped substrate account'}</span>
                    <AddrMark addr={mapped} render={<Link href={`/account/${mapped}`} className="font-mono break-all text-primary hover:underline" />}>
                        {mapped}
                    </AddrMark>
                    <span className="ml-2 text-xs text-dim">{numenOnly ? 'balances live there' : `${revive ? 'both ways' : 'one way'}, balances live there`}</span>
                </div>
            </div>

            <div className="mt-7">
                <TabNav aria-label="Address" items={tabs.items} />
                <div className="mt-4">{tabs.active.body()}</div>
            </div>
        </div>
    )
}

export default withHeads(EvmAddressPage)
