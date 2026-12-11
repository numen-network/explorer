import type {RequestHandler} from 'msw'
import type {NftBalanceRow, NftCollectionRow, NftTokenRow, NftTransferRow, TokenContractDeploy, TokenRow} from '@/lib/gql'
import {at, headUnder, paged} from '../../../../../../mock/fixtures.js'
import {NFT_LONG_ID, nftCollection, nftToken} from '../../../../../../mock/fixtures/evm.js'
import {nftEmptyRpc} from '../../../../../.storybook/nftMetadata'
import {pageStory} from '../../../../../.storybook/page'

export const nftItemPage = (
    col: NftCollectionRow,
    item: NftTokenRow,
    {
        transfers = [],
        balances = [],
        balanceCount,
        contractInfo = null,
        blockTimes,
        knownTokens = [],
        contracts = [],
        created = [],
        msw = [],
    }: {
        transfers?: NftTransferRow[]
        balances?: NftBalanceRow[]
        balanceCount?: number
        contractInfo?: TokenContractDeploy | null
        blockTimes?: Record<number, string | null>
        knownTokens?: TokenRow[]
        contracts?: string[]
        created?: object[]
        msw?: RequestHandler[]
    } = {},
    searchParams = {}
) => {
    const tokenLookup = new Map(knownTokens.map(t => [t.id.toLowerCase(), t]))
    const contractSet = new Set([col.id.toLowerCase(), ...contracts.map(c => c.toLowerCase()), ...knownTokens.map(t => t.id.toLowerCase())])
    const headBlocks = headUnder().blocks

    return pageStory(
        {
            blocks: (args?: {where?: {height_eq?: number; timestamp_in?: unknown}}) => {
                if (args?.where?.height_eq != null && args.where.height_eq !== 0) {
                    const h = args.where.height_eq
                    return [{height: h, timestamp: blockTimes && h in blockTimes ? blockTimes[h] : at(h)}]
                }
                return headBlocks(args)
            },
            nftCollectionById: col,
            nftTokenById: item,
            contractById: contractInfo,
            nftTransfers: (args: {limit: number; offset?: number}) => paged(transfers)(args),
            nftBalances: (args: {limit: number; offset?: number}) => paged(balances)(args),
            nftBalancesConnection: {totalCount: balanceCount ?? balances.length},
            evmAddresses: ({where}: {where?: {id_in?: string[]; isContract_eq?: boolean}} = {}) => {
                if (!where?.isContract_eq) return []
                const ids = where.id_in ?? [...contractSet]
                return ids.filter(id => contractSet.has(id.toLowerCase())).map(id => ({id}))
            },
            tokens: ({where}: {where?: {id_in?: string[]}} = {}) =>
                (where?.id_in ?? []).map(id => tokenLookup.get(id.toLowerCase())).filter((t): t is TokenRow => t != null),
            nftCollections: ({where}: {where?: {id_in?: string[]}} = {}) =>
                (where?.id_in ?? []).some(id => id.toLowerCase() === col.id.toLowerCase()) ? [col] : [],
            evmTransactions: created,
        },
        {params: {address: col.id, tokenId: item.tokenId}, searchParams, msw: [...msw, nftEmptyRpc]}
    )
}

export const stones = nftCollection(0, 'ERC721') as NftCollectionRow
export const badges = nftCollection(3, 'ERC1155') as NftCollectionRow
export const stone42 = nftToken(stones, '42') as NftTokenRow
export const badgeLong = nftToken(badges, NFT_LONG_ID, {totalSupply: '1000', holderCount: 15, transferCount: 28}) as NftTokenRow
