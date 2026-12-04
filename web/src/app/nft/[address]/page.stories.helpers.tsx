import type {RequestHandler} from 'msw'
import type {NftCollectionRow, NftHolderRow, NftTokenRow, NftTransferRow, TokenContractDeploy, TokenRow} from '@/lib/gql'
import {HOLDER_DIST_LIMIT} from '@/lib/holderDistribution'
import {DAY_MS} from '@/lib/nft'
import {at, block, HEAD, headUnder, paged} from '../../../../../mock/fixtures.js'
import {nftCollection} from '../../../../../mock/fixtures/evm.js'
import {nftEmptyRpc} from '../../../../.storybook/nftMetadata'
import {pageStory} from '../../../../.storybook/page'

export const nftCollectionPage = (
    col: NftCollectionRow,
    {
        transfers = [],
        transferCount = transfers.length,
        holders = [],
        topHolders = holders,
        tokens = [],
        yesterdayTransfers = 0,
        dayBeforeTransfers = 0,
        contractInfo = null,
        blockTimes,
        headTimestamp,
        knownTokens = [],
        contracts = [],
        created = [],
        msw = [],
    }: {
        transfers?: NftTransferRow[]
        transferCount?: number
        holders?: NftHolderRow[]
        topHolders?: NftHolderRow[]
        tokens?: NftTokenRow[]
        yesterdayTransfers?: number
        dayBeforeTransfers?: number
        contractInfo?: TokenContractDeploy | null
        blockTimes?: Record<number, string | null>
        headTimestamp?: string | null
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
    let servedTodayStart: string | null = null

    const matchHolders = (where?: {address_containsInsensitive?: string; AND?: {address_containsInsensitive?: string}[]}) => {
        const q = (where?.address_containsInsensitive ?? where?.AND?.find(c => c.address_containsInsensitive != null)?.address_containsInsensitive)?.toLowerCase()
        return q ? holders.filter(h => h.address.toLowerCase().includes(q)) : holders
    }

    const matchTokens = (where?: {owner_eq?: string; tokenId_eq?: string}) =>
        tokens.filter(t => {
            if (where?.owner_eq != null && t.owner?.toLowerCase() !== where.owner_eq.toLowerCase()) return false
            if (where?.tokenId_eq != null && t.tokenId !== where.tokenId_eq) return false
            return true
        })

    return pageStory(
        {
            blocks: (args?: {where?: {height_eq?: number; timestamp_in?: unknown}}) => {
                if (args?.where?.height_eq != null && args.where.height_eq !== 0) {
                    const h = args.where.height_eq
                    return [{height: h, timestamp: blockTimes && h in blockTimes ? blockTimes[h] : at(h)}]
                }
                if (args?.where?.height_eq !== 0 && args?.where?.timestamp_in == null) {
                    const ts = headTimestamp !== undefined ? headTimestamp : new Date().toISOString()
                    servedTodayStart = ts != null ? new Date(Math.floor(Date.parse(ts) / DAY_MS) * DAY_MS).toISOString() : null
                    return [{height: HEAD, timestamp: ts, specVersion: block(HEAD).specVersion}]
                }
                return headBlocks(args)
            },
            nftCollectionById: col,
            contractById: contractInfo,
            nftTransfers: (args: {limit: number; offset?: number}) => paged(transfers)(args),
            nftTransfersConnection: ({where}: {where?: {timestamp_gte?: string; timestamp_lt?: string}} = {}) => {
                if (where?.timestamp_lt != null) {
                    return {totalCount: where.timestamp_lt === servedTodayStart ? yesterdayTransfers : dayBeforeTransfers}
                }
                return {totalCount: transferCount}
            },
            nftHolders: (args: {where?: {address_containsInsensitive?: string; AND?: {address_containsInsensitive?: string}[]}; limit: number; offset?: number}) =>
                args.limit === HOLDER_DIST_LIMIT ? topHolders : paged(matchHolders(args.where))(args),
            nftHoldersConnection: ({where}: {where?: {address_containsInsensitive?: string; AND?: {address_containsInsensitive?: string}[]}} = {}) => ({totalCount: matchHolders(where).length}),
            nftTokens: (args: {where?: {owner_eq?: string; tokenId_eq?: string}; orderBy?: string[]; limit: number; offset?: number}) => {
                const rows = [...matchTokens(args.where)]
                const asc = args.orderBy?.[0] === 'tokenId_ASC'
                rows.sort((a, b) => {
                    const diff = BigInt(a.tokenId) - BigInt(b.tokenId)
                    return diff === 0n ? 0 : (diff < 0n ? -1 : 1) * (asc ? 1 : -1)
                })
                return paged(rows)(args)
            },
            nftTokensConnection: ({where}: {where?: {owner_eq?: string; tokenId_eq?: string}} = {}) => ({totalCount: matchTokens(where).length}),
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
        {params: {address: col.id}, searchParams, msw: [...msw, nftEmptyRpc]}
    )
}

export const stones = nftCollection(0, 'ERC721') as NftCollectionRow
export const badges = nftCollection(3, 'ERC1155') as NftCollectionRow
export const bare721 = nftCollection(1, 'ERC721', {name: null, symbol: null, totalSupply: null, deployTx: null}) as NftCollectionRow
