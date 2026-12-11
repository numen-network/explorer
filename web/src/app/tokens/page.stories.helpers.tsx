import {GENESIS_HASH, HEAD, at, block} from '../../../../mock/fixtures.js'
import {pageStory} from '../../../.storybook/page'

export interface TokensListOptions {
    tokens?: object[]
    nftCollections?: object[]
    plain?: number
    pairs?: number
    erc721?: number
    erc1155?: number
    weekTokens?: number
    weekNfts?: number
    headTimestamp?: string | null
    weekSinceBlock?: number | null
    tab?: string
    searchParams?: Record<string, string>
}

export const tokensTracker = ({
    tokens = [],
    nftCollections = [],
    plain = tokens.length,
    pairs = 0,
    erc721 = 0,
    erc1155 = 0,
    weekTokens = 0,
    weekNfts = 0,
    headTimestamp,
    weekSinceBlock = HEAD - 10_000,
    tab,
    searchParams = {},
}: TokensListOptions) =>
    pageStory(
        {
            blocks: ({where}: {where?: {height_eq?: number; timestamp_gte?: string}} = {}) => {
                if (where?.height_eq === 0) return [{height: 0, hash: GENESIS_HASH}]
                if (where?.timestamp_gte != null) return weekSinceBlock != null ? [{height: weekSinceBlock}] : []
                return [{height: HEAD, timestamp: headTimestamp !== undefined ? headTimestamp : at(HEAD), specVersion: block(HEAD).specVersion}]
            },
            tokens,
            nftCollections,
            tokensConnection: ({where}: {where?: {token0_isNull?: boolean; firstBlock_gte?: number}}) => {
                if (where?.firstBlock_gte != null) return {totalCount: weekTokens}
                return {totalCount: where?.token0_isNull ? plain : pairs}
            },
            nftCollectionsConnection: ({where}: {where?: {standard_eq?: string; firstBlock_gte?: number}}) => {
                if (where?.firstBlock_gte != null) return {totalCount: weekNfts}
                return {totalCount: where?.standard_eq === 'ERC721' ? erc721 : erc1155}
            },
        },
        {searchParams: {...(tab ? {tab} : {}), ...searchParams}}
    )

// shorthand for ERC20 / LP stories
export const list = (rows: object[], plain = rows.length, pairs = 0, tab?: string) =>
    tokensTracker({tokens: rows, plain, pairs, tab})
