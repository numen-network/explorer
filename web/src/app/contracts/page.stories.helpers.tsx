import type {Decorator} from '@storybook/nextjs-vite'
import type {RequestHandler} from 'msw'
import {WellKnownProvider} from '@/components/wellKnown'
import {utcYesterdayBounds} from '@/lib/day'
import {ss58Encode} from '@/lib/ss58'
import {PRIME_KEY} from '../../../../mock/fixtures/accounts.js'
import {evmAddress, NUMN, pair, token, WTMR} from '../../../../mock/fixtures/evm.js'
import {chainInfo, GENESIS_HASH, HEAD, issuance} from '../../../../mock/fixtures.js'
import {pageStory} from '../../../.storybook/page'
import {sourcifyByAddress, sourcifyContracts, type SourcifyListItem} from '../../../.storybook/sourcify'

export const PINNED_HEAD_AT = '2026-11-20T12:00:00.000Z'

export const pinnedBlocks =
    (timestamp: string | null = PINNED_HEAD_AT) =>
    ({where}: {where?: {height_eq?: number}} = {}) =>
        where?.height_eq === 0 ? [{height: 0, hash: GENESIS_HASH}] : [{height: HEAD, timestamp, specVersion: 10300}]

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
export const deployerAddr = (n: number) => evmAddress(700 + n)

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

export interface MockContractListRow {
    id: string
    deployer: string | null
    deployBlock: number | null
    deployTimestamp: string | null
    calls: number
    lastCallBlock: number | null
    lastCallTimestamp: string | null
}

export interface MockVerifiedContract {
    address: string
    match?: 'exact_match' | 'match'
    verifiedAt?: string
    matchId?: string
    name?: string
    fullyQualifiedName?: string
    compiler?: string
    compilerVersion?: string
    license?: string | null
    optimizer?: {enabled: boolean; runs?: number} | null
    hasConstructorArgs?: boolean
    hasLibraries?: boolean
    summaryStatus?: number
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

export const contractListRow = (
    id: string,
    {
        deployer = deployerAddr(1),
        deployBlock = 56_000,
        deployTimestamp = '2026-10-15T08:30:00.000Z',
        calls = 0,
        lastCallBlock = calls > 0 ? 999_500 : null,
        lastCallTimestamp = calls > 0 ? '2026-11-20T10:00:00.000Z' : null,
    }: Partial<Omit<MockContractListRow, 'id'>> = {}
): MockContractListRow => ({
    id: id.toLowerCase(),
    deployer: deployer ? deployer.toLowerCase() : null,
    deployBlock,
    deployTimestamp,
    calls,
    lastCallBlock,
    lastCallTimestamp,
})

interface ContractWhere {
    AND?: ContractWhere[]
    OR?: ContractWhere[]
    id_in?: string[]
    id_not_in?: string[]
    id_containsInsensitive?: string
    deployer_containsInsensitive?: string
}

function matchesContractWhere(row: MockContractListRow, where?: ContractWhere): boolean {
    if (!where) return true
    if (where.AND && !where.AND.every(w => matchesContractWhere(row, w))) return false
    if (where.OR && !where.OR.some(w => matchesContractWhere(row, w))) return false
    if (where.id_in != null && !where.id_in.includes(row.id)) return false
    if (where.id_not_in != null && where.id_not_in.includes(row.id)) return false
    if (where.id_containsInsensitive != null && !row.id.toLowerCase().includes(where.id_containsInsensitive.toLowerCase())) return false
    if (
        where.deployer_containsInsensitive != null &&
        !(row.deployer?.toLowerCase().includes(where.deployer_containsInsensitive.toLowerCase()) ?? false)
    ) {
        return false
    }
    return true
}

function cmpNullableNum(a: number | null, b: number | null, dir: 'ASC' | 'DESC'): number {
    if (a == null && b == null) return 0
    if (a == null) return 1
    if (b == null) return -1
    return dir === 'ASC' ? a - b : b - a
}

function sortContractRows(rows: MockContractListRow[], orderBy?: string | string[]): MockContractListRow[] {
    const keys = Array.isArray(orderBy) ? orderBy : orderBy ? [orderBy] : []
    if (keys.length === 0) return rows
    return [...rows].sort((a, b) => {
        for (const key of keys) {
            let d = 0
            switch (key) {
                case 'calls_DESC':
                    d = b.calls - a.calls
                    break
                case 'calls_ASC':
                    d = a.calls - b.calls
                    break
                case 'deployBlock_DESC_NULLS_LAST':
                    d = cmpNullableNum(a.deployBlock, b.deployBlock, 'DESC')
                    break
                case 'deployBlock_ASC_NULLS_LAST':
                    d = cmpNullableNum(a.deployBlock, b.deployBlock, 'ASC')
                    break
                case 'lastCallBlock_DESC_NULLS_LAST':
                    d = cmpNullableNum(a.lastCallBlock, b.lastCallBlock, 'DESC')
                    break
                case 'lastCallBlock_ASC_NULLS_LAST':
                    d = cmpNullableNum(a.lastCallBlock, b.lastCallBlock, 'ASC')
                    break
                case 'id_ASC':
                    d = a.id.localeCompare(b.id)
                    break
                case 'id_DESC':
                    d = b.id.localeCompare(a.id)
                    break
            }
            if (d !== 0) return d
        }
        return 0
    })
}

interface TokenWhere {
    id_in?: string[]
    OR?: {
        name_containsInsensitive?: string
        symbol_containsInsensitive?: string
        token0Symbol_containsInsensitive?: string
        token1Symbol_containsInsensitive?: string
    }[]
}

const matchTokens =
    (list: typeof CONTRACT_TOKENS) =>
    ({where}: {where?: TokenWhere} = {}) => {
        if (!where) return list
        if (where.id_in != null) return list.filter(t => where.id_in!.includes(t.id))
        if (where.OR != null) {
            return list.filter(t => {
                const pairToken = t as {token0Symbol?: string | null; token1Symbol?: string | null}
                return where.OR!.some(cond => {
                    if (cond.name_containsInsensitive != null && t.name?.toLowerCase().includes(cond.name_containsInsensitive.toLowerCase())) return true
                    if (cond.symbol_containsInsensitive != null && t.symbol?.toLowerCase().includes(cond.symbol_containsInsensitive.toLowerCase())) return true
                    if (
                        cond.token0Symbol_containsInsensitive != null &&
                        pairToken.token0Symbol?.toLowerCase().includes(cond.token0Symbol_containsInsensitive.toLowerCase())
                    ) {
                        return true
                    }
                    if (
                        cond.token1Symbol_containsInsensitive != null &&
                        pairToken.token1Symbol?.toLowerCase().includes(cond.token1Symbol_containsInsensitive.toLowerCase())
                    ) {
                        return true
                    }
                    return false
                })
            })
        }
        return list
    }

function buildSourcifyHandlers(verified: MockVerifiedContract[]): RequestHandler[] {
    const listItems: SourcifyListItem[] = verified.map((v, i) => ({
        address: v.address,
        match: v.match ?? 'exact_match',
        verifiedAt: v.verifiedAt ?? '2026-11-10T09:00:00Z',
        matchId: v.matchId ?? String(1000 - i),
    }))
    const summaries: Record<string, {status?: number; body: object}> = {}
    for (const v of verified) {
        if (v.summaryStatus && v.summaryStatus !== 200) {
            summaries[v.address] = {status: v.summaryStatus, body: {message: `HTTP ${v.summaryStatus}`}}
            continue
        }
        const name = v.name ?? 'Contract'
        const target = `contracts/${name}.sol`
        const fqn = v.fullyQualifiedName ?? `${target}:${name}`
        const colon = fqn.lastIndexOf(':')
        const sourcePath = colon > 0 ? fqn.slice(0, colon) : target
        summaries[v.address] = {
            body: {
                compilation: {
                    compiler: v.compiler ?? 'solc',
                    compilerVersion: v.compilerVersion ?? '0.8.24+commit.e11b9ed9',
                    name,
                    fullyQualifiedName: fqn,
                    compilerSettings: {
                        ...(v.optimizer !== undefined ? (v.optimizer ? {optimizer: v.optimizer} : {}) : {optimizer: {enabled: true, runs: 200}}),
                        ...(v.hasLibraries ? {libraries: {'contracts/Lib.sol': {MathLib: plainContract(99)}}} : {}),
                    },
                },
                metadata: v.license === null ? {sources: {[sourcePath]: {}}} : {sources: {[sourcePath]: {license: v.license ?? 'MIT'}}},
                creationBytecode: v.hasConstructorArgs ? {transformationValues: {constructorArguments: '0000000000000000000000000000000000000000000000000de0b6b3a7640000'}} : null,
            },
        }
    }
    return [sourcifyContracts(listItems), sourcifyByAddress(summaries)]
}

export const contractsListStory = (
    rows: MockContractListRow[],
    {
        total,
        yesterdayDeployed = 0,
        verifiedTotal,
        verifiedYesterday,
        headAt = PINNED_HEAD_AT,
        searchParams = {},
        tokens = CONTRACT_TOKENS,
        factoryCreators = [],
        verified = [],
        sourcifyHandler,
    }: {
        total?: number
        yesterdayDeployed?: number
        verifiedTotal?: number
        verifiedYesterday?: number
        headAt?: string | null
        searchParams?: Record<string, string>
        tokens?: typeof CONTRACT_TOKENS
        factoryCreators?: string[]
        verified?: MockVerifiedContract[]
        sourcifyHandler?: RequestHandler | RequestHandler[]
    } = {}
) => {
    const contractSet = new Set([...rows.map(r => r.id.toLowerCase()), ...factoryCreators.map(a => a.toLowerCase())])
    const allVerifiedIds = new Set(verified.map(v => v.address.toLowerCase()))
    const yesterday = utcYesterdayBounds(headAt)
    const yesterdayVerifiedIds = new Set(
        verified
            .filter(v => {
                if (!yesterday) return false
                const ms = Date.parse(v.verifiedAt ?? '2026-11-10T09:00:00Z')
                return Number.isFinite(ms) && ms >= yesterday.startMs && ms < yesterday.endMs
            })
            .map(v => v.address.toLowerCase())
    )
    const msw = sourcifyHandler
        ? Array.isArray(sourcifyHandler)
            ? sourcifyHandler
            : [sourcifyHandler]
        : buildSourcifyHandlers(verified)

    return pageStory(
        {
            blocks: pinnedBlocks(headAt),
            contracts: ({where, orderBy, limit = 20, offset = 0}: {where?: ContractWhere; orderBy?: string | string[]; limit?: number; offset?: number} = {}) =>
                sortContractRows(
                    rows.filter(r => matchesContractWhere(r, where)),
                    orderBy
                ).slice(offset, offset + limit),
            contractsConnection: ({where}: {where?: ContractWhere} = {}) => {
                const isUnfiltered = !where || Object.keys(where).length === 0
                if (isUnfiltered && total != null) return {totalCount: total}
                if (where != null && Object.keys(where).length === 1 && Array.isArray(where.id_in)) {
                    const ids = where.id_in.map(id => id.toLowerCase())
                    const matchesAll = allVerifiedIds.size > 0 && ids.length === allVerifiedIds.size && ids.every(id => allVerifiedIds.has(id))
                    const matchesYesterday =
                        yesterdayVerifiedIds.size > 0 && ids.length === yesterdayVerifiedIds.size && ids.every(id => yesterdayVerifiedIds.has(id))
                    if (matchesYesterday && !matchesAll && verifiedYesterday != null) return {totalCount: verifiedYesterday}
                    if (matchesAll && verifiedTotal != null) return {totalCount: verifiedTotal}
                }
                return {totalCount: rows.filter(r => matchesContractWhere(r, where)).length}
            },
            dailyStats: ({where}: {where?: {id_eq?: string}} = {}) => (where?.id_eq ? [{contractsDeployed: yesterdayDeployed}] : []),
            tokens: matchTokens(tokens),
            evmAddresses: ({where}: {where?: {id_in?: string[]; isContract_eq?: boolean}} = {}) => {
                const ids = where?.id_in ?? []
                return ids.filter(id => (!where?.isContract_eq || contractSet.has(id.toLowerCase()))).map(id => ({id}))
            },
        },
        {searchParams, msw}
    )
}

export const windowStory = (
    days: MockContractDay[],
    callers: MockCallerDay[],
    searchParams: Record<string, string> = {},
    tokens = CONTRACT_TOKENS
) => {
    const distinctContracts = new Set(days.map(d => d.contract))
    return pageStory(
        {
            blocks: pinnedBlocks(),
            contractDayStats: ({where}: {where?: {day_gte?: string}} = {}) => (where?.day_gte == null ? days : days.filter(d => d.day >= where.day_gte!)),
            contractCallerDays: ({where}: {where?: {day_gte?: string}} = {}) => (where?.day_gte == null ? callers : callers.filter(d => d.day >= where.day_gte!)),
            contractsConnection: {totalCount: distinctContracts.size},
            dailyStats: ({where}: {where?: {id_eq?: string}} = {}) => (where?.id_eq ? [{contractsDeployed: 0}] : []),
            tokens: matchTokens(tokens),
            evmAddresses: () => [],
        },
        Object.keys(searchParams).length > 0 ? {searchParams} : undefined
    )
}

export const allTimeStory = (
    rows: ReturnType<typeof contractAllRow>[],
    {
        total = rows.length,
        cumContractCalls = issuance.cumContractCalls,
        cumContractCallers = issuance.cumContractCallers,
        cumContractCallFees = issuance.cumContractCallFees,
        cumContractCallGas = issuance.cumContractCallGas,
        searchParams = {tab: 'calls', w: 'all'},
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
            blocks: pinnedBlocks(),
            contracts: ({limit = 20, offset = 0}: {limit?: number; offset?: number} = {}) => rows.slice(offset, offset + limit),
            contractsConnection: {totalCount: total},
            dailyStats: ({where}: {where?: {id_eq?: string}} = {}) =>
                where?.id_eq
                    ? [{contractsDeployed: 0}]
                    : rows.length === 0
                      ? []
                      : [{cumContractCalls, cumContractCallers, cumContractCallFees, cumContractCallGas}],
            tokens: matchTokens(tokens),
            evmAddresses: () => [],
        },
        {searchParams}
    )
