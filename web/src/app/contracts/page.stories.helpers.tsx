import type {Decorator} from '@storybook/nextjs-vite'
import {WellKnownProvider} from '@/components/wellKnown'
import {ss58Encode} from '@/lib/ss58'
import {PRIME_KEY} from '../../../../mock/fixtures/accounts.js'
import {evmAddress, NUMN, pair, token, WTMR} from '../../../../mock/fixtures/evm.js'
import {chainInfo, GENESIS_HASH, HEAD, issuance} from '../../../../mock/fixtures.js'
import {pageStory} from '../../../.storybook/page'

export const PINNED_HEAD_AT = '2026-11-20T12:00:00.000Z'

export const pinnedBlocks = ({where}: {where?: {height_eq?: number}} = {}) =>
    where?.height_eq === 0 ? [{height: 0, hash: GENESIS_HASH}] : [{height: HEAD, timestamp: PINNED_HEAD_AT, specVersion: 10300}]

export const wellKnown: Decorator = Story => (
    <WellKnownProvider treasury={ss58Encode(chainInfo.treasuryAccount, chainInfo.ss58)} prime={ss58Encode(PRIME_KEY.id, chainInfo.ss58)} evmChainId={chainInfo.evmChainId}>
        <Story />
    </WellKnownProvider>
)

export const HYPERLANE_BRIDGE = '0x0cd52bf83734f86bf3c1e74b702a816001299e96'
export const NATIVE_ERC20 = chainInfo.nativeErc20
export const LP_TOKEN = pair(10, NUMN, {address: WTMR.id, symbol: WTMR.symbol, decimals: WTMR.decimals})
export const ORBIT_TOKEN = token(0)
export const CONTRACT_TOKENS = [WTMR, LP_TOKEN, ORBIT_TOKEN]

export const plainContract = (n: number) => evmAddress(300 + n)
export const callerAddr = (n: number) => evmAddress(500 + n)

export interface MockContractDay {
    day: string
    contract: string
    calls: number
    failedCalls: number
    callers: number
    gasUsed: string
    fees: string
}

export interface MockCallerDay {
    day: string
    contract: string
    caller: string
}

export const contractDay = (
    contract: string,
    day: string,
    {calls, failedCalls = 0, callers = 1, gasUsed = '0', fees = '0'}: {calls: number; failedCalls?: number; callers?: number; gasUsed?: string; fees?: string}
): MockContractDay => ({
    day,
    contract,
    calls,
    failedCalls,
    callers,
    gasUsed,
    fees,
})

export const callerDays = (contract: string, day: string, callerIds: number[]): MockCallerDay[] =>
    callerIds.map(n => ({day, contract, caller: callerAddr(n)}))

export const contractAllRow = (
    id: string,
    {calls, failedCalls = 0, callers, gasUsed, fees}: {calls: number; failedCalls?: number; callers: number; gasUsed: string; fees: string}
) => ({
    id,
    calls,
    failedCalls,
    callers,
    gasUsed,
    fees,
})

const matchTokens =
    (list: typeof CONTRACT_TOKENS) =>
    ({where}: {where?: {id_in?: string[]}} = {}) =>
        where?.id_in == null ? list : list.filter(t => where.id_in!.includes(t.id))

export const windowStory = (
    days: MockContractDay[],
    callers: MockCallerDay[],
    searchParams: Record<string, string> = {},
    tokens = CONTRACT_TOKENS
) =>
    pageStory(
        {
            blocks: pinnedBlocks,
            contractDayStats: ({where}: {where?: {day_gte?: string}} = {}) => (where?.day_gte == null ? days : days.filter(d => d.day >= where.day_gte!)),
            contractCallerDays: ({where}: {where?: {day_gte?: string}} = {}) => (where?.day_gte == null ? callers : callers.filter(d => d.day >= where.day_gte!)),
            tokens: matchTokens(tokens),
        },
        Object.keys(searchParams).length > 0 ? {searchParams} : undefined
    )

export const allTimeStory = (
    rows: ReturnType<typeof contractAllRow>[],
    {
        total = rows.length,
        cumContractCalls = issuance.cumContractCalls,
        cumContractCallers = issuance.cumContractCallers,
        cumContractCallFees = issuance.cumContractCallFees,
        cumContractCallGas = issuance.cumContractCallGas,
        searchParams = {w: 'all'},
        tokens = CONTRACT_TOKENS,
    }: {
        total?: number
        cumContractCalls?: string
        cumContractCallers?: number
        cumContractCallFees?: string
        cumContractCallGas?: string
        searchParams?: Record<string, string>
        tokens?: typeof CONTRACT_TOKENS
    } = {}
) =>
    pageStory(
        {
            blocks: pinnedBlocks,
            contracts: ({limit = 20, offset = 0}: {limit?: number; offset?: number} = {}) => rows.slice(offset, offset + limit),
            contractsConnection: {totalCount: total},
            dailyStats: [{cumContractCalls, cumContractCallers, cumContractCallFees, cumContractCallGas}],
            tokens: matchTokens(tokens),
        },
        {searchParams}
    )
