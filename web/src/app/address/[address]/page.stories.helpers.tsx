import type {RequestHandler} from 'msw'
import {evmMappedAccount} from '@/lib/evm'
import {at, block, HEAD, headUnder, paged} from '../../../../../mock/fixtures.js'
import {
    bytecode,
    calldata,
    evmAddress,
    evmTx,
    exit,
    EXIT,
    matchEvmLog,
    matchTokenApproval,
    matchTokenApprovalEvent,
    matchTokenTransfer,
    SELECTOR,
    token,
    UINT256_MAX,
    units,
    WTMR,
} from '../../../../../mock/fixtures/evm.js'
import {pageStory} from '../../../../.storybook/page'

interface CreatedTx {
    id?: string
    from?: string
    timestamp?: string
    block?: {height?: number}
}

export interface PublishedContractMock {
    id: string
    deployBlock: number | null
    deployTimestamp: string | null
    token?: {id: string} | null
    txCount?: number
    balance?: string
}

interface ContractDayMock {
    day: string
    calls: number
    failedCalls: number
    callers: number
    gasUsed: string
    fees: string
}

interface ContractMethodDayMock {
    day: string
    selector: string | null
    calls: number
    failedCalls: number
}

interface ContractCallerDayMock {
    day: string
    caller: string
    calls: number
}

interface AddressData {
    txs?: object[]
    transfers?: object[]
    transferCount?: number
    holdings?: object[]
    notHeld?: object[]
    approvals?: object[]
    approvalEvents?: object[]
    tokens?: {id: string}[]
    nfts?: {id: string}[]
    logs?: object[]
    created?: object[]
    published?: PublishedContractMock[]
    // explicit Contract row; when omitted and created has an entry, inferred from created[0]
    contractInfo?: object | null
    asToken?: object | null
    asNft?: object | null
    // the account an index row says the H160 maps to
    mapped?: object[]
    // account row read by fallback id when mapped is absent or under Frontier
    fallback?: object | null
    evmAddress?: object | null
    // contract addresses returned by evmLabels
    contracts?: string[]
    // fixed timestamps keyed by block height, overrides the relative at(height) fallback
    blockTimes?: Record<number, string | null>
    // fixed head timestamp for deterministic UTC date windows in Analysis stories (null models a genesis-only head)
    headTimestamp?: string | null
    // daily contract analytics fixtures
    contractDays?: ContractDayMock[]
    priorContractDay?: ContractDayMock | null
    contractMethodDays?: ContractMethodDayMock[]
    contractCallerDays?: ContractCallerDayMock[]
    // the runtime of the newest indexed block
    specVersion?: number
}

type HolderArgs = {where: {balance_gt?: number}; limit: number; offset: number}
type TransferArgs = {where?: Record<string, unknown>; limit: number; offset: number}
type LogArgs = {where?: Record<string, unknown>; orderBy?: string | string[]; limit?: number; offset?: number}
type ContractArgs = {orderBy?: string | string[]; limit?: number; offset?: number}
type AccountArgs = {where?: {evmAddress_eq?: string; evmAddress_in?: string[]; id_in?: string[]}}
type BlockArgs = {where?: {height_eq?: number; height_in?: number[]; timestamp_in?: unknown}}

type ContractDayArgs = {where?: {day_gte?: string; day_lte?: string; day_lt?: string; day_eq?: string}; orderBy?: string | string[]; limit?: number}
type ContractMethodDayArgs = {where?: {day_gte?: string; day_lte?: string}}
type ContractCallerDayArgs = {where?: {day_gte?: string; day_lte?: string; day_eq?: string}; orderBy?: string | string[]; limit?: number; offset?: number}

// the page asks evmTransactions for the address's own list, and ContractPanel asks it again without OR for the create tx.
// the index keeps rows for tokens the address doesn't hold, only a query asking for a balance above zero leaves them out
export const addressPage = (
    address: string,
    {
        txs = [],
        transfers = [],
        transferCount,
        holdings = [],
        notHeld = [],
        approvals = [],
        approvalEvents = [],
        tokens = [],
        nfts = [],
        logs = [],
        created = [],
        published = [],
        contractInfo,
        asToken = null,
        asNft = null,
        mapped = [],
        fallback = null,
        evmAddress: evm = null,
        contracts = [],
        blockTimes,
        headTimestamp,
        contractDays = [],
        priorContractDay = null,
        contractMethodDays = [],
        contractCallerDays = [],
        specVersion,
    }: AddressData = {},
    searchParams = {},
    msw: RequestHandler[] = []
) => {
    const holderRows = ({where}: HolderArgs) => (where.balance_gt === 0 ? holdings : [...holdings, ...notHeld])
    const matchingTransfers = (where?: Record<string, unknown>) => transfers.filter(t => matchTokenTransfer(t, where))
    const matchingApprovals = (where?: Record<string, unknown>) => approvals.filter(a => matchTokenApproval(a, where))
    const matchingApprovalEvents = (where?: Record<string, unknown>) => approvalEvents.filter(e => matchTokenApprovalEvent(e, where))
    const matchingLogs = (where?: Record<string, unknown>) => logs.filter(l => matchEvmLog(l, where))
    const orderedLogs = (args: LogArgs) => {
        const rows = matchingLogs(args.where) as {topic0?: string | null; block?: {height: number}; logIndex?: number}[]
        const order = Array.isArray(args.orderBy) ? args.orderBy : args.orderBy ? [args.orderBy] : []
        if (order[0] === 'topic0_ASC') {
            rows.sort((a, b) => ((a.topic0 ?? '') < (b.topic0 ?? '') ? -1 : (a.topic0 ?? '') > (b.topic0 ?? '') ? 1 : 0))
        } else if (order[0] === 'block_height_DESC') {
            rows.sort((a, b) => (b.block?.height ?? 0) - (a.block?.height ?? 0) || (b.logIndex ?? 0) - (a.logIndex ?? 0))
        }
        return paged(rows)({limit: args.limit, offset: args.offset})
    }
    const orderedPublished = (args: ContractArgs) => {
        const rows = [...published]
        const order = Array.isArray(args.orderBy) ? args.orderBy : args.orderBy ? [args.orderBy] : []
        const asc = order[0] === 'deployBlock_ASC'
        rows.sort((a, b) => {
            const ba = a.deployBlock ?? 0
            const bb = b.deployBlock ?? 0
            if (ba !== bb) return asc ? ba - bb : bb - ba
            return a.id < b.id ? -1 : a.id > b.id ? 1 : 0
        })
        return paged(rows.map(({id, deployBlock, deployTimestamp}) => ({id, deployBlock, deployTimestamp})))({limit: args.limit, offset: args.offset})
    }
    const publishedById = new Map(published.map(p => [p.id.toLowerCase(), p]))
    const tokenById = new Map<string, {id: string}>()
    for (const p of published) if (p.token != null) tokenById.set(p.id.toLowerCase(), p.token)
    for (const t of tokens) tokenById.set(t.id.toLowerCase(), t)
    const nftById = new Map(nfts.map(n => [n.id.toLowerCase(), n]))
    const publishedFallbackById = new Map<string, string>()
    for (const p of published) {
        if (p.balance == null) continue
        publishedFallbackById.set(evmMappedAccount(p.id, true), p.balance)
        publishedFallbackById.set(evmMappedAccount(p.id, false), p.balance)
    }
    const firstCreated = created[0] as CreatedTx | undefined
    const inferredContract = firstCreated
        ? {
              id: address,
              deployer: firstCreated.from ?? null,
              deployBlock: firstCreated.block?.height ?? null,
              deployTimestamp: firstCreated.timestamp ?? null,
              deployTx: firstCreated.id ? {id: firstCreated.id} : null,
              activeDays: contractDays.filter(d => d.calls > 0).length,
              lastCallBlock: null,
              lastCallTimestamp: null,
          }
        : null
    const resolvedContract =
        contractInfo !== undefined
            ? contractInfo != null
                ? {activeDays: contractDays.filter(d => d.calls > 0).length, ...contractInfo}
                : null
            : inferredContract
    const allContractDays = priorContractDay ? [priorContractDay, ...contractDays] : [...contractDays]
    const filterContractDays = (args?: ContractDayArgs) => {
        const w = args?.where
        if (w?.day_lt != null) {
            const earlier = allContractDays.filter(d => d.day < w.day_lt!).sort((a, b) => (b.day < a.day ? -1 : b.day > a.day ? 1 : 0))
            return args?.limit != null ? earlier.slice(0, args.limit) : earlier
        }
        let rows = allContractDays.filter(
            d =>
                (w?.day_eq == null || d.day === w.day_eq) &&
                (!w?.day_gte || d.day >= w.day_gte) &&
                (!w?.day_lte || d.day <= w.day_lte)
        )
        const order = Array.isArray(args?.orderBy) ? args.orderBy[0] : args?.orderBy
        rows = rows.sort((a, b) => (order === 'day_DESC' ? (b.day < a.day ? -1 : b.day > a.day ? 1 : 0) : a.day < b.day ? -1 : a.day > b.day ? 1 : 0))
        return args?.limit != null ? rows.slice(0, args.limit) : rows
    }
    const filterMethodDays = (args?: ContractMethodDayArgs) => {
        const w = args?.where
        return contractMethodDays.filter(d => (!w?.day_gte || d.day >= w.day_gte) && (!w?.day_lte || d.day <= w.day_lte))
    }
    const filterCallerDays = (args?: ContractCallerDayArgs) => {
        const w = args?.where
        const rows = contractCallerDays.filter(
            d =>
                (w?.day_eq == null || d.day === w.day_eq) &&
                (!w?.day_gte || d.day >= w.day_gte) &&
                (!w?.day_lte || d.day <= w.day_lte)
        )
        const order = Array.isArray(args?.orderBy) ? args.orderBy : args?.orderBy ? [args.orderBy] : []
        if (order[0] === 'calls_DESC') {
            rows.sort((a, b) => b.calls - a.calls || (a.caller < b.caller ? -1 : a.caller > b.caller ? 1 : 0))
        }
        return args?.limit != null ? paged(rows)({limit: args.limit, offset: args.offset ?? 0}) : rows
    }
    const headBlocks = headUnder(specVersion).blocks
    return pageStory(
        {
            evmTransactions: (args: {where: {OR?: unknown}; limit: number; offset: number}) => (args.where.OR ? paged(txs)(args) : created),
            evmTransactionsConnection: {totalCount: txs.length},
            tokenTransfers: (args: TransferArgs) => paged(matchingTransfers(args.where))(args),
            tokenTransfersConnection: (args: {where?: Record<string, unknown>}) => ({totalCount: args.where?.OR && transferCount != null ? transferCount : matchingTransfers(args.where).length}),
            tokenHolders: (args: HolderArgs) => paged(holderRows(args))(args),
            tokenHoldersConnection: (args: HolderArgs) => ({totalCount: holderRows(args).length}),
            tokenApprovals: (args: TransferArgs) => paged(matchingApprovals(args.where))(args),
            tokenApprovalsConnection: (args: {where?: Record<string, unknown>}) => ({totalCount: matchingApprovals(args.where).length}),
            tokenApprovalEvents: (args: TransferArgs) => paged(matchingApprovalEvents(args.where))(args),
            tokenApprovalEventsConnection: (args: {where?: Record<string, unknown>}) => ({totalCount: matchingApprovalEvents(args.where).length}),
            evmLogs: orderedLogs,
            evmLogsConnection: (args: {where?: Record<string, unknown>}) => ({totalCount: matchingLogs(args.where).length}),
            contracts: orderedPublished,
            contractsConnection: {totalCount: published.length},
            contractById: resolvedContract,
            contractDayStats: filterContractDays,
            contractMethodDays: filterMethodDays,
            contractCallerDays: filterCallerDays,
            contractCallerDaysConnection: (args?: ContractCallerDayArgs) => ({totalCount: filterCallerDays({where: args?.where}).length}),
            tokenById: asToken,
            nftCollectionById: asNft,
            tokens: ({where}: {where?: {id_in?: string[]}} = {}) =>
                (where?.id_in ?? []).map(id => tokenById.get(id.toLowerCase())).filter((t): t is NonNullable<typeof t> => t != null),
            nftCollections: ({where}: {where?: {id_in?: string[]}} = {}) =>
                (where?.id_in ?? []).map(id => nftById.get(id.toLowerCase())).filter((n): n is NonNullable<typeof n> => n != null),
            accounts: ({where}: AccountArgs = {}) => {
                if (where?.evmAddress_in != null) {
                    return where.evmAddress_in
                        .map(addr => {
                            const hit = publishedById.get(addr.toLowerCase())
                            return hit?.balance != null ? {id: evmMappedAccount(hit.id, true), evmAddress: hit.id.toLowerCase(), balance: hit.balance} : null
                        })
                        .filter((a): a is NonNullable<typeof a> => a != null)
                }
                if (where?.id_in != null) {
                    return where.id_in
                        .map(id => {
                            const bal = publishedFallbackById.get(id.toLowerCase())
                            return bal != null ? {id: id.toLowerCase(), balance: bal} : null
                        })
                        .filter((a): a is NonNullable<typeof a> => a != null)
                }
                return mapped
            },
            accountById: fallback,
            evmAddressById: evm,
            evmAddresses: ({where}: {where?: {id_in?: string[]; isContract_eq?: boolean}} = {}) => {
                if (where?.isContract_eq) {
                    const set = new Set([...contracts.map(c => c.toLowerCase()), ...publishedById.keys()])
                    return (where.id_in ?? []).filter(id => set.has(id.toLowerCase())).map(id => ({id}))
                }
                if (where?.id_in != null) {
                    return where.id_in
                        .map(id => {
                            const hit = publishedById.get(id.toLowerCase())
                            return hit ? {id: hit.id.toLowerCase(), txCount: hit.txCount ?? 0} : null
                        })
                        .filter((a): a is NonNullable<typeof a> => a != null)
                }
                return []
            },
            blocks: (args?: BlockArgs) => {
                if (args?.where?.height_in != null) {
                    return args.where.height_in.map(h => ({height: h, timestamp: blockTimes && h in blockTimes ? blockTimes[h] : h === 0 ? null : at(h)}))
                }
                if (headTimestamp !== undefined && args?.where?.height_eq !== 0 && args?.where?.timestamp_in == null) {
                    return [{height: headTimestamp === null ? 0 : HEAD, timestamp: headTimestamp, specVersion: specVersion ?? block(HEAD).specVersion}]
                }
                return headBlocks(args)
            },
        },
        {params: {address}, searchParams, msw}
    )
}

export const alice = evmAddress(0)
export const bob = evmAddress(1)

export const everyTx = [
    {from: alice, to: bob, value: units(12.5, 18), txType: 'Legacy'},
    {from: bob, to: alice, value: units(0.000001, 18)},
    {from: alice, to: WTMR.id, input: calldata(SELECTOR.transfer, bob, units(10, 1)), gasLimit: '65000', gasUsed: '51234', txType: 'EIP2930', ...exit(EXIT.returned)},
    {from: alice, to: null, contractAddress: evmAddress(40), input: bytecode(2_048), gasLimit: '3000000', gasUsed: '1800000', ...exit(EXIT.returned)},
    {from: alice, to: WTMR.id, input: calldata(SELECTOR.transfer, bob, units(9_999_999, 1)), gasLimit: '65000', gasUsed: '24871', ...exit(EXIT.reverted)},
    {from: alice, to: token(0).id, input: calldata(SELECTOR.approve, bob, UINT256_MAX), gasLimit: '30000', gasUsed: '30000', ...exit(EXIT.outOfGas)},
    {from: alice, to: bob, value: units(1, 18), txType: 'EIP7702', ...exit(EXIT.notSupported)},
    {from: alice, to: alice, value: units(3, 18)},
    {from: bob, to: alice, value: UINT256_MAX},
]

export const contract = evmAddress(40)
export const deploy = evmTx(900_000, 0, {from: alice, to: null, contractAddress: contract, input: bytecode(2_048), gasLimit: '3000000', gasUsed: '1800000', ...exit(EXIT.returned)})

export const factoryBuilt = token(3, {name: null, symbol: null, deployTx: null})
