import {HEAD, at, block} from '../../../../mock/fixtures.js'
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
    tab?: string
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
    tab,
}: TokensListOptions) =>
    pageStory(
        {
            blocks: ({where}: {where?: {timestamp_gte?: string}} = {}) =>
                where?.timestamp_gte != null ? [{height: HEAD - 10_000}] : [{height: HEAD, timestamp: at(HEAD), specVersion: block(HEAD).specVersion}],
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
        {searchParams: tab ? {tab} : {}}
    )

// shorthand for ERC20 / LP stories
export const list = (rows: object[], plain = rows.length, pairs = 0, tab?: string) =>
    tokensTracker({tokens: rows, plain, pairs, tab})
