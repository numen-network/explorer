import {PREIMAGE_STATUSES, PRIME_PALLETS, SCHEDULER_RESULTS, USERNAME_STATUSES, VALIDATOR_STATES, type ActionKind, type ActionMove, type ContractSort, type ContractStatus, type CounterpartySort, type DelegationSort, type DelegationSortBy, type PreimageStatus, type PrimePallet, type ReferendumSort, type SchedulerResult, type ValidatorSort, type ValidatorSortBy, type ValidatorState, type VestingOrder} from './actionFilters'
import {decisionOf, weigh, type Decision, type OwnVoteAction, type VoteChange, type VoteShape} from './conviction'
import {referendumStatusWhere, referendumTypeWhere, type EnactmentMoment, type ReferendumFilterStatus, type ReferendumType, type RefPhaseFields} from './referendum'
import {isH256} from './evm'
import {SWAP_TOPIC} from './poolRatio'
import {HOLDER_DIST_LIMIT} from './holderDistribution'
import {BAD_JUDGEMENTS, GOOD_JUDGEMENTS} from './identity'
import {splitSubIdentityQuery} from './search'
import {ss58TryDecode} from './ss58'
import {spendStateWhere, type SpendState, type SpendTimes} from './spends'

const GQL = process.env.GQL_HTTP ?? 'http://127.0.0.1:4350/graphql'

export async function gql<T>(query: string, variables?: Record<string, unknown>): Promise<T> {
    const res = await fetch(GQL, {
        method: 'POST',
        headers: {'content-type': 'application/json'},
        body: JSON.stringify({query, variables}),
        cache: 'no-store',
        signal: AbortSignal.timeout(10_000),
    })
    if (!res.ok) throw new Error(`graphql http ${res.status}`)
    const json = (await res.json()) as {data?: T; errors?: {message: string}[]}
    if (json.errors?.length) throw new Error(`graphql ${json.errors[0].message}`)
    if (!json.data) throw new Error('graphql empty response')
    return json.data
}

export interface AccountRef {
    id: string
    identityDisplay: string | null
    identityJson?: unknown
    identitySubName?: string | null
    identitySubData?: unknown
    identitySuper?: {identityDisplay: string | null; identityJson?: unknown} | null
    username?: string | null
}

export interface BlockRow {
    id: string
    height: number
    hash: string
    parentHash: string
    timestamp: string | null
    extrinsicCount: number
    eventCount: number
    logs?: string[]
    difficulty: string
    reward: string
    validatorPotReward: string
    minerFees: string
    treasuryFees: string
    validatorPotFees: string
    nonce: string | null
    workHash: string | null
    specVersion: number
    author: AccountRef | null
}

export interface ObjectRow {
    block: {
        height: number
        hash: string
        timestamp: string
            extrinsicCount: number
        eventCount: number
        workHash: string | null
        author: AccountRef | null
    }
    protocol: string
    vertices: string
}

export interface TopologyRow {
    id: string
    faces: string
}

async function withTopology<T extends {protocol: string}>(objects: T[]) {
    const {meshTopologies} = await gql<{meshTopologies: TopologyRow[]}>(`query ($ids: [String!]!) { meshTopologies(where: {id_in: $ids}) { id faces } }`, {ids: objects.map(o => o.protocol)})
    return objects.map(o => ({...o, topology: meshTopologies.find(t => t.id === o.protocol)!}))
}

export interface CallRef {
    pallet: string
    method: string
}

export interface CallCount extends CallRef {
    count: number
}

export interface TransferRow {
    id: string
    amount: string
    timestamp: string
    call: CallRef | null
    from: AccountRef
    to: AccountRef
    block: {height: number}
    extrinsic: {id: string} | null
}

export interface DailyRow {
    id: string
    date: string
    blocks: number
    extrinsicsSigned: number
    transfers: number
    transferVolume: string
    evmTxs: number
    fees: string
    tsFirst: string
    tsLast: string
    totalBondedEscrow: string | null
    issuanceTotal: string
    issuanceInactive: string
    issuanceTransferable: string
    issuanceReserved: string
    issuanceFrozen: string
    lockedAccounts: number
    reservedAccounts: number
    treasuryPot: string
    cumExtrinsicsSigned: string
    cumTransfers: string
    cumTransferVolume: string
    difficultyClose: string
    difficultySum: string
    difficultyMin: string
    difficultyMax: string
    baseFeeClose: string
    feeMultiplierClose: string
    accountsTotal: number
    accountsActive: number
    referendaTotal: number
    minersActive: number
    rewards: string
    validatorPotRewards: string
    minerFees: string
    feeTreasury: string
    feeValidatorPot: string
    feeMiner: string
    tip: string
    evmFees: string
    substrateFees: string
    weightNormalRefTime: string
    weightOperationalRefTime: string
    weightMandatoryRefTime: string
    weightMaxRefTime: string
    blockSize: string
    blockSizeMax: string
    evmGasUsed: string
    contractCalls: number
    cumContractCalls: string
    contractsDeployed: number
    contractsTotal: number
    contractCallGas: string
    cumContractCallGas: string
    contractCallFees: string
    cumContractCallFees: string
    cumContractCallers: number
}

// every list that shows an account shows the same identity trimmings
const IDENTITY_REF = `id identityDisplay identityJson identitySubName identitySubData identitySuper { identityDisplay identityJson }`
const ACCOUNT_REF = `${IDENTITY_REF} username`

const BLOCK_FIELDS = `id height hash parentHash timestamp extrinsicCount eventCount difficulty reward validatorPotReward minerFees treasuryFees validatorPotFees nonce workHash specVersion author { ${ACCOUNT_REF} }`
const TRANSFER_FIELDS = `id amount timestamp call { pallet method } from { ${ACCOUNT_REF} } to { ${ACCOUNT_REF} } block { height } extrinsic { id }`
const BASELINE_FIELDS = `difficulty issuanceTotal treasuryPot totalBondedEscrow cumExtrinsicsSigned cumTransfers cumEvmTxs`
const DAILY_FIELDS = `id date blocks extrinsicsSigned transfers transferVolume evmTxs fees tsFirst tsLast totalBondedEscrow issuanceTotal issuanceInactive issuanceTransferable issuanceReserved issuanceFrozen lockedAccounts reservedAccounts treasuryPot cumExtrinsicsSigned cumTransfers cumTransferVolume difficultyClose difficultySum difficultyMin difficultyMax baseFeeClose feeMultiplierClose accountsTotal accountsActive referendaTotal minersActive rewards validatorPotRewards minerFees feeTreasury feeValidatorPot feeMiner tip evmFees substrateFees weightNormalRefTime weightOperationalRefTime weightMandatoryRefTime weightMaxRefTime blockSize blockSizeMax evmGasUsed contractCalls cumContractCalls contractsDeployed contractsTotal contractCallGas cumContractCallGas contractCallFees cumContractCallFees cumContractCallers`

// a transfer is keyed by the event that raised it, so id order is event order
const TRANSFER_ORDER = '[timestamp_DESC, id_DESC]'

export interface BaselineRow {
    difficulty: string
    issuanceTotal: string
    treasuryPot: string
    totalBondedEscrow: string | null
    cumExtrinsicsSigned: string
    cumTransfers: string
    cumEvmTxs: string
}

export interface HourlyRow {
    issuanceTransferable: string
    issuanceInactive: string
}

export interface HomeEvmTxRow extends EvmTxRow {
    tokenTransfers: {from: string; amount: string; token: {id: string; symbol: string | null; decimals: number | null}}[]
    extrinsic: {id: string; transfers: {amount: string; from: {id: string}; to: {id: string}}[]}
}

export interface HomeData {
    blocks: BlockRow[]
    minedObjects: (ObjectRow & {topology: TopologyRow})[]
    transfers: TransferRow[]
    dailyStats: DailyRow[]
    accounts: {totalCount: number}
    validators: {totalCount: number}
    sessionHead: {index: number}[]
    evmTotal: {totalCount: number}
    evmTxs: HomeEvmTxRow[]
    referendums: ReferendumRow[]
    referendaCount: {totalCount: number}
    spends: HomeSpendRow[]
    spendsCount: {totalCount: number}
    fresh24: {totalCount: number}
    fresh30: {totalCount: number}
    base24: BaselineRow[]
    base30: BaselineRow[]
    tra24: HourlyRow[]
    tra30: HourlyRow[]
    miners24: {totalCount: number}
    miners30: {totalCount: number}
    minersTotal: {totalCount: number}
    ext24: {totalCount: number}
    ext30: {totalCount: number}
    transfers24: {totalCount: number}
    transfers30: {totalCount: number}
    evm24: {totalCount: number}
    evm30: {totalCount: number}
    ongoing: UpcomingReferendumRow[]
    spendsValid: UpcomingSpendRow[]
    spendsExpire: UpcomingSpendRow[]
    bountiesDue: UpcomingBountyRow[]
}

export interface HomeSpendRow extends SpendTimes {
    id: string
    kind: string
    amount: string
    beneficiary: AccountRef
    referendum: {index: number; title: string | null} | null
}

export interface UpcomingReferendumRow {
    index: number
    title: string | null
    submittedAt: number
    decidingSince: number | null
    confirmingSince: number | null
    trackParams: {preparePeriod: number; decisionPeriod: number; confirmPeriod: number}
}

export interface UpcomingSpendRow {
    id: string
    validFrom: number
    expireAt: number
    referendum: {index: number; title: string | null} | null
}

export interface UpcomingBountyRow {
    index: number
    description: string | null
    updateDue: number
}

// the heights the deadlines are cut at, a spend turning valid counts only within the nearer one
export interface UpcomingWindow {
    head: number
    until: number
    validUntil: number
}

const CLAIMABLE = '["AssetSpendApproved", "PaymentFailed"]'

export async function homeData(since24: string | null, since30: string | null, headAt: string | null, upcoming: UpcomingWindow): Promise<HomeData> {
    const data = await gql<
        Omit<HomeData, 'blocks' | 'evmTotal' | 'ext24' | 'ext30' | 'transfers24' | 'transfers30' | 'evm24' | 'evm30'> & {
            blocks: (BlockRow & Pick<BaselineRow, 'cumExtrinsicsSigned' | 'cumTransfers' | 'cumEvmTxs'>)[]
        }
    >(
        `query ($since24: DateTime, $since30: DateTime, $headAt: DateTime, $head: Int!, $until: Int!, $validUntil: Int!) {
            blocks(where: {height_lte: $head}, orderBy: height_DESC, limit: 1) { ${BLOCK_FIELDS} cumExtrinsicsSigned cumTransfers cumEvmTxs }
            minedObjects(where: {block: {height_lte: $head}}, orderBy: id_DESC, limit: 5) { block { height hash timestamp extrinsicCount eventCount workHash author { ${ACCOUNT_REF} } } protocol vertices }
            transfers(where: {blockHeight_lte: $head}, orderBy: ${TRANSFER_ORDER}, limit: 5) { ${TRANSFER_FIELDS} }
            dailyStats(where: {tsFirst_lte: $headAt}, orderBy: date_DESC, limit: 90) { ${DAILY_FIELDS} }
            accounts: accountsConnection(orderBy: id_ASC, where: {firstSeenBlock_lte: $head}) { totalCount }
            validators: validatorsConnection(orderBy: id_ASC, where: {active_eq: true}) { totalCount }
            sessionHead: sessions(where: {startBlock_lte: $head}, orderBy: index_DESC, limit: 1) { index }
            evmTxs: evmTransactions(where: {blockHeight_lte: $head}, orderBy: [timestamp_DESC, txIndex_DESC], limit: 5) { ${EVM_TX_FIELDS} tokenTransfers(where: {thirdParty_eq: false}, orderBy: logIndex_ASC, limit: 20) { from amount token { id symbol decimals } } extrinsic { transfers(orderBy: id_ASC, limit: 20) { amount from { id } to { id } } } }
            referendums(where: {submittedAt_lte: $head}, orderBy: index_DESC, limit: 5) { ${REFERENDUM_FIELDS} }
            referendaCount: referendumsConnection(orderBy: id_ASC, where: {submittedAt_lte: $head}) { totalCount }
            spends: treasurySpends(where: {block_lte: $head}, orderBy: [block_DESC, indexInBlock_DESC], limit: 5) { id kind status validFrom expireAt paidAt amount beneficiary { ${ACCOUNT_REF} } referendum { index title } }
            spendsCount: treasurySpendsConnection(orderBy: id_ASC, where: {block_lte: $head}) { totalCount }
            fresh24: accountsConnection(orderBy: id_ASC, where: {firstSeenTimestamp_gt: $since24, firstSeenBlock_lte: $head}) { totalCount }
            fresh30: accountsConnection(orderBy: id_ASC, where: {firstSeenTimestamp_gt: $since30, firstSeenBlock_lte: $head}) { totalCount }
            base24: blocks(orderBy: timestamp_DESC, limit: 1, where: {timestamp_lte: $since24}) { ${BASELINE_FIELDS} }
            base30: blocks(orderBy: timestamp_DESC, limit: 1, where: {timestamp_lte: $since30}) { ${BASELINE_FIELDS} }
            tra24: hourlyStats(orderBy: hour_DESC, limit: 1, where: {block: {timestamp_lte: $since24}}) { issuanceTransferable issuanceInactive }
            tra30: hourlyStats(orderBy: hour_DESC, limit: 1, where: {block: {timestamp_lte: $since30}}) { issuanceTransferable issuanceInactive }
            miners24: accountsConnection(orderBy: id_ASC, where: {lastMinedTimestamp_gt: $since24}) { totalCount }
            miners30: accountsConnection(orderBy: id_ASC, where: {lastMinedTimestamp_gt: $since30}) { totalCount }
            minersTotal: accountsConnection(orderBy: id_ASC, where: {lastMinedTimestamp_isNull: false}) { totalCount }
            ongoing: referendums(where: {status_eq: Ongoing, submittedAt_lte: $head}, orderBy: index_ASC, limit: 500) { index title submittedAt decidingSince confirmingSince trackParams { preparePeriod decisionPeriod confirmPeriod } }
            spendsValid: treasurySpends(where: {kind_eq: "spend", status_in: ${CLAIMABLE}, validFrom_gt: $head, validFrom_lte: $validUntil}, orderBy: validFrom_ASC, limit: 500) { id validFrom expireAt referendum { index title } }
            spendsExpire: treasurySpends(where: {kind_eq: "spend", status_in: ${CLAIMABLE}, validFrom_lte: $head, expireAt_gt: $head, expireAt_lte: $until}, orderBy: expireAt_ASC, limit: 500) { id validFrom expireAt referendum { index title } }
            bountiesDue: bounties(where: {status_eq: "Active", updateDue_gt: $head, updateDue_lte: $until}, orderBy: updateDue_ASC, limit: 500) { index description updateDue }
        }`,
        {since24, since30, headAt, ...upcoming}
    )
    const headBlock = data.blocks[0]
    const b24 = data.base24[0]
    const b30 = data.base30[0]
    const diff = (now: string | undefined, prev: string | undefined) => Number(BigInt(now ?? '0') - BigInt(prev ?? '0'))
    return {
        ...data,
        minedObjects: await withTopology(data.minedObjects),
        evmTotal: {totalCount: Number(BigInt(headBlock?.cumEvmTxs ?? '0'))},
        ext24: {totalCount: diff(headBlock?.cumExtrinsicsSigned, b24?.cumExtrinsicsSigned)},
        ext30: {totalCount: diff(headBlock?.cumExtrinsicsSigned, b30?.cumExtrinsicsSigned)},
        transfers24: {totalCount: diff(headBlock?.cumTransfers, b24?.cumTransfers)},
        transfers30: {totalCount: diff(headBlock?.cumTransfers, b30?.cumTransfers)},
        evm24: {totalCount: diff(headBlock?.cumEvmTxs, b24?.cumEvmTxs)},
        evm30: {totalCount: diff(headBlock?.cumEvmTxs, b30?.cumEvmTxs)},
    }
}

export interface MinedBlockRow {
    id: string
    height: number
    hash: string
    timestamp: string
    reward: string
    minerFees: string
}

export function minedBlocks(authorHex: string, limit: number, offset: number) {
    return gql<{blocks: MinedBlockRow[]}>(
        `query ($id: String!, $limit: Int!, $offset: Int!) {
            blocks(where: {author: {id_eq: $id}}, orderBy: height_DESC, limit: $limit, offset: $offset) { id height hash timestamp reward minerFees }
        }`,
        {id: authorHex, limit, offset}
    )
}

// block heights 0..head are dense, so jumping straight to head - offset stays O(1) at any depth
export async function blocksPage(limit: number, offset: number, head: number) {
    const total = head + 1
    const top = head - offset
    if (top < 0) return {blocks: [] as BlockRow[], conn: {totalCount: total}}
    const {blocks} = await gql<{blocks: BlockRow[]}>(
        `query ($limit: Int!, $top: Int!) {
            blocks(where: {height_lte: $top}, orderBy: height_DESC, limit: $limit) { ${BLOCK_FIELDS} }
        }`,
        {limit, top}
    )
    return {blocks, conn: {totalCount: total}}
}

export interface AccountListRow extends AccountRef {
    balance: string
    nonce: number
    firstSeenBlock: number
    lastActiveBlock: number | null
}

export function accountsPage(limit: number, offset: number) {
    return gql<{accounts: AccountListRow[]; conn: {totalCount: number}; dailyStats: {issuanceTotal: string}[]}>(
        `query ($limit: Int!, $offset: Int!) {
            accounts(orderBy: [balance_DESC, id_ASC], limit: $limit, offset: $offset) { ${ACCOUNT_REF} balance nonce firstSeenBlock lastActiveBlock }
            conn: accountsConnection(orderBy: id_ASC) { totalCount }
            dailyStats(orderBy: date_DESC, limit: 1) { issuanceTotal }
        }`,
        {limit, offset}
    )
}

export interface LockedAccountRow extends AccountRef {
    balance: string
    frozen: string
    reserved: string
    locked: string
}

export function lockedAccountsPage(limit: number, offset: number) {
    return gql<{
        accounts: LockedAccountRow[]
        top: (AccountRef & {locked: string})[]
        conn: {totalCount: number}
        dailyStats: {issuanceTotal: string; issuanceTransferable: string}[]
    }>(
        `query ($limit: Int!, $offset: Int!) {
            accounts(where: {locked_gt: "0"}, orderBy: [locked_DESC, id_ASC], limit: $limit, offset: $offset) { ${ACCOUNT_REF} balance frozen reserved locked }
            top: accounts(where: {locked_gt: "0"}, orderBy: [locked_DESC, id_ASC], limit: 5) { ${ACCOUNT_REF} locked }
            conn: accountsConnection(where: {locked_gt: "0"}, orderBy: id_ASC) { totalCount }
            dailyStats(orderBy: date_DESC, limit: 1) { issuanceTotal issuanceTransferable }
        }`,
        {limit, offset}
    )
}

export interface TransferAccountAllRow extends AccountRef {
    transferOutVolume?: string
    transferOutCount?: number
    transferInVolume?: string
    transferInCount?: number
}

export function transferAccountsAllPage(side: 'sent' | 'received', by: 'volume' | 'transfers', limit: number, offset: number) {
    const vol = side === 'sent' ? 'transferOutVolume' : 'transferInVolume'
    const cnt = side === 'sent' ? 'transferOutCount' : 'transferInCount'
    const order = by === 'volume' ? `[${vol}_DESC, ${cnt}_DESC, id_ASC]` : `[${cnt}_DESC, ${vol}_DESC, id_ASC]`
    const where = `{${cnt}_gt: 0}`
    return gql<{
        accounts: TransferAccountAllRow[]
        top: TransferAccountAllRow[]
        conn: {totalCount: number}
        dailyStats: {cumTransfers: string; cumTransferVolume: string}[]
    }>(
        `query ($limit: Int!, $offset: Int!) {
            accounts(where: ${where}, orderBy: ${order}, limit: $limit, offset: $offset) { ${ACCOUNT_REF} ${vol} ${cnt} }
            top: accounts(where: ${where}, orderBy: ${order}, limit: 5) { ${ACCOUNT_REF} ${vol} ${cnt} }
            conn: accountsConnection(where: ${where}, orderBy: id_ASC) { totalCount }
            dailyStats(orderBy: date_DESC, limit: 1) { cumTransfers cumTransferVolume }
        }`,
        {limit, offset}
    )
}

export interface AccountDayTransferRow {
    account: AccountRef
    transfersOut: number
    transferOutVolume: string
    transfersIn: number
    transferInVolume: string
}

export function transferAccountDays(side: 'sent' | 'received', since: string) {
    const fields = side === 'sent' ? 'transfersOut transferOutVolume' : 'transfersIn transferInVolume'
    const filter = side === 'sent' ? 'transfersOut_gt: 0' : 'transfersIn_gt: 0'
    return gql<{accountDays: AccountDayTransferRow[]}>(
        `query ($since: String!) {
            accountDays(where: {day_gte: $since, ${filter}}, orderBy: id_ASC) { account { ${ACCOUNT_REF} } ${fields} }
        }`,
        {since}
    ).then(r => r.accountDays)
}

export interface FeeAccountAllRow extends AccountRef {
    feesPaid: string
    feeTreasuryPaid: string
    feeValidatorPotPaid: string
    feeMinerPaid: string
    tipPaid: string
}

export function feeAccountsAllPage(limit: number, offset: number) {
    return gql<{
        accounts: FeeAccountAllRow[]
        top: (AccountRef & {feesPaid: string})[]
        conn: {totalCount: number}
        dailyStats: {cumFees: string}[]
    }>(
        `query ($limit: Int!, $offset: Int!) {
            accounts(where: {feesPaid_gt: "0"}, orderBy: [feesPaid_DESC, id_ASC], limit: $limit, offset: $offset) { ${ACCOUNT_REF} feesPaid feeTreasuryPaid feeValidatorPotPaid feeMinerPaid tipPaid }
            top: accounts(where: {feesPaid_gt: "0"}, orderBy: [feesPaid_DESC, id_ASC], limit: 5) { ${ACCOUNT_REF} feesPaid }
            conn: accountsConnection(where: {feesPaid_gt: "0"}, orderBy: id_ASC) { totalCount }
            dailyStats(orderBy: date_DESC, limit: 1) { cumFees }
        }`,
        {limit, offset}
    )
}

export interface AccountDayFeeRow {
    account: AccountRef
    fees: string
    feeTreasury: string
    feeValidatorPot: string
    feeMiner: string
    tip: string
}

export function feeAccountDays(since: string) {
    return gql<{accountDays: AccountDayFeeRow[]}>(
        `query ($since: String!) {
            accountDays(where: {day_gte: $since, fees_gt: "0"}, orderBy: id_ASC) { account { ${ACCOUNT_REF} } fees feeTreasury feeValidatorPot feeMiner tip }
        }`,
        {since}
    ).then(r => r.accountDays)
}

export interface ContractAllRow {
    id: string
    calls: number
    failedCalls: number
    callers: number
    gasUsed: string
    fees: string
}

export interface ContractDayRow {
    contract: string
    calls: number
    failedCalls: number
    callers: number
    gasUsed: string
    fees: string
}

export interface ContractCallerDayRow {
    contract: string
    caller: string
}

const CONTRACT_RANK_SPEC = {
    calls: {where: '{calls_gt: 0}', order: '[calls_DESC, callers_DESC, id_ASC]'},
    callers: {where: '{callers_gt: 0}', order: '[callers_DESC, calls_DESC, id_ASC]'},
    fees: {where: '{fees_gt: "0"}', order: '[fees_DESC, calls_DESC, id_ASC]'},
    gas: {where: '{gasUsed_gt: "0"}', order: '[gasUsed_DESC, calls_DESC, id_ASC]'},
} as const

export function contractsAllPage(tab: 'calls' | 'callers' | 'fees' | 'gas', limit: number, offset: number) {
    const {where, order} = CONTRACT_RANK_SPEC[tab]
    return gql<{
        contracts: ContractAllRow[]
        top: ContractAllRow[]
        conn: {totalCount: number}
        dailyStats: {cumContractCalls: string; cumContractCallers: number; cumContractCallFees: string; cumContractCallGas: string}[]
    }>(
        `query ($limit: Int!, $offset: Int!) {
            contracts(where: ${where}, orderBy: ${order}, limit: $limit, offset: $offset) { id calls failedCalls callers gasUsed fees }
            top: contracts(where: ${where}, orderBy: ${order}, limit: 5) { id calls failedCalls callers gasUsed fees }
            conn: contractsConnection(where: ${where}, orderBy: id_ASC) { totalCount }
            dailyStats(orderBy: date_DESC, limit: 1) { cumContractCalls cumContractCallers cumContractCallFees cumContractCallGas }
        }`,
        {limit, offset}
    )
}

export function contractWindowDays(since: string) {
    return gql<{
        contractDayStats: ContractDayRow[]
        contractCallerDays: ContractCallerDayRow[]
    }>(
        `query ($since: String!) {
            contractDayStats(where: {day_gte: $since}, orderBy: id_ASC) { contract calls failedCalls callers gasUsed fees }
            contractCallerDays(where: {day_gte: $since}, orderBy: id_ASC) { contract caller }
        }`,
        {since}
    )
}

export interface ContractListRow {
    id: string
    deployer: string | null
    deployBlock: number | null
    deployTimestamp: string | null
    calls: number
    lastCallBlock: number | null
    lastCallTimestamp: string | null
}

export interface ContractOverview {
    total: number
    yesterdayDeployed: number | null
    verifiedTotal: number | null
    verifiedYesterday: number | null
}

const CONTRACT_LIST_FIELDS = 'id deployer deployBlock deployTimestamp calls lastCallBlock lastCallTimestamp'

export async function contractsOverview(
    yesterdayId: string | null,
    verifiedIds: string[] | null,
    yesterdayVerifiedIds: string[] | null
): Promise<ContractOverview> {
    const vars: string[] = []
    const fields = ['total: contractsConnection(orderBy: id_ASC) { totalCount }']
    const values: Record<string, unknown> = {}

    if (yesterdayId != null) {
        vars.push('$yesterdayId: String!')
        fields.push('yesterday: dailyStats(where: {id_eq: $yesterdayId}, limit: 1) { contractsDeployed }')
        values.yesterdayId = yesterdayId
    }
    const queryVerified = verifiedIds != null && verifiedIds.length > 0
    if (queryVerified) {
        vars.push('$verifiedIds: [String!]!')
        fields.push('verifiedTotal: contractsConnection(where: {id_in: $verifiedIds}, orderBy: id_ASC) { totalCount }')
        values.verifiedIds = verifiedIds
    }
    const queryVerifiedYesterday = yesterdayVerifiedIds != null && yesterdayVerifiedIds.length > 0
    if (queryVerifiedYesterday) {
        vars.push('$yesterdayVerifiedIds: [String!]!')
        fields.push('verifiedYesterday: contractsConnection(where: {id_in: $yesterdayVerifiedIds}, orderBy: id_ASC) { totalCount }')
        values.yesterdayVerifiedIds = yesterdayVerifiedIds
    }

    const sig = vars.length > 0 ? `(${vars.join(', ')})` : ''
    const raw = await gql<{
        total: {totalCount: number}
        yesterday?: {contractsDeployed: number}[]
        verifiedTotal?: {totalCount: number}
        verifiedYesterday?: {totalCount: number}
    }>(`query ${sig} {\n            ${fields.join('\n            ')}\n        }`, values)

    return {
        total: raw.total.totalCount,
        yesterdayDeployed: yesterdayId == null ? null : (raw.yesterday?.[0]?.contractsDeployed ?? 0),
        verifiedTotal: verifiedIds == null ? null : queryVerified ? (raw.verifiedTotal?.totalCount ?? 0) : 0,
        verifiedYesterday: verifiedIds == null || yesterdayId == null ? null : queryVerifiedYesterday ? (raw.verifiedYesterday?.totalCount ?? 0) : 0,
    }
}

export function contractsSearchTokenIds(q: string): Promise<string[]> {
    return gql<{tokens: {id: string}[]}>(
        `query ($q: String!) {
            tokens(where: {OR: [{name_containsInsensitive: $q}, {symbol_containsInsensitive: $q}, {token0Symbol_containsInsensitive: $q}, {token1Symbol_containsInsensitive: $q}]}, orderBy: id_ASC, limit: 200) { id }
        }`,
        {q}
    ).then(r => r.tokens.map(t => t.id))
}

function contractListOrder(sort: ContractSort): string {
    const dir = sort.dir.toUpperCase()
    switch (sort.by) {
        case 'calls':
            return `[calls_${dir}, deployBlock_DESC_NULLS_LAST, id_ASC]`
        case 'deployed':
            return `[deployBlock_${dir}_NULLS_LAST, id_ASC]`
        case 'active':
            return `[lastCallBlock_${dir}_NULLS_LAST, id_ASC]`
    }
}

const andWhere = (parts: (string | null)[]) => {
    const kept = parts.filter((p): p is string => p != null)
    if (kept.length === 0) return '{}'
    if (kept.length === 1) return kept[0]
    return `{AND: [${kept.join(', ')}]}`
}

export async function contractsListPage({
    status,
    q,
    matchedIds,
    verifiedIds,
    sort,
    limit,
    offset,
}: {
    status: ContractStatus | null
    q: string
    matchedIds: string[]
    verifiedIds: string[] | null
    sort: ContractSort
    limit: number
    offset: number
}): Promise<{rows: ContractListRow[]; total: number; all: number; verified: number | null}> {
    const searchPart = q
        ? `{OR: [{id_containsInsensitive: $q}, {deployer_containsInsensitive: $q}${matchedIds.length > 0 ? ', {id_in: $matchedIds}' : ''}]}`
        : null
    const hasVerified = verifiedIds != null && verifiedIds.length > 0

    // verified filter with an empty verified set matches nothing, still count all matching contracts for the chips
    if (status === 'verified' && verifiedIds != null && !hasVerified) {
        const vars: string[] = []
        const values: Record<string, unknown> = {}
        if (q) {
            vars.push('$q: String!')
            values.q = q
            if (matchedIds.length > 0) {
                vars.push('$matchedIds: [String!]!')
                values.matchedIds = matchedIds
            }
        }
        const sig = vars.length > 0 ? `(${vars.join(', ')})` : ''
        const raw = await gql<{all: {totalCount: number}}>(
            `query ${sig} { all: contractsConnection(where: ${andWhere([searchPart])}, orderBy: id_ASC) { totalCount } }`,
            values
        )
        return {rows: [], total: 0, all: raw.all.totalCount, verified: 0}
    }

    const statusPart =
        status === 'verified' && hasVerified
            ? '{id_in: $verifiedIds}'
            : status === 'unverified' && hasVerified
              ? '{id_not_in: $verifiedIds}'
              : null
    const where = andWhere([searchPart, statusPart])
    const allWhere = andWhere([searchPart])
    const verifiedWhere = andWhere([searchPart, '{id_in: $verifiedIds}'])

    const vars = ['$limit: Int!', '$offset: Int!']
    const values: Record<string, unknown> = {limit, offset}
    if (q) {
        vars.push('$q: String!')
        values.q = q
        if (matchedIds.length > 0) {
            vars.push('$matchedIds: [String!]!')
            values.matchedIds = matchedIds
        }
    }
    if (hasVerified) {
        vars.push('$verifiedIds: [String!]!')
        values.verifiedIds = verifiedIds
    }

    const fields = [
        `contracts(where: ${where}, orderBy: ${contractListOrder(sort)}, limit: $limit, offset: $offset) { ${CONTRACT_LIST_FIELDS} }`,
        `conn: contractsConnection(where: ${where}, orderBy: id_ASC) { totalCount }`,
        `all: contractsConnection(where: ${allWhere}, orderBy: id_ASC) { totalCount }`,
    ]
    if (hasVerified) fields.push(`verified: contractsConnection(where: ${verifiedWhere}, orderBy: id_ASC) { totalCount }`)

    const raw = await gql<{
        contracts: ContractListRow[]
        conn: {totalCount: number}
        all: {totalCount: number}
        verified?: {totalCount: number}
    }>(`query (${vars.join(', ')}) {\n            ${fields.join('\n            ')}\n        }`, values)

    return {
        rows: raw.contracts,
        total: raw.conn.totalCount,
        all: raw.all.totalCount,
        verified: verifiedIds == null ? null : hasVerified ? (raw.verified?.totalCount ?? 0) : 0,
    }
}

export interface EvmLabels {
    tokens: TokenHit[]
    contracts: string[]
}

const EMPTY_EVM_LABELS: EvmLabels = {tokens: [], contracts: []}

const EMPTY_PAIR: TokenPair = {
    token0: null,
    token1: null,
    token0Symbol: null,
    token1Symbol: null,
    token0Decimals: null,
    token1Decimals: null,
    reserve0: null,
    reserve1: null,
}

export function evmLabels(ids: string[]): Promise<EvmLabels> {
    if (ids.length === 0) return Promise.resolve(EMPTY_EVM_LABELS)
    return gql<{tokens: TokenHit[]; nftCollections: {id: string; name: string | null; symbol: string | null}[]; evmAddresses: {id: string}[]}>(
        `query ($ids: [String!]!) {
            tokens(where: {id_in: $ids}, orderBy: id_ASC) { id name symbol ${PAIR_FIELDS} }
            nftCollections(where: {id_in: $ids}, orderBy: id_ASC) { id name symbol }
            evmAddresses(where: {id_in: $ids, isContract_eq: true}, orderBy: id_ASC) { id }
        }`,
        {ids}
    ).then(r => {
        const seen = new Set(r.tokens.map(t => t.id.toLowerCase()))
        const nftTokens: TokenHit[] = r.nftCollections
            .filter(c => !seen.has(c.id.toLowerCase()))
            .map(c => ({id: c.id, name: c.name, symbol: c.symbol, ...EMPTY_PAIR}))
        const contracts = [...new Set([...r.evmAddresses.map(a => a.id), ...r.nftCollections.map(c => c.id)])]
        return {tokens: [...r.tokens, ...nftTokens], contracts}
    })
}

export interface ExtrinsicRow {
    id: string
    indexInBlock: number
    hash: string
    pallet: string
    method: string
    leafCalls: CallCount[] | null
    // a call row can carry null, an extrinsic never does
    success: boolean | null
    error: unknown
    errorName?: string | null
    errorDoc?: string | null
    fee: string | null
    tip: string | null
    minerFee: string
    treasuryFee: string
    validatorPotFee: string
    signer: AccountRef | null
    block: {height: number; timestamp: string; specVersion: number}
    // set when the row stands for one call of the extrinsic, whose name,
    // result and leaves then fill the fields above, or for a call a referendum
    // enacted, which has no extrinsic behind the rest
    call?: {id: string; within: CallRef | null; referendum?: number}
}

export interface CallRow {
    id: string
    address: number[]
    pallet: string
    method: string
    args: unknown
    success: boolean | null
    origin: AccountRef | null
    events: CallRef[]
    block: {specVersion: number}
    subcalls: {id: string}[]
}

export interface EventRow {
    id: string
    indexInBlock: number
    phase: string
    pallet: string
    method: string
    args: unknown
    call: {id: string} & CallRef | null
    extrinsic: {id: string} | null
    block: {height: number; timestamp: string; specVersion: number}
}

const EXTRINSIC_FIELDS = `id indexInBlock hash pallet method leafCalls success error fee tip minerFee treasuryFee validatorPotFee signer { ${ACCOUNT_REF} } block { height timestamp specVersion }`
const CALL_FIELDS = `id address pallet method args success origin { ${ACCOUNT_REF} } events(orderBy: indexInBlock_ASC) { pallet method } block { specVersion } subcalls(limit: 1) { id }`
const EVENT_FIELDS = `id indexInBlock phase pallet method args call { id pallet method } extrinsic { id } block { height timestamp specVersion }`

// newest first by chain position. event indices run across the whole
// block, so they already follow the extrinsic order
const TIMELINE_ORDER = '[blockHeight_DESC, indexInBlock_DESC]'

export interface Slice {
    limit: number
    offset: number
}

export interface BlockDetailRow extends BlockRow {
    logs: string[]
    size: number
    weightNormalRefTime: string
    weightNormalProofSize: string
    weightOperationalRefTime: string
    weightOperationalProofSize: string
    weightMandatoryRefTime: string
    weightMandatoryProofSize: string
}

export interface ExtrinsicDetailRow extends ExtrinsicRow {
    length: number
    refTime: string
    proofSize: string
    dispatchClass: string
    paysFee: string
    transferCount: number
    transferVolume: string
}

export type BlockTab = 'extrinsics' | 'transfers' | 'tokens' | 'nfts' | 'events' | 'logs'

export async function blockDetail(idOrHash: string, page: Slice, rawTab = '') {
    const byHeight = /^\d+$/.test(idOrHash)
    const where = byHeight ? '{height_eq: $height}' : '{OR: [{hash_eq: $hash}, {evmHash_eq: $hash}]}'
    const {blocks} = await gql<{blocks: BlockDetailRow[]}>(
        `query (${byHeight ? '$height: Int!' : '$hash: String!'}) {
            blocks(where: ${where}, limit: 1) { ${BLOCK_FIELDS} logs size weightNormalRefTime weightNormalProofSize weightOperationalRefTime weightOperationalProofSize weightMandatoryRefTime weightMandatoryProofSize }
        }`,
        byHeight ? {height: Number(idOrHash)} : {hash: idOrHash.toLowerCase()}
    )
    const block = blocks[0]
    if (!block) {
        return {
            blocks: [] as BlockDetailRow[],
            extrinsics: [] as ExtrinsicRow[],
            transfers: [] as TransferRow[],
            transferCount: {totalCount: 0},
            tokenTransfers: [] as TokenTransferRow[],
            tokenTransferCount: {totalCount: 0},
            nftTransfers: [] as NftTransferRow[],
            nftTransferCount: {totalCount: 0},
            events: [] as EventRow[],
            minedObjects: [] as {protocol: string; vertexCount: number; vertices: string; topology: TopologyRow}[],
            callMix: {failed: 0, pallets: [] as PalletCount[]},
        }
    }
    const wanted: BlockTab = rawTab === 'transfers' || rawTab === 'tokens' || rawTab === 'nfts' || rawTab === 'events' || rawTab === 'logs' ? rawTab : 'extrinsics'
    const tabField =
        wanted === 'extrinsics'
            ? `extrinsics(where: {blockHeight_eq: $height}, orderBy: indexInBlock_ASC, limit: $limit, offset: $offset) { ${EXTRINSIC_FIELDS} }`
            : wanted === 'transfers'
              ? `transfers(where: {blockHeight_eq: $height}, orderBy: id_ASC, limit: $limit, offset: $offset) { ${TRANSFER_FIELDS} }`
              : wanted === 'tokens'
                ? `tokenTransfers(where: {blockHeight_eq: $height}, orderBy: ${LOG_ORDER}, limit: $limit, offset: $offset) { ${TOKEN_TRANSFER_FIELDS} }`
                : wanted === 'nfts'
                  ? `nftTransfers(where: {blockHeight_eq: $height}, orderBy: ${NFT_LOG_ORDER}, limit: $limit, offset: $offset) { ${NFT_TRANSFER_FIELDS} }`
                  : wanted === 'events'
                    ? `events(where: {blockHeight_eq: $height}, orderBy: indexInBlock_ASC, limit: $limit, offset: $offset) { ${EVENT_FIELDS} }`
                    : ''
    const needsPaging = wanted !== 'logs'
    const sub = await gql<{
        extrinsics?: ExtrinsicRow[]
        transfers?: TransferRow[]
        transferCount: {totalCount: number}
        tokenTransfers?: TokenTransferRow[]
        tokenTransferCount: {totalCount: number}
        nftTransfers?: NftTransferRow[]
        nftTransferCount: {totalCount: number}
        events?: EventRow[]
        minedObjects: {protocol: string; vertexCount: number; vertices: string}[]
        failed: {totalCount: number}
        blockCalls: {pallet: string}[]
    }>(
        `query ($blockId: String!, $height: Int!${needsPaging ? ', $limit: Int!, $offset: Int!' : ''}) {
            ${tabField}
            transferCount: transfersConnection(where: {blockHeight_eq: $height}, orderBy: id_ASC) { totalCount }
            tokenTransferCount: tokenTransfersConnection(where: {blockHeight_eq: $height}, orderBy: id_ASC) { totalCount }
            nftTransferCount: nftTransfersConnection(where: {blockHeight_eq: $height}, orderBy: id_ASC) { totalCount }
            minedObjects(where: {id_eq: $blockId}, limit: 1) { protocol vertexCount vertices }
            failed: extrinsicsConnection(where: {blockHeight_eq: $height, success_eq: false}, orderBy: id_ASC) { totalCount }
            blockCalls: calls(where: {blockId_eq: $blockId}, limit: 10000) { pallet }
        }`,
        needsPaging ? {blockId: block.id, height: block.height, limit: page.limit, offset: page.offset} : {blockId: block.id, height: block.height}
    )
    let extrinsics = sub.extrinsics ?? []
    const hiddenTab =
        (wanted === 'transfers' && sub.transferCount.totalCount === 0) ||
        (wanted === 'tokens' && sub.tokenTransferCount.totalCount === 0) ||
        (wanted === 'nfts' && sub.nftTransferCount.totalCount === 0)
    if (hiddenTab) {
        const fb = await gql<{extrinsics: ExtrinsicRow[]}>(
            `query ($height: Int!, $limit: Int!, $offset: Int!) {
                extrinsics(where: {blockHeight_eq: $height}, orderBy: indexInBlock_ASC, limit: $limit, offset: $offset) { ${EXTRINSIC_FIELDS} }
            }`,
            {height: block.height, limit: page.limit, offset: page.offset}
        )
        extrinsics = fb.extrinsics
    }
    const tally = new Map<string, number>()
    for (const {pallet} of sub.blockCalls) tally.set(pallet, (tally.get(pallet) ?? 0) + 1)
    const pallets = [...tally.entries()]
        .map(([pallet, count]) => ({pallet, count}))
        .sort((a, b) => b.count - a.count || a.pallet.localeCompare(b.pallet))
    return {
        blocks,
        extrinsics,
        transfers: sub.transfers ?? [],
        transferCount: sub.transferCount,
        tokenTransfers: sub.tokenTransfers ?? [],
        tokenTransferCount: sub.tokenTransferCount,
        nftTransfers: sub.nftTransfers ?? [],
        nftTransferCount: sub.nftTransferCount,
        events: sub.events ?? [],
        minedObjects: await withTopology(sub.minedObjects),
        callMix: {failed: sub.failed.totalCount, pallets},
    }
}

export interface PalletCount {
    pallet: string
    count: number
}

export interface BlockCallMix {
    failed: number
    pallets: PalletCount[]
}

export interface PreimageHit {
    texts: {hash: string; title: string | null; description: string | null; block: number; referendum: {index: number}}[]
    proposals: {index: number; title: string | null; proposalHash: string; proposalPallet: string | null; proposalMethod: string | null; proposalCalls: ProposalNode[] | null; submittedAt: number}[]
}

/** The referendum texts and proposals a set of hashes name, as far as the index has seen them noted. */
export function preimagesByHash(hashes: string[]) {
    return gql<PreimageHit>(
        `query ($h: [String!]) {
            texts: metadataActions(where: {hash_in: $h, method_eq: "MetadataSet"}, orderBy: id_ASC, limit: 500) { hash title description block referendum { index } }
            proposals: referendums(where: {proposalHash_in: $h}, orderBy: index_ASC, limit: 500) { index title proposalHash proposalPallet proposalMethod proposalCalls submittedAt }
        }`,
        {h: hashes}
    )
}

export interface RuntimeVersionRow {
    firstBlock: number
    specName: string
    specVersion: number
    implName: string
    implVersion: number
    metadata: string
}

export interface RuntimeVersionMetaRow {
    specVersion: number
    specName: string
    implName: string
    implVersion: number
    transactionVersion: number
    firstBlock: number
}

export interface RuntimeHistoryRow extends RuntimeVersionMetaRow {
    timestamp: string | null
    codeHash: string | null
    referendum: {index: number; title: string | null} | null
    extrinsicId: string | null
    event: {height: number; indexInBlock: number} | null
}

export async function runtimeSpecVersions(): Promise<number[]> {
    const {runtimeVersions} = await gql<{runtimeVersions: {specVersion: number}[]}>(`{ runtimeVersions(orderBy: specVersion_ASC) { specVersion } }`)
    return runtimeVersions.map(r => r.specVersion)
}

export async function runtimeVersions(specVersions: number[]): Promise<RuntimeVersionRow[]> {
    const data = await gql<{runtimeVersions: RuntimeVersionRow[]}>(`query ($specVersions: [Int!]) { runtimeVersions(where: {specVersion_in: $specVersions}) { specName specVersion implName implVersion firstBlock metadata } }`, {specVersions})
    return data.runtimeVersions
}

/** Every indexed runtime version in ascending spec order, paired with its activation block, CodeUpdated event and enacting referendum. */
export async function runtimeHistory(): Promise<RuntimeHistoryRow[]> {
    const {runtimeVersions: versions} = await gql<{runtimeVersions: RuntimeVersionMetaRow[]}>(
        `{ runtimeVersions(orderBy: specVersion_ASC) { specVersion specName implName implVersion transactionVersion firstBlock } }`
    )
    if (versions.length === 0) return []

    const firstBlocks = [...new Set(versions.map(v => v.firstBlock))]
    const upgradeVersions = versions.filter(v => v.firstBlock > 0)
    const upgradeBlocks = [...new Set(upgradeVersions.map(v => v.firstBlock - 1))]
    const upgradeSpecs = [...new Set(upgradeVersions.map(v => v.specVersion))]

    const hasUpgrades = upgradeBlocks.length > 0
    const {blocks, events, referendums} = await gql<{
        blocks: {height: number; timestamp: string | null}[]
        events?: {id: string; indexInBlock: number; block: {height: number; timestamp: string | null}; extrinsic: {id: string} | null}[]
        referendums?: {index: number; title: string | null; enactsAt: number | null; enactmentStatus: string | null; proposalRuntime: {id: string; specVersion: number | null} | null}[]
    }>(
        hasUpgrades
            ? `query ($firstBlocks: [Int!], $upgradeBlocks: [Int!], $upgradeSpecs: [Int!]) {
                blocks(where: {height_in: $firstBlocks}, limit: ${Math.max(firstBlocks.length, 1)}) { height timestamp }
                events(where: {pallet_eq: "System", method_eq: "CodeUpdated", blockHeight_in: $upgradeBlocks}, orderBy: id_ASC, limit: ${upgradeBlocks.length * 4}) { id indexInBlock block { height timestamp } extrinsic { id } }
                referendums(where: {proposalRuntime: {specVersion_in: $upgradeSpecs}, status_eq: Approved}, orderBy: index_DESC, limit: ${upgradeSpecs.length * 4}) { index title enactsAt enactmentStatus proposalRuntime { id specVersion } }
            }`
            : `query ($firstBlocks: [Int!]) {
                blocks(where: {height_in: $firstBlocks}, limit: ${Math.max(firstBlocks.length, 1)}) { height timestamp }
            }`,
        hasUpgrades ? {firstBlocks, upgradeBlocks, upgradeSpecs} : {firstBlocks}
    )

    const blockTs = new Map(blocks.map(b => [b.height, b.timestamp]))
    const codeEvents = new Map<number, {height: number; indexInBlock: number; extrinsicId: string | null}>()
    for (const ev of events ?? []) {
        if (!codeEvents.has(ev.block.height)) {
            codeEvents.set(ev.block.height, {height: ev.block.height, indexInBlock: ev.indexInBlock, extrinsicId: ev.extrinsic?.id ?? null})
        }
    }
    const refs = referendums ?? []

    return versions.map(v => {
        if (v.firstBlock === 0) {
            return {
                ...v,
                timestamp: blockTs.get(0) ?? null,
                codeHash: null,
                referendum: null,
                extrinsicId: null,
                event: null,
            }
        }
        const ev = codeEvents.get(v.firstBlock - 1) ?? null
        const matchingRefs = refs.filter(r => r.proposalRuntime?.specVersion === v.specVersion)
        const ref =
            matchingRefs.find(r => r.enactsAt === v.firstBlock - 1 && r.enactmentStatus === 'Dispatched') ??
            matchingRefs.find(r => r.enactsAt != null && r.enactsAt <= v.firstBlock - 1 && r.enactmentStatus === 'Dispatched') ??
            null
        return {
            ...v,
            timestamp: blockTs.get(v.firstBlock) ?? null,
            codeHash: ref?.proposalRuntime?.id ?? null,
            referendum: ref ? {index: ref.index, title: ref.title} : null,
            extrinsicId: ev?.extrinsicId ?? null,
            event: ev ? {height: ev.height, indexInBlock: ev.indexInBlock} : null,
        }
    })
}

/** The runtime a block ran under, which says how to read what it recorded. */
export async function specVersionAt(height: number): Promise<number | null> {
    const {blocks} = await gql<{blocks: {specVersion: number}[]}>(`query ($height: Int!) { blocks(where: {height_eq: $height}, limit: 1) { specVersion } }`, {height})
    return blocks[0]?.specVersion ?? null
}

/** The extrinsics that noted a hash, earliest first. */
export async function preimageNotes(hash: string): Promise<{height: number; extrinsic: string}[]> {
    const {events} = await gql<{events: {args: {hash?: string}; block: {height: number}; extrinsic: {id: string} | null}[]}>(
        `query ($args: JSON) { events(where: {pallet_eq: "Preimage", method_eq: "Noted", args_jsonContains: $args}, orderBy: id_ASC, limit: 20) { args block { height } extrinsic { id } } }`,
        {args: {hash}}
    )
    return events.flatMap(e => (e.extrinsic && e.args?.hash === hash ? [{height: e.block.height, extrinsic: e.extrinsic.id}] : []))
}

/** The note_preimage calls of an extrinsic with their bytes and the runtime they ran under. */
export async function preimageNoteCalls(extrinsic: string): Promise<{id: string; bytes: string; specVersion: number}[]> {
    const {calls} = await gql<{calls: {id: string; args: {bytes: string}; block: {specVersion: number}}[]}>(
        `query ($extrinsic: String!) { calls(where: {extrinsicId_eq: $extrinsic, pallet_eq: "Preimage", method_eq: "note_preimage"}, limit: 100) { id args block { specVersion } } }`,
        {extrinsic}
    )
    return calls.map(c => ({id: c.id, bytes: c.args.bytes, specVersion: c.block.specVersion}))
}

/** A call's whole args and the runtime it ran under. */
export async function callArgs(id: string): Promise<{args: unknown; specVersion: number} | undefined> {
    const {calls} = await gql<{calls: {args: unknown; block: {specVersion: number}}[]}>(`query ($id: String!) { calls(where: {id_eq: $id}, limit: 1) { args block { specVersion } } }`, {id})
    return calls[0] && {args: calls[0].args, specVersion: calls[0].block.specVersion}
}

/** A referendum's proposal calls and the runtime it was submitted under. */
export async function proposalArgs(index: number): Promise<{args: unknown; specVersion: number | null} | undefined> {
    const {referendums} = await gql<{referendums: {proposalCalls: ProposalNode[] | null; submittedAt: number}[]}>(`query ($index: Int!) { referendums(where: {index_eq: $index}, limit: 1) { proposalCalls submittedAt } }`, {index})
    const referendum = referendums[0]
    return referendum && {args: referendum.proposalCalls, specVersion: await specVersionAt(referendum.submittedAt)}
}

/** A preimage's bytes and the runtime that noted it. */
export async function preimageArgs(id: string): Promise<{args: unknown; specVersion: number | null} | undefined> {
    const {preimageById} = await gql<{preimageById: {bytes: string | null; notedBlock: number | null} | null}>(`query ($id: String!) { preimageById(id: $id) { bytes notedBlock } }`, {id})
    return preimageById?.bytes && preimageById.notedBlock != null ? {args: {bytes: preimageById.bytes}, specVersion: await specVersionAt(preimageById.notedBlock)} : undefined
}

/** A scheduled task's calls and the runtime that decoded them. */
export async function scheduledTaskArgs(id: string): Promise<{args: unknown; specVersion: number | null} | undefined> {
    const {scheduledTaskById: task} = await gql<{scheduledTaskById: {calls: ProposalNode[] | null; scheduledBlock: number; preimage: {notedBlock: number | null} | null} | null}>(
        `query ($id: String!) { scheduledTaskById(id: $id) { calls scheduledBlock preimage { notedBlock } } }`,
        {id}
    )
    return task?.calls ? {args: task.calls, specVersion: await specVersionAt(task.preimage?.notedBlock ?? task.scheduledBlock)} : undefined
}

export type ExtrinsicHit = Pick<ExtrinsicRow, 'id' | 'indexInBlock' | 'hash' | 'pallet' | 'method' | 'success' | 'block'>

// a hash can name more than one extrinsic, the canonical pair never can
export function extrinsicMatches(hash: string, page: Slice) {
    return gql<{extrinsics: ExtrinsicHit[]; conn: {totalCount: number}}>(
        `query ($h: String!, $limit: Int!, $offset: Int!) {
            extrinsics(where: {hash_eq: $h}, orderBy: id_ASC, limit: $limit, offset: $offset) { id indexInBlock hash pallet method success block { height timestamp } }
            conn: extrinsicsConnection(where: {hash_eq: $h}, orderBy: id_ASC) { totalCount }
        }`,
        {h: hash.toLowerCase(), limit: page.limit, offset: page.offset}
    )
}

export interface ExtrinsicMsigEvent {
    id: string
    pallet: string
    method: string
    args: {
        approving?: string
        cancelling?: string
        multisig?: string
        callHash?: string
        timepoint?: {height: number; index: number}
        result?: unknown
    } | null
    call: {
        id: string
        pallet: string
        method: string
        args: {otherSignatories?: string[]; call?: {__kind?: string; value?: {__kind?: string}}} | null
    } | null
}

export interface ExtrinsicMultisigOp {
    id: string
    stored: boolean
    multisig: AccountRef
    callHash: string
    call: {pallet: string; method: string; specVersion: number} | null
    threshold: number
    signatoriesCount: number
    approvals: {account: AccountRef; extrinsic: string | null}[]
    executor: {account: AccountRef; extrinsic: string | null} | null
    cancelledIn: string | null
    status: string
    result: unknown
}

export interface RemarkCallRow {
    id: string
    args: unknown
}

// squid pads every step of a call's address into its id, so id order is the
// call tree in preorder and a page of it keeps each call at its own depth
export async function extrinsicDetail(height: number, index: number, page: Slice, rawTab = '') {
    const {extrinsics} = await gql<{extrinsics: ExtrinsicDetailRow[]}>(
        `query ($height: Int!, $index: Int!) {
            extrinsics(where: {blockHeight_eq: $height, indexInBlock_eq: $index}, limit: 1) { ${EXTRINSIC_FIELDS} length refTime proofSize dispatchClass paysFee transferCount transferVolume }
        }`,
        {height, index}
    )
    const x = extrinsics[0]
    if (!x) {
        return {
            extrinsics: [] as ExtrinsicDetailRow[],
            transfers: [] as TransferRow[],
            calls: [] as CallRow[],
            callCount: {totalCount: 0},
            remarks: [] as RemarkCallRow[],
            events: [] as EventRow[],
            eventCount: {totalCount: 0},
            msigEvents: [] as ExtrinsicMsigEvent[],
            multisigOps: [] as ExtrinsicMultisigOp[],
            evm: [] as {id: string}[],
        }
    }
    const of = '{extrinsicId_eq: $id}'
    const msigOf = '{extrinsicId_eq: $id, pallet_eq: "Multisig"}'
    const remarkOf = '{extrinsicId_eq: $id, pallet_eq: "System", method_in: ["remark", "remark_with_event"]}'
    const tab = rawTab === 'transfers' || rawTab === 'multisig' || rawTab === 'calls' || rawTab === 'events' ? rawTab : ''
    const wantTransfers = x.transferCount > 0 && (tab === '' || tab === 'transfers')
    const wantCalls = tab === '' || tab === 'calls'
    const wantEvents = tab === 'events'
    const needsPaging = wantTransfers || wantCalls || wantEvents
    const sub = await gql<{
        transfers?: TransferRow[]
        calls?: CallRow[]
        callCount: {totalCount: number}
        remarks: RemarkCallRow[]
        events?: EventRow[]
        eventCount: {totalCount: number}
        msigEvents: ExtrinsicMsigEvent[]
        evm: {id: string}[]
    }>(
        `query ($id: String!${needsPaging ? ', $limit: Int!, $offset: Int!' : ''}) {
            ${wantTransfers ? `transfers(where: ${of}, orderBy: id_ASC, limit: $limit, offset: $offset) { ${TRANSFER_FIELDS} }` : ''}
            ${wantCalls ? `calls(where: ${of}, orderBy: id_ASC, limit: $limit, offset: $offset) { ${CALL_FIELDS} }` : ''}
            callCount: callsConnection(where: ${of}, orderBy: id_ASC) { totalCount }
            remarks: calls(where: ${remarkOf}, orderBy: id_ASC, limit: 20) { id args }
            ${wantEvents ? `events(where: ${of}, orderBy: indexInBlock_ASC, limit: $limit, offset: $offset) { ${EVENT_FIELDS} }` : ''}
            eventCount: eventsConnection(where: ${of}, orderBy: id_ASC) { totalCount }
            msigEvents: events(where: ${msigOf}, orderBy: indexInBlock_ASC, limit: 100) { id pallet method args call { id pallet method args } }
            evm: evmTransactions(where: ${of}, limit: 1) { id }
        }`,
        needsPaging ? {id: x.id, limit: page.limit, offset: page.offset} : {id: x.id}
    )
    const multisigOps = await extrinsicMultisigOps(x, sub.msigEvents)
    let calls = sub.calls ?? []
    let transfers = sub.transfers ?? []
    const hiddenRequested =
        (tab === 'transfers' && x.transferCount === 0) ||
        (tab === 'multisig' && multisigOps.length === 0)
    if (hiddenRequested) {
        if (x.transferCount > 0 && !wantTransfers) {
            const fb = await gql<{transfers: TransferRow[]}>(
                `query ($id: String!, $limit: Int!, $offset: Int!) {
                    transfers(where: ${of}, orderBy: id_ASC, limit: $limit, offset: $offset) { ${TRANSFER_FIELDS} }
                }`,
                {id: x.id, limit: page.limit, offset: page.offset}
            )
            transfers = fb.transfers
        } else if (x.transferCount === 0 && multisigOps.length === 0 && !wantCalls) {
            const fb = await gql<{calls: CallRow[]}>(
                `query ($id: String!, $limit: Int!, $offset: Int!) {
                    calls(where: ${of}, orderBy: id_ASC, limit: $limit, offset: $offset) { ${CALL_FIELDS} }
                }`,
                {id: x.id, limit: page.limit, offset: page.offset}
            )
            calls = fb.calls
        }
    }
    return {
        extrinsics,
        transfers,
        calls,
        callCount: sub.callCount,
        remarks: sub.remarks,
        events: sub.events ?? [],
        eventCount: sub.eventCount,
        msigEvents: sub.msigEvents,
        multisigOps,
        evm: sub.evm,
    }
}

export const PREVIEW_LIMIT = 5

export async function extrinsicPreview(height: number, index: number) {
    const {extrinsics} = await gql<{extrinsics: ExtrinsicDetailRow[]}>(
        `query ($height: Int!, $index: Int!) {
            extrinsics(where: {blockHeight_eq: $height, indexInBlock_eq: $index}, limit: 1) { ${EXTRINSIC_FIELDS} length refTime proofSize dispatchClass paysFee transferCount transferVolume }
        }`,
        {height, index}
    )
    const x = extrinsics[0]
    if (!x) {
        return {
            extrinsics: [] as ExtrinsicDetailRow[],
            transfers: [] as TransferRow[],
            tokenTransfers: [] as TokenTransferRow[],
            tokenTransferCount: {totalCount: 0},
            calls: [] as CallRow[],
            callCount: {totalCount: 0},
            remarks: [] as RemarkCallRow[],
            evm: [] as EvmTxRow[],
            evmExecuted: [] as {args: {extraData?: unknown} | null}[],
        }
    }
    const of = '{extrinsicId_eq: $id}'
    const remarkOf = '{extrinsicId_eq: $id, pallet_eq: "System", method_in: ["remark", "remark_with_event"]}'
    const executedOf = '{extrinsicId_eq: $id, pallet_eq: "Ethereum", method_eq: "Executed"}'
    const sub = await gql<{
        transfers?: TransferRow[]
        tokenTransfers: TokenTransferRow[]
        tokenTransferCount: {totalCount: number}
        calls: CallRow[]
        callCount: {totalCount: number}
        remarks: RemarkCallRow[]
        evm: EvmTxRow[]
        evmExecuted: {args: {extraData?: unknown} | null}[]
    }>(
        `query ($id: String!, $limit: Int!) {
            ${x.transferCount > 0 ? `transfers(where: ${of}, orderBy: id_ASC, limit: $limit) { ${TRANSFER_FIELDS} }` : ''}
            tokenTransfers(where: ${of}, orderBy: ${LOG_ORDER}, limit: $limit) { ${TOKEN_TRANSFER_FIELDS} }
            tokenTransferCount: tokenTransfersConnection(where: ${of}, orderBy: id_ASC) { totalCount }
            calls(where: ${of}, orderBy: id_ASC, limit: $limit) { ${CALL_FIELDS} }
            callCount: callsConnection(where: ${of}, orderBy: id_ASC) { totalCount }
            remarks: calls(where: ${remarkOf}, orderBy: id_ASC, limit: $limit) { id args }
            evm: evmTransactions(where: ${of}, limit: 1) { ${EVM_TX_FIELDS} }
            evmExecuted: events(where: ${executedOf}, orderBy: indexInBlock_ASC, limit: 1) { args }
        }`,
        {id: x.id, limit: PREVIEW_LIMIT}
    )
    return {extrinsics, ...sub, transfers: sub.transfers ?? []}
}

export interface Neighbors {
    prev: string | null
    next: string | null
}

export async function extrinsicNeighbors(signer: string, id: string): Promise<Neighbors> {
    const {prev, next} = await gql<{prev: {id: string}[]; next: {id: string}[]}>(
        `query ($signer: String!, $id: String!) {
            prev: extrinsics(where: {signerId_eq: $signer, id_lt: $id}, orderBy: id_DESC, limit: 1) { id }
            next: extrinsics(where: {signerId_eq: $signer, id_gt: $id}, orderBy: id_ASC, limit: 1) { id }
        }`,
        {signer, id}
    )
    return {prev: prev[0]?.id ?? null, next: next[0]?.id ?? null}
}

const MSIG_STEPS = new Set(['NewMultisig', 'MultisigApproval', 'MultisigExecuted', 'MultisigCancelled'])

function msigOpId(ev: ExtrinsicMsigEvent, height: number, index: number): string | null {
    const a = ev.args
    if (!a?.multisig || !a.callHash) return null
    if (ev.method === 'NewMultisig') return `${a.multisig}-${a.callHash}-${height}-${index}`
    return a.timepoint ? `${a.multisig}-${a.callHash}-${a.timepoint.height}-${a.timepoint.index}` : null
}

export async function extrinsicMultisigOps(
    x: {id: string; indexInBlock: number; signer: AccountRef | null; block: {height: number; specVersion: number}},
    events: ExtrinsicMsigEvent[]
): Promise<ExtrinsicMultisigOp[]> {
    const steps = events.filter(e => e.pallet === 'Multisig' && MSIG_STEPS.has(e.method))
    if (steps.length === 0) return []
    const opIds = [
        ...new Set(
            steps.flatMap(e => {
                if (e.call?.method === 'as_multi_threshold_1') return []
                const id = msigOpId(e, x.block.height, x.indexInBlock)
                return id ? [id] : []
            })
        ),
    ]
    type StoredOp = Omit<MultisigOpRow, 'call'> & {call: {id: string; pallet: string; method: string; block: {specVersion: number}} | null}
    const stored =
        opIds.length > 0
            ? (
                  await gql<{multisigOps: StoredOp[]}>(
                      `query ($ids: [String!]!) {
                          multisigOps(where: {id_in: $ids}, orderBy: id_ASC) {
                              id callHash approvals threshold signatories status result createdBlock timeline
                              multisig { ${ACCOUNT_REF} } depositor { ${ACCOUNT_REF} } call { id pallet method block { specVersion } }
                          }
                      }`,
                      {ids: opIds}
                  )
              ).multisigOps
            : []
    const byId = new Map(stored.map(o => [o.id, o]))
    const known = new Map<string, AccountRef>()
    if (x.signer) known.set(x.signer.id, x.signer)
    for (const o of stored) {
        known.set(o.multisig.id, o.multisig)
        known.set(o.depositor.id, o.depositor)
    }
    const people = new Set<string>()
    for (const o of stored) {
        for (const a of o.approvals) people.add(a)
        for (const s of o.timeline) people.add(s.account)
    }
    for (const e of steps) {
        if (e.call?.method === 'as_multi_threshold_1') {
            if (e.args?.multisig) people.add(e.args.multisig)
            if (e.args?.approving) people.add(e.args.approving)
        }
    }
    const missing = [...people].filter(id => !known.has(id))
    if (missing.length > 0) {
        const {accounts} = await accountRefs(missing)
        for (const a of accounts) known.set(a.id, a)
    }
    const ref = (id: string): AccountRef => known.get(id) ?? {id, identityDisplay: null}
    const seen = new Set<string>()
    const out: ExtrinsicMultisigOp[] = []
    for (const e of steps) {
        if (e.call?.method === 'as_multi_threshold_1' && e.method === 'MultisigExecuted' && e.args?.multisig && e.args.approving && e.args.callHash) {
            const inner = e.call.args?.call
            const who = ref(e.args.approving)
            out.push({
                id: e.id,
                stored: false,
                multisig: ref(e.args.multisig),
                callHash: e.args.callHash,
                call: inner?.__kind && inner.value?.__kind ? {pallet: inner.__kind, method: inner.value.__kind, specVersion: x.block.specVersion} : null,
                threshold: 1,
                signatoriesCount: 1 + (e.call.args?.otherSignatories?.length ?? 0),
                approvals: [{account: who, extrinsic: x.id}],
                executor: {account: who, extrinsic: x.id},
                cancelledIn: null,
                status: 'MultisigExecuted',
                result: e.args.result ?? null,
            })
            continue
        }
        const id = msigOpId(e, x.block.height, x.indexInBlock)
        if (!id || seen.has(id)) continue
        seen.add(id)
        const op = byId.get(id)
        if (!op) continue
        const execStep = op.timeline.find(s => s.name === 'Multisig.MultisigExecuted')
        const cancelStep = op.timeline.find(s => s.name === 'Multisig.MultisigCancelled')
        out.push({
            id: op.id,
            stored: true,
            multisig: op.multisig,
            callHash: op.callHash,
            call: op.call ? {pallet: op.call.pallet, method: op.call.method, specVersion: op.call.block.specVersion} : null,
            threshold: op.threshold,
            signatoriesCount: op.signatories.length,
            approvals: op.approvals.map(who => {
                const step = op.timeline.find(s => s.account === who && s.name !== 'Multisig.MultisigCancelled')
                return {account: ref(who), extrinsic: step?.extrinsic ?? null}
            }),
            executor: execStep ? {account: ref(execStep.account), extrinsic: execStep.extrinsic} : null,
            cancelledIn: cancelStep?.extrinsic ?? null,
            status: op.status,
            result: op.result,
        })
    }
    return out
}

export function eventDetail(height: number, index: number) {
    return gql<{events: EventRow[]}>(
        `query ($height: Int!, $index: Int!) {
            events(where: {blockHeight_eq: $height, indexInBlock_eq: $index}, limit: 1) { ${EVENT_FIELDS} }
        }`,
        {height, index}
    )
}

export interface AccountRow extends AccountRef {
    free: string
    reserved: string
    balance: string
    frozen: string
    transferable: string
    nonce: number
    firstSeenBlock: number
    firstSeenTimestamp: string | null
    lastActiveBlock: number | null
    identityJson: unknown
    identitySuper?: AccountRef | null
    evmAddress: string | null
    vestingJson: unknown
    locksJson: {id: string; amount: string; reasons: string}[] | null
    holdsJson: {reason: unknown; amount: string}[] | null
    depositsJson: {id: string; amount: string}[] | null
    minedBlocks: number
    minedRewards: string
    minedFees: string
    spendsReceived: string
    bountiesReceived: string
    childBountiesReceived: string
    curatorFeesReceived: string
    ownVotes: string
    receivedVotes: string
    delegatedVotes: string
    directReferenda: number
    delegatedReferenda: number
}

export interface DelegationRow {
    id: string
    conviction: string
    balance: string
    votes: string
    block: number
    track: {id: string; name: string}
    who?: AccountRef
    target?: AccountRef
}

export interface ProxyRow {
    id: string
    proxyType: string
    delay: number
    delegator?: AccountRef
    delegatee?: AccountRef
}

/** One lifecycle event of a multisig operation, as the indexer files it. */
export interface MultisigStep {
    event: string
    name: string
    account: string
    block: number
    timestamp: string
    /** Null for a step a dispatch outside any extrinsic took, a scheduled call say. */
    extrinsic: string | null
}

export interface MultisigOpRow {
    id: string
    callHash: string
    approvals: string[]
    threshold: number
    signatories: string[]
    status: string
    result: unknown
    createdBlock: number
    multisig: AccountRef
    depositor: AccountRef
    call: {id: string; pallet: string; method: string; extrinsic: {id: string} | null} | null
    timeline: MultisigStep[]
}

export interface MultisigOpDetailRow extends Omit<MultisigOpRow, 'call'> {
    deposit: string | null
    updatedBlock: number
    call: {id: string; pallet: string; method: string; block: {specVersion: number}; extrinsic: {id: string} | null} | null
}

export interface MultisigOpMetaRow {
    id: string
    callHash: string
    approvals: string[]
    threshold: number
    status: string
    result: unknown
    createdBlock: number
    multisig: AccountRef
    call: {pallet: string; method: string} | null
}

export interface MembershipRow {
    id: string
    threshold: number
    signatories: string[]
    pending: number
    operations: number
    lastActiveBlock: number
    account: AccountRef
}

export interface MultisigSet {
    threshold: number
    signatories: string[]
    pending: number
    operations: number
}

export interface SignatoryRow {
    account: AccountRef
    approved: number
    opened: number
}

export interface AccountSummary {
    accountById: AccountRow | null
    validators: ValidatorRow[]
    registrar: RegistrarRow[]
    retiredRegistrars: {index: number}[]
    minerDays: {day: string; blocks: number}[]
    nAccountDays: {totalCount: number}
    curated: {totalCount: number}
    childCurated: {totalCount: number}
    nTransfers: {totalCount: number}
    nExtrinsics: {totalCount: number}
    nTimeline: {totalCount: number}
    nOffences: {totalCount: number}
    nValidatorPayouts: {totalCount: number}
    nValidatorSteps: {totalCount: number}
    nSubs: {totalCount: number}
    /** The account's own Delegated and Undelegated steps, oldest first. */
    delegationSteps: DelegationStep[]
    nDelegIn: {totalCount: number}
    nProxyOut: {totalCount: number}
    nProxyIn: {totalCount: number}
    nMultisigSigner: {totalCount: number}
    nMemberships: {totalCount: number}
    /** Calls this account opened and nobody has finished, which is what it is holding a deposit for. */
    msigPending: {id: string; deposit: string | null}[]
    govDeposits: GovDepositRow[]
    bountyDeposits: BountyDepositRow[]
    childBountyDeposits: ChildBountyDepositRow[]
    nVotes: {totalCount: number}
    nDelegatedVotes: {totalCount: number}
    nDelegatedVoteHistory: {totalCount: number}
    nProposed: {totalCount: number}
    nTreasury: {totalCount: number}
    nTreasuryBeneficiary: {totalCount: number}
    nVoteHistory: {totalCount: number}
    nReceivedHistory: {totalCount: number}
    nDelegHistory: {totalCount: number}
    /** The proxies this account granted, the accounts that can act for it. */
    proxiesOut: ProxyRow[]
    /** This account as a multisig. */
    multisigById: MultisigSet | null
    pureCreated: {args: {who: string}; block: {height: number}}[]
    delegateById: Delegate | null
}

/** Bounties whose proposal or curator deposit this account still has reserved. */
export interface BountyDepositRow {
    index: number
    bond: string | null
    curatorDeposit: string | null
    proposer: {id: string} | null
    curator: {id: string} | null
}

export interface ChildBountyDepositRow {
    parent: {index: number}
    childIndex: number
    curatorDeposit: string | null
}

/** A submission or decision deposit this account still has reserved. */
export interface GovDepositRow {
    kind: 'Submission' | 'Decision'
    amount: string
    referendum: {index: number; status: string}
}

// everything the header and the tab strip need and nothing else, the rows a tab
// shows are that tab's own business. counts come back as connection tallies
export function accountSummary(idHex: string) {
    const self = `{id_eq: $id}`
    return gql<AccountSummary>(
        `query ($id: String!) {
            accountById(id: $id) { id free reserved balance frozen transferable nonce firstSeenBlock firstSeenTimestamp lastActiveBlock identityDisplay identityJson identitySubName identitySubData username identitySuper { ${ACCOUNT_REF} } evmAddress vestingJson locksJson holdsJson depositsJson minedBlocks minedRewards minedFees spendsReceived bountiesReceived childBountiesReceived curatorFeesReceived ownVotes receivedVotes delegatedVotes directReferenda delegatedReferenda }
            validators(where: {account: ${self}}, limit: 1) { ${VALIDATOR_FIELDS} }
            registrar: registrars(where: {account: ${self}}, orderBy: index_ASC, limit: 1) { ${REGISTRAR_FIELDS} }
            retiredRegistrars: registrars(where: {retiredAt_isNull: false}) { index }
            minerDays: minerDayStats(where: {account: ${self}}, orderBy: day_DESC, limit: 60) { day blocks }
            nAccountDays: accountDaysConnection(orderBy: id_ASC, where: {account: ${self}}) { totalCount }
            curated: bountiesConnection(orderBy: index_ASC, where: {curator: ${self}}) { totalCount }
            childCurated: childBountiesConnection(orderBy: id_ASC, where: {curator: ${self}}) { totalCount }
            nTransfers: transfersConnection(orderBy: id_ASC, where: {OR: [{from: ${self}}, {to: ${self}}]}) { totalCount }
            nExtrinsics: extrinsicsConnection(orderBy: id_ASC, where: {signer: ${self}}) { totalCount }
            nTimeline: eventsConnection(orderBy: id_ASC, where: ${identityWhere(idHex)}) { totalCount }
            nOffences: validatorOffencesConnection(orderBy: id_ASC, where: {validator: ${self}}) { totalCount }
            nValidatorPayouts: validatorPayoutsConnection(orderBy: id_ASC, where: {validator: ${self}}) { totalCount }
            nValidatorSteps: validatorStepsConnection(orderBy: id_ASC, where: {account: ${self}}) { totalCount }
            nSubs: accountsConnection(orderBy: id_ASC, where: {identitySuper: ${self}}) { totalCount }
            delegationSteps: delegationActions(where: {who: ${self}}, orderBy: [block_ASC, indexInBlock_ASC, id_ASC]) { id method conviction balance block track { id name } target { ${ACCOUNT_REF} } }
            nDelegIn: delegationsConnection(orderBy: id_ASC, where: {target: ${self}}) { totalCount }
            nProxyOut: proxyRelationsConnection(orderBy: id_ASC, where: {delegator: ${self}}) { totalCount }
            nProxyIn: proxyRelationsConnection(orderBy: id_ASC, where: {delegatee: ${self}}) { totalCount }
            nMultisigSigner: multisigOpsConnection(orderBy: id_ASC, where: {signatories_containsAny: [$id]}) { totalCount }
            nMemberships: multisigsConnection(orderBy: id_ASC, where: {signatories_containsAny: [$id]}) { totalCount }
            msigPending: multisigOps(where: {depositor: ${self}, status_in: ["NewMultisig", "MultisigApproval"]}, orderBy: id_ASC) { id deposit }
            govDeposits: referendumDeposits(where: {who: ${self}, state_eq: Held}, orderBy: [referendum_index_ASC, id_DESC]) {
                kind amount referendum { index status }
            }
            bountyDeposits: bounties(where: {OR: [{proposer: ${self}}, {curator: ${self}}]}, orderBy: index_ASC) {
                index bond curatorDeposit proposer { id } curator { id }
            }
            childBountyDeposits: childBounties(where: {curator: ${self}}, orderBy: [parent_index_ASC, childIndex_ASC, id_ASC]) {
                parent { index } childIndex curatorDeposit
            }
            nVotes: votesConnection(orderBy: id_ASC, where: {voter: ${self}}) { totalCount }
            nDelegatedVotes: delegatedVotesConnection(orderBy: id_ASC, where: {delegator: ${self}}) { totalCount }
            nDelegatedVoteHistory: delegatedVoteActionsConnection(orderBy: id_ASC, where: {delegator: ${self}}) { totalCount }
            nProposed: referendumsConnection(orderBy: index_ASC, where: {deposits_some: {who: ${self}}}) { totalCount }
            nTreasury: treasuryPayoutsConnection(orderBy: id_ASC, where: {account: ${self}}) { totalCount }
            nTreasuryBeneficiary: treasuryPayoutsConnection(orderBy: id_ASC, where: {account: ${self}, role_eq: Beneficiary}) { totalCount }
            nVoteHistory: votingActionsConnection(orderBy: id_ASC, where: ${OWN_VOTE_ACTIONS}) { totalCount }
            nReceivedHistory: delegationActionsConnection(orderBy: id_ASC, where: ${delegationSide('in')}) { totalCount }
            nDelegHistory: delegationActionsConnection(orderBy: id_ASC, where: ${delegationSide('out')}) { totalCount }
            proxiesOut: proxyRelations(where: {delegator: ${self}}, orderBy: [delegatee_id_ASC, proxyType_ASC, delay_ASC], limit: 100) { id proxyType delay delegatee { ${ACCOUNT_REF} } }
            multisigById(id: $id) { threshold signatories pending operations }
            pureCreated: events(where: {pallet_eq: "Proxy", method_eq: "PureCreated", args_jsonContains: {pure: "${idHex}"}}, orderBy: id_ASC, limit: 1) { args block { height } }
            delegateById(id: $id) { delegators tracks delegated maxTrackVotes trackTotals(orderBy: track_index_ASC) { delegators capital votes track { id name } } }
        }`,
        {id: idHex}
    )
}

export async function blockTime(height: number) {
    const {blocks} = await gql<{blocks: {timestamp: string | null}[]}>(`query ($height: Int!) { blocks(where: {height_eq: $height}, limit: 1) { timestamp } }`, {height})
    return blocks[0]?.timestamp ?? null
}

export async function blockTimes(heights: number[]): Promise<Map<number, string | null>> {
    const uniq = [...new Set(heights)]
    if (uniq.length === 0) return new Map()
    const {blocks} = await gql<{blocks: {height: number; timestamp: string | null}[]}>(
        `query ($heights: [Int!]!, $limit: Int!) { blocks(where: {height_in: $heights}, limit: $limit) { height timestamp } }`,
        {heights: uniq, limit: uniq.length}
    )
    return new Map(blocks.map(b => [b.height, b.timestamp]))
}

export async function evmCounts(address: string) {
    const {transfers, holdings, approvals, approvalEvents, contracts, tokens} = await gql<
        Record<'transfers' | 'holdings' | 'approvals' | 'approvalEvents' | 'contracts' | 'tokens', {totalCount: number}>
    >(
        `query ($a: String!) {
            transfers: tokenTransfersConnection(orderBy: id_ASC, where: {OR: [{from_eq: $a}, {to_eq: $a}]}) { totalCount }
            holdings: tokenHoldersConnection(orderBy: id_ASC, where: {address_eq: $a, ${HELD}}) { totalCount }
            approvals: tokenApprovalsConnection(orderBy: id_ASC, where: {owner_eq: $a, active_eq: true}) { totalCount }
            approvalEvents: tokenApprovalEventsConnection(orderBy: id_ASC, where: {owner_eq: $a}) { totalCount }
            contracts: evmTransactionsConnection(orderBy: id_ASC, where: {from_eq: $a, contractAddress_isNull: false, success_eq: true}) { totalCount }
            tokens: tokensConnection(orderBy: id_ASC, where: {deployTx: {from_eq: $a}}) { totalCount }
        }`,
        {a: address}
    )
    return {
        transfers: transfers.totalCount,
        holdings: holdings.totalCount,
        approvals: approvals.totalCount,
        approvalEvents: approvalEvents.totalCount,
        contracts: contracts.totalCount,
        tokens: tokens.totalCount,
    }
}

export interface AccountVoteRow extends VoteRow {
    referendum: RefPhaseFields & {index: number; title: string | null; endedAt: number | null}
}

// the account's votes on one page, the vote count under each list a vote can
// be filed in, and the delegations each referendum on the page counts
// through the account's standard vote there
export async function votesFor(idHex: string, list: VoteList | '', limit: number, offset: number) {
    const own = 'voter: {id_eq: $id}'
    const where = list ? `{${own}, ${VOTE_LISTS[list].where}}` : `{${own}}`
    const counts = VOTE_LIST_KEYS.map(l => `${l}: votesConnection(where: {${own}, ${VOTE_LISTS[l].where}}, orderBy: id_ASC) { totalCount }`)
    const raw = await gql<{votes: AccountVoteRow[]; conn: {totalCount: number}; all: {totalCount: number}} & Record<VoteList, {totalCount: number}>>(
        `query ($id: String!, $limit: Int!, $offset: Int!) {
            votes(where: ${where}, orderBy: [block_DESC, referendum_index_DESC, id_DESC], limit: $limit, offset: $offset) { ${VOTE_FIELDS} referendum { index title status decidingSince confirmingSince inQueue timeline endedAt } }
            conn: votesConnection(where: ${where}, orderBy: id_ASC) { totalCount }
            all: votesConnection(where: {${own}}, orderBy: id_ASC) { totalCount }
            ${counts.join('\n            ')}
        }`,
        {id: idHex, limit, offset}
    )
    return {
        votes: raw.votes,
        total: raw.conn.totalCount,
        all: raw.all.totalCount,
        counts: Object.fromEntries(VOTE_LIST_KEYS.map(l => [l, raw[l].totalCount])) as Record<VoteList, number>,
        delegations: await delegationsCountedBy(idHex, raw.votes.map(v => v.referendum.index)),
    }
}

export type DelegatedVoteList = 'aye' | 'nay'

export const DELEGATED_VOTE_LISTS: DelegatedVoteList[] = ['aye', 'nay']

export interface DelegatedVoteRow {
    id: string
    aye: boolean
    conviction: string
    balance: string
    votes: string
    removed: boolean
    block: number
    voter: AccountRef
    referendum: RefPhaseFields & {index: number; title: string | null}
}

// one page of the votes the account's delegations rode. each side and each
// delegate gets a count, narrowed by the other filter
export async function delegatedVotesFor(idHex: string, list: DelegatedVoteList | '', voter: string | null, limit: number, offset: number) {
    const own = ['delegator: {id_eq: $id}', voter != null && 'voter: {id_eq: $voter}'].filter(Boolean).join(', ')
    const side = list ? `, aye_eq: ${list === 'aye'}` : ''
    const vars = voter != null ? {id: idHex, voter} : {id: idHex}
    const [raw, voters] = await Promise.all([
        gql<{rows: DelegatedVoteRow[]; conn: {totalCount: number}; all: {totalCount: number}; aye: {totalCount: number}; nay: {totalCount: number}}>(
            `query ($id: String!, ${voter != null ? '$voter: String!, ' : ''}$limit: Int!, $offset: Int!) {
                rows: delegatedVotes(where: {${own}${side}}, orderBy: [block_DESC, referendum_index_DESC, id_DESC], limit: $limit, offset: $offset) { id aye conviction balance votes removed block voter { ${ACCOUNT_REF} } referendum { index title status decidingSince confirmingSince inQueue timeline } }
                conn: delegatedVotesConnection(where: {${own}${side}}, orderBy: id_ASC) { totalCount }
                all: delegatedVotesConnection(where: {${own}}, orderBy: id_ASC) { totalCount }
                aye: delegatedVotesConnection(where: {${own}, aye_eq: true}, orderBy: id_ASC) { totalCount }
                nay: delegatedVotesConnection(where: {${own}, aye_eq: false}, orderBy: id_ASC) { totalCount }
            }`,
            {...vars, limit, offset}
        ),
        gql<{delegatedVotes: {aye: boolean; voter: AccountRef}[]}>(
            `query ($id: String!) {
                delegatedVotes(where: {delegator: {id_eq: $id}}, orderBy: [voter_id_ASC, id_ASC]) { aye voter { ${ACCOUNT_REF} } }
            }`,
            {id: idHex}
        ).then(r => r.delegatedVotes),
    ])
    const delegates = new Map<string, {voter: AccountRef; count: number}>()
    for (const {aye, voter: v} of voters) {
        const cur = delegates.get(v.id) ?? {voter: v, count: 0}
        if (!list || aye === (list === 'aye')) cur.count += 1
        delegates.set(v.id, cur)
    }
    return {rows: raw.rows, total: raw.conn.totalCount, all: raw.all.totalCount, counts: {aye: raw.aye.totalCount, nay: raw.nay.totalCount}, delegates: [...delegates.values()]}
}

export interface DelegatedVoteActionRow {
    id: string
    method: string
    aye: boolean
    conviction: string
    balance: string
    votes: string
    removed: boolean
    block: number
    timestamp: string
    voter: AccountRef
    referendum: {index: number; title: string | null}
}

export function delegatedVoteHistoryFor(idHex: string, limit: number, offset: number) {
    return gql<{actions: DelegatedVoteActionRow[]; conn: {totalCount: number}}>(
        `query ($id: String!, $limit: Int!, $offset: Int!) {
            actions: delegatedVoteActions(where: {delegator: {id_eq: $id}}, orderBy: [block_DESC, indexInBlock_DESC, id_DESC], limit: $limit, offset: $offset) { id method aye conviction balance votes removed block timestamp voter { ${ACCOUNT_REF} } referendum { index title } }
            conn: delegatedVoteActionsConnection(where: {delegator: {id_eq: $id}}, orderBy: id_ASC) { totalCount }
        }`,
        {id: idHex, limit, offset}
    )
}

// the delegations each referendum counts through the account's standard vote
// there, biggest first
export async function delegationsCountedBy(idHex: string, indexes: number[]): Promise<Map<number, CountedDelegationRow[]>> {
    const byReferendum = new Map<number, CountedDelegationRow[]>()
    if (indexes.length === 0) return byReferendum
    const rows = await gql<{delegatedVotes: (CountedDelegationRow & {referendum: {index: number}})[]}>(
        `query ($id: String!, $indexes: [Int!]) {
            delegatedVotes(where: {voter: {id_eq: $id}, referendum: {index_in: $indexes}, removed_eq: false}, orderBy: [balance_DESC, delegator_id_ASC, id_ASC]) { conviction balance votes voter { id } delegator { id } referendum { index } }
        }`,
        {id: idHex, indexes}
    ).then(r => r.delegatedVotes)
    for (const d of rows) byReferendum.set(d.referendum.index, [...(byReferendum.get(d.referendum.index) ?? []), d])
    return byReferendum
}

// every referendum in index order, the account's standing vote on each it
// voted on and its standing delegated vote on each its delegations reached
export async function voteGrid(idHex: string) {
    const [referenda, votes, delegated] = await Promise.all([
        gql<{referendums: (RefPhaseFields & {index: number; title: string | null; track: {name: string}})[]}>(
            `query {
                referendums(orderBy: index_ASC) { index title status decidingSince confirmingSince inQueue timeline track { name } }
            }`
        ).then(r => r.referendums),
        gql<{votes: VoteRow[]}>(
            `query ($id: String!) {
                votes(where: {voter: {id_eq: $id}, removed_eq: false}, orderBy: id_ASC) { ${VOTE_FIELDS} referendum { index } }
            }`,
            {id: idHex}
        ).then(r => r.votes),
        gql<{delegatedVotes: (Omit<DelegatedVoteRow, 'id' | 'removed' | 'referendum'> & {referendum: {index: number}})[]}>(
            `query ($id: String!) {
                delegatedVotes(where: {delegator: {id_eq: $id}, removed_eq: false}, orderBy: id_ASC) { aye conviction balance votes block referendum { index } voter { ${ACCOUNT_REF} } }
            }`,
            {id: idHex}
        ).then(r => r.delegatedVotes),
    ])
    return {referenda, votes, delegated}
}

type Participation = Record<'directVoted' | 'delegatedVoted' | 'open', {totalCount: number}>

// standing votes cast since the window start, direct and delegated, and the
// referenda still taking votes at that start
const participationFields = (id: string, from: string | number, head: string | number, suffix = '') => `
            directVoted${suffix}: votesConnection(where: {voter: {id_eq: ${id}}, removed_eq: false, block_gte: ${from}, block_lte: ${head}}, orderBy: id_ASC) { totalCount }
            delegatedVoted${suffix}: delegatedVotesConnection(where: {delegator: {id_eq: ${id}}, removed_eq: false, block_gte: ${from}, block_lte: ${head}}, orderBy: id_ASC) { totalCount }
            open${suffix}: referendumsConnection(where: {submittedAt_lte: ${head}, OR: [{endedAt_isNull: true}, {endedAt_gte: ${from}}]}, orderBy: index_ASC) { totalCount }`

export function participation(idHex: string, from: number, head: number) {
    return gql<Participation>(`query ($id: String!, $from: Int!, $head: Int!) {${participationFields('$id', '$from', '$head')}\n        }`, {id: idHex, from, head})
}

// the first block stamped at or after a moment. a null moment, a window opening
// before the chain did, reads from genesis
export async function firstBlockSince(at: string | null): Promise<number> {
    if (at == null) return 0
    const {blocks} = await gql<{blocks: {height: number}[]}>(`query ($at: DateTime!) { blocks(where: {timestamp_gte: $at}, orderBy: height_ASC, limit: 1) { height } }`, {at})
    return blocks[0]?.height ?? 0
}

export interface ProposedRow extends RefPhaseFields {
    index: number
    title: string | null
    submittedAt: number
    track: {name: string}
    /** This account's deposits on the referendum, submission first. */
    deposits: {kind: ReferendumDepositRow['kind']; amount: string; state: ReferendumDepositRow['state']; endedAt: number | null}[]
}

// the referenda this account put a submission or decision deposit on
export async function proposedFor(idHex: string, limit: number, offset: number) {
    const where = '{deposits_some: {who: {id_eq: $id}}}'
    const {referendums, conn} = await gql<{referendums: ProposedRow[]; conn: {totalCount: number}}>(
        `query ($id: String!, $limit: Int!, $offset: Int!) {
            referendums(where: ${where}, orderBy: index_DESC, limit: $limit, offset: $offset) {
                index title status decidingSince confirmingSince inQueue timeline submittedAt track { name }
                deposits(where: {who: {id_eq: $id}}, orderBy: id_DESC) { kind amount state endedAt }
            }
            conn: referendumsConnection(where: ${where}, orderBy: index_ASC) { totalCount }
        }`,
        {id: idHex, limit, offset}
    )
    return {rows: referendums, total: conn.totalCount}
}

export const TREASURY_SOURCES = ['Spend', 'Bounty', 'ChildBounty'] as const
export type TreasurySource = (typeof TREASURY_SOURCES)[number]

export interface TreasuryPayoutRow {
    id: string
    source: TreasurySource
    role: 'Beneficiary' | 'Curator'
    amount: string
    block: number
    spend: {id: string; referendum: {index: number; status: string} | null} | null
    bounty: {index: number; description: string | null; referendum: {index: number; status: string} | null} | null
    childBounty: {childIndex: number; description: string | null; parent: {index: number}} | null
}

// the treasury payments this account received, newest first
export async function treasuryPayoutsFor(idHex: string, source: TreasurySource | '', limit: number, offset: number) {
    const own = 'account: {id_eq: $id}'
    const where = source ? `{${own}, source_eq: ${source}}` : `{${own}}`
    const counts = TREASURY_SOURCES.map(t => `${t}: treasuryPayoutsConnection(where: {${own}, source_eq: ${t}}, orderBy: id_ASC) { totalCount }`)
    const raw = await gql<{treasuryPayouts: TreasuryPayoutRow[]; conn: {totalCount: number}; all: {totalCount: number}} & Record<TreasurySource, {totalCount: number}>>(
        `query ($id: String!, $limit: Int!, $offset: Int!) {
            treasuryPayouts(where: ${where}, orderBy: id_DESC, limit: $limit, offset: $offset) {
                id source role amount block
                spend { id referendum { index status } }
                bounty { index description referendum { index status } }
                childBounty { childIndex description parent { index } }
            }
            conn: treasuryPayoutsConnection(where: ${where}, orderBy: id_ASC) { totalCount }
            all: treasuryPayoutsConnection(where: {${own}}, orderBy: id_ASC) { totalCount }
            ${counts.join('\n            ')}
        }`,
        {id: idHex, limit, offset}
    )
    return {
        rows: raw.treasuryPayouts,
        total: raw.conn.totalCount,
        all: raw.all.totalCount,
        counts: Object.fromEntries(TREASURY_SOURCES.map(t => [t, raw[t].totalCount])) as Record<TreasurySource, number>,
    }
}

export interface VoteHistoryRow extends VoteShape {
    id: string
    method: string
    delegatedVotes: string
    block: number
    timestamp: string
    referendum: {index: number}
    change?: VoteChange
}

export interface DelegationActionRow {
    id: string
    method: string
    conviction: string | null
    balance: string | null
    block: number
    timestamp: string
    track: {id: string; name: string}
    who: AccountRef
    target: AccountRef
}

// the account's own votes and removals, a delegation row names it only as the
// target whose vote the delegation moved
const OWN_VOTE_ACTIONS = `{voter: {id_eq: $id}, delegator_isNull: true}`

const delegationSide = (dir: 'in' | 'out') => (dir === 'out' ? '{who: {id_eq: $id}}' : '{target: {id_eq: $id}}')

export function voteHistoryFor(idHex: string, limit: number, offset: number) {
    return gql<{actions: VoteHistoryRow[]; conn: {totalCount: number}}>(
        `query ($id: String!, $limit: Int!, $offset: Int!) {
            actions: votingActions(where: ${OWN_VOTE_ACTIONS}, orderBy: [block_DESC, indexInBlock_DESC], limit: $limit, offset: $offset) { id method kind aye conviction balance ayeAmount nayAmount abstainAmount votes delegatedVotes block timestamp referendum { index } }
            conn: votingActionsConnection(where: ${OWN_VOTE_ACTIONS}, orderBy: id_ASC) { totalCount }
        }`,
        {id: idHex, limit, offset}
    )
}

export function delegationHistoryFor(idHex: string, dir: 'in' | 'out', limit: number, offset: number) {
    const side = delegationSide(dir)
    return gql<{actions: DelegationActionRow[]; conn: {totalCount: number}}>(
        `query ($id: String!, $limit: Int!, $offset: Int!) {
            actions: delegationActions(where: ${side}, orderBy: [block_DESC, indexInBlock_DESC], limit: $limit, offset: $offset) { id method conviction balance block timestamp track { id name } who { ${ACCOUNT_REF} } target { ${ACCOUNT_REF} } }
            conn: delegationActionsConnection(where: ${side}, orderBy: id_ASC) { totalCount }
        }`,
        {id: idHex, limit, offset}
    )
}

export type DelegationStep = Pick<DelegationActionRow, 'id' | 'method' | 'conviction' | 'balance' | 'block' | 'track'> & {target: AccountRef}

export interface DelegationVoteRow {
    aye: boolean
    votes: string
    block: number
    voter: {id: string}
    referendum: {index: number; submittedAt: number; endedAt: number | null; track: {id: string}}
}

/** A stretch of blocks one delegation lasted, end null while it still stands. */
export interface Span {
    id: string
    track: {id: string}
    block: number
    end: number | null
}

// the account's standing delegated votes. per delegation, the referenda its
// track had open while it lasted
export async function delegationActivity(idHex: string, spans: Span[]) {
    const open = spans.map(
        (d, i) =>
            `p${i}: referendumsConnection(where: {track: {id_eq: "${d.track.id}"}, ${d.end == null ? '' : `submittedAt_lt: ${d.end}, `}OR: [{endedAt_isNull: true}, {endedAt_gte: ${d.block}}]}, orderBy: index_ASC) { totalCount }`
    )
    const [votes, counts] = await Promise.all([
        gql<{delegatedVotes: DelegationVoteRow[]}>(
            `query ($id: String!) {
                delegatedVotes(where: {delegator: {id_eq: $id}, removed_eq: false}, orderBy: id_ASC) { aye votes block voter { id } referendum { index submittedAt endedAt track { id } } }
            }`,
            {id: idHex}
        ).then(r => r.delegatedVotes),
        gql<Record<string, {totalCount: number}>>(`query { ${open.join('\n')} }`),
    ])
    return {votes, open: new Map(spans.map((d, i) => [d.id, counts[`p${i}`].totalCount]))}
}

export function proxiesFor(idHex: string, limit: number, offset: number) {
    return gql<{out: ProxyRow[]; in: ProxyRow[]; inCount: {totalCount: number}}>(
        `query ($id: String!, $limit: Int!, $offset: Int!) {
            out: proxyRelations(where: {delegator: {id_eq: $id}}, orderBy: [delegatee_id_ASC, proxyType_ASC, delay_ASC], limit: 100) { id proxyType delay delegatee { ${ACCOUNT_REF} } }
            in: proxyRelations(where: {delegatee: {id_eq: $id}}, orderBy: [delegator_id_ASC, proxyType_ASC, delay_ASC], limit: $limit, offset: $offset) { id proxyType delay delegator { ${ACCOUNT_REF} } }
            inCount: proxyRelationsConnection(where: {delegatee: {id_eq: $id}}, orderBy: id_ASC) { totalCount }
        }`,
        {id: idHex, limit, offset}
    )
}

export type MultisigSide = 'address' | 'signatory'

const MULTISIG_SIDE: Record<MultisigSide, string> = {
    address: '{multisig: {id_eq: $id}}',
    signatory: '{signatories_containsAny: [$id]}',
}

export function multisigOpDetail(id: string) {
    return gql<{multisigOpById: MultisigOpDetailRow | null}>(
        `query ($id: String!) {
            multisigOpById(id: $id) {
                id callHash deposit approvals threshold signatories status result createdBlock updatedBlock timeline
                multisig { ${ACCOUNT_REF} } depositor { ${ACCOUNT_REF} }
                call { id pallet method block { specVersion } extrinsic { id } }
            }
        }`,
        {id}
    )
}

export function multisigOpMeta(id: string) {
    return gql<{multisigOpById: MultisigOpMetaRow | null}>(
        `query ($id: String!) {
            multisigOpById(id: $id) {
                id callHash approvals threshold status result createdBlock
                multisig { ${ACCOUNT_REF} }
                call { pallet method }
            }
        }`,
        {id}
    )
}

export function multisigOpsFor(idHex: string, side: MultisigSide, limit: number, offset: number) {
    const where = MULTISIG_SIDE[side]
    return gql<{multisigOps: MultisigOpRow[]; conn: {totalCount: number}}>(
        `query ($id: String!, $limit: Int!, $offset: Int!) {
            multisigOps(where: ${where}, orderBy: [createdBlock_DESC, id_DESC], limit: $limit, offset: $offset) {
                id callHash approvals threshold signatories status result createdBlock timeline
                multisig { ${ACCOUNT_REF} } depositor { ${ACCOUNT_REF} } call { id pallet method extrinsic { id } }
            }
            conn: multisigOpsConnection(where: ${where}, orderBy: id_ASC) { totalCount }
        }`,
        {id: idHex, limit, offset}
    )
}

// the calls under each operation's call, a batch of thousands showing its
// first MULTISIG_CALLS and leaving the rest to the extrinsic page
export const MULTISIG_CALLS = 50

export async function multisigCalls(callIds: string[]): Promise<{calls: CallRow[]; total: number}[]> {
    if (callIds.length === 0) return []
    const vars = callIds.map((_, i) => `$p${i}: String!`).join(', ')
    const parts = callIds.map(
        (_, i) => `c${i}: calls(where: {id_startsWith: $p${i}}, orderBy: id_ASC, limit: ${MULTISIG_CALLS}) { ${CALL_FIELDS} }
            n${i}: callsConnection(where: {id_startsWith: $p${i}}, orderBy: id_ASC) { totalCount }`
    )
    const data = await gql<Record<string, unknown>>(`query (${vars}) { ${parts.join('\n')} }`, Object.fromEntries(callIds.map((id, i) => [`p${i}`, id])))
    return callIds.map((_, i) => ({calls: data[`c${i}`] as CallRow[], total: (data[`n${i}`] as {totalCount: number}).totalCount}))
}

// each signatory's approvals and openings counted in one round trip, the set
// tops out at the pallet's MaxSignatories
export async function signatoriesOf(idHex: string, signatories: string[]): Promise<SignatoryRow[]> {
    const counts = signatories
        .map((s, i) => {
            const on = `multisig: {id_eq: $id}`
            return `a${i}: multisigOpsConnection(orderBy: id_ASC, where: {${on}, approvals_containsAny: ["${s}"]}) { totalCount }
            o${i}: multisigOpsConnection(orderBy: id_ASC, where: {${on}, depositor: {id_eq: "${s}"}}) { totalCount }`
        })
        .join('\n')
    const r = await gql<Record<string, unknown>>(
        `query ($id: String!, $ids: [String!]!) {
            accounts(where: {id_in: $ids}, orderBy: id_ASC) { ${ACCOUNT_REF} }
            ${counts}
        }`,
        {id: idHex, ids: signatories}
    )
    const refs = new Map((r.accounts as AccountRef[]).map(a => [a.id, a]))
    const n = (key: string) => (r[key] as {totalCount: number}).totalCount
    // a signatory that never acted on chain has no account row
    return signatories.map((id, i) => ({account: refs.get(id) ?? {id, identityDisplay: null}, approved: n(`a${i}`), opened: n(`o${i}`)}))
}

export function membershipsFor(idHex: string, limit: number, offset: number) {
    return gql<{multisigs: MembershipRow[]; conn: {totalCount: number}}>(
        `query ($id: String!, $limit: Int!, $offset: Int!) {
            multisigs(where: {signatories_containsAny: [$id]}, orderBy: [lastActiveBlock_DESC, id_DESC], limit: $limit, offset: $offset) {
                id threshold signatories pending operations lastActiveBlock account { ${ACCOUNT_REF} }
            }
            conn: multisigsConnection(where: {signatories_containsAny: [$id]}, orderBy: id_ASC) { totalCount }
        }`,
        {id: idHex, limit, offset}
    )
}

export interface VestingAccountRow extends AccountRef {
    vestingLocked: string
    vestingJson: unknown
}

export async function vestingPage({account, name}: AccountSearch, order: VestingOrder, limit: number, offset: number) {
    const where = `{${['vestingJson_isNull: false', account != null && 'id_eq: $account', name != null && `AND: ${nameMatch('$name')}`].filter(Boolean).join(', ')}}`
    const vars = [account != null && '$account: String!', name != null && '$name: String!'].filter(Boolean).join(', ')
    const dir = order === 'asc' ? 'ASC' : 'DESC'
    const raw = await gql<{accounts: VestingAccountRow[]; conn: {totalCount: number}; any: {totalCount: number}}>(
        `query (${vars ? `${vars}, ` : ''}$limit: Int!, $offset: Int!) {
            accounts(where: ${where}, orderBy: [vestingLocked_${dir}, id_ASC], limit: $limit, offset: $offset) {
                ${ACCOUNT_REF} vestingLocked vestingJson
            }
            conn: accountsConnection(where: ${where}, orderBy: id_ASC) { totalCount }
            any: accountsConnection(where: {vestingJson_isNull: false}, orderBy: id_ASC) { totalCount }
        }`,
        {...(account != null && {account}), ...(name != null && {name}), limit, offset}
    )
    return {
        rows: raw.accounts,
        total: raw.conn.totalCount,
        any: raw.any.totalCount,
    }
}

export type TransfersTab = 'native' | 'erc20' | 'erc721' | 'erc1155'

export interface TransfersOverview {
    native: number
    erc20: number
    erc721: number
    erc1155: number
    total: number
    yesterdayTotal: number | null
    totalVolume: string
    yesterdayVolume: string | null
}

export async function transfersPage(
    tab: TransfersTab,
    limit: number,
    offset: number,
    head: number,
    headAt: string | null,
    yesterday: {dayId: string; startIso: string; endIso: string} | null,
    hideRisky = false
): Promise<{
    transfers: TransferRow[]
    tokenTransfers: TokenTransferRow[]
    nftTransfers: NftTransferRow[]
    tabTotal: number
    overview: TransfersOverview
}> {
    const vars = ['$limit: Int!', '$offset: Int!', '$head: Int!']
    const fields = [
        `headBlock: blocks(where: {height_eq: $head}, limit: 1) { cumTransfers }`,
        `erc20Total: tokenTransfersConnection(where: {blockHeight_lte: $head}, orderBy: id_ASC) { totalCount }`,
        `erc721Total: nftTransfersConnection(where: {standard_eq: "ERC721", blockHeight_lte: $head}, orderBy: id_ASC) { totalCount }`,
        `erc1155Total: nftTransfersConnection(where: {standard_eq: "ERC1155", blockHeight_lte: $head}, orderBy: id_ASC) { totalCount }`,
    ]
    const values: Record<string, unknown> = {limit, offset, head}

    if (headAt != null) {
        vars.push('$headAt: DateTime!')
        fields.push(`latestDaily: dailyStats(where: {tsFirst_lte: $headAt}, orderBy: date_DESC, limit: 1) { cumTransferVolume }`)
        values.headAt = headAt
    }

    if (yesterday != null) {
        vars.push('$yesterdayId: String!', '$yStart: DateTime!', '$yEnd: DateTime!')
        const yWhere = 'timestamp_gte: $yStart, timestamp_lt: $yEnd, blockHeight_lte: $head'
        fields.push(
            `yesterdayDaily: dailyStats(where: {id_eq: $yesterdayId}, limit: 1) { transfers transferVolume }`,
            `yesterdayErc20: tokenTransfersConnection(where: {${yWhere}}, orderBy: id_ASC) { totalCount }`,
            `yesterdayNft: nftTransfersConnection(where: {${yWhere}}, orderBy: id_ASC) { totalCount }`
        )
        values.yesterdayId = yesterday.dayId
        values.yStart = yesterday.startIso
        values.yEnd = yesterday.endIso
    }

    if (tab === 'native') {
        fields.push(`transfers(where: {blockHeight_lte: $head}, orderBy: ${TRANSFER_ORDER}, limit: $limit, offset: $offset) { ${TRANSFER_FIELDS} }`)
    } else if (tab === 'erc20') {
        const erc20Where = hideRisky ? `{AND: [{blockHeight_lte: $head}, ${NOT_POISONING}]}` : '{blockHeight_lte: $head}'
        fields.push(`tokenTransfers(where: ${erc20Where}, orderBy: ${TOKEN_TRANSFER_ORDER}, limit: $limit, offset: $offset) { ${TOKEN_TRANSFER_FIELDS} }`)
        if (hideRisky) {
            fields.push(`erc20Filtered: tokenTransfersConnection(where: ${erc20Where}, orderBy: id_ASC) { totalCount }`)
        }
    } else {
        const standard = tab === 'erc721' ? 'ERC721' : 'ERC1155'
        fields.push(`nftTransfers(where: {standard_eq: "${standard}", blockHeight_lte: $head}, orderBy: ${NFT_TRANSFER_ORDER}, limit: $limit, offset: $offset) { ${NFT_TRANSFER_FIELDS} }`)
    }

    const raw = await gql<{
        headBlock: {cumTransfers: string}[]
        erc20Total: {totalCount: number}
        erc721Total: {totalCount: number}
        erc1155Total: {totalCount: number}
        erc20Filtered?: {totalCount: number}
        latestDaily?: {cumTransferVolume: string}[]
        yesterdayDaily?: {transfers: number; transferVolume: string}[]
        yesterdayErc20?: {totalCount: number}
        yesterdayNft?: {totalCount: number}
        transfers?: TransferRow[]
        tokenTransfers?: TokenTransferRow[]
        nftTransfers?: NftTransferRow[]
    }>(`query (${vars.join(', ')}) {\n            ${fields.join('\n            ')}\n        }`, values)

    const native = Number(BigInt(raw.headBlock[0]?.cumTransfers ?? '0'))
    const erc20 = raw.erc20Total.totalCount
    const erc721 = raw.erc721Total.totalCount
    const erc1155 = raw.erc1155Total.totalCount
    const yDay = raw.yesterdayDaily?.[0]
    const yesterdayTotal =
        yesterday == null ? null : (yDay?.transfers ?? 0) + (raw.yesterdayErc20?.totalCount ?? 0) + (raw.yesterdayNft?.totalCount ?? 0)

    const tabTotal =
        tab === 'native'
            ? native
            : tab === 'erc20'
              ? hideRisky
                  ? (raw.erc20Filtered?.totalCount ?? 0)
                  : erc20
              : tab === 'erc721'
                ? erc721
                : erc1155

    return {
        transfers: raw.transfers ?? [],
        tokenTransfers: raw.tokenTransfers ?? [],
        nftTransfers: raw.nftTransfers ?? [],
        tabTotal,
        overview: {
            native,
            erc20,
            erc721,
            erc1155,
            total: native + erc20 + erc721 + erc1155,
            yesterdayTotal,
            totalVolume: raw.latestDaily?.[0]?.cumTransferVolume ?? '0',
            yesterdayVolume: yesterday == null ? null : (yDay?.transferVolume ?? '0'),
        },
    }
}

export interface IdentityRow extends AccountRef {
    identityJson: unknown
    subs: AccountRef[]
    delegators: number
    delegated: string
}

const HAS_IDENTITY = '{identityJson_isNull: false}'
const FEE_PAID = '{kind_eq: "FeePaid"}'
const IDENTITY_ORDER = '[identityRank_ASC, delegate_delegated_DESC_NULLS_LAST, identitySetBlock_ASC, id_ASC]'
const SUB_ORDER = '[identitySubName_ASC_NULLS_LAST, id_ASC]'

// a registration lists its judgements as [registrar, verdict] pairs, so a
// verdict kind is found by containment
const judged = (kinds: string[]) => `{OR: [${kinds.map(k => `{identityJson_jsonContains: {judgements: [[{__kind: "${k}"}]]}}`).join(', ')}]}`

export async function identityCounts() {
    const tally = (where: string) => `accountsConnection(orderBy: id_ASC, where: ${where}) { totalCount }`
    const good = judged(GOOD_JUDGEMENTS)
    const bad = judged(BAD_JUDGEMENTS)
    const r = await gql<
        Record<'direct' | 'good' | 'goodAndBad' | 'bad' | 'subs' | 'registrars' | 'requests' | 'retired', {totalCount: number}> & {
            latest: {lastJudgementBlock: number | null}[]
        }
    >(
        `query {
            direct: ${tally(HAS_IDENTITY)}
            good: ${tally(good)}
            goodAndBad: ${tally(`{AND: [${good}, ${bad}]}`)}
            bad: ${tally(bad)}
            subs: ${tally('{identitySuper_isNull: false}')}
            registrars: registrarsConnection(orderBy: index_ASC) { totalCount }
            requests: identityJudgementsConnection(orderBy: id_ASC, where: ${FEE_PAID}) { totalCount }
            retired: registrarsConnection(orderBy: index_ASC, where: {retiredAt_isNull: false}) { totalCount }
            latest: registrars(orderBy: [lastJudgementBlock_DESC_NULLS_LAST, index_ASC], limit: 1) { lastJudgementBlock }
        }`
    )
    return {
        direct: r.direct.totalCount,
        // a bad verdict outweighs a good one
        verified: r.good.totalCount - r.goodAndBad.totalCount,
        flagged: r.bad.totalCount,
        subs: r.subs.totalCount,
        registrars: r.registrars.totalCount,
        requests: r.requests.totalCount,
        retired: r.retired.totalCount,
        latestJudgement: r.latest[0]?.lastJudgementBlock ?? null,
    }
}

export async function usernamesCounts() {
    const names = (status?: string) => `usernamesConnection(orderBy: id_ASC${status ? `, where: {status_eq: "${status}"}` : ''}) { totalCount }`
    const r = await gql<
        Record<'usernames' | 'pending' | 'unbinding', {totalCount: number}> & {
            authorities: {allocation: number}[]
        }
    >(
        `query {
            usernames: ${names()}
            pending: ${names('Pending')}
            unbinding: ${names('Unbinding')}
            authorities: usernameAuthorities(orderBy: id_ASC) { allocation }
        }`
    )
    return {
        usernames: r.usernames.totalCount,
        active: r.usernames.totalCount - r.pending.totalCount - r.unbinding.totalCount,
        pending: r.pending.totalCount,
        unbinding: r.unbinding.totalCount,
        authorities: r.authorities.length,
        allocationLeft: r.authorities.reduce((n, a) => n + a.allocation, 0),
    }
}

export async function identitiesPage({account, name}: AccountSearch, limit: number, offset: number): Promise<{accounts: IdentityRow[]; total: number}> {
    const where = `{${['identityJson_isNull: false', account != null && 'id_eq: $account', name != null && `AND: ${nameMatch('$name')}`].filter(Boolean).join(', ')}}`
    const vars = [account != null && '$account: String!', name != null && '$name: String!'].filter(Boolean).join(', ')
    const {accounts, conn} = await gql<{accounts: (Omit<IdentityRow, 'delegators' | 'delegated'> & {delegate: {delegators: number; delegated: string} | null})[]; conn: {totalCount: number}}>(
        `query (${vars ? `${vars}, ` : ''}$limit: Int!, $offset: Int!) {
            accounts(where: ${where}, orderBy: ${IDENTITY_ORDER}, limit: $limit, offset: $offset) {
                ${ACCOUNT_REF} subs(orderBy: ${SUB_ORDER}) { ${ACCOUNT_REF} } delegate { delegators delegated }
            }
            conn: accountsConnection(where: ${where}, orderBy: id_ASC) { totalCount }
        }`,
        {...(account != null && {account}), ...(name != null && {name}), limit, offset}
    )
    return {accounts: accounts.map(({delegate, ...a}) => ({...a, delegators: delegate?.delegators ?? 0, delegated: delegate?.delegated ?? '0'})), total: conn.totalCount}
}

export const DELEGATE_MATRIX_LIMIT = 50

export interface MatrixReferendum {
    index: number
    title: string | null
    track: {name: string}
}

export interface DelegateRow {
    id: string
    account: AccountRef
    delegators: number
    tracks: number
    capital: string
    votes: string
    change7d: string
    aye: number
    nay: number
    split: number
    abstain: number
    voted: number
    open: number
    wins: number
    decided: number
    stanceByRef: Record<number, Decision>
}

export interface TrackDelegationRow {
    id: string
    delegators: number
    delegates: number
    capital: string
    votes: string
}

export interface DelegationSummaryRow {
    delegates: number
    delegators: number
    capital: string
    maxTrackVotes: string
}

export interface DelegatesPage {
    rows: DelegateRow[]
    total: number
    all: number
    totalVotes: string
    counts: {track: Record<string, number>}
    summary: DelegationSummaryRow | null
    trackDelegations: TrackDelegationRow[]
    matrixReferenda: MatrixReferendum[]
}

export interface DelegatorRow {
    id: string
    conviction: string
    balance: string
    votes: string
    track: {id: string; name: string}
    who: AccountRef
    target: AccountRef
}

export interface DelegatorsPage {
    rows: DelegatorRow[]
    total: number
    all: number
    counts: {track: Record<string, number>}
    summary: DelegationSummaryRow | null
    trackDelegations: TrackDelegationRow[]
}

interface DelegateBase {
    id: string
    account: AccountRef & {firstSeenBlock: number}
    delegators: number
    tracks: number
    capital: string
    votes: string
    byTrack: Map<string, bigint>
}

interface DelegateActionRow {
    method: string
    conviction: string | null
    balance: string | null
    target: {id: string}
    track: {id: string}
}

interface DelegateStandingVote {
    kind: string
    aye: boolean | null
    block: number
    voter: {id: string}
    referendum: {index: number; status: string}
}

function delegateChange7d(base: DelegateBase, actions: DelegateActionRow[], track: string): string {
    const past = new Map(base.byTrack)
    for (const a of actions) {
        if (a.conviction == null || a.balance == null) continue
        const moved = weigh(a.balance, a.conviction) * (a.method === 'Delegated' ? 1n : -1n)
        past.set(a.track.id, (past.get(a.track.id) ?? 0n) - moved)
    }
    const prior = track ? (past.get(track) ?? 0n) : [...past.values()].reduce((m, v) => (v > m ? v : m), 0n)
    return (BigInt(base.votes) - prior).toString()
}

function delegateVoteStats(votes: DelegateStandingVote[], from: number, head: number) {
    const counts = {aye: 0, nay: 0, split: 0, abstain: 0}
    const stanceByRef: Record<number, Decision> = {}
    let voted = 0
    let wins = 0
    let decided = 0
    for (const v of votes) {
        const decision = decisionOf(v)
        counts[decision]++
        stanceByRef[v.referendum.index] = decision
        if (v.block >= from && v.block <= head) voted++
        if (v.referendum.status === 'Ongoing') continue
        decided++
        if (v.kind === 'Standard' && (v.aye ? v.referendum.status === 'Approved' : v.referendum.status !== 'Approved')) wins++
    }
    return {...counts, voted, wins, decided, stanceByRef}
}

const DELEGATION_OVERVIEW = `summary: delegationSummaryById(id: "0") { delegates delegators capital maxTrackVotes }
            trackDelegations(orderBy: id_ASC, limit: 100) { id delegators delegates capital votes }`

async function delegateBases(limit: number, offset: number, tracks: string[], track: string) {
    const tallies = tracks.map((v, i) => `track${i}: delegateTracksConnection(where: {track: {id_eq: "${v}"}}, orderBy: id_ASC) { totalCount }`).join('\n            ')
    if (track) {
        const raw = await gql<Record<string, never>>(
            `query ($limit: Int!, $offset: Int!, $track: String!) {
                rows: delegateTracks(where: {track: {id_eq: $track}}, orderBy: [votes_DESC, capital_DESC, delegators_DESC, id_ASC], limit: $limit, offset: $offset) {
                    delegators capital votes
                    delegate { id tracks account { ${ACCOUNT_REF} firstSeenBlock } }
                }
                totals: delegateTracks(where: {track: {id_eq: $track}}, orderBy: id_ASC) { votes }
                conn: delegateTracksConnection(where: {track: {id_eq: $track}}, orderBy: id_ASC) { totalCount }
                all: delegatesConnection(orderBy: id_ASC) { totalCount }
                ${DELEGATION_OVERVIEW}
                ${tallies}
            }`,
            {limit, offset, track}
        )
        const box = raw as unknown as Record<string, {totalCount: number}> & {
            rows: {delegators: number; capital: string; votes: string; delegate: {id: string; tracks: number; account: AccountRef & {firstSeenBlock: number}}}[]
            totals: {votes: string}[]
            summary: DelegationSummaryRow | null
            trackDelegations: TrackDelegationRow[]
        }
        const items: DelegateBase[] = box.rows.map(r => ({
            id: r.delegate.id,
            account: r.delegate.account,
            delegators: r.delegators,
            tracks: r.delegate.tracks,
            capital: r.capital,
            votes: r.votes,
            byTrack: new Map([[track, BigInt(r.votes)]]),
        }))
        return {
            items,
            total: box.conn.totalCount,
            all: box.all.totalCount,
            totalVotes: box.totals.reduce((sum, r) => sum + BigInt(r.votes), 0n).toString(),
            counts: {track: Object.fromEntries(tracks.map((v, i) => [v, box[`track${i}`]?.totalCount ?? 0]))},
            summary: box.summary,
            trackDelegations: box.trackDelegations,
        }
    }
    const raw = await gql<Record<string, never>>(
        `query ($limit: Int!, $offset: Int!) {
            rows: delegates(orderBy: [maxTrackVotes_DESC, delegated_DESC, delegators_DESC, id_ASC], limit: $limit, offset: $offset) {
                id delegators tracks delegated maxTrackVotes
                trackTotals(orderBy: id_ASC) { votes track { id } }
                account { ${ACCOUNT_REF} firstSeenBlock }
            }
            totals: delegates(orderBy: id_ASC) { maxTrackVotes }
            all: delegatesConnection(orderBy: id_ASC) { totalCount }
            ${DELEGATION_OVERVIEW}
            ${tallies}
        }`,
        {limit, offset}
    )
    const box = raw as unknown as Record<string, {totalCount: number}> & {
        rows: {id: string; delegators: number; tracks: number; delegated: string; maxTrackVotes: string; trackTotals: {votes: string; track: {id: string}}[]; account: AccountRef & {firstSeenBlock: number}}[]
        totals: {maxTrackVotes: string}[]
        summary: DelegationSummaryRow | null
        trackDelegations: TrackDelegationRow[]
    }
    const items: DelegateBase[] = box.rows.map(d => ({
        id: d.id,
        account: d.account,
        delegators: d.delegators,
        tracks: d.tracks,
        capital: d.delegated,
        votes: d.maxTrackVotes,
        byTrack: new Map(d.trackTotals.map(t => [t.track.id, BigInt(t.votes)])),
    }))
    return {
        items,
        total: box.all.totalCount,
        all: box.all.totalCount,
        totalVotes: box.totals.reduce((sum, d) => sum + BigInt(d.maxTrackVotes), 0n).toString(),
        counts: {track: Object.fromEntries(tracks.map((v, i) => [v, box[`track${i}`]?.totalCount ?? 0]))},
        summary: box.summary,
        trackDelegations: box.trackDelegations,
    }
}

export async function delegatesPage(limit: number, offset: number, tracks: string[], track: string, head: number, from7d: number, fromOf: (firstSeenBlock: number) => number): Promise<DelegatesPage> {
    const {items, total, all, totalVotes, counts, summary, trackDelegations} = await delegateBases(limit, offset, tracks, track)
    if (items.length === 0) return {rows: [], total, all, totalVotes, counts, summary, trackDelegations, matrixReferenda: []}
    const froms = [...new Set(items.map(d => fromOf(d.account.firstSeenBlock)))]
    const trackOnRef = track ? `track: {id_eq: $track}, ` : ''
    const raw = await gql<Record<string, never>>(
        `query ($ids: [String!]!, $from7d: Int!, $head: Int!${track ? ', $track: String!' : ''}) {
            actions: delegationActions(where: {target: {id_in: $ids}, block_gte: $from7d${track ? ', track: {id_eq: $track}' : ''}}, orderBy: [block_ASC, indexInBlock_ASC, id_ASC]) {
                method conviction balance target { id } track { id }
            }
            votes(where: {voter: {id_in: $ids}, removed_eq: false${track ? ', referendum: {track: {id_eq: $track}}' : ''}}, orderBy: id_ASC) {
                kind aye block voter { id } referendum { index status }
            }
            matrixReferenda: referendums(where: {${trackOnRef}submittedAt_lte: $head}, orderBy: index_DESC, limit: ${DELEGATE_MATRIX_LIMIT}) {
                index title track { name }
            }
            ${froms.map((from, i) => `open${i}: referendumsConnection(where: {${trackOnRef}submittedAt_lte: $head, AND: [{OR: [{endedAt_isNull: true}, {endedAt_gte: ${from}}]}]}, orderBy: index_ASC) { totalCount }`).join('\n            ')}
        }`,
        {ids: items.map(d => d.id), from7d, head, ...(track && {track})}
    )
    const detail = raw as unknown as Record<string, {totalCount: number}> & {
        actions: DelegateActionRow[]
        votes: DelegateStandingVote[]
        matrixReferenda: MatrixReferendum[]
    }
    const actionsByTarget = Map.groupBy(detail.actions, a => a.target.id)
    const votesByVoter = Map.groupBy(detail.votes, v => v.voter.id)
    const openByFrom = new Map(froms.map((from, i) => [from, detail[`open${i}`]?.totalCount ?? 0]))
    const rows: DelegateRow[] = items.map(d => {
        const from = fromOf(d.account.firstSeenBlock)
        const {byTrack: _, account, ...rest} = d
        return {
            ...rest,
            account,
            change7d: delegateChange7d(d, actionsByTarget.get(d.id) ?? [], track),
            open: openByFrom.get(from) ?? 0,
            ...delegateVoteStats(votesByVoter.get(d.id) ?? [], from, head),
        }
    })
    return {rows, total, all, totalVotes, counts, summary, trackDelegations, matrixReferenda: detail.matrixReferenda}
}

export async function delegatorsPage(limit: number, offset: number, tracks: string[], track: string): Promise<DelegatorsPage> {
    const tallies = tracks.map((v, i) => `track${i}: delegationsConnection(where: {track: {id_eq: "${v}"}}, orderBy: id_ASC) { totalCount }`).join('\n            ')
    const where = track ? 'where: {track: {id_eq: $track}}, ' : ''
    const raw = await gql<Record<string, never>>(
        `query ($limit: Int!, $offset: Int!${track ? ', $track: String!' : ''}) {
            rows: delegations(${where}orderBy: [votes_DESC, balance_DESC, track_index_ASC, who_id_ASC, id_ASC], limit: $limit, offset: $offset) {
                id conviction balance votes
                track { id name }
                who { ${ACCOUNT_REF} }
                target { ${ACCOUNT_REF} }
            }
            conn: delegationsConnection(${where}orderBy: id_ASC) { totalCount }
            all: delegationsConnection(orderBy: id_ASC) { totalCount }
            ${DELEGATION_OVERVIEW}
            ${tallies}
        }`,
        {limit, offset, ...(track && {track})}
    )
    const box = raw as unknown as Record<string, {totalCount: number}> & {
        rows: DelegatorRow[]
        summary: DelegationSummaryRow | null
        trackDelegations: TrackDelegationRow[]
    }
    return {
        rows: box.rows,
        total: box.conn.totalCount,
        all: box.all.totalCount,
        counts: {track: Object.fromEntries(tracks.map((v, i) => [v, box[`track${i}`]?.totalCount ?? 0]))},
        summary: box.summary,
        trackDelegations: box.trackDelegations,
    }
}

export interface VoterRow {
    id: string
    account: AccountRef
    directVotes: string
    receivedVotes: string
    delegatedVotes: string
    aye: number
    nay: number
    split: number
    abstain: number
    lastVote: {index: number; status: string}
    /** Standing votes, direct and delegated, cast since the row's window start. */
    voted: number
    /** Referenda still taking votes at the row's window start. */
    open: number
}

interface VoterStatRow {
    id: string
    directVotes: string
    aye: number
    nay: number
    split: number
    abstain: number
    lastVote: {index: number; status: string}
    account: AccountRef & {
        firstSeenBlock: number
        delegate: {maxTrackVotes: string} | null
        delegator: {maxTrackVotes: string} | null
    }
}

// account ids are hex and window starts are numbers, safe to splice into the counts
export async function votersPage(limit: number, offset: number, head: number, fromOf: (firstSeenBlock: number) => number): Promise<VoterRow[]> {
    const {voterStats} = await gql<{voterStats: VoterStatRow[]}>(
        `query ($limit: Int!, $offset: Int!) {
            voterStats(orderBy: [maxVoted_DESC, id_ASC], limit: $limit, offset: $offset) {
                id directVotes aye nay split abstain
                lastVote { index status }
                account {
                    ${ACCOUNT_REF} firstSeenBlock
                    delegate { maxTrackVotes }
                    delegator { maxTrackVotes }
                }
            }
        }`,
        {limit, offset}
    )
    if (voterStats.length === 0) return []
    const counts = await gql<Record<string, {totalCount: number}>>(`query {${voterStats.map((r, i) => participationFields(`"${r.id}"`, fromOf(r.account.firstSeenBlock), head, String(i))).join('')}\n        }`)
    return voterStats.map((r, i) => {
        const {firstSeenBlock: _, delegate, delegator, ...account} = r.account
        return {
            id: r.id,
            account,
            directVotes: r.directVotes,
            receivedVotes: delegate?.maxTrackVotes ?? '0',
            delegatedVotes: delegator?.maxTrackVotes ?? '0',
            aye: r.aye,
            nay: r.nay,
            split: r.split,
            abstain: r.abstain,
            lastVote: r.lastVote,
            voted: counts[`directVoted${i}`].totalCount + counts[`delegatedVoted${i}`].totalCount,
            open: counts[`open${i}`].totalCount,
        }
    })
}

export interface PreimageRow {
    id: string
    hash: string
    status: string
    requestCount: number
    len: number | null
    depositor: AccountRef | null
    deposit: string | null
    notedBlock: number | null
    clearedBlock: number | null
    kind: string | null
    title: string | null
    bytes: string | null
    calls: ProposalNode[] | null
    metadataActions: {referendum: {index: number; title: string | null}}[]
    referenda: {index: number; title: string | null}[]
}

export async function preimagesPage(status: string, hash: string, limit: number, offset: number) {
    const match = hash ? 'hash_containsInsensitive: $hash' : ''
    const where = (s: string) => `{${[match, s && `status_eq: "${s}"`].filter(Boolean).join(', ')}}`
    const counts = PREIMAGE_STATUSES.map(s => `${s}: preimagesConnection(where: ${where(s)}, orderBy: id_ASC) { totalCount }`)
    const raw = await gql<{preimages: PreimageRow[]; conn: {totalCount: number}; all: {totalCount: number}; any: {totalCount: number}} & Record<PreimageStatus, {totalCount: number}>>(
        `query (${hash ? '$hash: String!, ' : ''}$limit: Int!, $offset: Int!) {
            preimages(where: ${where(status)}, orderBy: id_DESC, limit: $limit, offset: $offset) {
                id hash status requestCount len deposit notedBlock clearedBlock kind title bytes calls
                depositor { ${ACCOUNT_REF} }
                metadataActions(where: {method_eq: "MetadataSet"}, orderBy: id_ASC) { referendum { index title } }
                referenda(orderBy: index_ASC) { index title }
            }
            conn: preimagesConnection(where: ${where(status)}, orderBy: id_ASC) { totalCount }
            all: preimagesConnection(where: ${where('')}, orderBy: id_ASC) { totalCount }
            any: preimagesConnection(orderBy: id_ASC) { totalCount }
            ${counts.join('\n            ')}
        }`,
        {...(hash && {hash}), limit, offset}
    )
    return {
        rows: raw.preimages,
        total: raw.conn.totalCount,
        all: raw.all.totalCount,
        any: raw.any.totalCount,
        counts: Object.fromEntries(PREIMAGE_STATUSES.map(s => [s, raw[s].totalCount])) as Record<PreimageStatus, number>,
    }
}

export interface ScheduledTaskRow {
    id: string
    when: number
    index: number
    status: string
    name: string | null
    priority: number | null
    origin: unknown
    call: unknown
    callHash: string | null
    callPallet: string | null
    callMethod: string | null
    calls: ProposalNode[] | null
    period: number | null
    repetitions: number | null
    totalRetries: number | null
    remainingRetries: number | null
    retryPeriod: number | null
    scheduledBlock: number
    scheduledAt: string
    endedBlock: number | null
    endedIndexInBlock: number | null
    endedAt: string | null
    result: unknown
    periodicFailed: boolean
    retryFailed: boolean
    extrinsic: {id: string} | null
    endEvent: {id: string; indexInBlock: number} | null
    preimage: {id: string; status: string; len: number | null; notedBlock: number | null} | null
    referendum: {index: number; title: string | null} | null
}

const SCHEDULED_TASK_FIELDS = `id when index status name priority origin call callHash callPallet callMethod calls period repetitions totalRetries remainingRetries retryPeriod scheduledBlock scheduledAt endedBlock endedIndexInBlock endedAt result periodicFailed retryFailed extrinsic { id } endEvent { id indexInBlock } preimage { id status len notedBlock } referendum { index title }`

const EXECUTED_STATUS_WHERE = 'status_in: ["Dispatched", "CallUnavailable", "PermanentlyOverweight"]'

function schedulerResultWhere(result: SchedulerResult): string {
    switch (result) {
        case 'Success':
            return 'status_eq: "Dispatched", result_jsonContains: {__kind: "Ok"}'
        case 'Failed':
            return 'status_eq: "Dispatched", result_jsonContains: {__kind: "Err"}'
        case 'CallUnavailable':
        case 'PermanentlyOverweight':
            return `status_eq: "${result}"`
    }
}

export async function scheduledTasksPage(limit: number, offset: number) {
    const raw = await gql<{
        rows: ScheduledTaskRow[]
        conn: {totalCount: number}
        executed: {totalCount: number}
        spends: {calls: ProposalNode[] | null}[]
    }>(
        `query ($limit: Int!, $offset: Int!) {
            rows: scheduledTasks(where: {status_eq: "Scheduled"}, orderBy: [when_ASC, index_ASC, id_ASC], limit: $limit, offset: $offset) { ${SCHEDULED_TASK_FIELDS} }
            conn: scheduledTasksConnection(where: {status_eq: "Scheduled"}, orderBy: id_ASC) { totalCount }
            executed: scheduledTasksConnection(where: {${EXECUTED_STATUS_WHERE}}, orderBy: id_ASC) { totalCount }
            spends: scheduledTasks(where: {status_eq: "Scheduled", callPallet_in: ["Treasury", "Utility"]}, orderBy: id_ASC, limit: 500) { calls }
        }`,
        {limit, offset}
    )
    let spendCount = 0
    let spendTotal = 0n
    for (const t of raw.spends) {
        for (const n of t.calls ?? []) {
            if (n.amount == null) continue
            spendCount += 1
            spendTotal += BigInt(n.amount)
        }
    }
    return {
        rows: raw.rows,
        total: raw.conn.totalCount,
        executed: raw.executed.totalCount,
        spendCount,
        spendTotal: spendTotal.toString(),
    }
}

export async function executedTasksPage(status: SchedulerResult | '', pallet: string, pallets: string[], limit: number, offset: number) {
    const whereOf = (s: SchedulerResult | '', p: string) => `{${[s ? schedulerResultWhere(s) : EXECUTED_STATUS_WHERE, p && `callPallet_eq: "${p}"`].filter(Boolean).join(', ')}}`
    const statusTallies = SCHEDULER_RESULTS.map((s, i) => `s${i}: scheduledTasksConnection(where: ${whereOf(s, pallet)}, orderBy: id_ASC) { totalCount }`)
    const palletTallies = pallets.map((p, i) => `p${i}: scheduledTasksConnection(where: ${whereOf(status, p)}, orderBy: id_ASC) { totalCount }`)
    const allPalletTallies = status ? pallets.map((p, i) => `ap${i}: scheduledTasksConnection(where: ${whereOf('', p)}, orderBy: id_ASC) { totalCount }`) : []
    const statusAll = pallet ? `statusAll: scheduledTasksConnection(where: ${whereOf('', pallet)}, orderBy: id_ASC) { totalCount }` : ''
    const palletAll = status ? `palletAll: scheduledTasksConnection(where: ${whereOf(status, '')}, orderBy: id_ASC) { totalCount }` : ''
    const raw = await gql<Record<string, never>>(
        `query ($limit: Int!, $offset: Int!) {
            rows: scheduledTasks(where: ${whereOf(status, pallet)}, orderBy: [endedBlock_DESC, endedIndexInBlock_DESC, id_DESC], limit: $limit, offset: $offset) { ${SCHEDULED_TASK_FIELDS} }
            conn: scheduledTasksConnection(where: ${whereOf(status, pallet)}, orderBy: id_ASC) { totalCount }
            all: scheduledTasksConnection(where: {${EXECUTED_STATUS_WHERE}}, orderBy: id_ASC) { totalCount }
            scheduled: scheduledTasksConnection(where: {status_eq: "Scheduled"}, orderBy: id_ASC) { totalCount }
            ${[statusAll, palletAll, ...statusTallies, ...palletTallies, ...allPalletTallies].filter(Boolean).join('\n            ')}
        }`,
        {limit, offset}
    )
    const box = raw as unknown as Record<string, {totalCount: number}> & {rows: ScheduledTaskRow[]}
    const palletCounts = Object.fromEntries(pallets.map((p, i) => [p, box[`p${i}`]?.totalCount ?? 0]))
    const seen = status ? Object.fromEntries(pallets.map((p, i) => [p, box[`ap${i}`]?.totalCount ?? 0])) : palletCounts
    return {
        rows: box.rows,
        total: box.conn.totalCount,
        all: box.all.totalCount,
        allFor: {
            status: pallet ? (box.statusAll?.totalCount ?? 0) : box.all.totalCount,
            pallet: status ? (box.palletAll?.totalCount ?? 0) : box.all.totalCount,
        },
        scheduled: box.scheduled.totalCount,
        pallets: pallets.filter(p => seen[p] > 0 || p === pallet),
        counts: {
            status: Object.fromEntries(SCHEDULER_RESULTS.map((s, i) => [s, box[`s${i}`]?.totalCount ?? 0])) as Record<SchedulerResult, number>,
            pallet: palletCounts,
        },
    }
}

export interface RegistrarRow {
    id: string
    index: number
    fee: string | null
    addedAt: number | null
    retiredAt: number | null
    requestCount: number
    givenCount: number
    lastJudgementBlock: number | null
    lastJudgementAt: string | null
    account: AccountRef | null
}

const REGISTRAR_FIELDS = `id index fee addedAt retiredAt requestCount givenCount lastJudgementBlock lastJudgementAt account { ${ACCOUNT_REF} }`

export function registrarsPage(limit: number, offset: number) {
    return gql<{registrars: RegistrarRow[]}>(
        `query ($limit: Int!, $offset: Int!) {
            registrars(orderBy: index_ASC, limit: $limit, offset: $offset) { ${REGISTRAR_FIELDS} }
        }`,
        {limit, offset}
    )
}

export function registrarsByIndex(indexes: number[]) {
    return gql<{registrars: RegistrarRow[]}>(`query ($indexes: [Int!]) { registrars(where: {index_in: $indexes}) { ${REGISTRAR_FIELDS} } }`, {indexes})
}

export interface UsernameRow {
    id: string
    owner: AccountRef
    status: string
    expiresAt: number | null
    provider: string
    deposit: string | null
    primary: boolean
    grantedBlock: number
    grantedAt: string
}

// the owner leaves its username out, the row already names it.
// a suffix no authority holds reads as every suffix, and each filter's counts
// follow the other filter and search so every option says what picking it shows
export async function usernamesPage(suffix: string, status: string, {account, name}: AccountSearch, limit: number, offset: number) {
    const {usernameAuthorities} = await gql<{usernameAuthorities: {id: string}[]}>(`query { usernameAuthorities(orderBy: id_ASC) { id } }`)
    const suffixes = usernameAuthorities.map(a => a.id)
    const picked = suffixes.includes(suffix) ? suffix : ''
    const pickedStatus = (USERNAME_STATUSES as readonly string[]).includes(status) ? status : ''
    const match = [account != null && 'owner: {id_eq: $account}', name != null && `AND: {OR: [{id_containsInsensitive: $name}, {owner: ${nameMatch('$name')}}]}`].filter(Boolean).join(', ')
    const where = (s: string, st: string) => `{${[match, s && `suffix_eq: ${s}`, st && `status_eq: ${st}`].filter(Boolean).join(', ')}}`
    const suffixCounts = suffixes.map((_, i) => `s${i}: usernamesConnection(where: ${where(`$s${i}`, pickedStatus && '$status')}, orderBy: id_ASC) { totalCount }`)
    const statusCounts = USERNAME_STATUSES.map((st, i) => `st${i}: usernamesConnection(where: ${where(picked && '$suffix', `"${st}"`)}, orderBy: id_ASC) { totalCount }`)
    const vars = [
        account != null && '$account: String!',
        name != null && '$name: String!',
        picked && '$suffix: String!',
        pickedStatus && '$status: String!',
        ...suffixes.map((_, i) => `$s${i}: String!`),
    ]
        .filter(Boolean)
        .join(', ')
    const raw = await gql<{usernames: UsernameRow[]; conn: {totalCount: number}; allSuffix: {totalCount: number}; allStatus: {totalCount: number}} & Record<string, {totalCount: number}>>(
        `query (${vars ? `${vars}, ` : ''}$limit: Int!, $offset: Int!) {
            usernames(where: ${where(picked && '$suffix', pickedStatus && '$status')}, orderBy: [grantedBlock_DESC, id_ASC], limit: $limit, offset: $offset) {
                id status expiresAt provider deposit primary grantedBlock grantedAt owner { ${IDENTITY_REF} }
            }
            conn: usernamesConnection(where: ${where(picked && '$suffix', pickedStatus && '$status')}, orderBy: id_ASC) { totalCount }
            allSuffix: usernamesConnection(where: ${where('', pickedStatus && '$status')}, orderBy: id_ASC) { totalCount }
            allStatus: usernamesConnection(where: ${where(picked && '$suffix', '')}, orderBy: id_ASC) { totalCount }
            ${suffixCounts.join('\n            ')}
            ${statusCounts.join('\n            ')}
        }`,
        {
            ...(account != null && {account}),
            ...(name != null && {name}),
            ...(picked && {suffix: picked}),
            ...(pickedStatus && {status: pickedStatus}),
            ...Object.fromEntries(suffixes.map((s, i) => [`s${i}`, s])),
            limit,
            offset,
        }
    )
    return {
        rows: raw.usernames,
        total: raw.conn.totalCount,
        allSuffix: raw.allSuffix.totalCount,
        allStatus: raw.allStatus.totalCount,
        suffix: picked,
        status: pickedStatus,
        suffixes,
        perSuffix: Object.fromEntries(suffixes.map((s, i) => [s, raw[`s${i}`].totalCount])),
        perStatus: Object.fromEntries(USERNAME_STATUSES.map((st, i) => [st, raw[`st${i}`].totalCount])),
    }
}

export interface UsernameAuthorityRow {
    id: string
    account: AccountRef
    allocation: number
    usernameCount: number
    addedBlock: number | null
    addedAt: string | null
}

export async function usernameAuthoritiesPage({account, name}: AccountSearch, limit: number, offset: number) {
    const suffixQuery = name != null && name.startsWith('.') && name.length > 1 ? name.slice(1) : name
    const where = [
        account != null && 'account: {id_eq: $account}',
        name != null && `OR: [{id_containsInsensitive: $suffixQuery}, {account: ${nameMatch('$name')}}]`,
    ]
        .filter(Boolean)
        .join(', ')
    const vars = [account != null && '$account: String!', name != null && '$name: String!', suffixQuery != null && '$suffixQuery: String!'].filter(Boolean).join(', ')
    const {usernameAuthorities, conn} = await gql<{usernameAuthorities: UsernameAuthorityRow[]; conn: {totalCount: number}}>(
        `query (${vars ? `${vars}, ` : ''}$limit: Int!, $offset: Int!) {
            usernameAuthorities(where: {${where}}, orderBy: [addedBlock_ASC_NULLS_FIRST, id_ASC], limit: $limit, offset: $offset) {
                id allocation usernameCount addedBlock addedAt account { ${ACCOUNT_REF} }
            }
            conn: usernameAuthoritiesConnection(where: {${where}}, orderBy: id_ASC) { totalCount }
        }`,
        {...(account != null && {account}), ...(name != null && {name}), ...(suffixQuery != null && {suffixQuery}), limit, offset}
    )
    return {rows: usernameAuthorities, total: conn.totalCount}
}

export function transfersFor(idHex: string, dir: 'in' | 'out' | '', limit: number, offset: number) {
    const side = dir === 'out' ? '{from: {id_eq: $id}}' : dir === 'in' ? '{to: {id_eq: $id}}' : '{OR: [{from: {id_eq: $id}}, {to: {id_eq: $id}}]}'
    return gql<{transfers: TransferRow[]; conn: {totalCount: number}}>(
        `query ($id: String!, $limit: Int!, $offset: Int!) {
            transfers(where: ${side}, orderBy: ${TRANSFER_ORDER}, limit: $limit, offset: $offset) { ${TRANSFER_FIELDS} }
            conn: transfersConnection(where: ${side}, orderBy: id_ASC) { totalCount }
        }`,
        {id: idHex, limit, offset}
    )
}

// a zero transfer sent by neither side is address poisoning
const NOT_POISONING = '{OR: [{amount_gt: "0"}, {thirdParty_eq: false}]}'

export function tokenTransfersFor(address: string, dir: 'in' | 'out' | '', hideRisky: boolean, limit: number, offset: number) {
    const side = dir === 'out' ? '{from_eq: $a}' : dir === 'in' ? '{to_eq: $a}' : '{OR: [{from_eq: $a}, {to_eq: $a}]}'
    const where = hideRisky ? `{AND: [${side}, ${NOT_POISONING}]}` : side
    return gql<{tokenTransfers: TokenTransferRow[]; conn: {totalCount: number}}>(
        `query ($a: String!, $limit: Int!, $offset: Int!) {
            tokenTransfers(where: ${where}, orderBy: ${TOKEN_TRANSFER_ORDER}, limit: $limit, offset: $offset) { ${TOKEN_TRANSFER_FIELDS} }
            conn: tokenTransfersConnection(where: ${where}, orderBy: id_ASC) { totalCount }
        }`,
        {a: address, limit, offset}
    )
}

export function tokenHoldingsFor(address: string, limit: number, offset: number) {
    return gql<{holdings: HoldingRow[]; conn: {totalCount: number}}>(
        `query ($a: String!, $limit: Int!, $offset: Int!) {
            holdings: tokenHolders(where: {address_eq: $a, ${HELD}}, orderBy: ${HOLDING_ORDER}, limit: $limit, offset: $offset) { ${HOLDING_FIELDS} }
            conn: tokenHoldersConnection(where: {address_eq: $a, ${HELD}}, orderBy: id_ASC) { totalCount }
        }`,
        {a: address, limit, offset}
    )
}

export interface TokenApprovalRow {
    id: string
    kind: string
    token: string
    owner: string
    spender: string
    tokenId: string | null
    amount: string | null
    approvedForAll: boolean | null
    active: boolean
    eventCount: number
    lastBlock: number
    lastTimestamp: string
    lastLogIndex: number
    lastTransaction: {id: string} | null
    lastExtrinsic: {id: string} | null
}

export interface TokenApprovalEventRow {
    id: string
    kind: string
    token: string
    owner: string
    spender: string
    tokenId: string | null
    amount: string | null
    approvedForAll: boolean | null
    transaction: {id: string} | null
    extrinsic: {id: string} | null
    block: {height: number}
    logIndex: number
    timestamp: string
}

export interface ApprovalTokenInfo extends TokenHit {
    decimals: number | null
}

export interface ApprovalNftInfo {
    id: string
    name: string | null
    symbol: string | null
    standard: string
}

export interface ApprovalMeta {
    tokens: ApprovalTokenInfo[]
    nfts: ApprovalNftInfo[]
    contracts: string[]
}

const TOKEN_APPROVAL_FIELDS =
    'id kind token owner spender tokenId amount approvedForAll active eventCount lastBlock lastTimestamp lastLogIndex lastTransaction { id } lastExtrinsic { id }'
const TOKEN_APPROVAL_EVENT_FIELDS =
    'id kind token owner spender tokenId amount approvedForAll logIndex timestamp transaction { id } extrinsic { id } block { height }'

export function tokenApprovalsFor(owner: string, limit: number, offset: number) {
    return gql<{rows: TokenApprovalRow[]; conn: {totalCount: number}}>(
        `query ($a: String!, $limit: Int!, $offset: Int!) {
            rows: tokenApprovals(where: {owner_eq: $a, active_eq: true}, orderBy: [lastTimestamp_DESC, lastLogIndex_DESC], limit: $limit, offset: $offset) { ${TOKEN_APPROVAL_FIELDS} }
            conn: tokenApprovalsConnection(where: {owner_eq: $a, active_eq: true}, orderBy: id_ASC) { totalCount }
        }`,
        {a: owner, limit, offset}
    )
}

export function tokenApprovalEventsFor(owner: string, filter: {token?: string; spender?: string}, limit: number, offset: number) {
    const decls = ['$a: String!', '$limit: Int!', '$offset: Int!']
    const parts = ['owner_eq: $a']
    const vars: Record<string, unknown> = {a: owner, limit, offset}
    if (filter.token) {
        decls.push('$token: String!')
        parts.push('token_eq: $token')
        vars.token = filter.token
    }
    if (filter.spender) {
        decls.push('$spender: String!')
        parts.push('spender_eq: $spender')
        vars.spender = filter.spender
    }
    const where = `{${parts.join(', ')}}`
    return gql<{rows: TokenApprovalEventRow[]; conn: {totalCount: number}}>(
        `query (${decls.join(', ')}) {
            rows: tokenApprovalEvents(where: ${where}, orderBy: [timestamp_DESC, logIndex_DESC], limit: $limit, offset: $offset) { ${TOKEN_APPROVAL_EVENT_FIELDS} }
            conn: tokenApprovalEventsConnection(where: ${where}, orderBy: id_ASC) { totalCount }
        }`,
        vars
    )
}

export function approvalMeta(ids: string[]): Promise<ApprovalMeta> {
    if (ids.length === 0) return Promise.resolve({tokens: [], nfts: [], contracts: []})
    return gql<{tokens: ApprovalTokenInfo[]; nftCollections: ApprovalNftInfo[]; evmAddresses: {id: string}[]}>(
        `query ($ids: [String!]!) {
            tokens(where: {id_in: $ids}, orderBy: id_ASC) { id name symbol decimals ${PAIR_FIELDS} }
            nftCollections(where: {id_in: $ids}, orderBy: id_ASC) { id name symbol standard }
            evmAddresses(where: {id_in: $ids, isContract_eq: true}, orderBy: id_ASC) { id }
        }`,
        {ids}
    ).then(r => ({
        tokens: r.tokens,
        nfts: r.nftCollections,
        contracts: [...new Set([...r.evmAddresses.map(a => a.id), ...r.tokens.map(t => t.id), ...r.nftCollections.map(c => c.id)])],
    }))
}

export interface CounterpartyRow {
    id: string
    amountIn: string
    countIn: number
    amountOut: string
    countOut: number
    firstBlock: number
    lastBlock: number
    /** An account for the native token, an EVM address for a contract token. */
    counterparty: AccountRef | string
}

export interface Counterparties {
    rows: CounterpartyRow[]
    total: number
    /** The biggest few counterparties each way, by volume. */
    ins: CounterpartyRow[]
    outs: CounterpartyRow[]
    nIn: number
    nOut: number
    volumeIn: string
    volumeOut: string
}

export const RING_TOP = 5

const COUNTERPARTY_ORDER: Record<CounterpartySort, string> = {
    'in-volume': '[amountIn_DESC, amountOut_DESC, id_ASC]',
    'in-count': '[countIn_DESC, amountIn_DESC, id_ASC]',
    'out-volume': '[amountOut_DESC, amountIn_DESC, id_ASC]',
    'out-count': '[countOut_DESC, amountOut_DESC, id_ASC]',
}

const COUNTERPARTY_FIELDS = 'id amountIn countIn amountOut countOut firstBlock lastBlock'

// one page of the list, the rings' top few each way and the totals the rings
// share out, for the pair entity and owner a caller names
async function counterparties(entity: 'transferPairs' | 'tokenTransferPairs', own: string, party: string, totals: string, vars: Record<string, string>, sort: CounterpartySort, limit: number, offset: number): Promise<Counterparties> {
    const fields = `${COUNTERPARTY_FIELDS} ${party}`
    const raw = await gql<{rows: CounterpartyRow[]; conn: {totalCount: number}; ins: CounterpartyRow[]; outs: CounterpartyRow[]; nIn: {totalCount: number}; nOut: {totalCount: number}; totals: {transferInVolume: string; transferOutVolume: string} | null}>(
        `query (${Object.keys(vars).map(k => `$${k}: String!`).join(', ')}, $limit: Int!, $offset: Int!) {
            rows: ${entity}(where: {${own}}, orderBy: ${COUNTERPARTY_ORDER[sort]}, limit: $limit, offset: $offset) { ${fields} }
            conn: ${entity}Connection(where: {${own}}, orderBy: id_ASC) { totalCount }
            ins: ${entity}(where: {${own}, countIn_gt: 0}, orderBy: ${COUNTERPARTY_ORDER['in-volume']}, limit: ${RING_TOP}) { ${fields} }
            outs: ${entity}(where: {${own}, countOut_gt: 0}, orderBy: ${COUNTERPARTY_ORDER['out-volume']}, limit: ${RING_TOP}) { ${fields} }
            nIn: ${entity}Connection(where: {${own}, countIn_gt: 0}, orderBy: id_ASC) { totalCount }
            nOut: ${entity}Connection(where: {${own}, countOut_gt: 0}, orderBy: id_ASC) { totalCount }
            totals: ${totals} { transferInVolume transferOutVolume }
        }`,
        {...vars, limit, offset}
    )
    return {
        rows: raw.rows,
        total: raw.conn.totalCount,
        ins: raw.ins,
        outs: raw.outs,
        nIn: raw.nIn.totalCount,
        nOut: raw.nOut.totalCount,
        volumeIn: raw.totals?.transferInVolume ?? '0',
        volumeOut: raw.totals?.transferOutVolume ?? '0',
    }
}

export function transferPairsFor(idHex: string, sort: CounterpartySort, limit: number, offset: number) {
    return counterparties('transferPairs', 'account: {id_eq: $id}', `counterparty { ${ACCOUNT_REF} }`, 'accountById(id: $id)', {id: idHex}, sort, limit, offset)
}

export function tokenTransferPairsFor(address: string, token: string, sort: CounterpartySort, limit: number, offset: number) {
    return counterparties('tokenTransferPairs', 'address_eq: $a, token: {id_eq: $t}', 'counterparty', 'tokenHolderById(id: $h)', {a: address, t: token, h: `${token}-${address}`}, sort, limit, offset)
}

export interface TokenRef {
    id: string
    symbol: string | null
    decimals: number | null
}

// every token the address ever moved, since each transfer leaves a holder row
// on both sides
export async function counterpartyTokens(address: string) {
    const {holders} = await gql<{holders: {token: TokenRef}[]}>(
        `query ($a: String!) {
            holders: tokenHolders(where: {address_eq: $a}, orderBy: [token_symbol_ASC, token_id_ASC], limit: 1000) { token { id symbol decimals } }
        }`,
        {a: address}
    )
    return holders.map(h => h.token)
}

export interface KindRef {
    id: string
    pallet: string
    method: string
}

export interface CallKindRow extends KindRef {
    total: number
    rootTotal: number
    successTotal: number
    failedTotal: number
    unappliedTotal: number
    rootSuccessTotal: number
    rootFailedTotal: number
    rootUnappliedTotal: number
}

export interface EventKindRow extends KindRef {
    total: number
}

export function callKinds() {
    return gql<{callKinds: CallKindRow[]}>(
        `query { callKinds(orderBy: id_ASC, limit: 1000) { id pallet method total rootTotal successTotal failedTotal unappliedTotal rootSuccessTotal rootFailedTotal rootUnappliedTotal } }`
    )
}

interface HeightRange {
    min?: number
    max?: number
}

async function blockHeightRange(after?: string, before?: string): Promise<HeightRange | null> {
    if (!after && !before) return {}
    const vars: string[] = []
    const fields: string[] = []
    const values: Record<string, string> = {}
    if (after) {
        vars.push('$after: DateTime!')
        fields.push('lo: blocks(where: {timestamp_gte: $after}, orderBy: timestamp_ASC, limit: 1) { height }')
        values.after = `${after}T00:00:00.000Z`
    }
    if (before) {
        vars.push('$before: DateTime!')
        fields.push('hi: blocks(where: {timestamp_lte: $before}, orderBy: timestamp_DESC, limit: 1) { height }')
        values.before = `${before}T23:59:59.999Z`
    }
    const res = await gql<{lo?: {height: number}[]; hi?: {height: number}[]}>(`query (${vars.join(', ')}) { ${fields.join(' ')} }`, values)
    const min = after ? res.lo?.[0]?.height : undefined
    const max = before ? res.hi?.[0]?.height : undefined
    if ((after && min == null) || (before && max == null)) return null
    if (min != null && max != null && min > max) return null
    return {min, max}
}

export interface ExtrinsicFilter {
    pallet?: string
    method?: string
    signer?: string
    result?: 'success' | 'failed' | 'unapplied'
    after?: string
    before?: string
}

// every value here is checked against the call list or a shape before it lands
// in the query, so the clause can be built by hand. a call reaches its signer
// through the extrinsic
function filterParts(f: ExtrinsicFilter, on: 'extrinsic' | 'call', range: HeightRange, skipCall = false): string[] {
    const parts: string[] = []
    if (f.pallet && !skipCall) parts.push(`pallet_eq: "${f.pallet}"`)
    if (f.method && !skipCall) parts.push(`method_eq: "${f.method}"`)
    if (f.signer) parts.push(on === 'call' ? `extrinsic: {signerId_eq: "${f.signer}"}` : `signer: {id_eq: "${f.signer}"}`)
    if (f.result === 'unapplied') parts.push('success_isNull: true')
    else if (f.result) parts.push(`success_eq: ${f.result === 'success'}`)
    if (range.min != null) parts.push(`blockHeight_gte: ${range.min}`)
    if (range.max != null) parts.push(`blockHeight_lte: ${range.max}`)
    return parts
}

const clause = (parts: string[]) => (parts.length ? `where: {${parts.join(', ')}}, ` : '')

function callKindCount(k: CallKindRow, result: ExtrinsicFilter['result'], rootOnly: boolean): number {
    if (rootOnly) {
        if (result === 'success') return k.rootSuccessTotal
        if (result === 'failed') return k.rootFailedTotal
        if (result === 'unapplied') return k.rootUnappliedTotal
        return k.rootTotal
    }
    if (result === 'success') return k.successTotal
    if (result === 'failed') return k.failedTotal
    if (result === 'unapplied') return k.unappliedTotal
    return k.total
}

interface CallHit {
    id: string
    address: number[]
    pallet: string
    method: string
    success: boolean | null
    block: ExtrinsicRow['block']
    extrinsic: ExtrinsicRow | null
    referendum: {index: number} | null
}

// a call under the root stands on its own row, naming the root it sits in, and
// a call a referendum enacted names that referendum
const callRow = ({id, address, pallet, method, success, block, extrinsic: x, referendum}: CallHit): ExtrinsicRow =>
    x == null
        ? {id, indexInBlock: 0, hash: '', pallet, method, leafCalls: null, success, error: null, fee: null, tip: null, minerFee: '0', treasuryFee: '0', validatorPotFee: '0', signer: null, block, call: {id, within: null, referendum: referendum!.index}}
        : {
              ...x,
              pallet,
              method,
              success,
              error: address.length === 0 ? x.error : null,
              leafCalls: address.length === 0 ? x.leafCalls : null,
              call: {id, within: address.length === 0 ? null : {pallet: x.pallet, method: x.method}},
          }

// a pallet or method filter lists the calls it matches at any depth, a batch
// spread over one row per call, and so does asking for calls that never took
// effect, which only sit under a root. Otherwise the list stays one row per root,
// an extrinsic or an enactment, and a signer rules out every enactment
export async function extrinsicsPage(limit: number, offset: number, f: ExtrinsicFilter, kinds: CallKindRow[]) {
    const pallets = [...new Set(kinds.map(k => k.pallet))].sort()
    const anyDepth = !!(f.pallet || f.method || f.result === 'unapplied')
    const byCall = anyDepth || !f.signer
    const range = await blockHeightRange(f.after, f.before)
    if (range == null) {
        return {rows: [] as ExtrinsicRow[], total: 0, counts: Object.fromEntries(pallets.map(p => [p, 0]))}
    }
    const w = clause([...filterParts(f, byCall ? 'call' : 'extrinsic', range), ...(anyDepth || !byCall ? [] : ['parent_isNull: true'])])
    const precounted = !f.signer && !f.after && !f.before && kinds.length > 0
    if (precounted) {
        const total = kinds
            .filter(k => (!f.pallet || k.pallet === f.pallet) && (!f.method || k.method === f.method))
            .reduce((n, k) => n + callKindCount(k, f.result, !anyDepth), 0)
        const counts: Record<string, number> = Object.fromEntries(pallets.map(p => [p, 0]))
        for (const k of kinds) counts[k.pallet] += callKindCount(k, f.result, false)
        const {rows} = await gql<{rows: CallHit[]}>(
            `query ($limit: Int!, $offset: Int!) {
                rows: calls(${w}orderBy: [blockHeight_DESC, extrinsicIndex_DESC_NULLS_LAST, id_ASC], limit: $limit, offset: $offset) { id address pallet method success block { height timestamp specVersion } extrinsic { ${EXTRINSIC_FIELDS} } referendum { index } }
            }`,
            {limit, offset}
        )
        return {rows: rows.map(callRow), total, counts}
    }
    // each pallet option counts the calls it would show, with the other filters still on
    const others = filterParts(f, 'call', range, true)
    const connOrder = f.signer ? 'extrinsic_id_ASC' : 'blockHeight_DESC'
    const tallies = pallets.map(
        (p, i) => `p${i}: callsConnection(${clause([...others, `pallet_eq: "${p}"`])}orderBy: ${connOrder}) { totalCount }`
    )
    const rows = byCall
        ? `rows: calls(${w}orderBy: [blockHeight_DESC, extrinsicIndex_DESC_NULLS_LAST, id_ASC], limit: $limit, offset: $offset) { id address pallet method success block { height timestamp specVersion } extrinsic { ${EXTRINSIC_FIELDS} } referendum { index } }
            conn: callsConnection(${w}orderBy: ${connOrder}) { totalCount }`
        : `rows: extrinsics(${w}orderBy: id_DESC, limit: $limit, offset: $offset) { ${EXTRINSIC_FIELDS} }
            conn: extrinsicsConnection(${w}orderBy: id_ASC) { totalCount }`
    const raw = await gql<Record<string, never>>(
        `query ($limit: Int!, $offset: Int!) {
            ${rows}
            ${tallies.join('\n            ')}
        }`,
        {limit, offset}
    )
    const box = raw as unknown as Record<string, {totalCount: number}> & {rows: (ExtrinsicRow | CallHit)[]}
    return {
        rows: byCall ? (box.rows as CallHit[]).map(callRow) : (box.rows as ExtrinsicRow[]),
        total: box.conn.totalCount,
        counts: Object.fromEntries(pallets.map((p, i) => [p, box[`p${i}`]?.totalCount ?? 0])),
    }
}

export function eventKinds() {
    return gql<{eventKinds: EventKindRow[]}>(`query { eventKinds(orderBy: id_ASC, limit: 1000) { id pallet method total } }`)
}

export interface EventFilter {
    pallet?: string
    method?: string
    phase?: string
    after?: string
    before?: string
}

// every value here is checked against the event list or a shape before it lands in the query
function eventParts(f: EventFilter, range: HeightRange, skipKind = false): string[] {
    const parts: string[] = []
    if (f.pallet && !skipKind) parts.push(`pallet_eq: "${f.pallet}"`)
    if (f.method && !skipKind) parts.push(`method_eq: "${f.method}"`)
    if (f.phase) parts.push(`phase_eq: "${f.phase}"`)
    if (range.min != null) parts.push(`blockHeight_gte: ${range.min}`)
    if (range.max != null) parts.push(`blockHeight_lte: ${range.max}`)
    return parts
}

export async function eventsPage(limit: number, offset: number, f: EventFilter, kinds: EventKindRow[]) {
    const pallets = [...new Set(kinds.map(k => k.pallet))].sort()
    const range = await blockHeightRange(f.after, f.before)
    if (range == null) {
        return {rows: [] as EventRow[], total: 0, counts: Object.fromEntries(pallets.map(p => [p, 0]))}
    }
    const w = clause(eventParts(f, range))
    const precounted = !f.phase && !f.after && !f.before && kinds.length > 0
    if (precounted) {
        const total = kinds
            .filter(k => (!f.pallet || k.pallet === f.pallet) && (!f.method || k.method === f.method))
            .reduce((n, k) => n + k.total, 0)
        const counts: Record<string, number> = Object.fromEntries(pallets.map(p => [p, 0]))
        for (const k of kinds) counts[k.pallet] += k.total
        const {rows} = await gql<{rows: EventRow[]}>(
            `query ($limit: Int!, $offset: Int!) {
                rows: events(${w}orderBy: ${TIMELINE_ORDER}, limit: $limit, offset: $offset) { ${EVENT_FIELDS} }
            }`,
            {limit, offset}
        )
        return {rows, total, counts}
    }
    // each pallet option counts what it would show, with the other filters still on
    const others = eventParts(f, range, true)
    const tallies = pallets.map((p, i) => `p${i}: eventsConnection(${clause([...others, `pallet_eq: "${p}"`])}orderBy: blockHeight_DESC) { totalCount }`)
    const raw = await gql<Record<string, never>>(
        `query ($limit: Int!, $offset: Int!) {
            rows: events(${w}orderBy: ${TIMELINE_ORDER}, limit: $limit, offset: $offset) { ${EVENT_FIELDS} }
            conn: eventsConnection(${w}orderBy: blockHeight_DESC) { totalCount }
            ${tallies.join('\n            ')}
        }`,
        {limit, offset}
    )
    const box = raw as unknown as Record<string, {totalCount: number}> & {rows: EventRow[]}
    return {
        rows: box.rows,
        total: box.conn.totalCount,
        counts: Object.fromEntries(pallets.map((p, i) => [p, box[`p${i}`]?.totalCount ?? 0])),
    }
}

export interface IdentityEventRow {
    id: string
    indexInBlock: number
    method: string
    args: unknown
    block: {height: number; timestamp: string}
    call: {method: string; args: unknown} | null
    extrinsic: {id: string} | null
}

// pallet identity names its subject under four different keys
const identityWhere = (idHex: string) =>
    `{OR: [${['who', 'target', 'sub', 'main']
        .map(k => `{pallet_eq: "Identity", args_jsonContains: {${k}: "${idHex}"}}`)
        .join(', ')}]}`

export function identityTimeline(idHex: string, limit: number, offset: number) {
    const where = identityWhere(idHex)
    return gql<{events: IdentityEventRow[]; conn: {totalCount: number}}>(
        `query ($limit: Int!, $offset: Int!) {
            events(where: ${where}, orderBy: ${TIMELINE_ORDER}, limit: $limit, offset: $offset) { id indexInBlock method args block { height timestamp } call { method args } extrinsic { id } }
            conn: eventsConnection(orderBy: ${TIMELINE_ORDER}, where: ${where}) { totalCount }
        }`,
        {limit, offset}
    )
}

export interface SeatEventRow {
    id: string
    method: string
    args: {who?: string; target?: string}
    block: {height: number; timestamp: string}
    extrinsic: {id: string} | null
}

const seatWhere = (index: number) =>
    `{pallet_eq: "Identity", method_in: ["JudgementRequested", "JudgementUnrequested", "JudgementGiven"], args_jsonContains: {registrarIndex: ${index}}}`

export function seatEvents(index: number, limit: number, offset: number) {
    const where = seatWhere(index)
    return gql<{events: SeatEventRow[]; conn: {totalCount: number}}>(
        `query ($limit: Int!, $offset: Int!) {
            events(where: ${where}, orderBy: ${TIMELINE_ORDER}, limit: $limit, offset: $offset) { id method args block { height timestamp } extrinsic { id } }
            conn: eventsConnection(orderBy: ${TIMELINE_ORDER}, where: ${where}) { totalCount }
        }`,
        {limit, offset}
    )
}

export interface JudgementEntryRow {
    id: string
    kind: string
    fee: string | null
    timestamp: string
    account: AccountRef
    registrar: {index: number; account: AccountRef | null}
    event: {extrinsic: {id: string} | null}
}

const ENTRY_FIELDS = `id kind fee timestamp account { ${ACCOUNT_REF} } registrar { index account { ${ACCOUNT_REF} } } event { extrinsic { id } }`
const seatEntries = (index: number) => `{registrar: {index_eq: ${index}}}`

/** What the Registrar tabs count, and the extrinsic behind the seat's latest judgement. */
export async function seatCounts(index: number) {
    const r = await gql<{history: {totalCount: number}; current: {totalCount: number}; pending: {totalCount: number}; latest: {id: string}[]}>(
        `query {
            history: eventsConnection(orderBy: id_ASC, where: ${seatWhere(index)}) { totalCount }
            current: identityJudgementsConnection(orderBy: id_ASC, where: ${seatEntries(index)}) { totalCount }
            pending: identityJudgementsConnection(orderBy: id_ASC, where: {AND: [${seatEntries(index)}, ${FEE_PAID}]}) { totalCount }
            latest: judgements(where: ${seatEntries(index)}, orderBy: [block_DESC, id_DESC], limit: 1) { id }
        }`
    )
    const latest = r.latest[0]
        ? await gql<{eventById: {extrinsic: {id: string} | null} | null}>(`query ($id: String!) { eventById(id: $id) { extrinsic { id } } }`, {id: r.latest[0].id})
        : null
    return {history: r.history.totalCount, current: r.current.totalCount, pending: r.pending.totalCount, latestExtrinsic: latest?.eventById?.extrinsic?.id ?? null}
}

export function seatJudgements(index: number, limit: number, offset: number) {
    return gql<{identityJudgements: JudgementEntryRow[]}>(
        `query ($limit: Int!, $offset: Int!) {
            identityJudgements(where: ${seatEntries(index)}, orderBy: [block_DESC, id_ASC], limit: $limit, offset: $offset) { ${ENTRY_FIELDS} }
        }`,
        {limit, offset}
    )
}

// the longest wait first
export function pendingRequestsPage(limit: number, offset: number) {
    return gql<{identityJudgements: JudgementEntryRow[]}>(
        `query ($limit: Int!, $offset: Int!) {
            identityJudgements(where: ${FEE_PAID}, orderBy: [block_ASC, id_ASC], limit: $limit, offset: $offset) { ${ENTRY_FIELDS} }
        }`,
        {limit, offset}
    )
}

export function subIdentitiesPage(idHex: string, limit: number, offset: number) {
    return gql<{accounts: {id: string; identitySubName: string | null; identitySubData: unknown}[]; conn: {totalCount: number}}>(
        `query ($id: String!, $limit: Int!, $offset: Int!) {
            accounts(where: {identitySuper: {id_eq: $id}}, orderBy: ${SUB_ORDER}, limit: $limit, offset: $offset) { id identitySubName identitySubData }
            conn: accountsConnection(orderBy: id_ASC, where: {identitySuper: {id_eq: $id}}) { totalCount }
        }`,
        {id: idHex, limit, offset}
    )
}

export function judgementsByEvent(ids: string[]) {
    return gql<{judgements: {id: string; kind: string | null; fee: string | null}[]}>(
        `query ($ids: [String!]!) { judgements(where: {id_in: $ids}, limit: 100) { id kind fee } }`,
        {ids}
    )
}

// a Uniswap V2 style pair's two pooled tokens, all absent for any other token
export interface TokenPair {
    token0: string | null
    token1: string | null
    token0Symbol: string | null
    token1Symbol: string | null
    token0Decimals: number | null
    token1Decimals: number | null
    reserve0: string | null
    reserve1: string | null
}

export interface TokenRow extends TokenPair {
    id: string
    name: string | null
    symbol: string | null
    decimals: number | null
    totalSupply: string | null
    holderCount: number
    transferCount: number
    deployTx: {id: string; from: string; timestamp: string; block: {height: number}} | null
    firstBlock: number
    proxyType: string | null
    implementations: string[] | null
}

export interface HoldingRow {
    id: string
    balance: string
    transferInVolume: string
    transferOutVolume: string
    transferInCount: number
    transferOutCount: number
    firstInBlock: number | null
    token: TokenRow
}

const PAIR_FIELDS = 'token0 token1 token0Symbol token1Symbol token0Decimals token1Decimals reserve0 reserve1'
const TOKEN_FIELDS = `id name symbol decimals totalSupply holderCount transferCount deployTx { id from timestamp block { height } } firstBlock proxyType implementations ${PAIR_FIELDS}`
const HOLDING_FIELDS = `id balance transferInVolume transferOutVolume transferInCount transferOutCount firstInBlock token { ${TOKEN_FIELDS} }`
const TOKEN_ORDER = '[transferCount_DESC, id_ASC]'
// holders are the addresses whose last balanceOf answer was above zero, as Token.holderCount counts them
const HELD = 'balance_gt: 0'
const HOLDER_ORDER = '[balance_DESC_NULLS_LAST, id_ASC]'
// balances of different tokens don't compare, so an address's holdings go by token name
const HOLDING_ORDER = '[token_name_ASC_NULLS_LAST, id_ASC]'

export type TokensTab = 'erc20' | 'lp' | 'erc721' | 'erc1155'

export interface NftCollectionRow {
    id: string
    standard: string
    name: string | null
    symbol: string | null
    totalSupply: string | null
    tokenCount: number
    holderCount: number
    transferCount: number
    deployTx: {id: string; from: string; timestamp: string; block: {height: number}} | null
    firstBlock: number
    proxyType: string | null
    implementations: string[] | null
}

export interface NftTokenRow {
    id: string
    tokenId: string
    owner: string | null
    totalSupply: string | null
    holderCount: number
    transferCount: number
    firstBlock: number
    lastTransferBlock: number
    lastTransferTimestamp: string
}

export interface NftBalanceRow {
    id: string
    tokenId: string
    owner: string
    balance: string | null
    lastTransferBlock: number
    lastTransferTimestamp: string
}

export interface NftHolderRow {
    id: string
    address: string
    balance: string | null
    tokenTypeCount: number
    lastTransferBlock: number
    lastTransferTimestamp: string
}

export interface NftTransferRow {
    id: string
    standard: string
    operator: string | null
    from: string
    to: string
    tokenId: string
    amount: string
    batchIndex: number | null
    timestamp: string
    collection: {id: string; standard: string; name: string | null; symbol: string | null}
    transaction: {id: string} | null
    extrinsic: {id: string} | null
    block: {height: number}
}

const NFT_COLLECTION_FIELDS = `id standard name symbol totalSupply tokenCount holderCount transferCount deployTx { id from timestamp block { height } } firstBlock proxyType implementations`
const NFT_COLLECTION_ORDER = '[holderCount_DESC, transferCount_DESC, id_ASC]'
const NFT_TOKEN_FIELDS = `id tokenId owner totalSupply holderCount transferCount firstBlock lastTransferBlock lastTransferTimestamp`
const NFT_BALANCE_FIELDS = `id tokenId owner balance lastTransferBlock lastTransferTimestamp`
const NFT_HOLDER_FIELDS = `id address balance tokenTypeCount lastTransferBlock lastTransferTimestamp`
const NFT_TRANSFER_FIELDS = `id standard operator from to tokenId amount batchIndex timestamp collection { id standard name symbol } transaction { id } extrinsic { id } block { height }`
const NFT_TRANSFER_ORDER = '[timestamp_DESC, logIndex_DESC, batchIndex_DESC_NULLS_LAST, id_DESC]'
const NFT_LOG_ORDER = '[logIndex_ASC, batchIndex_ASC_NULLS_FIRST, id_ASC]'

export async function blockHeightSince(iso: string): Promise<number | null> {
    const {blocks} = await gql<{blocks: {height: number}[]}>(
        `query ($iso: DateTime!) { blocks(where: {timestamp_gte: $iso}, orderBy: height_ASC, limit: 1) { height } }`,
        {iso}
    )
    return blocks[0]?.height ?? null
}

// a pair answers token0 and token1 together or neither, so token0 alone tells the two apart
export async function tokensPage(tab: TokensTab, limit: number, offset: number, weekSinceBlock: number | null = null) {
    const weekDecls = weekSinceBlock != null ? ', $since: Int!' : ''
    const weekFields =
        weekSinceBlock != null
            ? `weekTokens: tokensConnection(where: {firstBlock_gte: $since}, orderBy: id_ASC) { totalCount }
               weekNfts: nftCollectionsConnection(where: {firstBlock_gte: $since}, orderBy: id_ASC) { totalCount }`
            : ''
    const isNft = tab === 'erc721' || tab === 'erc1155'
    const rowsField = isNft
        ? `nftCollections(where: {standard_eq: "${tab === 'erc721' ? 'ERC721' : 'ERC1155'}"}, orderBy: ${NFT_COLLECTION_ORDER}, limit: $limit, offset: $offset) { ${NFT_COLLECTION_FIELDS} }`
        : `tokens(where: {token0_isNull: ${tab === 'erc20' ? 'true' : 'false'}}, orderBy: ${TOKEN_ORDER}, limit: $limit, offset: $offset) { ${TOKEN_FIELDS} }`
    const res = await gql<{
        tokens?: TokenRow[]
        nftCollections?: NftCollectionRow[]
        plain: {totalCount: number}
        pairs: {totalCount: number}
        erc721: {totalCount: number}
        erc1155: {totalCount: number}
        weekTokens?: {totalCount: number}
        weekNfts?: {totalCount: number}
    }>(
        `query ($limit: Int!, $offset: Int!${weekDecls}) {
            ${rowsField}
            plain: tokensConnection(where: {token0_isNull: true}, orderBy: id_ASC) { totalCount }
            pairs: tokensConnection(where: {token0_isNull: false}, orderBy: id_ASC) { totalCount }
            erc721: nftCollectionsConnection(where: {standard_eq: "ERC721"}, orderBy: id_ASC) { totalCount }
            erc1155: nftCollectionsConnection(where: {standard_eq: "ERC1155"}, orderBy: id_ASC) { totalCount }
            ${weekFields}
        }`,
        {limit, offset, ...(weekSinceBlock != null ? {since: weekSinceBlock} : {})}
    )
    return {
        tokens: res.tokens ?? [],
        nftCollections: res.nftCollections ?? [],
        plain: res.plain,
        pairs: res.pairs,
        erc721: res.erc721,
        erc1155: res.erc1155,
        weekAdded: weekSinceBlock != null ? (res.weekTokens?.totalCount ?? 0) + (res.weekNfts?.totalCount ?? 0) : null,
    }
}

export function nftCollectionById(address: string) {
    return gql<{nftCollectionById: NftCollectionRow | null}>(
        `query ($id: String!) { nftCollectionById(id: $id) { ${NFT_COLLECTION_FIELDS} } }`,
        {id: address}
    )
}

export function nftCollectionDetail(address: string, dayWindow: TokenYesterdayWindow | null = null) {
    const dayDecls = dayWindow ? ', $prevDayStart: DateTime!, $yesterdayStart: DateTime!, $todayStart: DateTime!' : ''
    const dayFields = dayWindow
        ? `yesterdayTransfers: nftTransfersConnection(where: {collection: {id_eq: $id}, timestamp_gte: $yesterdayStart, timestamp_lt: $todayStart}, orderBy: id_ASC) { totalCount }
           dayBeforeTransfers: nftTransfersConnection(where: {collection: {id_eq: $id}, timestamp_gte: $prevDayStart, timestamp_lt: $yesterdayStart}, orderBy: id_ASC) { totalCount }`
        : ''
    return gql<{
        nftCollectionById: NftCollectionRow | null
        contract: TokenContractDeploy | null
        yesterdayTransfers?: {totalCount: number}
        dayBeforeTransfers?: {totalCount: number}
    }>(
        `query ($id: String!${dayDecls}) {
            nftCollectionById(id: $id) { ${NFT_COLLECTION_FIELDS} }
            contract: contractById(id: $id) { deployer deployBlock deployTimestamp deployTx { id } }
            ${dayFields}
        }`,
        {id: address, ...(dayWindow ?? {})}
    )
}

export function nftCollectionTransfers(address: string, page: Slice) {
    return gql<{nftTransfers: NftTransferRow[]}>(
        `query ($id: String!, $limit: Int!, $offset: Int!) {
            nftTransfers(where: {collection: {id_eq: $id}}, orderBy: ${NFT_TRANSFER_ORDER}, limit: $limit, offset: $offset) { ${NFT_TRANSFER_FIELDS} }
        }`,
        {id: address, limit: page.limit, offset: page.offset}
    )
}

const nftHolderActive = (standard: string) => (standard === 'ERC721' ? '{OR: [{balance_gt: 0}, {tokenTypeCount_gt: 0}]}' : '{tokenTypeCount_gt: 0}')

export function nftCollectionHolders(address: string, standard: string, page: Slice) {
    const where = `{AND: [{collection: {id_eq: $id}}, ${nftHolderActive(standard)}]}`
    const orderBy =
        standard === 'ERC721'
            ? '[balance_DESC_NULLS_LAST, tokenTypeCount_DESC, lastTransferTimestamp_DESC, id_ASC]'
            : '[tokenTypeCount_DESC, lastTransferTimestamp_DESC, id_ASC]'
    return gql<{nftHolders: NftHolderRow[]; conn: {totalCount: number}}>(
        `query ($id: String!, $limit: Int!, $offset: Int!) {
            nftHolders(where: ${where}, orderBy: ${orderBy}, limit: $limit, offset: $offset) { ${NFT_HOLDER_FIELDS} }
            conn: nftHoldersConnection(where: ${where}, orderBy: id_ASC) { totalCount }
        }`,
        {id: address, limit: page.limit, offset: page.offset}
    )
}

export async function nftHolderLookup(
    collection: string,
    standard: string,
    holderAddress: string
): Promise<{holder: NftHolderRow; rank: number} | null> {
    const id = `${collection}-${holderAddress}`
    const {nftHolderById: row} = await gql<{nftHolderById: NftHolderRow | null}>(
        `query ($id: String!) {
            nftHolderById(id: $id) { ${NFT_HOLDER_FIELDS} }
        }`,
        {id}
    )
    if (!row) return null
    const is721 = standard === 'ERC721'
    const held = is721 ? (row.balance != null && BigInt(row.balance) > 0n) || row.tokenTypeCount > 0 : row.tokenTypeCount > 0
    if (!held) return null
    const decls = ['$col: String!', '$tc: Int!', '$ts: DateTime!', '$id: String!']
    const vars: Record<string, unknown> = {col: collection, tc: row.tokenTypeCount, ts: row.lastTransferTimestamp, id: row.id}
    let aheadCond: string
    if (!is721) {
        aheadCond = `{OR: [
            {tokenTypeCount_gt: $tc},
            {tokenTypeCount_eq: $tc, lastTransferTimestamp_gt: $ts},
            {tokenTypeCount_eq: $tc, lastTransferTimestamp_eq: $ts, id_lt: $id}
        ]}`
    } else if (row.balance != null) {
        decls.push('$bal: BigInt!')
        vars.bal = row.balance
        aheadCond = `{OR: [
            {balance_gt: $bal},
            {balance_eq: $bal, tokenTypeCount_gt: $tc},
            {balance_eq: $bal, tokenTypeCount_eq: $tc, lastTransferTimestamp_gt: $ts},
            {balance_eq: $bal, tokenTypeCount_eq: $tc, lastTransferTimestamp_eq: $ts, id_lt: $id}
        ]}`
    } else {
        aheadCond = `{OR: [
            {balance_isNull: false},
            {balance_isNull: true, tokenTypeCount_gt: $tc},
            {balance_isNull: true, tokenTypeCount_eq: $tc, lastTransferTimestamp_gt: $ts},
            {balance_isNull: true, tokenTypeCount_eq: $tc, lastTransferTimestamp_eq: $ts, id_lt: $id}
        ]}`
    }
    const {ahead} = await gql<{ahead: {totalCount: number}}>(
        `query (${decls.join(', ')}) {
            ahead: nftHoldersConnection(
                where: {AND: [{collection: {id_eq: $col}}, ${nftHolderActive(standard)}, ${aheadCond}]}
                orderBy: id_ASC
            ) { totalCount }
        }`,
        vars
    )
    return {holder: row, rank: ahead.totalCount + 1}
}

export function nftCollectionHolderBalances(address: string) {
    return gql<{nftHolders: {balance: string | null; tokenTypeCount: number}[]}>(
        `query ($id: String!) {
            nftHolders(where: {collection: {id_eq: $id}, OR: [{balance_gt: 0}, {tokenTypeCount_gt: 0}]}, orderBy: [balance_DESC_NULLS_LAST, tokenTypeCount_DESC, id_ASC], limit: ${HOLDER_DIST_LIMIT}) { balance tokenTypeCount }
        }`,
        {id: address}
    )
}

export function nftCollectionInventory(
    address: string,
    order: 'asc' | 'desc',
    page: Slice,
    filter: {owner?: string; tokenId?: string} = {}
) {
    const parts = ['collection: {id_eq: $id}', 'holderCount_gt: 0']
    const decls = ['$id: String!', '$limit: Int!', '$offset: Int!']
    const vars: Record<string, unknown> = {id: address, limit: page.limit, offset: page.offset}
    if (filter.owner != null) {
        parts.push('owner_eq: $owner')
        decls.push('$owner: String!')
        vars.owner = filter.owner
    }
    if (filter.tokenId != null) {
        parts.push('tokenId_eq: $tokenId')
        decls.push('$tokenId: BigInt!')
        vars.tokenId = filter.tokenId
    }
    const where = `{${parts.join(', ')}}`
    const orderBy = order === 'asc' ? '[tokenId_ASC, id_ASC]' : '[tokenId_DESC, id_ASC]'
    return gql<{nftTokens: NftTokenRow[]; conn: {totalCount: number}}>(
        `query (${decls.join(', ')}) {
            nftTokens(where: ${where}, orderBy: ${orderBy}, limit: $limit, offset: $offset) { ${NFT_TOKEN_FIELDS} }
            conn: nftTokensConnection(where: ${where}, orderBy: id_ASC) { totalCount }
        }`,
        vars
    )
}

export function nftItemDetail(address: string, tokenId: string, page: Slice) {
    const itemId = `${address}-${tokenId}`
    const ofItem = '{collection: {id_eq: $col}, tokenId_eq: $tokenId}'
    const held = '{collection: {id_eq: $col}, tokenId_eq: $tokenId, balance_gt: 0}'
    return gql<{
        nftCollectionById: NftCollectionRow | null
        nftTokenById: NftTokenRow | null
        contract: TokenContractDeploy | null
        nftTransfers: NftTransferRow[]
        nftBalances: NftBalanceRow[]
        nftBalanceCount: {totalCount: number}
    }>(
        `query ($col: String!, $itemId: String!, $tokenId: BigInt!, $limit: Int!, $offset: Int!) {
            nftCollectionById(id: $col) { ${NFT_COLLECTION_FIELDS} }
            nftTokenById(id: $itemId) { ${NFT_TOKEN_FIELDS} }
            contract: contractById(id: $col) { deployer deployBlock deployTimestamp deployTx { id } }
            nftTransfers(where: ${ofItem}, orderBy: ${NFT_TRANSFER_ORDER}, limit: $limit, offset: $offset) { ${NFT_TRANSFER_FIELDS} }
            nftBalances(where: ${held}, orderBy: [balance_DESC_NULLS_LAST, lastTransferTimestamp_DESC, id_ASC], limit: $limit, offset: $offset) { ${NFT_BALANCE_FIELDS} }
            nftBalanceCount: nftBalancesConnection(where: ${held}, orderBy: id_ASC) { totalCount }
        }`,
        {col: address, itemId, tokenId, limit: page.limit, offset: page.offset}
    )
}

export interface TokenTransferRow {
    id: string
    from: string
    to: string
    amount: string
    thirdParty: boolean
    timestamp: string
    token: {id: string; symbol: string | null; decimals: number | null}
    transaction: {id: string} | null
    extrinsic: {id: string} | null
    block: {height: number}
}

const TOKEN_TRANSFER_FIELDS = `id from to amount thirdParty timestamp token { id symbol decimals } transaction { id } extrinsic { id } block { height }`
// logIndex counts across the whole block, so it orders a block's txs too
const TOKEN_TRANSFER_ORDER = '[timestamp_DESC, logIndex_DESC, id_DESC]'
const LOG_ORDER = '[logIndex_ASC, id_ASC]'

const POOL_OF_TOKEN = '{OR: [{token0_eq: $id}, {token1_eq: $id}]}'

export interface TokenYesterdayWindow {
    prevDayStart: string
    yesterdayStart: string
    todayStart: string
}

export interface TokenContractDeploy {
    deployer: string | null
    deployBlock: number | null
    deployTimestamp: string | null
    deployTx: {id: string} | null
}

export interface TokenHolderRow {
    id: string
    address: string
    balance: string
}

export function tokenDetail(
    address: string,
    page: Slice,
    hideRisky = false,
    dayWindow: TokenYesterdayWindow | null = null,
    includeHolders = true
) {
    const ofToken = '{token: {id_eq: $id}}'
    const where = hideRisky ? `{AND: [${ofToken}, ${NOT_POISONING}]}` : ofToken
    const dayDecls = dayWindow ? ', $prevDayStart: DateTime!, $yesterdayStart: DateTime!, $todayStart: DateTime!' : ''
    const dayFields = dayWindow
        ? `yesterdayTransfers: tokenTransfersConnection(where: {token: {id_eq: $id}, timestamp_gte: $yesterdayStart, timestamp_lt: $todayStart}, orderBy: id_ASC) { totalCount }
            dayBeforeTransfers: tokenTransfersConnection(where: {token: {id_eq: $id}, timestamp_gte: $prevDayStart, timestamp_lt: $yesterdayStart}, orderBy: id_ASC) { totalCount }`
        : ''
    return gql<{
        tokenById: TokenRow | null
        contract: TokenContractDeploy | null
        tokenHolders?: TokenHolderRow[]
        tokenTransfers: TokenTransferRow[]
        tokenTransferCount?: {totalCount: number}
        poolCount: {totalCount: number}
        yesterdayTransfers?: {totalCount: number}
        dayBeforeTransfers?: {totalCount: number}
    }>(
        `query ($id: String!, $limit: Int!, $offset: Int!${dayDecls}) {
            tokenById(id: $id) { ${TOKEN_FIELDS} }
            contract: contractById(id: $id) { deployer deployBlock deployTimestamp deployTx { id } }
            ${includeHolders ? `tokenHolders(where: {token: {id_eq: $id}, ${HELD}}, orderBy: ${HOLDER_ORDER}, limit: $limit, offset: $offset) { id address balance }` : ''}
            tokenTransfers(where: ${where}, orderBy: ${TOKEN_TRANSFER_ORDER}, limit: $limit, offset: $offset) { ${TOKEN_TRANSFER_FIELDS} }
            ${hideRisky ? `tokenTransferCount: tokenTransfersConnection(where: ${where}, orderBy: id_ASC) { totalCount }` : ''}
            poolCount: tokensConnection(where: ${POOL_OF_TOKEN}, orderBy: id_ASC) { totalCount }
            ${dayFields}
        }`,
        {id: address, limit: page.limit, offset: page.offset, ...(dayWindow ?? {})}
    )
}

export async function tokenHolderLookup(token: string, holderAddress: string): Promise<{holder: TokenHolderRow; rank: number} | null> {
    const id = `${token}-${holderAddress}`
    const {tokenHolderById: row} = await gql<{tokenHolderById: {id: string; address: string; balance: string | null} | null}>(
        `query ($id: String!) {
            tokenHolderById(id: $id) { id address balance }
        }`,
        {id}
    )
    if (!row || row.balance == null || BigInt(row.balance) <= 0n) return null
    const {ahead} = await gql<{ahead: {totalCount: number}}>(
        `query ($token: String!, $bal: BigInt!, $id: String!) {
            ahead: tokenHoldersConnection(
                where: {
                    token: {id_eq: $token}
                    OR: [{balance_gt: $bal}, {balance_eq: $bal, id_lt: $id}]
                }
                orderBy: id_ASC
            ) { totalCount }
        }`,
        {token, bal: row.balance, id: row.id}
    )
    return {holder: {id: row.id, address: row.address, balance: row.balance}, rank: ahead.totalCount + 1}
}

export function tokenPools(address: string, page: Slice) {
    return gql<{tokens: TokenRow[]}>(
        `query ($id: String!, $limit: Int!, $offset: Int!) {
            tokens(where: ${POOL_OF_TOKEN}, orderBy: ${TOKEN_ORDER}, limit: $limit, offset: $offset) { ${TOKEN_FIELDS} }
        }`,
        {id: address, limit: page.limit, offset: page.offset}
    )
}

export async function pairSwapCounts(addresses: string[]): Promise<Record<string, number>> {
    const unique = [...new Set(addresses.map(a => a.toLowerCase()))]
    if (unique.length === 0) return {}
    const vars: Record<string, string> = {topic0: SWAP_TOPIC}
    const decls = ['$topic0: String!']
    const fields = unique.map((addr, i) => {
        const key = `a${i}`
        vars[key] = addr
        decls.push(`$${key}: String!`)
        return `s${i}: evmLogsConnection(where: {address_eq: $${key}, topic0_eq: $topic0}, orderBy: id_ASC) { totalCount }`
    })
    const res = await gql<Record<string, {totalCount: number}>>(`query (${decls.join(', ')}) { ${fields.join(' ')} }`, vars)
    return Object.fromEntries(unique.map((addr, i) => [addr, res[`s${i}`]?.totalCount ?? 0]))
}

export function tokenHolderBalances(address: string) {
    return gql<{tokenHolders: {balance: string}[]}>(
        `query ($id: String!) {
            tokenHolders(where: {token: {id_eq: $id}, ${HELD}}, orderBy: ${HOLDER_ORDER}, limit: ${HOLDER_DIST_LIMIT}) { balance }
        }`,
        {id: address}
    )
}

const TOKEN_DAY_STAT_FIELDS = 'day transfers transferVolume transferAccounts mintCount mintVolume burnCount burnVolume totalSupply holderCount'

export interface TokenDayStatRow {
    day: string
    transfers: number
    transferVolume: string
    transferAccounts: number
    mintCount: number
    mintVolume: string
    burnCount: number
    burnVolume: string
    totalSupply: string | null
    holderCount: number
}

export function tokenDayStats(address: string, since: string, until: string) {
    return gql<{days: TokenDayStatRow[]; prior: TokenDayStatRow[]}>(
        `query ($id: String!, $since: String!, $until: String!) {
            days: tokenDayStats(where: {token: {id_eq: $id}, day_gte: $since, day_lte: $until}, orderBy: day_ASC) { ${TOKEN_DAY_STAT_FIELDS} }
            prior: tokenDayStats(where: {token: {id_eq: $id}, day_lt: $since}, orderBy: day_DESC, limit: 1) { ${TOKEN_DAY_STAT_FIELDS} }
        }`,
        {id: address, since, until}
    )
}

export interface EvmActivity {
    id: string
    txCount: number
    firstSeenBlock: number
    lastActiveBlock: number | null
    isContract: boolean
}

export interface EvmAddressDetail extends EvmActivity {
    creator: string | null
    deployTx: {id: string; block: {height: number}} | null
}

export function evmActivity(addresses: string[]) {
    return gql<{evmAddresses: EvmActivity[]}>(
        `query ($ids: [String!]) {
            evmAddresses(where: {id_in: $ids}, limit: ${Math.max(1, addresses.length)}) { id txCount firstSeenBlock lastActiveBlock isContract }
        }`,
        {ids: addresses}
    )
}

export interface EvmTxRow {
    id: string
    txIndex: number
    from: string
    to: string | null
    contractAddress: string | null
    value: string
    input: string
    inputSelector: string | null
    nonce: number
    gasLimit: string
    gasUsed: string
    gasPrice: string
    txType: string
    success: boolean
    exitReason: unknown
    dispatchError: unknown
    timestamp: string
    block: {height: number; specVersion: number}
    extrinsic: {id: string}
}

export interface EvmTxListRow extends EvmTxRow {
    extrinsic: {id: string; fee: string | null; tip: string | null}
}

export interface EvmTxsOverview {
    total: number
    yesterdayTotal: number | null
    yesterdayTransfers: number | null
    yesterdayCalls: number | null
    yesterdayCreates: number | null
    yesterdayFees: string | null
    yesterdayGasUsed: string | null
}

export interface EvmTxDetailRow extends EvmTxRow {
    extrinsic: {id: string; fee: string | null; tip: string | null; transfers: TransferRow[]; calls: {events: {args: {extraData?: string} | null}[]}[]}
}

const EVM_TX_FIELDS = `id txIndex from to contractAddress value input inputSelector nonce gasLimit gasUsed gasPrice txType success exitReason dispatchError timestamp block { height specVersion } extrinsic { id }`

export async function evmTxsPage(
    limit: number,
    offset: number,
    head: number,
    yesterday: {dayId: string; startIso: string; endIso: string} | null
): Promise<{rows: EvmTxListRow[]; overview: EvmTxsOverview}> {
    const vars = ['$limit: Int!', '$offset: Int!', '$head: Int!']
    const fields = [
        `rows: evmTransactions(where: {blockHeight_lte: $head}, orderBy: [timestamp_DESC, txIndex_DESC], limit: $limit, offset: $offset) { ${EVM_TX_FIELDS} extrinsic { fee tip } }`,
        `headBlock: blocks(where: {height_eq: $head}, limit: 1) { cumEvmTxs }`,
    ]
    const values: Record<string, unknown> = {limit, offset, head}

    if (yesterday != null) {
        vars.push('$yesterdayId: String!', '$yStart: DateTime!', '$yEnd: DateTime!')
        const yWhere = 'timestamp_gte: $yStart, timestamp_lt: $yEnd, blockHeight_lte: $head'
        fields.push(
            `yesterdayDaily: dailyStats(where: {id_eq: $yesterdayId}, limit: 1) { evmFees evmGasUsed }`,
            `yesterdayTotal: evmTransactionsConnection(orderBy: id_ASC, where: {${yWhere}}) { totalCount }`,
            `yesterdayTransfers: evmTransactionsConnection(orderBy: id_ASC, where: {${yWhere}, to_isNull: false, input_eq: "0x"}) { totalCount }`,
            `yesterdayCreates: evmTransactionsConnection(orderBy: id_ASC, where: {${yWhere}, to_isNull: true}) { totalCount }`,
            `yesterdayCalls: evmTransactionsConnection(orderBy: id_ASC, where: {${yWhere}, to_isNull: false, inputSelector_isNull: false}) { totalCount }`
        )
        values.yesterdayId = yesterday.dayId
        values.yStart = yesterday.startIso
        values.yEnd = yesterday.endIso
    }

    const raw = await gql<{
        rows: EvmTxListRow[]
        headBlock: {cumEvmTxs: string}[]
        yesterdayDaily?: {evmFees: string; evmGasUsed: string}[]
        yesterdayTotal?: {totalCount: number}
        yesterdayTransfers?: {totalCount: number}
        yesterdayCreates?: {totalCount: number}
        yesterdayCalls?: {totalCount: number}
    }>(`query (${vars.join(', ')}) {\n            ${fields.join('\n            ')}\n        }`, values)

    const day = raw.yesterdayDaily?.[0]
    return {
        rows: raw.rows,
        overview: {
            total: Number(BigInt(raw.headBlock[0]?.cumEvmTxs ?? '0')),
            yesterdayTotal: yesterday == null ? null : (raw.yesterdayTotal?.totalCount ?? 0),
            yesterdayTransfers: yesterday == null ? null : (raw.yesterdayTransfers?.totalCount ?? 0),
            yesterdayCalls: yesterday == null ? null : (raw.yesterdayCalls?.totalCount ?? 0),
            yesterdayCreates: yesterday == null ? null : (raw.yesterdayCreates?.totalCount ?? 0),
            yesterdayFees: yesterday == null ? null : (day?.evmFees ?? '0'),
            yesterdayGasUsed: yesterday == null ? null : (day?.evmGasUsed ?? '0'),
        },
    }
}

export function evmTxDetail(hash: string, page: Slice) {
    const tx = '{transaction: {id_eq: $id}}'
    return gql<{
        evmTransactionById: EvmTxDetailRow | null
        evmLogs: {id: string; logIndex: number; address: string; topics: string[]; data: string}[]
        logCount: {totalCount: number}
        tokenTransfers: TokenTransferRow[]
        tokenTransferCount: {totalCount: number}
        nftTransfers: NftTransferRow[]
        nftTransferCount: {totalCount: number}
    }>(
        `query ($id: String!, $limit: Int!, $offset: Int!) {
            evmTransactionById(id: $id) { ${EVM_TX_FIELDS} extrinsic { fee tip transfers(orderBy: id_ASC) { ${TRANSFER_FIELDS} } calls(where: {parent_isNull: true}, limit: 1) { events(where: {pallet_eq: "Ethereum", method_eq: "Executed"}, limit: 1) { args } } } }
            evmLogs(where: ${tx}, orderBy: ${LOG_ORDER}, limit: $limit, offset: $offset) { id logIndex address topics data }
            logCount: evmLogsConnection(where: ${tx}, orderBy: id_ASC) { totalCount }
            tokenTransfers(where: ${tx}, orderBy: ${LOG_ORDER}, limit: $limit, offset: $offset) { ${TOKEN_TRANSFER_FIELDS} }
            tokenTransferCount: tokenTransfersConnection(where: ${tx}, orderBy: id_ASC) { totalCount }
            nftTransfers(where: ${tx}, orderBy: ${NFT_LOG_ORDER}, limit: $limit, offset: $offset) { ${NFT_TRANSFER_FIELDS} }
            nftTransferCount: nftTransfersConnection(where: ${tx}, orderBy: id_ASC) { totalCount }
        }`,
        {id: hash, limit: page.limit, offset: page.offset}
    )
}

export async function evmTxNeighbors(from: string, timestamp: string, extrinsicId: string): Promise<Neighbors> {
    const {prev, next} = await gql<{prev: {id: string}[]; next: {id: string}[]}>(
        `query ($from: String!, $ts: DateTime!, $extId: String!) {
            prev: evmTransactions(where: {from_eq: $from, timestamp_lte: $ts, extrinsicId_lt: $extId}, orderBy: [timestamp_DESC, txIndex_DESC], limit: 1) { id }
            next: evmTransactions(where: {from_eq: $from, timestamp_gte: $ts, extrinsicId_gt: $extId}, orderBy: [timestamp_ASC, txIndex_ASC], limit: 1) { id }
        }`,
        {from, ts: timestamp, extId: extrinsicId}
    )
    return {prev: prev[0]?.id ?? null, next: next[0]?.id ?? null}
}

export interface EvmMappedAccount {
    id: string
    balance: string
}

export interface EvmContractInfo {
    id: string
    deployer: string | null
    deployBlock: number | null
    deployTimestamp: string | null
    deployTx: {id: string} | null
    activeDays: number
    lastCallBlock: number | null
    lastCallTimestamp: string | null
}

export function evmAddressData(address: string, fallbackAccount: string, page: Slice) {
    const txs = '{OR: [{from_eq: $a}, {to_eq: $a}, {contractAddress_eq: $a}]}'
    return gql<{
        txs: EvmTxRow[]
        txCount: {totalCount: number}
        transferCount: {totalCount: number}
        holdings: HoldingRow[]
        holdingCount: {totalCount: number}
        approvalCount: {totalCount: number}
        approvalEventCount: {totalCount: number}
        logCount: {totalCount: number}
        publishedCount: {totalCount: number}
        contract: EvmContractInfo | null
        asToken: TokenRow | null
        asNft: NftCollectionRow | null
        mapped: EvmMappedAccount[]
        fallback: EvmMappedAccount | null
        evmAddress: EvmAddressDetail | null
    }>(
        `query ($a: String!, $fallback: String!, $limit: Int!, $offset: Int!) {
            txs: evmTransactions(where: ${txs}, orderBy: [timestamp_DESC, txIndex_DESC], limit: $limit, offset: $offset) { ${EVM_TX_FIELDS} }
            txCount: evmTransactionsConnection(where: ${txs}, orderBy: id_ASC) { totalCount }
            transferCount: tokenTransfersConnection(where: {OR: [{from_eq: $a}, {to_eq: $a}]}, orderBy: id_ASC) { totalCount }
            holdings: tokenHolders(where: {address_eq: $a, ${HELD}}, orderBy: ${HOLDING_ORDER}, limit: $limit, offset: $offset) { ${HOLDING_FIELDS} }
            holdingCount: tokenHoldersConnection(where: {address_eq: $a, ${HELD}}, orderBy: id_ASC) { totalCount }
            approvalCount: tokenApprovalsConnection(where: {owner_eq: $a, active_eq: true}, orderBy: id_ASC) { totalCount }
            approvalEventCount: tokenApprovalEventsConnection(where: {owner_eq: $a}, orderBy: id_ASC) { totalCount }
            logCount: evmLogsConnection(where: {address_eq: $a}, orderBy: id_ASC) { totalCount }
            publishedCount: contractsConnection(where: {deployer_eq: $a}, orderBy: id_ASC) { totalCount }
            contract: contractById(id: $a) { id deployer deployBlock deployTimestamp deployTx { id } activeDays lastCallBlock lastCallTimestamp }
            asToken: tokenById(id: $a) { ${TOKEN_FIELDS} }
            asNft: nftCollectionById(id: $a) { ${NFT_COLLECTION_FIELDS} }
            mapped: accounts(where: {evmAddress_eq: $a}, limit: 1) { id balance }
            fallback: accountById(id: $fallback) { id balance }
            evmAddress: evmAddressById(id: $a) { id txCount firstSeenBlock lastActiveBlock isContract creator deployTx { id block { height } } }
        }`,
        {a: address, fallback: fallbackAccount, limit: page.limit, offset: page.offset}
    )
}

export interface ContractMethodDayRow {
    day: string
    selector: string | null
    calls: number
    failedCalls: number
}

export interface ContractCallerCountRow {
    day: string
    caller: string
    calls: number
}

export interface ContractDayStatRow {
    day: string
    calls: number
    failedCalls: number
    callers: number
    gasUsed: string
    fees: string
}

export interface ContractDayCallerRow {
    caller: string
    calls: number
}

const CONTRACT_DAY_STAT_FIELDS = 'day calls failedCalls callers gasUsed fees'

export function contractCallingOverview(address: string, since: string, until: string) {
    return gql<{
        methods: ContractMethodDayRow[]
        callers: ContractCallerCountRow[]
    }>(
        `query ($id: String!, $since: String!, $until: String!) {
            methods: contractMethodDays(where: {contract_eq: $id, day_gte: $since, day_lte: $until}, orderBy: id_ASC) { day selector calls failedCalls }
            callers: contractCallerDays(where: {contract_eq: $id, day_gte: $since, day_lte: $until}, orderBy: id_ASC) { day caller calls }
        }`,
        {id: address, since, until}
    )
}

export function contractDayStats(address: string, since: string, until: string) {
    return gql<{
        days: ContractDayStatRow[]
        latest: ContractDayStatRow[]
        prior: ContractDayStatRow[]
    }>(
        `query ($id: String!, $since: String!, $until: String!) {
            days: contractDayStats(where: {contract_eq: $id, day_gte: $since, day_lte: $until}, orderBy: day_ASC) { ${CONTRACT_DAY_STAT_FIELDS} }
            latest: contractDayStats(where: {contract_eq: $id, day_lte: $until}, orderBy: day_DESC, limit: 1) { ${CONTRACT_DAY_STAT_FIELDS} }
            prior: contractDayStats(where: {contract_eq: $id, day_lt: $since}, orderBy: day_DESC, limit: 1) { ${CONTRACT_DAY_STAT_FIELDS} }
        }`,
        {id: address, since, until}
    )
}

export function contractDayCallers(address: string, day: string, page: Slice) {
    const where = '{contract_eq: $id, day_eq: $day}'
    return gql<{
        rows: ContractDayCallerRow[]
        conn: {totalCount: number}
        dayStat: {calls: number}[]
    }>(
        `query ($id: String!, $day: String!, $limit: Int!, $offset: Int!) {
            rows: contractCallerDays(where: ${where}, orderBy: [calls_DESC, caller_ASC], limit: $limit, offset: $offset) { caller calls }
            conn: contractCallerDaysConnection(where: ${where}, orderBy: id_ASC) { totalCount }
            dayStat: contractDayStats(where: ${where}, limit: 1) { calls }
        }`,
        {id: address, day, limit: page.limit, offset: page.offset}
    )
}

export interface PublishedContractRow {
    id: string
    deployBlock: number | null
    deployTimestamp: string | null
}

export interface PublishedContractMeta {
    tokens: TokenHit[]
    evmAddresses: {id: string; txCount: number}[]
    mapped: {id: string; evmAddress: string | null; balance: string}[]
    fallback: {id: string; balance: string}[]
    blocks: {height: number; timestamp: string | null}[]
}

export function publishedContractsPage(deployer: string, order: 'asc' | 'desc', page: Slice) {
    const orderBy = order === 'asc' ? '[deployBlock_ASC, id_ASC]' : '[deployBlock_DESC, id_ASC]'
    return gql<{rows: PublishedContractRow[]; conn: {totalCount: number}}>(
        `query ($a: String!, $limit: Int!, $offset: Int!) {
            rows: contracts(where: {deployer_eq: $a}, orderBy: ${orderBy}, limit: $limit, offset: $offset) {
                id deployBlock deployTimestamp
            }
            conn: contractsConnection(where: {deployer_eq: $a}, orderBy: id_ASC) { totalCount }
        }`,
        {a: deployer, limit: page.limit, offset: page.offset}
    )
}

export async function publishedContractsMeta(
    ids: string[],
    fallbackIds: string[],
    revive: boolean,
    missingHeights: number[]
): Promise<PublishedContractMeta> {
    if (ids.length === 0) return {tokens: [], evmAddresses: [], mapped: [], fallback: [], blocks: []}
    const vars: Record<string, unknown> = {ids, fallbacks: fallbackIds}
    const decls = ['$ids: [String!]!', '$fallbacks: [String!]!']
    const fields = [
        `tokens(where: {id_in: $ids}, orderBy: id_ASC) { id name symbol ${PAIR_FIELDS} }`,
        `evmAddresses(where: {id_in: $ids}, orderBy: id_ASC) { id txCount }`,
        `fallback: accounts(where: {id_in: $fallbacks}, orderBy: id_ASC) { id balance }`,
    ]
    if (revive) fields.push(`mapped: accounts(where: {evmAddress_in: $ids}, orderBy: id_ASC) { id evmAddress balance }`)
    if (missingHeights.length > 0) {
        decls.push('$heights: [Int!]!')
        vars.heights = missingHeights
        fields.push(`blocks(where: {height_in: $heights}) { height timestamp }`)
    }
    const raw = await gql<Partial<PublishedContractMeta>>(`query (${decls.join(', ')}) { ${fields.join(' ')} }`, vars)
    return {
        tokens: raw.tokens ?? [],
        evmAddresses: raw.evmAddresses ?? [],
        mapped: raw.mapped ?? [],
        fallback: raw.fallback ?? [],
        blocks: raw.blocks ?? [],
    }
}

export interface ContractEventLogRow {
    id: string
    logIndex: number
    address: string
    topic0: string | null
    topics: string[]
    data: string
    block: {height: number; timestamp: string | null}
    transaction: {id: string; to: string | null; input: string; inputSelector: string | null} | null
    extrinsic: {id: string; pallet: string; method: string} | null
}

export interface ContractEventFilter {
    topic0?: string | null
    anonymous?: boolean
    block?: number | null
}

const CONTRACT_EVENT_SCAN_LIMIT = 500
const CONTRACT_EVENT_MAX_TOPICS = 50

// discovers every distinct topic0 a contract has emitted: one scan while its log
// count stays small, index skip-scan on (address, topic0) once it grows past that
export async function contractEventTopics(address: string, totalCount: number): Promise<{topics: string[]; hasAnonymous: boolean}> {
    if (totalCount <= 0) return {topics: [], hasAnonymous: false}
    if (totalCount <= CONTRACT_EVENT_SCAN_LIMIT) {
        const {rows} = await gql<{rows: {topic0: string | null}[]}>(
            `query ($a: String!, $limit: Int!) {
                rows: evmLogs(where: {address_eq: $a}, limit: $limit) { topic0 }
            }`,
            {a: address, limit: CONTRACT_EVENT_SCAN_LIMIT}
        )
        const set = new Set<string>()
        let hasAnonymous = false
        for (const r of rows) {
            if (r.topic0) set.add(r.topic0.toLowerCase())
            else hasAnonymous = true
        }
        return {topics: [...set].sort(), hasAnonymous}
    }

    const {anon, first} = await gql<{anon: {id: string}[]; first: {topic0: string | null}[]}>(
        `query ($a: String!) {
            anon: evmLogs(where: {address_eq: $a, topic0_isNull: true}, limit: 1) { id }
            first: evmLogs(where: {address_eq: $a, topic0_isNull: false}, orderBy: topic0_ASC, limit: 1) { topic0 }
        }`,
        {a: address}
    )
    const topics: string[] = []
    let cursor = first[0]?.topic0?.toLowerCase() ?? null
    while (cursor && topics.length < CONTRACT_EVENT_MAX_TOPICS) {
        topics.push(cursor)
        const {next} = await gql<{next: {topic0: string | null}[]}>(
            `query ($a: String!, $gt: String!) {
                next: evmLogs(where: {address_eq: $a, topic0_gt: $gt}, orderBy: topic0_ASC, limit: 1) { topic0 }
            }`,
            {a: address, gt: cursor}
        )
        cursor = next[0]?.topic0?.toLowerCase() ?? null
    }
    return {topics, hasAnonymous: anon.length > 0}
}

export async function contractEventsPage(
    address: string,
    limit: number,
    offset: number,
    filter: ContractEventFilter,
    optionTopics: string[],
    includeAnonymous: boolean
) {
    const baseParts = ['address_eq: $a']
    if (filter.block != null) baseParts.push(`blockHeight_eq: ${filter.block}`)
    const pageParts = [...baseParts]
    if (filter.anonymous) pageParts.push('topic0_isNull: true')
    else if (filter.topic0) pageParts.push(`topic0_eq: "${filter.topic0}"`)

    const tallies = optionTopics.map((t, i) => `t${i}: evmLogsConnection(${clause([...baseParts, `topic0_eq: "${t}"`])}orderBy: id_ASC) { totalCount }`)
    const anonTally = includeAnonymous ? `anon: evmLogsConnection(${clause([...baseParts, 'topic0_isNull: true'])}orderBy: id_ASC) { totalCount }` : ''

    const raw = await gql<Record<string, never>>(
        `query ($a: String!, $limit: Int!, $offset: Int!) {
            rows: evmLogs(${clause(pageParts)}orderBy: [blockHeight_DESC, logIndex_DESC], limit: $limit, offset: $offset) {
                id logIndex address topic0 topics data
                block { height timestamp }
                transaction { id to input inputSelector }
                extrinsic { id pallet method }
            }
            conn: evmLogsConnection(${clause(pageParts)}orderBy: id_ASC) { totalCount }
            all: evmLogsConnection(${clause(baseParts)}orderBy: id_ASC) { totalCount }
            ${tallies.join('\n            ')}
            ${anonTally}
        }`,
        {a: address, limit, offset}
    )
    const box = raw as unknown as Record<string, {totalCount: number}> & {rows: ContractEventLogRow[]}
    return {
        rows: box.rows,
        total: box.conn.totalCount,
        all: box.all.totalCount,
        counts: Object.fromEntries(optionTopics.map((t, i) => [t, box[`t${i}`]?.totalCount ?? 0])),
        anonCount: includeAnonymous ? (box.anon?.totalCount ?? 0) : 0,
    }
}

// absent for contracts a factory built, the index only sees create txs
export async function contractCreation(address: string) {
    const {evmTransactions} = await gql<{evmTransactions: {id: string; input: string}[]}>(
        `query ($a: String!) {
            evmTransactions(where: {contractAddress_eq: $a}, limit: 1) { id input }
        }`,
        {a: address}
    )
    return evmTransactions[0] ?? null
}

export interface TrackRow extends TrackParamsRow {
    id: string
}

export interface TrackParamsRow {
    name: string
    maxDeciding: number
    maxSpend: string | null
    decisionDeposit: string
    preparePeriod: number
    decisionPeriod: number
    confirmPeriod: number
    minEnactmentPeriod: number
    minApproval: unknown
    minSupport: unknown
}

/**
 * One call out of a proposal, flattened in preorder. The address reads the
 * list back as the tree the chain would run, the way Call rows do.
 */
export interface ProposalNode {
    pallet: string
    method: string
    address: number[]
    args: unknown
    amount?: string
    beneficiary?: string
    validFrom?: number | null
    bounty?: number
}

export interface ReferendumRow {
    id: string
    index: number
    origin: unknown
    proposalHash: string | null
    title: string | null
    description: string | null
    proposalPallet: string | null
    proposalMethod: string | null
    proposalPayouts: number | null
    proposalAmount: string | null
    proposalBeneficiary: string | null
    submittedAt: number
    submittedTimestamp: string
    status: string
    decidingSince: number | null
    confirmingSince: number | null
    inQueue: boolean | null
    endedAt: number | null
    ayes: string
    nays: string
    support: string
    totalIssuance: string
    inactiveIssuance: string
    timeline: unknown
    submitter: AccountRef | null
    track: {id: string; name: string}
    trackParams: TrackParamsRow & {runtime: {specVersion: number}}
}

export interface ReferendumDepositRow {
    kind: 'Submission' | 'Decision'
    who: AccountRef | null
    amount: string
    state: 'Held' | 'Refunded' | 'Slashed'
    endedAt: number | null
}

export interface ReferendumDetailRow extends ReferendumRow {
    enactment: EnactmentMoment
    enactsAt: number | null
    proposalCalls: ProposalNode[] | null
    proposalRuntime: {id: string} | null
    deposits: ReferendumDepositRow[]
}

/** A spend an enactment created, tied back to the proposal call it came from. */
export interface ReferendumSpendRow extends SpendTimes {
    id: string
    kind: string
    proposalCall: number | null
}

const TRACK_PARAMS_FIELDS = `name maxDeciding maxSpend decisionDeposit preparePeriod decisionPeriod confirmPeriod minEnactmentPeriod minApproval minSupport`
const TRACK_FIELDS = `id ${TRACK_PARAMS_FIELDS}`
const REFERENDUM_FIELDS = `id index origin proposalHash title description proposalPallet proposalMethod proposalPayouts proposalAmount proposalBeneficiary submittedAt submittedTimestamp status decidingSince confirmingSince inQueue endedAt ayes nays support totalIssuance inactiveIssuance timeline submitter { ${ACCOUNT_REF} } track { id name } trackParams { ${TRACK_PARAMS_FIELDS} runtime { specVersion } }`

export interface TreasurySpendRow extends SpendTimes {
    id: string
    referendum: {index: number; title: string | null; status: string; submitter: AccountRef | null} | null
    kind: string
    amount: string
    block: number
    beneficiary: AccountRef
}

export interface BountyRow {
    id: string
    index: number
    referendum?: {index: number; status: string} | null
    value: string
    fee: string | null
    description: string | null
    status: string
    unlockAt: number | null
    updateDue: number | null
    payout: string | null
    createdAt: number
    updatedAt: number
    timeline: unknown
    proposer: AccountRef | null
    curator: AccountRef | null
    beneficiary: AccountRef | null
}

export interface ChildBountyRow {
    id: string
    childIndex: number
    value: string
    fee: string | null
    description: string | null
    status: string
    payout: string | null
    updatedAt: number
    curator: AccountRef | null
    beneficiary: AccountRef | null
}

const BOUNTY_FIELDS = `id index value fee description status unlockAt updateDue payout createdAt updatedAt timeline proposer { ${ACCOUNT_REF} } curator { ${ACCOUNT_REF} } beneficiary { ${ACCOUNT_REF} }`


export function bountyDetail(index: number, page: Slice) {
    return gql<{bounties: BountyRow[]; childBounties: ChildBountyRow[]; childCount: {totalCount: number}}>(
        `query ($index: Int!, $limit: Int!, $offset: Int!) {
            bounties(where: {index_eq: $index}, limit: 1) { ${BOUNTY_FIELDS} }
            childBounties(where: {parent: {index_eq: $index}}, orderBy: childIndex_ASC, limit: $limit, offset: $offset) { id childIndex value fee description status payout updatedAt curator { ${ACCOUNT_REF} } beneficiary { ${ACCOUNT_REF} } }
            childCount: childBountiesConnection(where: {parent: {index_eq: $index}}, orderBy: id_ASC) { totalCount }
        }`,
        {index, limit: page.limit, offset: page.offset}
    )
}

/** What the index knows to name a referendum, bounty, treasury spend or registrar by. */
export function indexTitles({referenda, bounties, spends, registrars}: {referenda: number[]; bounties: number[]; spends: string[]; registrars: number[]}) {
    return gql<{
        referendums: {index: number; title: string | null}[]
        bounties: {index: number; description: string | null}[]
        treasurySpends: {id: string; referendum: {index: number; title: string | null} | null}[]
        registrars: {index: number; account: AccountRef | null}[]
    }>(
        `query ($referenda: [Int!], $bounties: [Int!], $spends: [String!], $registrars: [Int!]) {
            referendums(where: {index_in: $referenda}, orderBy: index_ASC, limit: ${Math.max(1, referenda.length)}) { index title }
            bounties(where: {index_in: $bounties}, orderBy: index_ASC, limit: ${Math.max(1, bounties.length)}) { index description }
            treasurySpends(where: {id_in: $spends}, orderBy: id_ASC, limit: ${Math.max(1, spends.length)}) { id referendum { index title } }
            registrars(where: {index_in: $registrars}, orderBy: index_ASC, limit: ${Math.max(1, registrars.length)}) { index account { ${ACCOUNT_REF} } }
        }`,
        {referenda, bounties, spends, registrars}
    )
}

export function accountRefs(ids: string[]) {
    return gql<{accounts: AccountRef[]}>(
        `query ($ids: [String!]) {
            accounts(where: {id_in: $ids}, limit: ${Math.max(1, ids.length)}) { ${ACCOUNT_REF} }
        }`,
        {ids}
    )
}

export interface OngoingReferendumSummary extends RefPhaseFields {
    index: number
    title: string | null
    ayes: string
    proposalAmount: string | null
    track: {id: string; name: string}
    submitter: AccountRef | null
}

export function governanceSummary() {
    return gql<{
        dailyStats: {issuanceTotal: string; issuanceInactive: string; treasuryPot: string}[]
        refs: {totalCount: number}
        ongoing: OngoingReferendumSummary[]
        tracks: {totalCount: number}
        voters: {totalCount: number}
        trackList: TrackRow[]
    }>(
        `query {
            dailyStats(orderBy: date_DESC, limit: 1) { issuanceTotal issuanceInactive treasuryPot }
            refs: referendumsConnection(orderBy: index_ASC) { totalCount }
            ongoing: referendums(where: {status_eq: Ongoing}, orderBy: index_ASC) { index title status decidingSince confirmingSince inQueue timeline ayes proposalAmount track { id name } submitter { ${ACCOUNT_REF} } }
            tracks: tracksConnection(orderBy: index_ASC) { totalCount }
            voters: voterStatsConnection(orderBy: id_ASC) { totalCount }
            trackList: tracks(orderBy: index_ASC) { ${TRACK_FIELDS} }
        }`
    )
}

export function delegationSummary() {
    return gql<{
        delegates: {totalCount: number}
        delegations: {totalCount: number}
        trackList: TrackRow[]
    }>(
        `query {
            delegates: delegatesConnection(orderBy: id_ASC) { totalCount }
            delegations: delegationsConnection(orderBy: id_ASC) { totalCount }
            trackList: tracks(orderBy: index_ASC) { ${TRACK_FIELDS} }
        }`
    )
}

export function treasurySummary(head: number) {
    return gql<{
        dailyStats: {treasuryPot: string}[]
        ongoing: OngoingReferendumSummary[]
        unpaid: UnpaidSpendRow[]
        spends: {totalCount: number}
        bounties: {totalCount: number}
        trackList: TrackRow[]
    }>(
        `query {
            dailyStats(orderBy: date_DESC, limit: 1) { treasuryPot }
            ongoing: referendums(where: {status_eq: Ongoing}, orderBy: index_ASC) { index title status decidingSince confirmingSince inQueue timeline ayes proposalAmount track { id name } submitter { ${ACCOUNT_REF} } }
            unpaid: treasurySpends(where: {OR: [{status_eq: "SpendApproved"}, {status_eq: "AssetSpendApproved", expireAt_gt: ${head}}]}, orderBy: id_ASC) { amount status validFrom expireAt paidAt }
            spends: treasurySpendsConnection(orderBy: block_DESC) { totalCount }
            bounties: bountiesConnection(orderBy: index_DESC) { totalCount }
            trackList: tracks(orderBy: index_ASC) { ${TRACK_FIELDS} }
        }`
    )
}

export function referendaPage(limit: number, offset: number, facets: Facets, on: Selected, sort?: ReferendumSort | '') {
    const order = sort === 'activity' ? '[lastActivityAt_DESC, index_DESC]' : 'index_DESC'
    return facetPage<ReferendumRow>('referendums', REFERENDUM_FIELDS, order, limit, offset, facets, on, {
        status: s => referendumStatusWhere(s as ReferendumFilterStatus),
        type: t => referendumTypeWhere(t as ReferendumType),
        track: id => `track: {id_eq: "${id}"}`,
    })
}

export type Facets = Record<string, string[]>
export type Selected = Record<string, string>

export type Preds = Record<string, (value: string) => string>

// track hangs off the referendum, the other fields sit on the row itself unless a list words them its own way
const fieldPred = (field: string, value: string) => (field === 'track' ? `referendum: {track: {id_eq: "${value}"}}` : `${field}_eq: "${value}"`)

const facetClause = (parts: string[]) => (parts.length > 1 ? `where: {AND: [${parts.map(p => `{${p}}`).join(', ')}]}, ` : clause(parts))

// each chip counts the set it would produce, keeping the other dimensions on
async function facetPage<T, E = Record<string, never>>(entity: string, sel: string, order: string, limit: number, offset: number, facets: Facets, on: Selected, preds: Preds = {}, extra: Record<string, string> = {}) {
    const pred = (field: string, value: string) => preds[field]?.(value) ?? fieldPred(field, value)
    const active = (skip?: string) =>
        Object.entries(on)
            .filter(([f, v]) => v && f !== skip)
            .map(([f, v]) => pred(f, v))
    const tallies = Object.entries(facets).flatMap(([field, values]) =>
        values.map((v, i) => `${field}${i}: ${entity}Connection(${facetClause([...active(field), pred(field, v)])}orderBy: id_ASC) { totalCount }`)
    )
    const extras = Object.entries(extra).map(([k, q]) => `${k}: ${q}`)
    const raw = await gql<Record<string, never>>(
        `query ($limit: Int!, $offset: Int!) {
            rows: ${entity}(${facetClause(active())}orderBy: ${order}, limit: $limit, offset: $offset) { ${sel} }
            conn: ${entity}Connection(${facetClause(active())}orderBy: id_ASC) { totalCount }
            all: ${entity}Connection(orderBy: id_ASC) { totalCount }
            ${[...tallies, ...extras].join('\n            ')}
        }`,
        {limit, offset}
    )
    const box = raw as unknown as Record<string, {totalCount: number}> & {rows: T[]} & E
    const counts: Record<string, Record<string, number>> = {}
    for (const [field, values] of Object.entries(facets)) {
        counts[field] = Object.fromEntries(values.map((v, i) => [v, box[`${field}${i}`]?.totalCount ?? 0]))
    }
    const more = Object.fromEntries(Object.keys(extra).map(k => [k, box[k as keyof E]])) as E
    return {...more, rows: box.rows, total: box.conn.totalCount, all: box.all.totalCount, counts}
}

export interface UnpaidSpendRow {
    amount: string
    status: string
    validFrom: number | null
    expireAt: number | null
    paidAt: number | null
}

const SPEND_FIELDS = `id kind amount status validFrom expireAt paidAt block referendum { index title status submitter { ${ACCOUNT_REF} } } beneficiary { ${ACCOUNT_REF} }`

export function treasurySpendsPage(limit: number, offset: number, facets: Facets, on: Selected, head: number) {
    const status = (state: string) => spendStateWhere(state as SpendState, head)
    const unpaid = `treasurySpends(where: {OR: [{status_eq: "SpendApproved"}, {status_eq: "AssetSpendApproved", expireAt_gt: ${head}}]}, orderBy: id_ASC) { amount status validFrom expireAt paidAt }`
    return facetPage<TreasurySpendRow, {unpaid: UnpaidSpendRow[]}>('treasurySpends', SPEND_FIELDS, '[block_DESC, indexInBlock_DESC, id_DESC]', limit, offset, facets, on, {status}, {unpaid})
}

export interface SpendStep {
    id: string
    method: string
    block: number
    timestamp: string | null
    indexInBlock: number | null
    extrinsic: {id: string} | null
    by: AccountRef | null
    paymentId: string | null
}

interface RawSpendEvent {
    id: string
    indexInBlock: number
    method: string
    args: unknown
    block: {height: number; timestamp: string | null}
    extrinsic: {id: string} | null
    call: {origin: AccountRef | null} | null
}

interface RawRemovalCall {
    id: string
    block: {height: number; timestamp: string | null}
    extrinsic: {id: string} | null
    origin: AccountRef | null
}

const SPEND_EVENT_FIELDS = `id indexInBlock method args block { height timestamp } extrinsic { id } call { origin { ${ACCOUNT_REF} } }`
const ASSET_SPEND_METHODS = '["AssetSpendApproved", "Paid", "PaymentFailed", "SpendProcessed", "AssetSpendVoided"]'
const LOCAL_SPEND_METHODS = '["SpendApproved", "Awarded"]'

function paymentIdOf(args: unknown): string | null {
    const raw = (args as {paymentId?: unknown} | null)?.paymentId
    if (raw == null) return null
    if (Array.isArray(raw) && raw.length === 0) return null
    return typeof raw === 'object' ? JSON.stringify(raw) : String(raw)
}

export async function treasurySpendDetails(rows: TreasurySpendRow[], head: number) {
    if (rows.length === 0) return {stepsById: {} as Record<string, SpendStep[]>, blockTimes: {} as Record<number, string | null>}
    const heights = [...new Set(rows.flatMap(r => [r.validFrom, r.expireAt]).filter((h): h is number => h != null && h <= head))]
    const queries = rows.flatMap((r, i) => {
        const idx = Number(r.id.split('-')[1])
        if (r.kind === 'spend_local') {
            const ev = `e${i}: events(where: {pallet_eq: "Treasury", method_in: ${LOCAL_SPEND_METHODS}, args_jsonContains: {proposalIndex: ${idx}}}, orderBy: ${TIMELINE_ORDER}, limit: 50) { ${SPEND_EVENT_FIELDS} }`
            const rm =
                r.status === 'Removed'
                    ? [`c${i}: calls(where: {pallet_eq: "Treasury", method_eq: "remove_approval", success_eq: true, blockHeight_gte: ${r.block}, args_jsonContains: {proposalId: ${idx}}}, orderBy: [blockHeight_DESC, id_DESC], limit: 1) { id block { height timestamp } extrinsic { id } origin { ${ACCOUNT_REF} } }`]
                    : []
            return [ev, ...rm]
        }
        return [`e${i}: events(where: {pallet_eq: "Treasury", method_in: ${ASSET_SPEND_METHODS}, args_jsonContains: {index: ${idx}}}, orderBy: ${TIMELINE_ORDER}, limit: 50) { ${SPEND_EVENT_FIELDS} }`]
    })
    if (heights.length > 0) queries.push(`blocks(where: {height_in: $heights}, limit: ${heights.length}) { height timestamp }`)
    const raw = await gql<Record<string, unknown>>(
        `query${heights.length > 0 ? ' ($heights: [Int!])' : ''} {
            ${queries.join('\n            ')}
        }`,
        heights.length > 0 ? {heights} : undefined
    )
    const stepsById: Record<string, SpendStep[]> = {}
    rows.forEach((r, i) => {
        const evs = ((raw[`e${i}`] as RawSpendEvent[] | undefined) ?? []).map<SpendStep>(e => ({
            id: e.id,
            method: e.method,
            block: e.block.height,
            timestamp: e.block.timestamp,
            indexInBlock: e.indexInBlock,
            extrinsic: e.extrinsic,
            by: e.method === 'AssetSpendApproved' || e.method === 'SpendApproved' || e.method === 'Awarded' ? null : (e.call?.origin ?? null),
            paymentId: e.method === 'Paid' || e.method === 'PaymentFailed' ? paymentIdOf(e.args) : null,
        }))
        const rm = ((raw[`c${i}`] as RawRemovalCall[] | undefined) ?? []).map<SpendStep>(c => ({
            id: c.id,
            method: 'Removed',
            block: c.block.height,
            timestamp: c.block.timestamp,
            indexInBlock: null,
            extrinsic: c.extrinsic,
            by: c.origin,
            paymentId: null,
        }))
        stepsById[r.id] = [...evs, ...rm].sort((a, b) => b.block - a.block || (b.indexInBlock ?? Number.MAX_SAFE_INTEGER) - (a.indexInBlock ?? Number.MAX_SAFE_INTEGER))
    })
    const blockTimes: Record<number, string | null> = {}
    for (const b of (raw.blocks as {height: number; timestamp: string | null}[] | undefined) ?? []) blockTimes[b.height] = b.timestamp
    return {stepsById, blockTimes}
}

export function bountiesPage(limit: number, offset: number, facets: Facets, on: Selected) {
    return facetPage<BountyRow>('bounties', `${BOUNTY_FIELDS} referendum { index status }`, 'index_DESC', limit, offset, facets, on)
}

/** The bounties a proposal names, for what each one is worth. */
export function bountiesByIndex(indices: number[]) {
    return gql<{bounties: {index: number; value: string}[]}>(
        `query ($i: [Int!]) {
            bounties(where: {index_in: $i}, orderBy: index_ASC, limit: 500) { index value }
        }`,
        {i: indices}
    )
}

export interface GovernanceStatRow {
    index: number
    status: string
    totalIssuance: string
    inactiveIssuance: string
    directVoters: number
    delegatedVoters: number
    directCapital: string
    delegatedCapital: string
    directVotes: string
    delegatedVotes: string
    track: {id: string}
}

export function governanceStats(head: number) {
    return gql<{referendums: GovernanceStatRow[]}>(
        `query ($head: Int!) {
            referendums(where: {submittedAt_lte: $head}, orderBy: index_DESC) {
                index status totalIssuance inactiveIssuance directVoters delegatedVoters directCapital delegatedCapital directVotes delegatedVotes track { id }
            }
        }`,
        {head}
    ).then(r => r.referendums)
}

export function tracksPage(limit: number, offset: number) {
    return gql<{tracks: TrackRow[]}>(
        `query ($limit: Int!, $offset: Int!) {
            tracks(orderBy: index_ASC, limit: $limit, offset: $offset) { ${TRACK_FIELDS} }
        }`,
        {limit, offset}
    )
}

export function ongoingReferendaCount() {
    return gql<{referendumsConnection: {totalCount: number}}>(
        `query {
            referendumsConnection(where: {status_eq: Ongoing}, orderBy: index_ASC) { totalCount }
        }`
    ).then(r => r.referendumsConnection.totalCount)
}

export function primeState() {
    return gql<{primeStates: {since: number; account: AccountRef}[]}>(
        `query {
            primeStates(limit: 1) { since account { ${ACCOUNT_REF} } }
        }`
    )
}

export interface PrimeTenure {
    account: string
    from: number
    to: number | null
}

export interface PrimeOverview {
    prime: {since: number; sinceTimestamp: string | null; account: AccountRef} | null
    tenures: PrimeTenure[]
    keyChanges: number
}

export interface PrimeCallRawRow {
    id: string
    address: number[]
    pallet: string
    method: string
    args: unknown
    success: boolean | null
    block: {height: number; timestamp: string; specVersion: number}
    extrinsic: {id: string; pallet: string; method: string; signer: AccountRef | null} | null
    subcalls: {id: string}[]
    events: {pallet: string; method: string; args: unknown}[]
}

export interface PrimeKeyChangeRow {
    id: string
    indexInBlock: number
    old: AccountRef
    next: AccountRef
    extrinsic: {id: string} | null
    block: {height: number; timestamp: string}
}

const KEY_CHANGED_WHERE = '{pallet_eq: "Prime", method_eq: "KeyChanged"}'

const RUNTIME_UPGRADE_SUBMIT = 'pallet_eq: "Referenda", method_eq: "submit", args_jsonContains: {proposalOrigin: {__kind: "Origins", value: {__kind: "RuntimeUpgrade"}}}'

const PRIME_PALLET_WHERE: Record<PrimePallet, string> = {
    Prime: 'pallet_eq: "Prime", method_in: ["set_key", "upgrade", "remove_registrar"]',
    Referenda: `OR: [{pallet_eq: "Referenda", method_in: ["cancel", "kill"]}, {${RUNTIME_UPGRADE_SUBMIT}}]`,
    Validator: 'pallet_eq: "Validator", method_eq: "set_stake_exempt"',
    Treasury: 'pallet_eq: "Treasury", method_in: ["void_spend", "remove_approval"]',
    Bounties: 'pallet_eq: "Bounties", method_in: ["close_bounty", "unassign_curator"]',
    ChildBounties: 'pallet_eq: "ChildBounties", method_in: ["close_child_bounty", "unassign_curator"]',
    Identity: 'pallet_eq: "Identity", method_in: ["add_registrar", "remove_registrar", "add_username_authority", "remove_username_authority", "kill_identity", "kill_username"]',
}

const PRIME_ANY_CALL = `OR: [${PRIME_PALLETS.flatMap(p =>
    p === 'Referenda'
        ? ['{pallet_eq: "Referenda", method_in: ["cancel", "kill"]}', `{${RUNTIME_UPGRADE_SUBMIT}}`]
        : [`{${PRIME_PALLET_WHERE[p]}}`]
).join(', ')}]`

function primeTenures(prime: {account: {id: string}} | null, changes: {args: {old: string; new: string}; block: {height: number}}[]): PrimeTenure[] {
    if (changes.length === 0) return prime ? [{account: prime.account.id, from: 0, to: null}] : []
    return [
        {account: changes[0].args.old, from: 0, to: changes[0].block.height},
        ...changes.slice(0, -1).map((c, i) => ({account: c.args.new, from: c.block.height, to: changes[i + 1].block.height})),
        {account: prime?.account.id ?? changes.at(-1)!.args.new, from: changes.at(-1)!.block.height, to: null},
    ]
}

function tenureWhere({account, from, to}: PrimeTenure): string {
    const bounds = [from > 0 && `blockHeight_gte: ${from}`, to != null && `blockHeight_lte: ${to}`].filter(Boolean)
    return `{origin: {id_eq: "${account}"}${bounds.length ? `, ${bounds.join(', ')}` : ''}}`
}

const primeHolderWhere = (tenures: PrimeTenure[]) =>
    tenures.length === 1 && tenures[0].from === 0 && tenures[0].to == null
        ? `origin: {id_eq: "${tenures[0].account}"}`
        : `OR: [${tenures.map(tenureWhere).join(', ')}]`

const primeCallsWhere = (tenures: PrimeTenure[], callClause: string) => `{AND: [{${primeHolderWhere(tenures)}}, {${callClause}}]}`

export async function primeOverview(): Promise<PrimeOverview> {
    const {primeStates, changes, count} = await gql<{
        primeStates: {since: number; account: AccountRef}[]
        changes: {args: {old: string; new: string}; block: {height: number}}[]
        count: {totalCount: number}
    }>(
        `query {
            primeStates(limit: 1) { since account { ${ACCOUNT_REF} } }
            changes: events(where: ${KEY_CHANGED_WHERE}, orderBy: [blockHeight_ASC, indexInBlock_ASC, id_ASC], limit: 1000) { args block { height } }
            count: eventsConnection(where: ${KEY_CHANGED_WHERE}, orderBy: id_ASC) { totalCount }
        }`
    )
    const state = primeStates[0] ?? null
    const sinceTimestamp = state && state.since > 0 ? await blockTime(state.since) : null
    return {
        prime: state ? {...state, sinceTimestamp} : null,
        tenures: primeTenures(state, changes),
        keyChanges: count.totalCount,
    }
}

export async function primeCallsCount(tenures: PrimeTenure[]): Promise<number> {
    if (tenures.length === 0) return 0
    const {conn} = await gql<{conn: {totalCount: number}}>(
        `query { conn: callsConnection(where: ${primeCallsWhere(tenures, PRIME_ANY_CALL)}, orderBy: id_ASC) { totalCount } }`
    )
    return conn.totalCount
}

const PRIME_CALL_FIELDS = `id address pallet method args success block { height timestamp specVersion } extrinsic { id pallet method signer { ${ACCOUNT_REF} } } subcalls(limit: 1) { id } events(where: {OR: [{pallet_eq: "Referenda", method_eq: "Submitted"}, {pallet_eq: "Identity", method_eq: "RegistrarAdded"}]}, orderBy: indexInBlock_ASC, limit: 2) { pallet method args }`

export async function primeCallsPage(tenures: PrimeTenure[], pallet: PrimePallet | '', limit: number, offset: number) {
    const zeroCounts = Object.fromEntries(PRIME_PALLETS.map(p => [p, 0])) as Record<PrimePallet, number>
    if (tenures.length === 0) return {rows: [] as PrimeCallRawRow[], total: 0, all: 0, counts: zeroCounts}
    const allWhere = primeCallsWhere(tenures, PRIME_ANY_CALL)
    const activeWhere = pallet ? primeCallsWhere(tenures, PRIME_PALLET_WHERE[pallet]) : allWhere
    const tallies = PRIME_PALLETS.map(p => `${p}: callsConnection(where: ${primeCallsWhere(tenures, PRIME_PALLET_WHERE[p])}, orderBy: id_ASC) { totalCount }`)
    const raw = await gql<Record<string, never>>(
        `query ($limit: Int!, $offset: Int!) {
            rows: calls(where: ${activeWhere}, orderBy: [blockHeight_DESC, extrinsicIndex_DESC_NULLS_LAST, id_ASC], limit: $limit, offset: $offset) { ${PRIME_CALL_FIELDS} }
            conn: callsConnection(where: ${activeWhere}, orderBy: id_ASC) { totalCount }
            all: callsConnection(where: ${allWhere}, orderBy: id_ASC) { totalCount }
            ${tallies.join('\n            ')}
        }`,
        {limit, offset}
    )
    const box = raw as unknown as Record<string, {totalCount: number}> & {rows: PrimeCallRawRow[]}
    return {
        rows: box.rows,
        total: box.conn.totalCount,
        all: box.all.totalCount,
        counts: Object.fromEntries(PRIME_PALLETS.map(p => [p, box[p]?.totalCount ?? 0])) as Record<PrimePallet, number>,
    }
}

export async function primeKeyChangesPage(limit: number, offset: number): Promise<PrimeKeyChangeRow[]> {
    const {events} = await gql<{events: {id: string; indexInBlock: number; args: {old: string; new: string}; extrinsic: {id: string} | null; block: {height: number; timestamp: string}}[]}>(
        `query ($limit: Int!, $offset: Int!) {
            events(where: ${KEY_CHANGED_WHERE}, orderBy: ${TIMELINE_ORDER}, limit: $limit, offset: $offset) {
                id indexInBlock args extrinsic { id } block { height timestamp }
            }
        }`,
        {limit, offset}
    )
    if (events.length === 0) return []
    const ids = [...new Set(events.flatMap(e => [e.args.old, e.args.new]))]
    const {accounts} = await accountRefs(ids)
    const known = new Map(accounts.map(a => [a.id, a]))
    const ref = (id: string): AccountRef => known.get(id) ?? {id, identityDisplay: null}
    return events.map(e => ({
        id: e.id,
        indexInBlock: e.indexInBlock,
        old: ref(e.args.old),
        next: ref(e.args.new),
        extrinsic: e.extrinsic,
        block: e.block,
    }))
}

export interface VoteRow extends VoteShape {
    id: string
    block: number
    removed: boolean
    lockedUntil: number | null
    unlockedAt: number | null
    voter?: AccountRef
    referendum: {index: number; status?: string; endedAt?: number | null}
}

const VOTE_FIELDS = `id kind aye conviction balance ayeAmount nayAmount abstainAmount votes block removed lockedUntil unlockedAt`

export interface TallySnapshotRow {
    block: number
    ayes: string
    nays: string
    support: string
    totalIssuance: string
    inactiveIssuance: string
}

export interface VotingActionRow extends VoteShape {
    id: string
    method: string
    delegatedVotes: string
    approvalPart: string | null
    approvalWhole: string | null
    supportPart: string | null
    supportWhole: string | null
    block: number
    timestamp: string
    voter: AccountRef
    delegator: AccountRef | null
    referendum: {index: number}
}

export interface MetadataActionRow {
    id: string
    method: string
    hash: string
    title: string | null
    description: string | null
    block: number
    timestamp: string
}

// the lists a referendum's standing votes fall into, each ordered by the
// amounts its rows lead with, biggest first
export const VOTE_LISTS = {
    aye: {where: 'kind_eq: "Standard", aye_eq: true', lead: ['balance']},
    nay: {where: 'kind_eq: "Standard", aye_eq: false', lead: ['balance']},
    abstain: {where: 'kind_eq: "SplitAbstain"', lead: ['abstainAmount', 'ayeAmount', 'nayAmount']},
    split: {where: 'kind_eq: "Split"', lead: ['ayeAmount', 'nayAmount']},
} as const satisfies Record<string, {where: string; lead: readonly (keyof VoteShape)[]}>

export type VoteList = keyof typeof VOTE_LISTS

export const VOTE_LIST_KEYS = Object.keys(VOTE_LISTS) as VoteList[]

export interface ReferendumVoteRow extends VoteRow {
    voter: AccountRef
}

// a search on a referendum's votes, matching the voters it names and the
// votes carrying the delegators it names
export interface VoteSearch {
    where: string
    vars: string
    values: Record<string, unknown>
    delegators: Set<string>
}

export async function voteSearch(index: number, {account, name}: AccountSearch): Promise<VoteSearch> {
    const own = 'referendum: {index_eq: $index}, removed_eq: false'
    const match = account != null ? '{id_eq: $account}' : name != null ? nameMatch('$name') : null
    if (match === null) return {where: own, vars: '', values: {index}, delegators: new Set()}
    const vars = account != null ? '$account: String!, ' : '$name: String!, '
    const values = {index, ...(account != null ? {account} : {name})}
    const found = await gql<{delegatedVotes: {voter: {id: string}; delegator: {id: string}}[]}>(
        `query ($index: Int!, ${vars}) {
            delegatedVotes(where: {${own}, delegator: ${match}}, orderBy: id_ASC) { voter { id } delegator { id } }
        }`,
        values
    ).then(r => r.delegatedVotes)
    const carriers = [...new Set(found.map(d => d.voter.id))]
    return {where: `${own}, AND: {OR: [{voter: ${match}}, {voter: {id_in: $carriers}}]}`, vars: `${vars}$carriers: [String!], `, values: {...values, carriers}, delegators: new Set(found.map(d => d.delegator.id))}
}

export function referendumVoteCounts({where, vars, values}: VoteSearch): Promise<Record<VoteList, number>> {
    const counts = VOTE_LIST_KEYS.map(l => `${l}: votesConnection(where: {${where}, ${VOTE_LISTS[l].where}}, orderBy: id_ASC) { totalCount }`)
    return gql<Record<VoteList, {totalCount: number}>>(`query ($index: Int!, ${vars}) { ${counts.join(' ')} }`, values).then(
        r => Object.fromEntries(VOTE_LIST_KEYS.map(l => [l, r[l].totalCount])) as Record<VoteList, number>
    )
}

export function referendumVotes(list: VoteList, {where, vars, values}: VoteSearch, page: Slice) {
    const {where: kind, lead} = VOTE_LISTS[list]
    return gql<{votes: ReferendumVoteRow[]}>(
        `query ($index: Int!, ${vars}$limit: Int!, $offset: Int!) {
            votes(where: {${where}, ${kind}}, orderBy: [${lead.map(f => `${f}_DESC`).join(', ')}, id_ASC], limit: $limit, offset: $offset) { ${VOTE_FIELDS} voter { ${ACCOUNT_REF} } referendum { index } }
        }`,
        {...values, ...page}
    ).then(r => r.votes)
}

export interface RuntimeCodeRow {
    id: string
    specName: string | null
    specVersion: number | null
    implVersion: number | null
    transactionVersion: number | null
    metadata: string | null
}

/** The runtime a referendum proposes, and the approved referendum that installed the spec it replaces. */
export async function referendumRuntime(index: number, replaced: number) {
    const {proposed, installers} = await gql<{proposed: {proposalRuntime: RuntimeCodeRow}[]; installers: {index: number; proposalRuntime: {id: string}}[]}>(
        `query ($index: Int!, $replaced: Int!) {
            proposed: referendums(where: {index_eq: $index}, limit: 1) { proposalRuntime { id specName specVersion implVersion transactionVersion metadata } }
            installers: referendums(where: {proposalRuntime: {specVersion_eq: $replaced}, status_eq: Approved}, orderBy: index_DESC, limit: 1) { index proposalRuntime { id } }
        }`,
        {index, replaced}
    )
    const installer = installers[0]
    return {code: proposed[0].proposalRuntime, before: installer ? {index: installer.index, hash: installer.proposalRuntime.id} : null}
}

export function referendumDetail(index: number, page: Slice) {
    const tally = (list: VoteList) => `votesConnection(where: {referendum: {index_eq: $index}, removed_eq: false, ${VOTE_LISTS[list].where}}, orderBy: id_ASC) { totalCount }`
    return gql<{
        referendums: ReferendumDetailRow[]
        spends: ReferendumSpendRow[]
        metadataActions: MetadataActionRow[]
        metadataCount: {totalCount: number}
        revisions: MetadataActionRow[]
        voteCount: {totalCount: number}
        ayeCount: {totalCount: number}
        nayCount: {totalCount: number}
        abstainCount: {totalCount: number}
        splitCount: {totalCount: number}
    }>(
        `query ($index: Int!, $limit: Int!, $offset: Int!) {
            referendums(where: {index_eq: $index}, limit: 1) { ${REFERENDUM_FIELDS} enactment enactsAt proposalCalls proposalRuntime { id } deposits(orderBy: id_ASC) { kind who { ${ACCOUNT_REF} } amount state endedAt } }
            spends: treasurySpends(where: {referendum: {index_eq: $index}}, orderBy: [block_ASC, indexInBlock_ASC], limit: 500) { id kind status validFrom expireAt paidAt proposalCall }
            metadataActions(where: {referendum: {index_eq: $index}}, orderBy: [block_DESC, id_DESC], limit: $limit, offset: $offset) { id method hash title description block timestamp }
            metadataCount: metadataActionsConnection(where: {referendum: {index_eq: $index}}, orderBy: id_ASC) { totalCount }
            revisions: metadataActions(where: {referendum: {index_eq: $index}}, orderBy: [block_DESC, id_DESC]) { id method hash title description block timestamp }
            voteCount: votesConnection(where: {referendum: {index_eq: $index}, removed_eq: false}, orderBy: id_ASC) { totalCount }
            ayeCount: ${tally('aye')}
            nayCount: ${tally('nay')}
            abstainCount: ${tally('abstain')}
            splitCount: ${tally('split')}
        }`,
        {index, limit: page.limit, offset: page.offset}
    )
}

export interface BallotVote extends VoteShape {
    voter: {id: string}
}

export interface BallotDelegation {
    conviction: string
    balance: string
    votes: string
    voter: {id: string}
    delegator: {id: string}
}

// every standing vote on a referendum and every delegation it counts, in one
// request so a batch landing in between cannot take a vote away from under the
// delegations it carries
export async function referendumBallots(index: number): Promise<{votes: BallotVote[]; delegations: BallotDelegation[]}> {
    const {votes, delegatedVotes} = await gql<{votes: BallotVote[]; delegatedVotes: BallotDelegation[]}>(
        `query ($index: Int!) {
            votes(where: {referendum: {index_eq: $index}, removed_eq: false}, orderBy: id_ASC) { kind aye conviction balance ayeAmount nayAmount abstainAmount votes voter { id } }
            delegatedVotes(where: {referendum: {index_eq: $index}, removed_eq: false}, orderBy: id_ASC) { conviction balance votes voter { id } delegator { id } }
        }`,
        {index}
    )
    return {votes, delegations: delegatedVotes}
}

// the curves plot every snapshot
export function tallySnapshots(index: number, head: number) {
    return gql<{snapshots: TallySnapshotRow[]}>(
        `query ($index: Int!, $head: Int!) {
            snapshots: referendumTallySnapshots(where: {referendum: {index_eq: $index}, block_lte: $head}, orderBy: block_ASC) { block ayes nays support totalIssuance inactiveIssuance }
        }`,
        {index, head}
    ).then(r => r.snapshots)
}

// the methods behind each kind of action, and the impact field and side
// behind each move
const ACTION_METHOD: Record<ActionKind, string> = {vote: 'Voted', remove: 'VoteRemoved', delegate: 'Delegated', undelegate: 'Undelegated'}
const MOVE_WHERE: Record<ActionMove, string> = {'approval-up': 'approvalPart_gt', 'approval-down': 'approvalPart_lt', 'support-up': 'supportPart_gt', 'support-down': 'supportPart_lt'}

// an address finds the one account, any other text its names
export interface AccountSearch {
    account?: string
    name?: string
}

export function accountSearch(q: string): AccountSearch {
    if (!q) return {}
    const account = ss58TryDecode(q) ?? (isH256(q) ? q.toLowerCase() : null)
    return account != null ? {account} : {name: q}
}

export interface ActionFilter extends AccountSearch {
    kind?: ActionKind
    move?: ActionMove
}

// an account matches by the names the search page matches it by
const nameMatch = (v: string) =>
    `{OR: [{identityDisplay_containsInsensitive: ${v}}, {identitySubName_containsInsensitive: ${v}}, {identitySuper: {identityDisplay_containsInsensitive: ${v}}}, {username_containsInsensitive: ${v}}, {identityBio_containsInsensitive: ${v}}, {identityWeb_containsInsensitive: ${v}}, {identityEmail_containsInsensitive: ${v}}, {identityGithub_containsInsensitive: ${v}}, {identityMatrix_containsInsensitive: ${v}}, {identityX_containsInsensitive: ${v}}, {identityTelegram_containsInsensitive: ${v}}, {identityDiscord_containsInsensitive: ${v}}]}`

const VOTING_ACTION_FIELDS = `id method kind aye conviction balance ayeAmount nayAmount abstainAmount votes delegatedVotes approvalPart approvalWhole supportPart supportWhole block timestamp voter { ${ACCOUNT_REF} } delegator { ${ACCOUNT_REF} } referendum { index }`

export function referendumActions(index: number, {kind, move, account, name}: ActionFilter, page: Slice) {
    // an OR next to other fields joins them as one more alternative, so the
    // match on either party sits under an AND
    const party = (match: string) => `AND: {OR: [{voter: ${match}}, {delegator: ${match}}]}`
    const where = [
        'referendum: {index_eq: $index}',
        kind && `method_eq: "${ACTION_METHOD[kind]}"`,
        move && `${MOVE_WHERE[move]}: "0"`,
        account != null && party('{id_eq: $account}'),
        name != null && party(nameMatch('$name')),
    ]
        .filter(Boolean)
        .join(', ')
    const vars = [account != null && '$account: String!', name != null && '$name: String!'].filter(Boolean).join(', ')
    return gql<{actions: VotingActionRow[]; conn: {totalCount: number}}>(
        `query ($index: Int!, ${vars ? `${vars}, ` : ''}$limit: Int!, $offset: Int!) {
            actions: votingActions(where: {${where}}, orderBy: [block_DESC, indexInBlock_DESC], limit: $limit, offset: $offset) { ${VOTING_ACTION_FIELDS} }
            conn: votingActionsConnection(where: {${where}}, orderBy: id_ASC) { totalCount }
        }`,
        {index, ...(account != null && {account}), ...(name != null && {name}), ...page}
    )
}

export function ownVoteHistory(referenda: number[], voters: string[]) {
    return gql<{actions: OwnVoteAction[]}>(
        `query ($referenda: [Int!], $voters: [String!]) {
            actions: votingActions(where: {referendum: {index_in: $referenda}, voter: {id_in: $voters}, delegator_isNull: true}, orderBy: [block_ASC, indexInBlock_ASC]) { id method kind aye votes delegatedVotes voter { id } referendum { index } }
        }`,
        {referenda, voters}
    ).then(r => r.actions)
}

export function referendumVoters(index: number) {
    return gql<{actions: VotingActionRow[]}>(
        `query ($index: Int!) {
            actions: votingActions(where: {referendum: {index_eq: $index}}, orderBy: [block_ASC, indexInBlock_ASC]) { ${VOTING_ACTION_FIELDS} }
        }`,
        {index}
    ).then(r => r.actions)
}

export interface TimelineEventRow {
    id: string
    indexInBlock: number
    args: unknown
    extrinsic: {id: string} | null
    call: {origin: {id: string} | null} | null
}

export function eventsByIds(ids: string[]): Promise<{events: TimelineEventRow[]}> {
    if (ids.length === 0) return Promise.resolve({events: []})
    return gql<{events: TimelineEventRow[]}>(`query ($ids: [String!]) { events(where: {id_in: $ids}, orderBy: ${TIMELINE_ORDER}, limit: 500) { id indexInBlock args extrinsic { id } call { origin { id } } } }`, {ids})
}

export function trackList() {
    return gql<{tracks: {id: string; name: string}[]}>(`query { tracks(orderBy: index_ASC) { id name } }`)
}

// the columns the delegator list sorts by, ties settled the same way whichever leads
const DELEGATION_SORT_FIELD: Record<DelegationSortBy, string> = {conviction: 'convictionLevel', capital: 'balance', votes: 'votes', since: 'block'}
const delegationOrder = ({by, dir}: DelegationSort) => `[${DELEGATION_SORT_FIELD[by]}_${dir.toUpperCase()}, who_id_ASC, track_index_ASC, id_ASC]`

// track ids are the pallet class numbers, safe to splice into aliases. the
// track counts follow the search so each option says what picking it shows
export async function delegationsInPage(id: string, tracks: string[], track: string, {account, name}: AccountSearch, sort: DelegationSort, limit: number, offset: number) {
    const target = [`target: {id_eq: $id}`, account != null && 'who: {id_eq: $account}', name != null && `who: ${nameMatch('$name')}`].filter(Boolean).join(', ')
    const where = track ? `{${target}, track: {id_eq: "${track}"}}` : `{${target}}`
    const counts = tracks.map(t => `t${t}: delegationsConnection(where: {${target}, track: {id_eq: "${t}"}}, orderBy: id_ASC) { totalCount }`)
    const vars = [account != null && '$account: String!', name != null && '$name: String!'].filter(Boolean).join(', ')
    const raw = await gql<{delegations: DelegationRow[]; conn: {totalCount: number}; all: {totalCount: number}} & Record<string, {totalCount: number}>>(
        `query ($id: String!, ${vars ? `${vars}, ` : ''}$limit: Int!, $offset: Int!) {
            delegations(where: ${where}, orderBy: ${delegationOrder(sort)}, limit: $limit, offset: $offset) { id conviction balance votes block track { id name } who { ${ACCOUNT_REF} } }
            conn: delegationsConnection(where: ${where}, orderBy: id_ASC) { totalCount }
            all: delegationsConnection(where: {${target}}, orderBy: id_ASC) { totalCount }
            ${counts.join('\n            ')}
        }`,
        {id, ...(account != null && {account}), ...(name != null && {name}), limit, offset}
    )
    return {
        rows: raw.delegations,
        total: raw.conn.totalCount,
        all: raw.all.totalCount,
        perTrack: Object.fromEntries(tracks.map(t => [t, raw[`t${t}`].totalCount])),
    }
}

export interface Delegate {
    delegators: number
    tracks: number
    delegated: string
    maxTrackVotes: string
    trackTotals: {delegators: number; capital: string; votes: string; track: {id: string; name: string}}[]
}

export interface CountedDelegationRow {
    conviction: string
    balance: string
    votes: string
    voter: {id: string}
    delegator: {id: string}
}

// every delegation the referendum counts through the votes on one page,
// biggest first, identities come later for the few rows on screen
export function countedDelegations(index: number, voters: string[]) {
    return gql<{delegatedVotes: CountedDelegationRow[]}>(
        `query ($index: Int!, $voters: [String!]) {
            delegatedVotes(where: {referendum: {index_eq: $index}, voter: {id_in: $voters}, removed_eq: false}, orderBy: [balance_DESC, delegator_id_ASC, id_ASC]) { conviction balance votes voter { id } delegator { id } }
        }`,
        {index, voters}
    ).then(r => r.delegatedVotes)
}

export interface ValidatorRow {
    id: string
    active: boolean
    status: string
    lockedAmount: string
    lockExpiry: number | null
    bondedAmount: string | null
    unlockBlock: number | null
    offlineSessionCount: number | null
    votingWeight: string | null
    paidWeight: string | null
    rewards: string
    kicked: unknown
    rejoinCooldown: number | null
    firstSeenBlock: number
    lastActiveSession: number | null
    account: AccountRef
}

const VALIDATOR_FIELDS = `id active status lockedAmount lockExpiry bondedAmount unlockBlock offlineSessionCount votingWeight paidWeight rewards kicked rejoinCooldown firstSeenBlock lastActiveSession account { ${ACCOUNT_REF} }`

export interface ValidatorOffenceRow {
    id: string
    kind: string
    block: number
    timestamp: string
    event: {indexInBlock: number; extrinsic: {id: string} | null}
}

const MY_OFFENCES = `validator: {id_eq: $id}`

// the windowed counts the validator tile shows
export function validatorOffenceCounts(idHex: string, since: string | null) {
    return gql<{offline: {totalCount: number}; equivocations: {totalCount: number}}>(
        `query ($id: String!, $since: DateTime) {
            offline: validatorOffencesConnection(orderBy: id_ASC, where: {${MY_OFFENCES}, kind_eq: "Offline", timestamp_gt: $since}) { totalCount }
            equivocations: validatorOffencesConnection(orderBy: id_ASC, where: {${MY_OFFENCES}, kind_eq: "Equivocation", timestamp_gt: $since}) { totalCount }
        }`,
        {id: idHex, since}
    )
}

/** A session payment and the transfer that settled it. */
export interface ValidatorPayoutRow {
    id: string
    amount: string
    session: {index: number}
    event: {indexInBlock: number; block: {height: number; timestamp: string}}
}

/** Payments to one validator, ordered by the original event. */
export function validatorPayouts(id: string, limit: number, offset: number) {
    return gql<{validatorPayouts: ValidatorPayoutRow[]}>(
        `query ($id: String!, $limit: Int!, $offset: Int!) {
            validatorPayouts(where: {validator: {id_eq: $id}}, orderBy: id_DESC, limit: $limit, offset: $offset) {
                id amount session { index } event { indexInBlock block { height timestamp } }
            }
        }`,
        {id, limit, offset}
    )
}

export function validatorOffences(idHex: string, limit: number, offset: number) {
    return gql<{offences: ValidatorOffenceRow[]; all: {totalCount: number}}>(
        `query ($id: String!, $limit: Int!, $offset: Int!) {
            offences: validatorOffences(where: {${MY_OFFENCES}}, orderBy: [block_DESC, id_DESC], limit: $limit, offset: $offset) { id kind block timestamp event { indexInBlock extrinsic { id } } }
            all: validatorOffencesConnection(orderBy: id_ASC, where: {${MY_OFFENCES}}) { totalCount }
        }`,
        {id: idHex, limit, offset}
    )
}

export interface ValidatorStepEvent {
    id: string
    indexInBlock: number
    method: string
    phase: string
    args: unknown
    extrinsic: {id: string} | null
    block: {height: number; timestamp: string}
}

export interface ValidatorEventStepRow {
    id: string
    renewals: number
    event: ValidatorStepEvent
    lastEvent: ValidatorStepEvent
    genesisLock: null
    genesisBond: null
    genesisExempt: null
}

export interface ValidatorGenesisStepRow {
    id: string
    renewals: 0
    event: null
    lastEvent: null
    genesisLock: {amount: string; expiryBlock: number} | null
    genesisBond: {amount: string; unlockBlock?: number} | null
    genesisExempt: boolean | null
}

export type ValidatorStepRow = ValidatorEventStepRow | ValidatorGenesisStepRow

const STEP_EVENT = `id indexInBlock method phase args extrinsic { id } block { height timestamp }`

export function validatorSteps(idHex: string, limit: number, offset: number) {
    const mine = `account: {id_eq: $id}`
    return gql<{steps: ValidatorStepRow[]; all: {totalCount: number}}>(
        `query ($id: String!, $limit: Int!, $offset: Int!) {
            steps: validatorSteps(where: {${mine}}, orderBy: id_DESC, limit: $limit, offset: $offset) {
                id renewals event { ${STEP_EVENT} } lastEvent { ${STEP_EVENT} } genesisLock genesisBond genesisExempt
            }
            all: validatorStepsConnection(orderBy: id_DESC, where: {${mine}}) { totalCount }
        }`,
        {id: idHex, limit, offset}
    )
}

export interface ValidatorListRow extends ValidatorRow {
    days: {assessed: number; qualified: number}[]
    partial: {qualified: boolean}[]
    offences: {kind: string}[]
}

export const HIDDEN_VALIDATOR_HISTORY_EVENTS: readonly string[] = ['StateProofSubmitted', 'GrandpaVoteRecorded', 'StallPrevoteRecorded']
// Genesis steps have no event. Keep the OR inside AND so other filters apply to both branches.
const HISTORY_STEP = `renewals_eq: 0, AND: [{OR: [{event_isNull: true}, {event: {method_not_in: ${JSON.stringify(HIDDEN_VALIDATOR_HISTORY_EVENTS)}}}]}]`

export function validatorsSummary(head: number) {
    return gql<{all: {totalCount: number}; active: {totalCount: number}; pending: {totalCount: number}; history: {totalCount: number}; sessions: {totalCount: number}}>(
        `query ($head: Int!) {
            all: validatorsConnection(orderBy: id_ASC) { totalCount }
            active: validatorsConnection(orderBy: id_ASC, where: {active_eq: true}) { totalCount }
            pending: validatorsConnection(orderBy: id_ASC, where: {active_eq: false, status_eq: "Active"}) { totalCount }
            history: validatorStepsConnection(orderBy: id_ASC, where: {${HISTORY_STEP}}) { totalCount }
            sessions: sessionsConnection(where: {startBlock_lte: $head}, orderBy: id_ASC) { totalCount }
        }`,
        {head}
    )
}

// ValidatorLocks has no Pending, which is an Active lock outside the session set
const STATE_WHERE: Record<ValidatorState, string> = {
    Active: 'status_eq: "Active", active_eq: true',
    Pending: 'status_eq: "Active", active_eq: false',
    ExitRequested: 'status_eq: "ExitRequested"',
    Kicked: 'status_eq: "Kicked"',
    Released: 'status_eq: "Released"',
}

const VALIDATOR_SORT_FIELD: Record<ValidatorSortBy, string> = {locked: 'lockedAmount', bonded: 'bondedAmount', voting: 'votingWeight', reward: 'paidWeight', rewards: 'rewards'}

const validatorOrder = (sort: ValidatorSort | null) => `[${sort ? `${VALIDATOR_SORT_FIELD[sort.by]}_${sort.dir.toUpperCase()}${sort.by === 'rewards' || sort.by === 'locked' ? '' : '_NULLS_LAST'}, ` : ''}lastActiveSession_DESC_NULLS_LAST, id_ASC]`

// the status counts follow the search so each option says what picking it shows
export async function validatorsPage(since: string | null, state: ValidatorState | null, {account, name}: AccountSearch, sort: ValidatorSort | null, limit: number, offset: number) {
    const match = [account != null && 'account: {id_eq: $account}', name != null && `account: ${nameMatch('$name')}`].filter(Boolean).join(', ')
    const where = `{${[match, state && STATE_WHERE[state]].filter(Boolean).join(', ')}}`
    const counts = VALIDATOR_STATES.map(s => `${s}: validatorsConnection(where: {${[match, STATE_WHERE[s]].filter(Boolean).join(', ')}}, orderBy: id_ASC) { totalCount }`)
    const vars = [account != null && '$account: String!', name != null && '$name: String!'].filter(Boolean).join(', ')
    // Sum complete UTC days and only scan individual results on the partial first day.
    const day = since?.slice(0, 10) ?? null
    const midnight = day && new Date(Date.parse(day) + 86400000).toISOString()
    const raw = await gql<{validators: ValidatorListRow[]; conn: {totalCount: number}; all: {totalCount: number}} & Record<ValidatorState, {totalCount: number}>>(
        `query ($since: DateTime, $day: String, $midnight: DateTime, ${vars ? `${vars}, ` : ''}$limit: Int!, $offset: Int!) {
            validators(where: ${where}, orderBy: ${validatorOrder(sort)}, limit: $limit, offset: $offset) {
                ${VALIDATOR_FIELDS}
                offences(where: {timestamp_gt: $since}) { kind }
                days(where: {day_gt: $day}) { assessed qualified }
                partial: duties(where: {settledAt_gt: $since, settledAt_lt: $midnight, qualified_isNull: false}) { qualified }
            }
            conn: validatorsConnection(where: ${where}, orderBy: id_ASC) { totalCount }
            all: validatorsConnection(where: {${match}}, orderBy: id_ASC) { totalCount }
            ${counts.join('\n            ')}
        }`,
        {since, day, midnight, ...(account != null && {account}), ...(name != null && {name}), limit, offset}
    )
    return {
        rows: raw.validators,
        total: raw.conn.totalCount,
        all: raw.all.totalCount,
        perState: Object.fromEntries(VALIDATOR_STATES.map(s => [s, raw[s].totalCount])),
    }
}

export type ValidatorHistoryRow = ValidatorStepRow & {account: AccountRef}

export function validatorHistory(event: string, {account, name}: AccountSearch, limit: number, offset: number) {
    const where = [
        HISTORY_STEP,
        event && 'event: {method_eq: $event}',
        account != null && 'account: {id_eq: $account}',
        name != null && `account: ${nameMatch('$name')}`,
    ]
        .filter(Boolean)
        .join(', ')
    const vars = [event && '$event: String!', account != null && '$account: String!', name != null && '$name: String!'].filter(Boolean).join(', ')
    return gql<{steps: ValidatorHistoryRow[]; conn: {totalCount: number}}>(
        `query (${vars ? `${vars}, ` : ''}$limit: Int!, $offset: Int!) {
            steps: validatorSteps(where: {${where}}, orderBy: id_DESC, limit: $limit, offset: $offset) {
                id renewals event { ${STEP_EVENT} } lastEvent { ${STEP_EVENT} } genesisLock genesisBond genesisExempt account { ${ACCOUNT_REF} }
            }
            conn: validatorStepsConnection(orderBy: id_DESC, where: {${where}}) { totalCount }
        }`,
        {...(event && {event}), ...(account != null && {account}), ...(name != null && {name}), limit, offset}
    )
}

export interface ValidatorWeights {
    totalVotingWeight: string | null
    totalPaidWeight: string | null
}

export interface ValidatorSnapshot extends ValidatorWeights {
    index: number
    stalledSessions: number
    anchorBlock: number
    anchorSetId: string
    grandpaSetId: string
}

/** Weights and on-chain finality at the indexed tip. */
export async function validatorSnapshot(height: number) {
    const {sessions, blocks} = await gql<{sessions: ValidatorSnapshot[]; blocks: {issuanceTotal: string}[]}>(
        `query ($height: Int!) {
            sessions(where: {startBlock_lte: $height}, orderBy: index_DESC, limit: 1) {
                index totalVotingWeight totalPaidWeight stalledSessions anchorBlock anchorSetId grandpaSetId
            }
            blocks(where: {height_eq: $height}, limit: 1) { issuanceTotal }
        }`, {height}
    )
    return {session: sessions[0], issuance: blocks[0].issuanceTotal}
}

export interface Prevote {
    account: {id: string}
    targetNumber: number
    targetHash: string
    round: string
    setId: string
    recordedAt: number
    isCanonical: boolean
}

/** Current voters and their stall evidence, newest replacements first. */
export function stallEvidence(index: number) {
    return gql<{validators: {account: AccountRef; votingWeight: string}[]; stallPrevotes: Prevote[]}>(
        `query ($index: Int!) {
            validators(where: {votingWeight_isNull: false}, orderBy: [votingWeight_DESC, id_ASC]) { votingWeight account { ${ACCOUNT_REF} } }
            stallPrevotes(where: {session: {index_eq: $index}}, orderBy: id_DESC) { account { id } targetNumber targetHash round setId recordedAt isCanonical }
        }`, {index}
    )
}

/** Daily validator payments, keyed by the UTC date of the paying block. */
export async function validatorRewardDays(id: string, from: string) {
    const data = await gql<{validatorDays: {day: string; rewards: string}[]}>(
        `query ($id: String!, $from: String!) {
            validatorDays(where: {validator: {id_eq: $id}, day_gte: $from}, orderBy: day_ASC) { day rewards }
        }`, {id, from}
    )
    return data.validatorDays
}

export interface DutyRow {
    validator: {account: AccountRef}
    votingWeight: string | null
    paidWeight: string | null
    voted: boolean
    voteExempt: boolean
    proof1: {challenged: boolean} | null
    proof2: {challenged: boolean} | null
    qualified: boolean | null
}

export interface SessionRow {
    totalVotingWeight: string | null
    proofFrauds: number
    paidCount: number
    assessedCount: number | null
    qualifiedCount: number | null
    finalityAdvanced: boolean | null
    kickBreaker: {id: string} | null
    index: number
    startBlock: number
    timestamp: string | null
    endBlock: number | null
    validatorCount: number
    offline: number
    equivocations: number
    kicked: number
    rewardsPaid: string
    rewardsToTreasury: string
}

export function sessionsPage(limit: number, offset: number, head: number) {
    return gql<{sessions: SessionRow[]}>(
        `query ($limit: Int!, $offset: Int!, $head: Int!) {
            sessions(where: {startBlock_lte: $head}, orderBy: index_DESC, limit: $limit, offset: $offset) {
                index startBlock timestamp endBlock validatorCount offline equivocations kicked rewardsPaid rewardsToTreasury
                totalVotingWeight paidCount assessedCount qualifiedCount proofFrauds finalityAdvanced kickBreaker { id }
            }
        }`,
        {limit, offset, head}
    )
}

export interface SessionBreakdown extends ValidatorWeights {
    endBlock: number | null
    isMigrationGrace: boolean
    duties: DutyRow[]
    payouts: {validator: {id: string}; amount: string}[]
}

/** Duty evidence and payouts for a single session with an indexed weight snapshot. */
export async function sessionBreakdown(index: number) {
    const {sessions} = await gql<{sessions: SessionBreakdown[]}>(
        `query ($index: Int!) {
            sessions(where: {index_eq: $index, totalVotingWeight_isNull: false}, limit: 1) {
                endBlock totalVotingWeight totalPaidWeight isMigrationGrace
                duties(orderBy: [votingWeight_DESC_NULLS_LAST, paidWeight_DESC_NULLS_LAST, id_ASC]) {
                    validator { account { ${ACCOUNT_REF} } } votingWeight paidWeight voted voteExempt proof1 proof2 qualified
                }
                payouts { validator { id } amount }
            }
        }`,
        {index}
    )
    return sessions[0]
}

/** Stake waiting for a scheduled refund, still included in total escrow. */
export async function unbondingTotal(): Promise<bigint> {
    const {validators} = await gql<{validators: {bondedAmount: string}[]}>(
        `query { validators(where: {unlockBlock_isNull: false, bondedAmount_gt: "0"}, orderBy: id_ASC) { bondedAmount } }`
    )
    return validators.reduce((sum, v) => sum + BigInt(v.bondedAmount), 0n)
}

// a lock stays on an exiting or kicked validator until LockReleased zeroes it
export async function validatorsLocked(): Promise<bigint> {
    const rows = await gql<{validators: {lockedAmount: string}[]}>(
        `query {
            validators(where: {lockedAmount_gt: "0"}, orderBy: id_ASC) { lockedAmount }
        }`
    ).then(r => r.validators)
    return rows.reduce((sum, v) => sum + BigInt(v.lockedAmount), 0n)
}

export interface MinerDayRow {
    day: string
    blocks: number
    rewards: string
    fees: string
    account: AccountRef & {lastMinedTimestamp: string}
}

// a null day_gte matches no row, so the whole history leaves it out
export type MinerDayWhere = {day_gte?: string | null}

export function minerDays(where: MinerDayWhere): Promise<MinerDayRow[]> {
    return gql<{minerDayStats: MinerDayRow[]}>(
        `query ($where: MinerDayStatWhereInput) {
            minerDayStats(where: $where, orderBy: id_ASC) { day blocks rewards fees account { ${ACCOUNT_REF} lastMinedTimestamp } }
        }`,
        {where}
    ).then(r => r.minerDayStats)
}

// block timestamps rise strictly along the chain, so each one names a single block
export async function heightsByAuthor(timestamps: string[]): Promise<Map<string, number>> {
    const {blocks} = await gql<{blocks: {height: number; author: {id: string}}[]}>(
        `query ($ts: [DateTime!]!, $n: Int!) {
            blocks(where: {timestamp_in: $ts}, orderBy: height_ASC, limit: $n) { height author { id } }
        }`,
        {ts: timestamps, n: timestamps.length}
    )
    return new Map(blocks.map(b => [b.author.id, b.height]))
}

export async function latestMined(authorHex: string): Promise<number> {
    const {blocks} = await gql<{blocks: {height: number}[]}>(
        `query ($id: String!) {
            blocks(where: {author: {id_eq: $id}}, orderBy: height_DESC, limit: 1) { height }
        }`,
        {id: authorHex}
    )
    return blocks[0].height
}

export interface AccountDayRow {
    day: string
    free: string
    reserved: string
    frozen: string
    transferable: string
    extrinsics: number
    transfersIn: number
    transfersOut: number
    feeTreasury: string
    feeValidatorPot: string
    feeMiner: string
    tip: string
}

const ACCOUNT_DAY_FIELDS = 'day free reserved frozen transferable extrinsics transfersIn transfersOut feeTreasury feeValidatorPot feeMiner tip'

// the days from since to until, and the last one before since, whose close
// the window opens on. an empty since reaches back to the first day
export function accountDays(idHex: string, since: string, until: string) {
    return gql<{days: AccountDayRow[]; prior: AccountDayRow[]}>(
        `query ($id: String!, $since: String!, $until: String!) {
            days: accountDays(where: {account: {id_eq: $id}, day_gte: $since, day_lte: $until}, orderBy: day_ASC) { ${ACCOUNT_DAY_FIELDS} }
            prior: accountDays(where: {account: {id_eq: $id}, day_lt: $since}, orderBy: day_DESC, limit: 1) { ${ACCOUNT_DAY_FIELDS} }
        }`,
        {id: idHex, since, until}
    )
}

export interface MinerBucketRow {
    day: string
    account: {id: string}
}

export function chartMinerDays(after: string, before: string): Promise<MinerBucketRow[]> {
    const where = [after && `day_gte: "${after}"`, before && `day_lte: "${before}"`].filter(Boolean)
    return gql<{minerDayStats: MinerBucketRow[]}>(`query { minerDayStats(${clause(where)}orderBy: id_ASC) { day account { id } } }`).then(r => r.minerDayStats)
}

export interface ActiveAccountPeriodRow {
    period: string
    accountsActive: number
}

export function chartActiveAccountPeriods(granularity: 'week' | 'month', after: string, before: string): Promise<ActiveAccountPeriodRow[]> {
    const start = granularity === 'month' ? after.slice(0, 7) : after
    const end = granularity === 'month' ? before.slice(0, 7) : before
    const where = [`granularity_eq: "${granularity}"`, start && `period_gte: "${start}"`, end && `period_lte: "${end}"`].filter(Boolean)
    return gql<{activeAccountPeriods: ActiveAccountPeriodRow[]}>(
        `query { activeAccountPeriods(${clause(where)}orderBy: period_ASC) { period accountsActive } }`
    ).then(r => r.activeAccountPeriods)
}

export interface PalletDayRow {
    day: string
    pallet: string
    calls: number
}

export function chartPalletDays(after: string, before: string): Promise<PalletDayRow[]> {
    const where = ['pallet_not_eq: "Timestamp"', after && `day_gte: "${after}"`, before && `day_lte: "${before}"`].filter(Boolean)
    return gql<{palletDayStats: PalletDayRow[]}>(`query { palletDayStats(${clause(where)}orderBy: id_ASC) { day pallet calls } }`).then(r => r.palletDayStats)
}

export interface LockDayRow {
    day: string
    lockId: string
    amount: string
    accounts: number
}

export function chartLockDays(after: string, before: string): Promise<LockDayRow[]> {
    const where = [after && `day_gte: "${after}"`, before && `day_lte: "${before}"`].filter(Boolean)
    return gql<{lockDayStats: LockDayRow[]}>(`query { lockDayStats(${clause(where)}orderBy: id_ASC) { day lockId amount accounts } }`).then(r => r.lockDayStats)
}

export function chartSeries(after: string, before: string, kpiSince: string, kpiUntil: string, page: Slice, priorAfter = '', skipTable = false, bondedOnly = false) {
    const bonded = bondedOnly ? 'totalBondedEscrow_isNull: false' : ''
    const day = [bonded, after && `date_gte: "${after}T00:00:00.000Z"`, before && `date_lte: "${before}T00:00:00.000Z"`].filter(Boolean)
    const kpi = [bonded, kpiSince && `date_gte: "${kpiSince}T00:00:00.000Z"`, kpiUntil && `date_lte: "${kpiUntil}T00:00:00.000Z"`].filter(Boolean)
    const prior = after
        ? priorAfter
            ? `prior: dailyStats(where: {${bonded} date_gte: "${priorAfter}T00:00:00.000Z", date_lt: "${after}T00:00:00.000Z"}, orderBy: date_ASC) { ${DAILY_FIELDS} }
               priorClose: dailyStats(where: {${bonded} date_lt: "${priorAfter}T00:00:00.000Z"}, orderBy: date_DESC, limit: 1) { ${DAILY_FIELDS} }`
            : `prior: dailyStats(where: {${bonded} date_lt: "${after}T00:00:00.000Z"}, orderBy: date_DESC, limit: 2) { ${DAILY_FIELDS} }`
        : ''
    const kpiPrior = kpiSince ? `kpiPrior: dailyStats(where: {${bonded} date_lt: "${kpiSince}T00:00:00.000Z"}, orderBy: date_DESC, limit: 1) { ${DAILY_FIELDS} }` : ''
    const tableFields = skipTable
        ? ''
        : `table: dailyStats(${clause(day)}orderBy: date_DESC, limit: $limit, offset: $offset) { ${DAILY_FIELDS} }
           tableCount: dailyStatsConnection(${clause(day)}orderBy: date_DESC) { totalCount }`
    const sig = skipTable ? '' : '($limit: Int!, $offset: Int!)'
    return gql<{
        series: DailyRow[]
        recent: DailyRow[]
        earliest: {id: string}[]
        table?: DailyRow[]
        tableCount?: {totalCount: number}
        prior?: DailyRow[]
        priorClose?: DailyRow[]
        kpiPrior?: DailyRow[]
    }>(
        `query ${sig} {
            series: dailyStats(${clause(day)}orderBy: date_ASC) { ${DAILY_FIELDS} }
            recent: dailyStats(${clause(kpi)}orderBy: date_ASC) { ${DAILY_FIELDS} }
            earliest: dailyStats(${clause([bonded].filter(Boolean))}orderBy: date_ASC, limit: 1) { id }
            ${tableFields}
            ${prior}
            ${kpiPrior}
        }`,
        skipTable ? undefined : {limit: page.limit, offset: page.offset}
    )
}

export function chartCsvDays(after: string, before: string, priorAfter = '', bondedOnly = false) {
    const bonded = bondedOnly ? 'totalBondedEscrow_isNull: false' : ''
    const day = [bonded, after && `date_gte: "${after}T00:00:00.000Z"`, before && `date_lte: "${before}T00:00:00.000Z"`].filter(Boolean)
    const prior = after
        ? priorAfter
            ? `prior: dailyStats(where: {${bonded} date_gte: "${priorAfter}T00:00:00.000Z", date_lt: "${after}T00:00:00.000Z"}, orderBy: date_ASC) { ${DAILY_FIELDS} }
               priorClose: dailyStats(where: {${bonded} date_lt: "${priorAfter}T00:00:00.000Z"}, orderBy: date_DESC, limit: 1) { ${DAILY_FIELDS} }`
            : `prior: dailyStats(where: {${bonded} date_lt: "${after}T00:00:00.000Z"}, orderBy: date_DESC, limit: 2) { ${DAILY_FIELDS} }`
        : ''
    return gql<{days: DailyRow[]; prior?: DailyRow[]; priorClose?: DailyRow[]}>(
        `query {
            days: dailyStats(${clause(day)}orderBy: date_DESC) { ${DAILY_FIELDS} }
            ${prior}
        }`
    )
}

export async function genesisIssuance(): Promise<bigint | null> {
    const {blocks} = await gql<{blocks: {issuanceTotal: string}[]}>(`query { blocks(where: {height_eq: 0}, limit: 1) { issuanceTotal } }`)
    return blocks[0] ? BigInt(blocks[0].issuanceTotal) : null
}

export function chartOverview(until: string) {
    const bound = [until && `date_lte: "${until}T00:00:00.000Z"`].filter(Boolean)
    return gql<{recent: DailyRow[]; earliest: {id: string}[]}>(
        `query {
            recent: dailyStats(${clause(bound)}orderBy: date_DESC, limit: 31) { ${DAILY_FIELDS} }
            earliest: dailyStats(orderBy: date_ASC, limit: 1) { id }
        }`
    )
}

export async function minedRewardsTotal(): Promise<bigint> {
    const {dailyStats} = await gql<{dailyStats: {rewards: string}[]}>(`query { dailyStats(orderBy: date_ASC) { rewards } }`)
    return dailyStats.reduce((sum, d) => sum + BigInt(d.rewards), 0n)
}

export async function issuanceHistory(): Promise<{days: {id: string; tsFirst: string; tsLast: string; blocks: number; issuanceTotal: string}[]; height: number | null}> {
    const {dailyStats} = await gql<{dailyStats: {id: string; tsFirst: string; tsLast: string; blocks: number; issuanceTotal: string}[]}>(
        `query { dailyStats(orderBy: date_ASC) { id tsFirst tsLast blocks issuanceTotal } }`
    )
    const lastTs = dailyStats.at(-1)?.tsLast
    if (!lastTs) return {days: dailyStats, height: null}
    const {blocks} = await gql<{blocks: {height: number}[]}>(
        `query ($ts: [DateTime!]) { blocks(where: {timestamp_in: $ts}, orderBy: height_DESC, limit: 1) { height } }`,
        {ts: [lastTs]}
    )
    return {days: dailyStats, height: blocks[0]?.height ?? null}
}

export interface SearchReferendumHit {
    index: number
    title: string | null
    description: string | null
    status: string
    decidingSince: number | null
    confirmingSince: number | null
    inQueue: boolean | null
    timeline: unknown
    track: {id: string; name: string}
}

export interface SearchBountyHit {
    index: number
    description: string | null
    value: string
    status: string
}

export interface SearchAccountHit extends AccountRef {
    identityBio?: string | null
    identityWeb?: string | null
    identityEmail?: string | null
    identityGithub?: string | null
    identityMatrix?: string | null
    identityX?: string | null
    identityTelegram?: string | null
    identityDiscord?: string | null
    evmAddress?: string | null
}

const SEARCH_ACCOUNT_FIELDS = `${ACCOUNT_REF} identityBio identityWeb identityEmail identityGithub identityMatrix identityX identityTelegram identityDiscord evmAddress`
const SEARCH_REFERENDUM_FIELDS = 'index title description status decidingSince confirmingSince inQueue timeline track { id name }'
const SEARCH_BOUNTY_FIELDS = 'index description value status'
const SEARCH_CHILD_BOUNTY_FIELDS = 'id childIndex description value status parent { index description }'

export interface SearchExtrinsicHit {
    id: string
    indexInBlock: number
    pallet: string
    method: string
    success: boolean
    block: {height: number}
}

export interface SearchEventHit {
    id: string
    indexInBlock: number
    pallet: string
    method: string
    phase: string
    block: {height: number}
}

export interface SearchChildBountyHit {
    id: string
    childIndex: number
    description: string | null
    value: string
    status: string
    parent: {index: number; description: string | null}
}

export interface SearchBlockHit {
    height: number
    hash: string
    evmHash?: string | null
    workHash?: string | null
    nonce?: string | null
}

export interface SearchPreimageHit {
    id: string
    hash: string
    status: string
    title: string | null
    kind: string | null
}

export interface SearchScheduledTaskHit {
    id: string
    when: number
    index: number
    status: string
    callPallet: string | null
    callMethod: string | null
    referendum: {index: number} | null
}

export interface SearchRuntimeCodeHit {
    id: string
    specName: string | null
    specVersion: number | null
    referenda: {index: number; title: string | null}[]
}

export interface SearchRuntimeVersionHit {
    specVersion: number
    specName: string
    firstBlock: number
}

export interface SearchTrackHit {
    id: string
    index: number
    name: string
    maxSpend: string | null
}

export interface SearchSessionHit {
    index: number
    startBlock: number
    endBlock: number | null
    validatorCount: number
}

export interface SearchRegistrarHit {
    index: number
    retiredAt: number | null
    account: AccountRef | null
}

export interface SearchSpendHit {
    id: string
    amount: string
    status: string
    referendum: {index: number} | null
}

export interface SearchUsernameHit {
    id: string
    status: string
    primary: boolean
    owner: SearchAccountHit
}

export interface SearchUsernameAuthorityHit {
    id: string
    usernameCount: number
}

export interface SearchMultisigOpHit {
    id: string
    status: string
    threshold: number
    approvals: string[]
    call: {pallet: string; method: string} | null
}

export interface SearchEvmTxHit {
    id: string
    success: boolean
    block: {height: number}
    inputSelector?: string | null
}

export function searchLookups(hex66: string) {
    return gql<{
        byHash: SearchBlockHit[]
        ext: SearchExtrinsicHit[]
        extCount: {totalCount: number}
        evm: SearchEvmTxHit[]
        proposalRefs: SearchReferendumHit[]
        textActions: {referendum: SearchReferendumHit}[]
        multisigs: {id: string; multisig: AccountRef}[]
        preimages: SearchPreimageHit[]
        tasks: SearchScheduledTaskHit[]
        runtimeCode: SearchRuntimeCodeHit | null
        logContracts: {address: string}[]
        acc: SearchAccountHit | null
    }>(
        `query ($h: String!) {
            byHash: blocks(where: {OR: [{hash_eq: $h}, {evmHash_eq: $h}, {workHash_eq: $h}, {nonce_eq: $h}]}, orderBy: height_DESC, limit: 5) { height hash evmHash workHash nonce }
            ext: extrinsics(where: {hash_eq: $h}, orderBy: id_DESC, limit: 5) { id indexInBlock pallet method success block { height } }
            extCount: extrinsicsConnection(where: {hash_eq: $h}, orderBy: id_ASC) { totalCount }
            evm: evmTransactions(where: {id_eq: $h}, limit: 1) { id success block { height } inputSelector }
            proposalRefs: referendums(where: {proposalHash_eq: $h}, orderBy: index_DESC, limit: 100) { ${SEARCH_REFERENDUM_FIELDS} }
            textActions: metadataActions(where: {hash_eq: $h}, orderBy: id_DESC, limit: 100) { referendum { ${SEARCH_REFERENDUM_FIELDS} } }
            multisigs: multisigOps(where: {callHash_eq: $h}, orderBy: [createdBlock_DESC, id_DESC], limit: 100) { id multisig { ${ACCOUNT_REF} } }
            preimages: preimages(where: {hash_eq: $h}, orderBy: id_DESC, limit: 1) { id hash status title kind }
            tasks: scheduledTasks(where: {OR: [{name_eq: $h}, {callHash_eq: $h}]}, orderBy: [when_DESC, id_DESC], limit: 20) { id when index status callPallet callMethod referendum { index } }
            runtimeCode: runtimeCodeById(id: $h) { id specName specVersion referenda(orderBy: index_DESC, limit: 5) { index title } }
            logContracts: evmLogs(where: {topic0_eq: $h}, orderBy: id_DESC, limit: 25) { address }
            acc: accountById(id: $h) { ${SEARCH_ACCOUNT_FIELDS} }
        }`,
        {h: hex66}
    )
}

export function searchByNumber(n: number) {
    return gql<{
        blocks: {height: number; hash: string}[]
        referendums: SearchReferendumHit[]
        bounties: SearchBountyHit[]
        runtimeVersions: SearchRuntimeVersionHit[]
        tracks: SearchTrackHit[]
        sessions: SearchSessionHit[]
        registrars: SearchRegistrarHit[]
        spends: SearchSpendHit[]
    }>(
        `query ($n: Int!, $localId: String!, $spendId: String!) {
            blocks(where: {height_eq: $n}, limit: 1) { height hash }
            referendums(where: {index_eq: $n}, limit: 1) { ${SEARCH_REFERENDUM_FIELDS} }
            bounties(where: {index_eq: $n}, limit: 1) { ${SEARCH_BOUNTY_FIELDS} }
            runtimeVersions(where: {specVersion_eq: $n}, limit: 1) { specVersion specName firstBlock }
            tracks(where: {index_eq: $n}, limit: 1) { id index name maxSpend }
            sessions(where: {index_eq: $n}, limit: 1) { index startBlock endBlock validatorCount }
            registrars(where: {index_eq: $n}, limit: 1) { index retiredAt account { ${ACCOUNT_REF} } }
            spends: treasurySpends(where: {id_in: [$localId, $spendId]}, orderBy: id_ASC, limit: 2) { id amount status referendum { index } }
        }`,
        {n, localId: `local-${n}`, spendId: `spend-${n}`}
    )
}

export function searchBlockByHeight(height: number) {
    return gql<{blocks: {height: number; hash: string}[]}>(
        `query ($h: Int!) {
            blocks(where: {height_eq: $h}, limit: 1) { height hash }
        }`,
        {h: height}
    ).then(r => r.blocks[0] ?? null)
}

export function searchExtrinsicAt(height: number, index: number) {
    return gql<{extrinsics: SearchExtrinsicHit[]}>(
        `query ($h: Int!, $i: Int!) {
            extrinsics(where: {blockHeight_eq: $h, indexInBlock_eq: $i}, limit: 1) { id indexInBlock pallet method success block { height } }
        }`,
        {h: height, i: index}
    ).then(r => r.extrinsics[0] ?? null)
}

export function searchEventAt(height: number, index: number) {
    return gql<{events: SearchEventHit[]}>(
        `query ($h: Int!, $i: Int!) {
            events(where: {blockHeight_eq: $h, indexInBlock_eq: $i}, limit: 1) { id indexInBlock pallet method phase block { height } }
        }`,
        {h: height, i: index}
    ).then(r => r.events[0] ?? null)
}

export function searchHeightIndex(height: number, index: number) {
    return gql<{
        extrinsics: SearchExtrinsicHit[]
        events: SearchEventHit[]
        childBountyById: SearchChildBountyHit | null
    }>(
        `query ($h: Int!, $i: Int!, $childId: String!) {
            extrinsics(where: {blockHeight_eq: $h, indexInBlock_eq: $i}, limit: 1) { id indexInBlock pallet method success block { height } }
            events(where: {blockHeight_eq: $h, indexInBlock_eq: $i}, limit: 1) { id indexInBlock pallet method phase block { height } }
            childBountyById(id: $childId) { ${SEARCH_CHILD_BOUNTY_FIELDS} }
        }`,
        {h: height, i: index, childId: `${height}-${index}`}
    )
}

export function searchChildBountyById(parent: number, child: number) {
    return gql<{childBountyById: SearchChildBountyHit | null}>(
        `query ($id: String!) {
            childBountyById(id: $id) { ${SEARCH_CHILD_BOUNTY_FIELDS} }
        }`,
        {id: `${parent}-${child}`}
    ).then(r => r.childBountyById)
}

export function searchTrackByIndex(index: number) {
    return gql<{tracks: SearchTrackHit[]}>(
        `query ($i: Int!) {
            tracks(where: {index_eq: $i}, limit: 1) { id index name maxSpend }
        }`,
        {i: index}
    ).then(r => r.tracks[0] ?? null)
}

export function searchRuntimeBySpec(specVersion: number) {
    return gql<{runtimeVersions: SearchRuntimeVersionHit[]}>(
        `query ($s: Int!) {
            runtimeVersions(where: {specVersion_eq: $s}, limit: 1) { specVersion specName firstBlock }
        }`,
        {s: specVersion}
    ).then(r => r.runtimeVersions[0] ?? null)
}

export function searchSessionByIndex(index: number) {
    return gql<{sessions: SearchSessionHit[]}>(
        `query ($i: Int!) {
            sessions(where: {index_eq: $i}, limit: 1) { index startBlock endBlock validatorCount }
        }`,
        {i: index}
    ).then(r => r.sessions[0] ?? null)
}

export function searchRegistrarByIndex(index: number) {
    return gql<{registrars: SearchRegistrarHit[]}>(
        `query ($i: Int!) {
            registrars(where: {index_eq: $i}, limit: 1) { index retiredAt account { ${ACCOUNT_REF} } }
        }`,
        {i: index}
    ).then(r => r.registrars[0] ?? null)
}

export function searchSpendsByIndex(index: number, family: 'local' | 'spend' | null) {
    const ids = family === 'local' ? [`local-${index}`] : family === 'spend' ? [`spend-${index}`] : [`local-${index}`, `spend-${index}`]
    return gql<{treasurySpends: SearchSpendHit[]}>(
        `query ($ids: [String!]!) {
            treasurySpends(where: {id_in: $ids}, orderBy: id_ASC, limit: 2) { id amount status referendum { index } }
        }`,
        {ids}
    ).then(r => r.treasurySpends)
}

export function searchMultisigOpById(id: string) {
    return gql<{multisigOpById: SearchMultisigOpHit | null}>(
        `query ($id: String!) {
            multisigOpById(id: $id) { id status threshold approvals call { pallet method } }
        }`,
        {id}
    ).then(r => r.multisigOpById)
}

export function searchReferendumByIndex(index: number) {
    return gql<{referendums: SearchReferendumHit[]}>(
        `query ($i: Int!) {
            referendums(where: {index_eq: $i}, limit: 1) { ${SEARCH_REFERENDUM_FIELDS} }
        }`,
        {i: index}
    ).then(r => r.referendums[0] ?? null)
}

export function searchBountyByIndex(index: number) {
    return gql<{bounties: SearchBountyHit[]}>(
        `query ($i: Int!) {
            bounties(where: {index_eq: $i}, limit: 1) { ${SEARCH_BOUNTY_FIELDS} }
        }`,
        {i: index}
    ).then(r => r.bounties[0] ?? null)
}

export function searchEvmAddress(address: string) {
    return gql<{
        tokens: TokenHit[]
        nftCollections: NftCollectionHit[]
        evmAddresses: {id: string; isContract: boolean}[]
        accounts: SearchAccountHit[]
        pairs: TokenHit[]
    }>(
        `query ($a: String!) {
            tokens(where: {id_eq: $a}, limit: 1) { id name symbol ${PAIR_FIELDS} }
            nftCollections(where: {id_eq: $a}, limit: 1) { id standard name symbol }
            evmAddresses(where: {id_eq: $a}, limit: 1) { id isContract }
            accounts(where: {evmAddress_eq: $a}, orderBy: id_ASC, limit: 5) { ${SEARCH_ACCOUNT_FIELDS} }
            pairs: tokens(where: {OR: [{token0_eq: $a}, {token1_eq: $a}]}, orderBy: ${TOKEN_ORDER}, limit: 5) { id name symbol ${PAIR_FIELDS} }
        }`,
        {a: address}
    )
}

export function searchAccountById(hex66: string) {
    return gql<{accountById: SearchAccountHit | null}>(
        `query ($id: String!) {
            accountById(id: $id) { ${SEARCH_ACCOUNT_FIELDS} }
        }`,
        {id: hex66}
    ).then(r => r.accountById)
}

export function searchSelector(selector: string, page: Slice) {
    return gql<{
        evmTransactions: SearchEvmTxHit[]
        conn: {totalCount: number}
    }>(
        `query ($sel: String!, $limit: Int!, $offset: Int!) {
            evmTransactions(where: {inputSelector_eq: $sel}, orderBy: [timestamp_DESC, txIndex_DESC], limit: $limit, offset: $offset) { id success block { height } inputSelector }
            conn: evmTransactionsConnection(where: {inputSelector_eq: $sel}, orderBy: id_ASC) { totalCount }
        }`,
        {sel: selector, limit: page.limit, offset: page.offset}
    )
}

export async function searchHexPrefix(prefix: string, next: string, page: Slice) {
    const base = await gql<{
        tokens: TokenHit[]
        tokenCount: {totalCount: number}
        nftCollectionCount: {totalCount: number}
        evmAddresses: {id: string; isContract: boolean}[]
        evmAddressCount: {totalCount: number}
        accounts: SearchAccountHit[]
        accountCount: {totalCount: number}
        evmTransactions: SearchEvmTxHit[]
        evmTxCount: {totalCount: number}
        preimages: SearchPreimageHit[]
        preimageCount: {totalCount: number}
        blocks: SearchBlockHit[]
        extrinsics: SearchExtrinsicHit[]
    }>(
        `query ($p: String!, $n: String!, $limit: Int!, $offset: Int!) {
            tokens(where: {id_gte: $p, id_lt: $n}, orderBy: ${TOKEN_ORDER}, limit: $limit, offset: $offset) { id name symbol ${PAIR_FIELDS} }
            tokenCount: tokensConnection(where: {id_gte: $p, id_lt: $n}, orderBy: id_ASC) { totalCount }
            nftCollectionCount: nftCollectionsConnection(where: {id_gte: $p, id_lt: $n}, orderBy: id_ASC) { totalCount }
            evmAddresses(where: {id_gte: $p, id_lt: $n}, orderBy: id_ASC, limit: $limit, offset: $offset) { id isContract }
            evmAddressCount: evmAddressesConnection(where: {id_gte: $p, id_lt: $n}, orderBy: id_ASC) { totalCount }
            accounts(where: {OR: [{id_gte: $p, id_lt: $n}, {evmAddress_gte: $p, evmAddress_lt: $n}]}, orderBy: id_ASC, limit: $limit, offset: $offset) { ${SEARCH_ACCOUNT_FIELDS} }
            accountCount: accountsConnection(where: {OR: [{id_gte: $p, id_lt: $n}, {evmAddress_gte: $p, evmAddress_lt: $n}]}, orderBy: id_ASC) { totalCount }
            evmTransactions(where: {id_gte: $p, id_lt: $n}, orderBy: id_DESC, limit: $limit, offset: $offset) { id success block { height } inputSelector }
            evmTxCount: evmTransactionsConnection(where: {id_gte: $p, id_lt: $n}, orderBy: id_ASC) { totalCount }
            preimages(where: {hash_gte: $p, hash_lt: $n}, orderBy: id_DESC, limit: $limit, offset: $offset) { id hash status title kind }
            preimageCount: preimagesConnection(where: {hash_gte: $p, hash_lt: $n}, orderBy: id_ASC) { totalCount }
            blocks(where: {OR: [{hash_gte: $p, hash_lt: $n}, {evmHash_gte: $p, evmHash_lt: $n}, {workHash_gte: $p, workHash_lt: $n}]}, orderBy: height_DESC, limit: $limit, offset: $offset) { height hash evmHash workHash }
            extrinsics(where: {hash_gte: $p, hash_lt: $n}, orderBy: id_DESC, limit: $limit, offset: $offset) { id indexInBlock pallet method success block { height } }
        }`,
        {p: prefix, n: next, limit: page.limit, offset: page.offset}
    )
    const nftLimit = page.limit - base.tokens.length
    const nftOffset = Math.max(0, page.offset - base.tokenCount.totalCount)
    const nftCollections =
        base.nftCollectionCount.totalCount > 0 && nftLimit > 0 && nftOffset < base.nftCollectionCount.totalCount
            ? (
                  await gql<{nftCollections: NftCollectionHit[]}>(
                      `query ($p: String!, $n: String!, $limit: Int!, $offset: Int!) {
                          nftCollections(where: {id_gte: $p, id_lt: $n}, orderBy: ${NFT_COLLECTION_ORDER}, limit: $limit, offset: $offset) { id standard name symbol }
                      }`,
                      {p: prefix, n: next, limit: nftLimit, offset: nftOffset}
                  )
              ).nftCollections
            : []
    return {...base, nftCollections}
}

export function addressAssetKinds(address: string) {
    return gql<{tokens: {id: string}[]; nftCollections: {id: string}[]}>(
        `query ($a: String!) {
            tokens(where: {id_eq: $a}, limit: 1) { id }
            nftCollections(where: {id_eq: $a}, limit: 1) { id }
        }`,
        {a: address}
    ).then(r => ({token: r.tokens.length > 0, nft: r.nftCollections.length > 0}))
}

export interface TokenHit extends TokenPair {
    id: string
    name: string | null
    symbol: string | null
}

export interface NftCollectionHit {
    id: string
    standard: string
    name: string | null
    symbol: string | null
}

// accounts sort by the name they show, their own display, else their super's
// display and sub name, else their username
const LABEL_ORDER = '[identityDisplay_ASC_NULLS_LAST, identitySuper_identityDisplay_ASC_NULLS_LAST, identitySubName_ASC_NULLS_LAST, username_ASC_NULLS_LAST, id_ASC]'

const ACCOUNT_NAME_FIELDS = [
    'identityDisplay',
    'identitySubName',
    'username',
    'identityBio',
    'identityWeb',
    'identityEmail',
    'identityGithub',
    'identityMatrix',
    'identityX',
    'identityTelegram',
    'identityDiscord',
] as const

const notContains = (field: string, v: string) => `{OR: [{${field}_isNull: true}, {${field}_not_containsInsensitive: ${v}}]}`
const notSuperContains = (v: string) =>
    `{OR: [{identitySuper_isNull: true}, {identitySuper: {identityDisplay_isNull: true}}, {identitySuper: {identityDisplay_not_containsInsensitive: ${v}}}]}`

export async function searchNames(q: string, page: Slice) {
    const subSplit = splitSubIdentityQuery(q)
    const account = subSplit
        ? `{OR: [{identityDisplay_containsInsensitive: $q}, {identitySubName_containsInsensitive: $q}, {identitySuper: {identityDisplay_containsInsensitive: $q}}, {AND: [{identitySuper: {identityDisplay_containsInsensitive: $super}}, {identitySubName_containsInsensitive: $sub}]}, {username_containsInsensitive: $q}, {identityBio_containsInsensitive: $q}, {identityWeb_containsInsensitive: $q}, {identityEmail_containsInsensitive: $q}, {identityGithub_containsInsensitive: $q}, {identityMatrix_containsInsensitive: $q}, {identityX_containsInsensitive: $q}, {identityTelegram_containsInsensitive: $q}, {identityDiscord_containsInsensitive: $q}]}`
        : nameMatch('$q')
    const accountNotMatched = [
        ...ACCOUNT_NAME_FIELDS.map(f => notContains(f, '$q')),
        notSuperContains('$q'),
        ...(subSplit ? [`{OR: [${notSuperContains('$super')}, ${notContains('identitySubName', '$sub')}]}`] : []),
    ]
    const extraUsername = `{id_containsInsensitive: $q, primary_eq: false, owner: {AND: [${accountNotMatched.join(', ')}]}}`
    const token = '{OR: [{symbol_containsInsensitive: $q}, {name_containsInsensitive: $q}, {token0Symbol_containsInsensitive: $q}, {token1Symbol_containsInsensitive: $q}]}'
    const nft = '{OR: [{symbol_containsInsensitive: $q}, {name_containsInsensitive: $q}]}'
    const referendum = '{OR: [{title_containsInsensitive: $q}, {description_containsInsensitive: $q}, {proposalPallet_containsInsensitive: $q}, {proposalMethod_containsInsensitive: $q}]}'
    const bounty = '{description_containsInsensitive: $q}'
    const kindQ = q.replace(/\s+/g, '.')
    const kindWhere = kindQ !== q ? '{OR: [{id_containsInsensitive: $q}, {id_containsInsensitive: $kindQ}]}' : '{id_containsInsensitive: $q}'
    const trackQ = q.replace(/\s+/g, '_')
    const trackWhere = trackQ !== q ? '{OR: [{name_containsInsensitive: $q}, {name_containsInsensitive: $trackQ}]}' : '{name_containsInsensitive: $q}'
    const suffixQ = q.startsWith('.') ? q.slice(1) : q
    const extraVars = [
        subSplit && '$super: String!, $sub: String!',
        kindQ !== q && '$kindQ: String!',
        trackQ !== q && '$trackQ: String!',
        suffixQ && '$suffixQ: String!',
    ]
        .filter(Boolean)
        .join(', ')
    const vars: Record<string, unknown> = {
        q,
        limit: page.limit,
        offset: page.offset,
        ...(subSplit && {super: subSplit.superPart, sub: subSplit.subPart}),
        ...(kindQ !== q && {kindQ}),
        ...(trackQ !== q && {trackQ}),
        ...(suffixQ && {suffixQ}),
    }
    const base = await gql<{
        accounts: SearchAccountHit[]
        accountCount: {totalCount: number}
        usernameCount: {totalCount: number}
        usernameAuthorities?: SearchUsernameAuthorityHit[]
        tokens: TokenHit[]
        tokenCount: {totalCount: number}
        nftCollectionCount: {totalCount: number}
        referendums: SearchReferendumHit[]
        referendumCount: {totalCount: number}
        bounties: SearchBountyHit[]
        bountyCount: {totalCount: number}
        childBountyCount: {totalCount: number}
        preimages: SearchPreimageHit[]
        preimageCount: {totalCount: number}
        callKinds: KindRef[]
        callKindCount: {totalCount: number}
        eventKinds: KindRef[]
        eventKindCount: {totalCount: number}
        tracks: SearchTrackHit[]
        runtimeVersions: SearchRuntimeVersionHit[]
    }>(
        `query ($q: String!, $limit: Int!, $offset: Int!${extraVars ? `, ${extraVars}` : ''}) {
            accounts(where: ${account}, orderBy: ${LABEL_ORDER}, limit: $limit, offset: $offset) { ${SEARCH_ACCOUNT_FIELDS} }
            accountCount: accountsConnection(where: ${account}, orderBy: id_ASC) { totalCount }
            usernameCount: usernamesConnection(where: ${extraUsername}, orderBy: id_ASC) { totalCount }
            ${suffixQ ? 'usernameAuthorities(where: {id_containsInsensitive: $suffixQ}, orderBy: id_ASC, limit: 10) { id usernameCount }' : ''}
            tokens(where: ${token}, orderBy: ${TOKEN_ORDER}, limit: $limit, offset: $offset) { id name symbol ${PAIR_FIELDS} }
            tokenCount: tokensConnection(where: ${token}, orderBy: id_ASC) { totalCount }
            nftCollectionCount: nftCollectionsConnection(where: ${nft}, orderBy: id_ASC) { totalCount }
            referendums(where: ${referendum}, orderBy: index_DESC, limit: $limit, offset: $offset) { ${SEARCH_REFERENDUM_FIELDS} }
            referendumCount: referendumsConnection(where: ${referendum}, orderBy: id_ASC) { totalCount }
            bounties(where: ${bounty}, orderBy: index_DESC, limit: $limit, offset: $offset) { ${SEARCH_BOUNTY_FIELDS} }
            bountyCount: bountiesConnection(where: ${bounty}, orderBy: id_ASC) { totalCount }
            childBountyCount: childBountiesConnection(where: ${bounty}, orderBy: id_ASC) { totalCount }
            preimages(where: {title_containsInsensitive: $q}, orderBy: id_DESC, limit: $limit, offset: $offset) { id hash status title kind }
            preimageCount: preimagesConnection(where: {title_containsInsensitive: $q}, orderBy: id_ASC) { totalCount }
            callKinds(where: ${kindWhere}, orderBy: id_ASC, limit: $limit, offset: $offset) { id pallet method }
            callKindCount: callKindsConnection(where: ${kindWhere}, orderBy: id_ASC) { totalCount }
            eventKinds(where: ${kindWhere}, orderBy: id_ASC, limit: $limit, offset: $offset) { id pallet method }
            eventKindCount: eventKindsConnection(where: ${kindWhere}, orderBy: id_ASC) { totalCount }
            tracks(where: ${trackWhere}, orderBy: index_ASC, limit: 20) { id index name maxSpend }
            runtimeVersions(where: {specName_containsInsensitive: $q}, orderBy: specVersion_DESC, limit: 10) { specVersion specName firstBlock }
        }`,
        vars
    )
    const usernameLimit = page.limit - base.accounts.length
    const usernameOffset = Math.max(0, page.offset - base.accountCount.totalCount)
    const nftLimit = page.limit - base.tokens.length
    const nftOffset = Math.max(0, page.offset - base.tokenCount.totalCount)
    const childLimit = page.limit - base.bounties.length
    const childOffset = Math.max(0, page.offset - base.bountyCount.totalCount)
    const [usernames, nftCollections, childBounties] = await Promise.all([
        base.usernameCount.totalCount > 0 && usernameLimit > 0 && usernameOffset < base.usernameCount.totalCount
            ? gql<{usernames: SearchUsernameHit[]}>(
                  `query ($q: String!, $limit: Int!, $offset: Int!${subSplit ? ', $super: String!, $sub: String!' : ''}) {
                      usernames(where: ${extraUsername}, orderBy: id_ASC, limit: $limit, offset: $offset) { id status primary owner { ${SEARCH_ACCOUNT_FIELDS} } }
                  }`,
                  {q, limit: usernameLimit, offset: usernameOffset, ...(subSplit && {super: subSplit.superPart, sub: subSplit.subPart})}
              ).then(r => r.usernames)
            : Promise.resolve<SearchUsernameHit[]>([]),
        base.nftCollectionCount.totalCount > 0 && nftLimit > 0 && nftOffset < base.nftCollectionCount.totalCount
            ? gql<{nftCollections: NftCollectionHit[]}>(
                  `query ($q: String!, $limit: Int!, $offset: Int!) {
                      nftCollections(where: ${nft}, orderBy: ${NFT_COLLECTION_ORDER}, limit: $limit, offset: $offset) { id standard name symbol }
                  }`,
                  {q, limit: nftLimit, offset: nftOffset}
              ).then(r => r.nftCollections)
            : Promise.resolve<NftCollectionHit[]>([]),
        base.childBountyCount.totalCount > 0 && childLimit > 0 && childOffset < base.childBountyCount.totalCount
            ? gql<{childBounties: SearchChildBountyHit[]}>(
                  `query ($q: String!, $limit: Int!, $offset: Int!) {
                      childBounties(where: ${bounty}, orderBy: [parent_index_DESC, childIndex_DESC], limit: $limit, offset: $offset) { ${SEARCH_CHILD_BOUNTY_FIELDS} }
                  }`,
                  {q, limit: childLimit, offset: childOffset}
              ).then(r => r.childBounties)
            : Promise.resolve<SearchChildBountyHit[]>([]),
    ])
    return {...base, usernames, usernameAuthorities: base.usernameAuthorities ?? [], nftCollections, childBounties}
}

export interface SupplyData {
    chainInfos: {decimals: number}[]
    blocks: {issuanceTotal: string; issuanceInactive: string}[]
    dailyStats: {issuanceTransferable: string; issuanceInactive: string}[]
}

export function supplyData() {
    return gql<SupplyData>(
        `query {
            chainInfos(limit: 1) { decimals }
            blocks(orderBy: height_DESC, limit: 1) { issuanceTotal issuanceInactive }
            dailyStats(orderBy: date_DESC, limit: 1) { issuanceTransferable issuanceInactive }
        }`
    )
}

export interface AccountMetaRow extends AccountRef {
    balance: string
    minedBlocks: number
}

export function accountMeta(idHex: string) {
    return gql<{accountById: AccountMetaRow | null}>(
        `query ($id: String!) {
            accountById(id: $id) { ${ACCOUNT_REF} balance minedBlocks }
        }`,
        {id: idHex}
    )
}

export interface EvmAddressMetaData {
    evmAddress: {id: string; isContract: boolean; txCount: number} | null
    contract: {id: string; calls: number} | null
    asToken: ({id: string; name: string | null; symbol: string | null} & TokenPair) | null
    asNft: {id: string; standard: string; name: string | null; symbol: string | null} | null
    mapped: {id: string; balance: string}[]
    fallback: {id: string; balance: string} | null
}

export function evmAddressMeta(address: string, fallbackAccount: string) {
    return gql<EvmAddressMetaData>(
        `query ($a: String!, $fallback: String!) {
            evmAddress: evmAddressById(id: $a) { id isContract txCount }
            contract: contractById(id: $a) { id calls }
            asToken: tokenById(id: $a) { id name symbol ${PAIR_FIELDS} }
            asNft: nftCollectionById(id: $a) { id standard name symbol }
            mapped: accounts(where: {evmAddress_eq: $a}, limit: 1) { id balance }
            fallback: accountById(id: $fallback) { id balance }
        }`,
        {a: address, fallback: fallbackAccount}
    )
}

export interface BlockMetaRow {
    height: number
    hash: string
    timestamp: string | null
    finalized: boolean
    extrinsicCount: number
    eventCount: number
    author: AccountRef | null
}

export function blockMeta(idOrHash: string) {
    const byHeight = /^\d+$/.test(idOrHash)
    const where = byHeight ? '{height_eq: $height}' : '{OR: [{hash_eq: $hash}, {evmHash_eq: $hash}]}'
    return gql<{blocks: BlockMetaRow[]}>(
        `query (${byHeight ? '$height: Int!' : '$hash: String!'}) {
            blocks(where: ${where}, limit: 1) { height hash timestamp finalized extrinsicCount eventCount author { ${ACCOUNT_REF} } }
        }`,
        byHeight ? {height: Number(idOrHash)} : {hash: idOrHash.toLowerCase()}
    )
}

export interface ExtrinsicMetaRow {
    id: string
    indexInBlock: number
    pallet: string
    method: string
    success: boolean
    fee: string | null
    tip: string | null
    block: {height: number; timestamp: string | null}
    signer: AccountRef | null
}

const EXTRINSIC_META_FIELDS = `id indexInBlock pallet method success fee tip block { height timestamp } signer { ${ACCOUNT_REF} }`

export function extrinsicMeta(height: number, index: number) {
    return gql<{extrinsics: ExtrinsicMetaRow[]}>(
        `query ($height: Int!, $index: Int!) {
            extrinsics(where: {blockHeight_eq: $height, indexInBlock_eq: $index}, limit: 1) { ${EXTRINSIC_META_FIELDS} }
        }`,
        {height, index}
    )
}

export function extrinsicHashMeta(hash: string) {
    return gql<{extrinsics: ExtrinsicMetaRow[]; conn: {totalCount: number}}>(
        `query ($h: String!) {
            extrinsics(where: {hash_eq: $h}, orderBy: id_ASC, limit: 1) { ${EXTRINSIC_META_FIELDS} }
            conn: extrinsicsConnection(where: {hash_eq: $h}, orderBy: id_ASC) { totalCount }
        }`,
        {h: hash.toLowerCase()}
    )
}

export interface EventMetaRow {
    indexInBlock: number
    pallet: string
    method: string
    phase: string
    block: {height: number; timestamp: string | null}
    extrinsic: {id: string} | null
}

export function eventMeta(height: number, index: number) {
    return gql<{events: EventMetaRow[]}>(
        `query ($height: Int!, $index: Int!) {
            events(where: {blockHeight_eq: $height, indexInBlock_eq: $index}, limit: 1) { indexInBlock pallet method phase block { height timestamp } extrinsic { id } }
        }`,
        {height, index}
    )
}

export interface EvmTxMetaRow {
    id: string
    from: string
    to: string | null
    contractAddress: string | null
    value: string
    success: boolean
    timestamp: string
    block: {height: number}
}

export function evmTxMeta(hash: string) {
    return gql<{evmTransactionById: EvmTxMetaRow | null}>(
        `query ($hash: String!) {
            evmTransactionById(id: $hash) { id from to contractAddress value success timestamp block { height } }
        }`,
        {hash: hash.toLowerCase()}
    )
}

export interface ReferendumMetaRow extends RefPhaseFields {
    index: number
    title: string | null
    description: string | null
    track: {id: string; name: string}
    proposalPallet: string | null
    proposalMethod: string | null
    proposalAmount: string | null
}

export function referendumMeta(index: number) {
    return gql<{referendums: ReferendumMetaRow[]}>(
        `query ($index: Int!) {
            referendums(where: {index_eq: $index}, limit: 1) {
                index title description status decidingSince confirmingSince inQueue timeline
                track { id name }
                proposalPallet proposalMethod proposalAmount
            }
        }`,
        {index}
    )
}

export interface BountyMetaRow {
    index: number
    description: string | null
    status: string
    value: string
}

export function bountyMeta(index: number) {
    return gql<{bounties: BountyMetaRow[]}>(
        `query ($index: Int!) {
            bounties(where: {index_eq: $index}, limit: 1) { index description status value }
        }`,
        {index}
    )
}

export interface TokenMetaRow extends TokenPair {
    id: string
    name: string | null
    symbol: string | null
    decimals: number | null
    totalSupply: string | null
    holderCount: number
    transferCount: number
}

export function tokenMeta(address: string) {
    return gql<{tokenById: TokenMetaRow | null}>(
        `query ($id: String!) {
            tokenById(id: $id) { id name symbol decimals totalSupply holderCount transferCount ${PAIR_FIELDS} }
        }`,
        {id: address}
    )
}

export interface NftCollectionMetaRow {
    id: string
    standard: string
    name: string | null
    symbol: string | null
    tokenCount: number
    holderCount: number
    transferCount: number
}

export function nftCollectionMeta(address: string) {
    return gql<{nftCollectionById: NftCollectionMetaRow | null}>(
        `query ($id: String!) {
            nftCollectionById(id: $id) { id standard name symbol tokenCount holderCount transferCount }
        }`,
        {id: address}
    )
}

export interface NftItemMetaData {
    nftCollectionById: {id: string; standard: string; name: string | null; symbol: string | null} | null
    nftTokenById: {tokenId: string; owner: string | null; totalSupply: string | null; holderCount: number; transferCount: number} | null
}

export function nftItemMeta(address: string, tokenId: string) {
    return gql<NftItemMetaData>(
        `query ($col: String!, $itemId: String!) {
            nftCollectionById(id: $col) { id standard name symbol }
            nftTokenById(id: $itemId) { tokenId owner totalSupply holderCount transferCount }
        }`,
        {col: address, itemId: `${address}-${tokenId}`}
    )
}

export interface FeedReferendumRow {
    id: string
    index: number
    title: string | null
    description: string | null
    status: string
    proposalPallet: string | null
    proposalMethod: string | null
    proposalAmount: string | null
    proposalPayouts: number | null
    track: {id: string; index: number; name: string}
    submitter: AccountRef | null
    timeline: unknown
}

export interface FeedTrackInfo {
    id: string
    index: number
    name: string
}

const FEED_REFERENDUM_FIELDS = `id index title description status proposalPallet proposalMethod proposalAmount proposalPayouts track { id index name } submitter { ${ACCOUNT_REF} } timeline`

export async function governanceFeedData(limit: number, trackId?: string): Promise<{track: FeedTrackInfo | null; referendums: FeedReferendumRow[]}> {
    if (trackId != null) {
        const res = await gql<{tracks: FeedTrackInfo[]; referendums: FeedReferendumRow[]}>(
            `query ($track: String!, $limit: Int!) {
                tracks(where: {id_eq: $track}, limit: 1) { id index name }
                referendums(where: {track: {id_eq: $track}}, orderBy: [lastActivityAt_DESC, index_DESC], limit: $limit) { ${FEED_REFERENDUM_FIELDS} }
            }`,
            {track: trackId, limit}
        )
        return {track: res.tracks[0] ?? null, referendums: res.referendums}
    }
    const res = await gql<{referendums: FeedReferendumRow[]}>(
        `query ($limit: Int!) {
            referendums(orderBy: [lastActivityAt_DESC, index_DESC], limit: $limit) { ${FEED_REFERENDUM_FIELDS} }
        }`,
        {limit}
    )
    return {track: null, referendums: res.referendums}
}

export interface FeedMetadataActionRow {
    id: string
    method: string
    hash: string
    title: string | null
    description: string | null
    block: number
    timestamp: string
}

export interface FeedVotingActionRow extends VoteShape {
    id: string
    method: string
    delegatedVotes: string
    block: number
    indexInBlock: number
    timestamp: string
    voter: AccountRef
    delegator: AccountRef | null
}

export interface ReferendumFeedData {
    referendum: FeedReferendumRow | null
    metadataActions: FeedMetadataActionRow[]
    votingActions: FeedVotingActionRow[]
}

export async function referendumFeedData(index: number, limit: number): Promise<ReferendumFeedData> {
    const res = await gql<{
        referendums: FeedReferendumRow[]
        metadataActions: FeedMetadataActionRow[]
        votingActions: FeedVotingActionRow[]
    }>(
        `query ($index: Int!, $limit: Int!) {
            referendums(where: {index_eq: $index}, limit: 1) { ${FEED_REFERENDUM_FIELDS} }
            metadataActions(where: {referendum: {index_eq: $index}}, orderBy: [block_DESC, id_DESC], limit: $limit) {
                id method hash title description block timestamp
            }
            votingActions(where: {referendum: {index_eq: $index}}, orderBy: [block_DESC, indexInBlock_DESC], limit: $limit) {
                id method kind aye conviction balance ayeAmount nayAmount abstainAmount votes delegatedVotes block indexInBlock timestamp
                voter { ${ACCOUNT_REF} }
                delegator { ${ACCOUNT_REF} }
            }
        }`,
        {index, limit}
    )
    return {
        referendum: res.referendums[0] ?? null,
        metadataActions: res.metadataActions,
        votingActions: res.votingActions,
    }
}

export interface FeedTreasuryEventRow {
    id: string
    method: string
    indexInBlock: number
    args: Record<string, unknown> | null
    block: {height: number; timestamp: string | null}
    extrinsic: {id: string} | null
    call: {origin: AccountRef | null} | null
}

export interface FeedTreasuryRemovalRow {
    id: string
    args: Record<string, unknown> | null
    block: {height: number; timestamp: string | null}
    extrinsic: {id: string} | null
    origin: AccountRef | null
}

export interface FeedTreasurySpendInfo {
    id: string
    kind: string
    amount: string
    status: string
    block: number
    referendum: {index: number; title: string | null} | null
    beneficiary: AccountRef
}

export interface FeedBountyRow {
    id: string
    index: number
    description: string | null
    value: string
    payout: string | null
    status: string
    createdAt: number
    updatedAt: number
    timeline: unknown
    proposer: AccountRef | null
    curator: AccountRef | null
    beneficiary: AccountRef | null
    referendum: {index: number; title: string | null} | null
}

export interface FeedChildBountyEventRow {
    id: string
    method: string
    indexInBlock: number
    args: Record<string, unknown> | null
    block: {height: number; timestamp: string | null}
    extrinsic: {id: string} | null
}

export interface FeedChildBountyInfo {
    id: string
    childIndex: number
    description: string | null
    value: string
    payout: string | null
    status: string
    parent: {index: number; description: string | null}
    curator: AccountRef | null
    beneficiary: AccountRef | null
}

export interface TreasuryFeedData {
    treasuryEvents: FeedTreasuryEventRow[]
    removals: FeedTreasuryRemovalRow[]
    spendsById: Record<string, FeedTreasurySpendInfo>
    bounties: FeedBountyRow[]
    childBountyEvents: FeedChildBountyEventRow[]
    childBountiesById: Record<string, FeedChildBountyInfo>
}

const TREASURY_FEED_METHODS = '["SpendApproved", "AssetSpendApproved", "Awarded", "Paid", "PaymentFailed", "SpendProcessed", "AssetSpendVoided"]'
const CHILD_BOUNTY_FEED_METHODS = '["Added", "Awarded", "Claimed", "Canceled"]'

function spendIdFromEvent(method: string, args: Record<string, unknown> | null): string | null {
    if (!args) return null
    if (method === 'SpendApproved' || method === 'Awarded') {
        return args.proposalIndex != null ? `local-${args.proposalIndex}` : null
    }
    return args.index != null ? `spend-${args.index}` : null
}

export async function treasuryFeedData(limit: number): Promise<TreasuryFeedData> {
    const raw = await gql<{
        treasuryEvents: FeedTreasuryEventRow[]
        removals: FeedTreasuryRemovalRow[]
        bounties: FeedBountyRow[]
        childBountyEvents: FeedChildBountyEventRow[]
    }>(
        `query ($limit: Int!) {
            treasuryEvents: events(where: {pallet_eq: "Treasury", method_in: ${TREASURY_FEED_METHODS}}, orderBy: id_DESC, limit: $limit) {
                id method indexInBlock args block { height timestamp } extrinsic { id } call { origin { ${ACCOUNT_REF} } }
            }
            removals: calls(where: {pallet_eq: "Treasury", method_eq: "remove_approval", success_eq: true}, orderBy: id_DESC, limit: $limit) {
                id args block { height timestamp } extrinsic { id } origin { ${ACCOUNT_REF} }
            }
            bounties(orderBy: [updatedAt_DESC, index_DESC], limit: $limit) {
                id index description value payout status createdAt updatedAt timeline
                proposer { ${ACCOUNT_REF} } curator { ${ACCOUNT_REF} } beneficiary { ${ACCOUNT_REF} }
                referendum { index title }
            }
            childBountyEvents: events(where: {pallet_eq: "ChildBounties", method_in: ${CHILD_BOUNTY_FEED_METHODS}}, orderBy: id_DESC, limit: $limit) {
                id method indexInBlock args block { height timestamp } extrinsic { id }
            }
        }`,
        {limit}
    )

    const spendIds = [
        ...new Set([
            ...raw.treasuryEvents.map(e => spendIdFromEvent(e.method, e.args)).filter((x): x is string => x != null),
            ...raw.removals
                .map(c => (c.args?.proposalId != null ? `local-${c.args.proposalId}` : null))
                .filter((x): x is string => x != null),
        ]),
    ]
    const childIds = [
        ...new Set(
            raw.childBountyEvents
                .map(e => (e.args?.index != null && e.args?.childIndex != null ? `${e.args.index}-${e.args.childIndex}` : null))
                .filter((x): x is string => x != null)
        ),
    ]

    const spendsById: Record<string, FeedTreasurySpendInfo> = {}
    const childBountiesById: Record<string, FeedChildBountyInfo> = {}
    if (spendIds.length > 0 || childIds.length > 0) {
        const parts: string[] = []
        const vars: string[] = []
        const values: Record<string, unknown> = {}
        if (spendIds.length > 0) {
            vars.push('$spendIds: [String!]')
            values.spendIds = spendIds
            parts.push(
                `treasurySpends(where: {id_in: $spendIds}, limit: ${spendIds.length}) { id kind amount status block referendum { index title } beneficiary { ${ACCOUNT_REF} } }`
            )
        }
        if (childIds.length > 0) {
            vars.push('$childIds: [String!]')
            values.childIds = childIds
            parts.push(
                `childBounties(where: {id_in: $childIds}, limit: ${childIds.length}) { id childIndex description value payout status parent { index description } curator { ${ACCOUNT_REF} } beneficiary { ${ACCOUNT_REF} } }`
            )
        }
        const extra = await gql<{treasurySpends?: FeedTreasurySpendInfo[]; childBounties?: FeedChildBountyInfo[]}>(
            `query (${vars.join(', ')}) { ${parts.join('\n')} }`,
            values
        )
        for (const s of extra.treasurySpends ?? []) spendsById[s.id] = s
        for (const c of extra.childBounties ?? []) childBountiesById[c.id] = c
    }

    return {...raw, spendsById, childBountiesById}
}

export interface FeedAccountTransferRow {
    id: string
    amount: string
    timestamp: string
    block: {height: number}
    extrinsic: {id: string} | null
    from: AccountRef
    to: AccountRef
}

export interface FeedAccountTokenTransferRow {
    id: string
    from: string
    to: string
    amount: string
    thirdParty: boolean
    logIndex: number
    timestamp: string
    block: {height: number}
    transaction: {id: string} | null
    extrinsic: {id: string} | null
    token: {id: string; name: string | null; symbol: string | null; decimals: number | null}
}

export interface FeedAccountVoteRow extends VoteShape {
    id: string
    method: string
    delegatedVotes: string
    block: number
    indexInBlock: number
    timestamp: string
    referendum: {index: number; title: string | null}
}

export interface FeedAccountDelegationRow {
    id: string
    method: string
    conviction: string | null
    balance: string | null
    block: number
    indexInBlock: number
    timestamp: string
    track: {id: string; name: string}
    who?: AccountRef
    target?: AccountRef
}

export interface FeedAccountReferendumRow {
    index: number
    title: string | null
    submittedAt: number
    submittedTimestamp: string
    track: {id: string; name: string}
    proposalAmount: string | null
    proposalPallet: string | null
    proposalMethod: string | null
}

export interface FeedAccountPayoutRow {
    id: string
    source: string
    role: string
    amount: string
    block: number
    spend: {id: string} | null
    bounty: {index: number; description: string | null} | null
    childBounty: {id: string; childIndex: number; description: string | null; parent: {index: number}} | null
}

export interface FeedAccountMultisigRow {
    id: string
    multisig: AccountRef
    callHash: string
    status: string
    threshold: number
    timeline: unknown
}

export interface AccountFeedData {
    account: (AccountRef & {evmAddress: string | null}) | null
    transfers: FeedAccountTransferRow[]
    tokenTransfers: FeedAccountTokenTransferRow[]
    votingActions: FeedAccountVoteRow[]
    delegOut: FeedAccountDelegationRow[]
    delegIn: FeedAccountDelegationRow[]
    referendums: FeedAccountReferendumRow[]
    treasuryPayouts: FeedAccountPayoutRow[]
    payoutBlockTimes: Record<number, string | null>
    multisigOps: FeedAccountMultisigRow[]
}

const FEED_ACCOUNT_TRANSFER_FIELDS = `id amount timestamp block { height } extrinsic { id } from { ${ACCOUNT_REF} } to { ${ACCOUNT_REF} }`
const FEED_TOKEN_TRANSFER_FIELDS = `id from to amount thirdParty logIndex timestamp block { height } transaction { id } extrinsic { id } token { id name symbol decimals }`

export async function accountFeedData(idHex: string, limit: number): Promise<AccountFeedData> {
    const base = await gql<{
        accountById: (AccountRef & {evmAddress: string | null}) | null
        transfersOut: FeedAccountTransferRow[]
        transfersIn: FeedAccountTransferRow[]
        votingActions: FeedAccountVoteRow[]
        delegOut: FeedAccountDelegationRow[]
        delegIn: FeedAccountDelegationRow[]
        referendums: FeedAccountReferendumRow[]
        treasuryPayouts: FeedAccountPayoutRow[]
        msigAccount: FeedAccountMultisigRow[]
        msigSigner: FeedAccountMultisigRow[]
    }>(
        `query ($id: String!, $limit: Int!) {
            accountById(id: $id) { ${ACCOUNT_REF} evmAddress }
            transfersOut: transfers(where: {from: {id_eq: $id}}, orderBy: ${TRANSFER_ORDER}, limit: $limit) { ${FEED_ACCOUNT_TRANSFER_FIELDS} }
            transfersIn: transfers(where: {to: {id_eq: $id}}, orderBy: ${TRANSFER_ORDER}, limit: $limit) { ${FEED_ACCOUNT_TRANSFER_FIELDS} }
            votingActions(where: ${OWN_VOTE_ACTIONS}, orderBy: [block_DESC, indexInBlock_DESC], limit: $limit) {
                id method kind aye conviction balance ayeAmount nayAmount abstainAmount votes delegatedVotes block indexInBlock timestamp
                referendum { index title }
            }
            delegOut: delegationActions(where: {who: {id_eq: $id}}, orderBy: [block_DESC, indexInBlock_DESC], limit: $limit) {
                id method conviction balance block indexInBlock timestamp track { id name } target { ${ACCOUNT_REF} }
            }
            delegIn: delegationActions(where: {target: {id_eq: $id}}, orderBy: [block_DESC, indexInBlock_DESC], limit: $limit) {
                id method conviction balance block indexInBlock timestamp track { id name } who { ${ACCOUNT_REF} }
            }
            referendums(where: {submitter: {id_eq: $id}}, orderBy: [submittedAt_DESC, index_DESC], limit: $limit) {
                index title submittedAt submittedTimestamp track { id name } proposalAmount proposalPallet proposalMethod
            }
            treasuryPayouts(where: {account: {id_eq: $id}}, orderBy: id_DESC, limit: $limit) {
                id source role amount block spend { id } bounty { index description } childBounty { id childIndex description parent { index } }
            }
            msigAccount: multisigOps(where: {multisig: {id_eq: $id}}, orderBy: [updatedBlock_DESC, id_DESC], limit: 20) {
                id multisig { ${ACCOUNT_REF} } callHash status threshold timeline
            }
            msigSigner: multisigOps(where: {signatories_containsAny: [$id]}, orderBy: [updatedBlock_DESC, id_DESC], limit: 20) {
                id multisig { ${ACCOUNT_REF} } callHash status threshold timeline
            }
        }`,
        {id: idHex, limit}
    )

    const transferMap = new Map<string, FeedAccountTransferRow>()
    for (const t of [...base.transfersOut, ...base.transfersIn]) transferMap.set(t.id, t)

    const msigMap = new Map<string, FeedAccountMultisigRow>()
    for (const m of [...base.msigAccount, ...base.msigSigner]) msigMap.set(m.id, m)

    const evm = base.accountById?.evmAddress ?? null
    const payoutHeights = [...new Set(base.treasuryPayouts.map(p => p.block))]
    let tokenTransfers: FeedAccountTokenTransferRow[] = []
    const payoutBlockTimes: Record<number, string | null> = {}

    if (evm != null || payoutHeights.length > 0) {
        const parts: string[] = []
        const vars: string[] = []
        const values: Record<string, unknown> = {}
        if (evm != null) {
            vars.push('$evm: String!', '$limit: Int!')
            values.evm = evm
            values.limit = limit
            parts.push(
                `tokenOut: tokenTransfers(where: {AND: [{from_eq: $evm}, ${NOT_POISONING}]}, orderBy: ${TOKEN_TRANSFER_ORDER}, limit: $limit) { ${FEED_TOKEN_TRANSFER_FIELDS} }`,
                `tokenIn: tokenTransfers(where: {AND: [{to_eq: $evm}, ${NOT_POISONING}]}, orderBy: ${TOKEN_TRANSFER_ORDER}, limit: $limit) { ${FEED_TOKEN_TRANSFER_FIELDS} }`
            )
        }
        if (payoutHeights.length > 0) {
            vars.push('$heights: [Int!]')
            values.heights = payoutHeights
            parts.push(`blocks(where: {height_in: $heights}, limit: ${payoutHeights.length}) { height timestamp }`)
        }
        const extra = await gql<{
            tokenOut?: FeedAccountTokenTransferRow[]
            tokenIn?: FeedAccountTokenTransferRow[]
            blocks?: {height: number; timestamp: string | null}[]
        }>(`query (${vars.join(', ')}) { ${parts.join('\n')} }`, values)

        const tokMap = new Map<string, FeedAccountTokenTransferRow>()
        for (const t of [...(extra.tokenOut ?? []), ...(extra.tokenIn ?? [])]) tokMap.set(t.id, t)
        tokenTransfers = [...tokMap.values()]
        for (const b of extra.blocks ?? []) payoutBlockTimes[b.height] = b.timestamp
    }

    return {
        account: base.accountById,
        transfers: [...transferMap.values()],
        tokenTransfers,
        votingActions: base.votingActions,
        delegOut: base.delegOut,
        delegIn: base.delegIn,
        referendums: base.referendums,
        treasuryPayouts: base.treasuryPayouts,
        payoutBlockTimes,
        multisigOps: [...msigMap.values()],
    }
}

export const SITEMAP_LIMITS = {
    referendums: 1_000,
    bounties: 500,
    tokens: 1_000,
    nftCollections: 500,
    contracts: 1_000,
    validators: 500,
    delegates: 200,
    identities: 1_000,
} as const

export interface SitemapData {
    referendums: {index: number; lastActivityAt: string}[]
    bounties: {index: number}[]
    tokens: {id: string}[]
    nftCollections: {id: string}[]
    contracts: {id: string; lastCallTimestamp: string | null; deployTimestamp: string | null}[]
    validators: {id: string}[]
    delegates: {id: string}[]
    identities: {id: string}[]
}

export function sitemapData() {
    return gql<SitemapData & {
        chainInfos: {ss58: number; treasuryAccount: string}[]
        primeStates: {account: {id: string}}[]
    }>(
        `query {
            chainInfos(limit: 1) { ss58 treasuryAccount }
            primeStates(limit: 1) { account { id } }
            referendums(orderBy: index_DESC, limit: ${SITEMAP_LIMITS.referendums}) { index lastActivityAt }
            bounties(orderBy: index_DESC, limit: ${SITEMAP_LIMITS.bounties}) { index }
            tokens(orderBy: ${TOKEN_ORDER}, limit: ${SITEMAP_LIMITS.tokens}) { id }
            nftCollections(orderBy: [holderCount_DESC, id_ASC], limit: ${SITEMAP_LIMITS.nftCollections}) { id }
            contracts(orderBy: [calls_DESC, id_ASC], limit: ${SITEMAP_LIMITS.contracts}) { id lastCallTimestamp deployTimestamp }
            validators(orderBy: id_ASC, limit: ${SITEMAP_LIMITS.validators}) { id }
            delegates(orderBy: [delegated_DESC, delegators_DESC], limit: ${SITEMAP_LIMITS.delegates}) { id }
            identities: accounts(where: {OR: [{identityDisplay_isNull: false}, {username_isNull: false}]}, orderBy: balance_DESC, limit: ${SITEMAP_LIMITS.identities}) { id }
        }`
    )
}
