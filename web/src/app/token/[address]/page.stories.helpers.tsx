import type {RequestHandler} from 'msw'
import type {EvmActivity, TokenContractDeploy, TokenDayStatRow, TokenRow} from '@/lib/gql'
import {HOLDER_DIST_LIMIT} from '@/lib/holderDistribution'
import {at, block, HEAD, headUnder} from '../../../../../mock/fixtures.js'
import {activity, token, UINT256_MAX} from '../../../../../mock/fixtures/evm.js'
import {pageStory} from '../../../../.storybook/page'

const DAY_MS = 86_400_000

interface TokenHolderWhere {
    AND?: TokenHolderWhere[]
    OR?: TokenHolderWhere[]
    token?: {id_eq?: string}
    id_lt?: string
    balance_gt?: string
    balance_eq?: string
}

function matchTokenHolder(row: {id?: string; balance?: string | null}, where?: TokenHolderWhere): boolean {
    if (!where) return true
    if (where.AND) return where.AND.every(w => matchTokenHolder(row, w))
    if (where.OR) return where.OR.some(w => matchTokenHolder(row, w))
    if (where.balance_gt != null) {
        if (row.balance == null || BigInt(row.balance) <= BigInt(where.balance_gt)) return false
    }
    if (where.balance_eq != null) {
        if (row.balance == null || BigInt(row.balance) !== BigInt(where.balance_eq)) return false
    }
    if (where.id_lt != null && (row.id == null || row.id >= where.id_lt)) return false
    return true
}

// the index answers the activity lookup in an order of its own, so the tallies
// go in reversed and the page has to match them up by address
export const tokenPage = (
    tok: TokenRow,
    {
        holders = [],
        topHolders = holders,
        holderLookup,
        transfers = [],
        transferCount = transfers.length,
        yesterdayTransfers = 0,
        dayBeforeTransfers = 0,
        contractInfo = null,
        blockTimes,
        headTimestamp,
        pools = [],
        poolCount = pools.length,
        swaps = {},
        knownTokens = [],
        contracts = [],
        tallies = holders.map((h, i) => activity(h.address, i)),
        created = [],
        tokenDays = [],
        priorDay = null,
        msw = [],
    }: {
        holders?: {id?: string; address: string; balance?: string | null}[]
        topHolders?: {id?: string; address?: string; balance?: string | null}[]
        holderLookup?: {id: string; address: string; balance: string | null} | null
        transfers?: object[]
        transferCount?: number
        yesterdayTransfers?: number
        dayBeforeTransfers?: number
        contractInfo?: TokenContractDeploy | null
        blockTimes?: Record<number, string | null>
        headTimestamp?: string | null
        pools?: TokenRow[]
        poolCount?: number
        swaps?: Record<string, number>
        knownTokens?: TokenRow[]
        contracts?: string[]
        tallies?: EvmActivity[]
        created?: object[]
        tokenDays?: TokenDayStatRow[]
        priorDay?: TokenDayStatRow | null
        msw?: RequestHandler[]
    } = {},
    searchParams = {}
) => {
    const swapMap = Object.fromEntries(Object.entries(swaps).map(([k, v]) => [k.toLowerCase(), v]))
    const tokenLookup = new Map([tok, ...pools, ...knownTokens].map(t => [t.id.toLowerCase(), t]))
    const contractSet = new Set([
        ...tallies.filter(a => a.isContract).map(a => a.id.toLowerCase()),
        ...contracts.map(c => c.toLowerCase()),
        ...[tok, ...pools, ...knownTokens].map(t => t.id.toLowerCase()),
    ])
    const holderPool = [...new Map([...topHolders, ...holders].filter(h => h.id != null).map(h => [h.id!, h])).values()]
    const headBlocks = headUnder().blocks
    let servedTodayStart: string | null = null
    return pageStory(
        {
            blocks: (args?: {where?: {height_eq?: number; timestamp_in?: unknown}}) => {
                if (args?.where?.height_eq === 0) {
                    const [genesis] = headBlocks(args)
                    return [{...genesis, timestamp: blockTimes && 0 in blockTimes ? blockTimes[0] : null}]
                }
                if (args?.where?.height_eq != null) {
                    const h = args.where.height_eq
                    return [{height: h, timestamp: blockTimes && h in blockTimes ? blockTimes[h] : at(h)}]
                }
                if (args?.where?.timestamp_in == null) {
                    const ts = headTimestamp !== undefined ? headTimestamp : new Date().toISOString()
                    servedTodayStart = ts != null ? new Date(Math.floor(Date.parse(ts) / DAY_MS) * DAY_MS).toISOString() : null
                    return [{height: HEAD, timestamp: ts, specVersion: block(HEAD).specVersion}]
                }
                return headBlocks(args)
            },
            tokenById: tok,
            contractById: contractInfo,
            tokenHolders: ({limit}: {limit?: number} = {}) => (limit === HOLDER_DIST_LIMIT ? topHolders : holders),
            tokenHolderById: ({id}: {id: string}) => (holderLookup !== undefined ? (holderLookup?.id === id ? holderLookup : null) : (holderPool.find(h => h.id === id) ?? null)),
            tokenHoldersConnection: ({where}: {where?: TokenHolderWhere} = {}) => ({
                totalCount: holderPool.filter(h => h.balance != null && BigInt(h.balance) > 0n && matchTokenHolder(h, where)).length,
            }),
            evmAddresses: ({where}: {where?: {id_in?: string[]; isContract_eq?: boolean}} = {}) => {
                if (where?.isContract_eq) {
                    const ids = where.id_in ?? [...contractSet]
                    return ids.filter(id => contractSet.has(id.toLowerCase())).map(id => ({id}))
                }
                return [...tallies].reverse()
            },
            tokenTransfers: transfers,
            tokenTransfersConnection: ({where}: {where?: {timestamp_gte?: string; timestamp_lt?: string}} = {}) => {
                if (where?.timestamp_lt != null) {
                    return {totalCount: where.timestamp_lt === servedTodayStart ? yesterdayTransfers : dayBeforeTransfers}
                }
                return {totalCount: transferCount}
            },
            tokens: ({where}: {where?: {OR?: unknown[]; id_in?: string[]}} = {}) => {
                if (where?.OR) return pools
                if (where?.id_in) return where.id_in.map(id => tokenLookup.get(id.toLowerCase())).filter((t): t is TokenRow => t != null)
                return []
            },
            tokensConnection: {totalCount: poolCount},
            evmLogsConnection: ({where}: {where?: {address_eq?: string}} = {}) => ({
                totalCount: where?.address_eq ? (swapMap[where.address_eq.toLowerCase()] ?? 0) : 0,
            }),
            evmTransactions: created,
            tokenDayStats: ({where}: {where?: {day_lt?: string; day_gte?: string; day_lte?: string}} = {}) => {
                if (where?.day_lt != null) {
                    if (priorDay && priorDay.day < where.day_lt) return [priorDay]
                    const earlier = tokenDays.filter(r => r.day < where.day_lt!)
                    return earlier.length > 0 ? [earlier.at(-1)!] : []
                }
                return tokenDays.filter(r => (!where?.day_gte || r.day >= where.day_gte) && (!where?.day_lte || r.day <= where.day_lte))
            },
        },
        {params: {address: tok.id}, searchParams, msw}
    )
}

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
