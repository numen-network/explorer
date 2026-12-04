import {NONE} from '@/components/Detail'
import Pager from '@/components/Pager'
import StatTile from '@/components/StatTile'
import {TabNav, panelTabs} from '@/components/Tabs'
import {Card} from '@/components/ui/card'
import {withHeads} from '@/components/withHeads'
import {chainDbHead, chainProps} from '@/lib/chain'
import {fmtInt} from '@/lib/format'
import {blockHeightSince, tokensPage, type TokensTab} from '@/lib/gql'
import {DAY_MS} from '@/lib/nft'
import {paging} from '@/lib/paging'
import {NftCollectionsTable, TokensTable} from './table'

export const dynamic = 'force-dynamic'
export const metadata = {title: 'Tokens'}

const href = (slug: string) => `/tokens?tab=${slug}`

function tabOf(raw: string): TokensTab {
    if (raw === 'lp' || raw === 'erc721' || raw === 'erc1155') return raw
    return 'erc20'
}

function SevenDayDelta({value}: {value: number | null}) {
    if (value == null) return <span className="text-dim">{NONE}</span>
    if (value > 0) return <span className="text-good">+{fmtInt(value)}</span>
    return <span className="text-dim">+0</span>
}

async function TokensPage(props: PageProps<'/tokens'>) {
    const sp = await props.searchParams
    const activeTab = tabOf(String(sp.tab ?? ''))
    const pg = paging(sp)
    const [, head] = await Promise.all([chainProps(), chainDbHead()])
    const weekStartIso = head.timestamp != null && Number.isFinite(Date.parse(head.timestamp)) ? new Date(Date.parse(head.timestamp) - 7 * DAY_MS).toISOString() : null
    const weekSinceBlock = weekStartIso != null ? await blockHeightSince(weekStartIso) : null
    const {tokens, nftCollections, plain, pairs, erc721, erc1155, weekAdded} = await tokensPage(activeTab, pg.size, pg.offset, weekSinceBlock)

    const totalTokens = plain.totalCount + pairs.totalCount + erc721.totalCount + erc1155.totalCount

    const erc20List = (slug: TokensTab, total: number) => (
        <>
            <Card size="flush">
                <TokensTable rows={tokens} />
            </Card>
            <Pager paging={pg} total={total} href={href(slug)} />
        </>
    )

    const nftList = (slug: TokensTab, total: number, standard: string) => (
        <>
            <Card size="flush">
                <NftCollectionsTable rows={nftCollections} standard={standard} />
            </Card>
            <Pager paging={pg} total={total} href={href(slug)} />
        </>
    )

    const tabs = panelTabs(
        [
            {slug: 'erc20', label: 'ERC20', count: plain.totalCount, body: () => erc20List('erc20', plain.totalCount)},
            {slug: 'lp', label: 'LP', count: pairs.totalCount, body: () => erc20List('lp', pairs.totalCount)},
            {slug: 'erc721', label: 'ERC721', count: erc721.totalCount, body: () => nftList('erc721', erc721.totalCount, 'ERC721')},
            {slug: 'erc1155', label: 'ERC1155', count: erc1155.totalCount, body: () => nftList('erc1155', erc1155.totalCount, 'ERC1155')},
        ],
        activeTab,
        href
    )

    return (
        <div>
            <h1 className="mt-6 text-lg font-semibold">Token Tracker</h1>
            <div className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
                <StatTile
                    row
                    label="Total Tokens"
                    value={fmtInt(totalTokens)}
                    beside={[{label: '7d', value: <SevenDayDelta value={weekAdded} />}]}
                />
                <StatTile
                    pairs
                    label="ERC20"
                    href={href('erc20')}
                    value={fmtInt(plain.totalCount)}
                    beside={[
                        {label: 'LP', href: href('lp'), value: fmtInt(pairs.totalCount)},
                        {label: 'ERC721', href: href('erc721'), value: fmtInt(erc721.totalCount)},
                        {label: 'ERC1155', href: href('erc1155'), value: fmtInt(erc1155.totalCount)},
                    ]}
                />
            </div>
            <div className="mt-4">
                <TabNav aria-label="Tokens" items={tabs.items} />
                <div className="mt-4">{tabs.active.body()}</div>
            </div>
        </div>
    )
}

export default withHeads(TokensPage)
