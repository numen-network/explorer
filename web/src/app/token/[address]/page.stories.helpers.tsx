import type {RequestHandler} from 'msw'
import type {EvmActivity, TokenRow} from '@/lib/gql'
import {HOLDER_DIST_LIMIT} from '@/lib/holderDistribution'
import {activity, token, UINT256_MAX} from '../../../../../mock/fixtures/evm.js'
import {pageStory} from '../../../../.storybook/page'

// the index answers the activity lookup in an order of its own, so the tallies
// go in reversed and the page has to match them up by address
export const tokenPage = (
    tok: TokenRow,
    {
        holders = [],
        topHolders = holders,
        transfers = [],
        transferCount = transfers.length,
        tallies = holders.map((h, i) => activity(h.address, i)),
        created = [],
        msw = [],
    }: {
        holders?: {address: string; balance?: string}[]
        topHolders?: {balance?: string}[]
        transfers?: object[]
        transferCount?: number
        tallies?: EvmActivity[]
        created?: object[]
        msw?: RequestHandler[]
    } = {},
    searchParams = {}
) =>
    pageStory(
        {
            tokenById: tok,
            tokenHolders: ({limit}: {limit?: number} = {}) => (limit === HOLDER_DIST_LIMIT ? topHolders : holders),
            evmAddresses: [...tallies].reverse(),
            tokenTransfers: transfers,
            tokenTransfersConnection: {totalCount: transferCount},
            evmTransactions: created,
        },
        {params: {address: tok.id}, searchParams, msw}
    )

export const orbit = token(0)
export const solo = token(2, {holderCount: 1, transferCount: 1})
export const bare = token(1, {name: null, symbol: null, decimals: null})

// the largest supply and counts the index can hold, under a name long enough to wrap the heading on a phone
export const huge = token(3, {
    name: 'A token name long enough to wrap the heading on a phone',
    symbol: 'LONGSYMBOLTOKEN',
    decimals: 18,
    totalSupply: UINT256_MAX,
    holderCount: 2_147_483_647,
    transferCount: 2_147_483_647,
})
