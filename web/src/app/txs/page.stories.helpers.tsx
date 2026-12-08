import type {Decorator} from '@storybook/nextjs-vite'
import type {RequestHandler} from 'msw'
import {WellKnownProvider} from '@/components/wellKnown'
import {ss58Encode} from '@/lib/ss58'
import {PRIME_KEY} from '../../../../mock/fixtures/accounts.js'
import {evmAddress, NUMN, pair, token, WTMR} from '../../../../mock/fixtures/evm.js'
import {chainInfo, GENESIS_HASH, HEAD} from '../../../../mock/fixtures.js'
import {pageStory} from '../../../.storybook/page'

export const PINNED_HEAD_AT = '2026-11-20T12:00:00.000Z'

export const HYPERLANE_BRIDGE = '0x0cd52bf83734f86bf3c1e74b702a816001299e96'
export const LP_TOKEN = pair(10, NUMN, {address: WTMR.id, symbol: WTMR.symbol, decimals: WTMR.decimals})
export const ORBIT_TOKEN = token(0)
export const CONTRACT_ADDR = evmAddress(301)

export const wellKnown: Decorator = Story => (
    <WellKnownProvider treasury={ss58Encode(chainInfo.treasuryAccount, chainInfo.ss58)} prime={ss58Encode(PRIME_KEY.id, chainInfo.ss58)} evmChainId={chainInfo.evmChainId}>
        <Story />
    </WellKnownProvider>
)

interface EvmTxConnectionWhere {
    timestamp_gte?: string
    to_isNull?: boolean
    input_eq?: string
    inputSelector_isNull?: boolean
}

export interface TxsStoryOptions {
    total?: number
    headAt?: string | null
    yesterday?: {
        total: number
        calls: number
        transfers: number
        creates: number
        fees?: string
        gasUsed?: string
    } | null
    tokens?: unknown[]
    contracts?: string[]
    searchParams?: Record<string, string>
    msw?: RequestHandler[]
}

export function txsStory(rows: unknown[], opts: TxsStoryOptions = {}) {
    const {
        total = rows.length,
        headAt = PINNED_HEAD_AT,
        yesterday = {total: 0, calls: 0, transfers: 0, creates: 0, fees: '0', gasUsed: '0'},
        tokens = [WTMR, LP_TOKEN, ORBIT_TOKEN],
        contracts = [HYPERLANE_BRIDGE, WTMR.id, LP_TOKEN.id, CONTRACT_ADDR],
        searchParams = {},
        msw = [],
    } = opts

    return pageStory(
        {
            blocks: ({where}: {where?: {height_eq?: number}} = {}) =>
                where?.height_eq === 0 ? [{height: 0, hash: GENESIS_HASH, cumEvmTxs: '0'}] : [{height: HEAD, timestamp: headAt, specVersion: 10200, cumEvmTxs: String(total)}],
            evmTransactions: rows,
            evmTransactionsConnection: ({where}: {where?: EvmTxConnectionWhere} = {}) => {
                if (where?.timestamp_gte == null) return {totalCount: total}
                if (yesterday == null) return {totalCount: 0}
                if (where.to_isNull === true) return {totalCount: yesterday.creates}
                if (where.input_eq === '0x') return {totalCount: yesterday.transfers}
                if (where.inputSelector_isNull === false) return {totalCount: yesterday.calls}
                return {totalCount: yesterday.total}
            },
            dailyStats: yesterday == null ? [] : [{id: '2026-11-19', evmFees: yesterday.fees ?? '0', evmGasUsed: yesterday.gasUsed ?? '0'}],
            tokens: ({where}: {where?: {id_in?: string[]}} = {}) => {
                const want = where?.id_in ? new Set(where.id_in.map(s => s.toLowerCase())) : null
                return (tokens as {id: string}[]).filter(t => !want || want.has(t.id.toLowerCase()))
            },
            evmAddresses: ({where}: {where?: {id_in?: string[]}} = {}) => {
                const want = where?.id_in ? new Set(where.id_in.map(s => s.toLowerCase())) : null
                return contracts.filter(c => !want || want.has(c.toLowerCase())).map(id => ({id}))
            },
        },
        {searchParams, msw}
    )
}
