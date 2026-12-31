import {
    Account,
    AccountDay,
    ActiveAccountPeriod,
    Block,
    Call,
    CallKind,
    Contract,
    ContractCaller,
    ContractCallerDay,
    ContractDayStat,
    ContractMethodDay,
    EventKind,
    Bounty,
    ChildBounty,
    DailyStat,
    DelegatedVote,
    DelegatedVoteAction,
    Delegation,
    DelegationAction,
    Event,
    EvmAddress,
    EvmLog,
    EvmTransaction,
    Extrinsic,
    HourlyStat,
    IdentityJudgement,
    LockDayStat,
    MetadataAction,
    MinedObject,
    MinerDayStat,
    MultisigOp,
    NftBalance,
    NftCollection,
    NftHolder,
    NftToken,
    NftTransfer,
    PalletDayStat,
    Preimage,
    PrimeState,
    Judgement,
    ProxyRelation,
    Referendum,
    RuntimeCode,
    ReferendumDeposit,
    ReferendumTallySnapshot,
    Registrar,
    ScheduledTask,
    Session,
    Token,
    TokenApproval,
    TokenApprovalEvent,
    TokenDayStat,
    TokenHolder,
    TokenTransfer,
    TokenTransferAccountDay,
    TokenTransferPair,
    Transfer,
    TransferPair,
    TreasuryPayout,
    TreasurySpend,
    Username,
    UsernameAuthority,
    Validator,
    ValidatorDay,
    ValidatorDuty,
    StallPrevote,
    ValidatorOffence,
    ValidatorPayout,
    ValidatorStep,
    Vote,
    VotingAction,
} from './model'
import {DecodedApproval, DecodedErc20Transfer, DecodedNftTransfer, PairReserves} from './evm'
import {ContractCallEvent, ContractDeployEvent} from './contracts'
import {MsigEvent} from './multisig'
import {BountyEvent} from './bounties'
import {UsernameEvent} from './usernames'

export interface GovEvent {
    id: string
    indexInBlock: number
    name: string
    args: any
    height: number
    // storage reads at the action block need the header
    header: any
    // the origin the raising call dispatched under
    origin?: string
    callArgs?: any
    extrinsic?: string
}

export interface DayDelta {
    blocks: number
    extrinsicsSigned: number
    transfers: number
    transferVolume: bigint
    evmTxs: number
    fees: bigint
    feeTreasury: bigint
    feeValidatorPot: bigint
    feeMiner: bigint
    tip: bigint
    evmFees: bigint
    substrateFees: bigint
    weightNormalRefTime: bigint
    weightOperationalRefTime: bigint
    weightMandatoryRefTime: bigint
    weightMaxRefTime: bigint
    blockSize: bigint
    blockSizeMax: bigint
    evmGasUsed: bigint
    contractCalls: number
    contractsDeployed: number
    contractCallGas: bigint
    contractCallFees: bigint
    referendaNew: number
    rewards: bigint
    validatorPotRewards: bigint
    totalBondedEscrow: bigint | null
    minerFees: bigint
    tsFirst: Date
    tsLast: Date
    difficultyClose: bigint
    difficultySum: bigint
    difficultyMin: bigint
    difficultyMax: bigint
    // the last block of the day this batch holds, storage reads for the day land there
    header: any
}

export interface AccountDayDelta {
    day: string
    account: string
    active: boolean
    extrinsics: number
    transfersIn: number
    transfersOut: number
    transferInVolume: bigint
    transferOutVolume: bigint
    feeTreasury: bigint
    feeValidatorPot: bigint
    feeMiner: bigint
    tip: bigint
}

export interface PairDelta {
    owner: string
    counterparty: string
    amountIn: bigint
    countIn: number
    amountOut: bigint
    countOut: number
    firstBlock: number
    lastBlock: number
    firstInBlock: number | null
}

export interface HourDelta {
    // the last block of the hour this batch holds, the account scan lands there
    header: any
    block: Block
}

export class BatchData {
    accounts = new Map<string, Account>()
    blocks: Block[] = []
    extrinsics: Extrinsic[] = []
    extrinsicById = new Map<string, Extrinsic>()
    events: Event[] = []
    calls: Call[] = []
    callById = new Map<string, Call>()
    callKinds = new Map<string, CallKind>()
    eventKinds = new Map<string, EventKind>()
    transfers: Transfer[] = []
    objects: MinedObject[] = []
    evmTxs: EvmTransaction[] = []
    evmLogs: EvmLog[] = []
    erc20Queue: Array<DecodedErc20Transfer & {id: string; logIndex: number; tx: EvmTransaction | null; extrinsic: Extrinsic | null; thirdParty: boolean; block: Block; timestamp: Date}> = []
    tokens: Token[] = []
    // each pair's last Sync in the batch, keyed by the log's address
    reserves = new Map<string, PairReserves>()
    holders: TokenHolder[] = []
    tokenTransfers: TokenTransfer[] = []
    tokenDays: TokenDayStat[] = []
    tokenTransferAccountDays: TokenTransferAccountDay[] = []
    nftQueue: Array<DecodedNftTransfer & {id: string; logIndex: number; tx: EvmTransaction | null; extrinsic: Extrinsic | null; block: Block; timestamp: Date}> = []
    nftCollections: NftCollection[] = []
    nftTokens: NftToken[] = []
    nftBalances: NftBalance[] = []
    nftHolders: NftHolder[] = []
    nftTransfers: NftTransfer[] = []
    approvalQueue: Array<DecodedApproval & {id: string; logIndex: number; tx: EvmTransaction | null; extrinsic: Extrinsic | null; block: Block; timestamp: Date}> = []
    erc20TransferFrom = new Set<string>()
    erc721MovedTokens = new Set<string>()
    tokenApprovals: TokenApproval[] = []
    tokenApprovalEvents: TokenApprovalEvent[] = []
    evmAddresses = new Map<string, EvmAddress>()
    contractDeploys: ContractDeployEvent[] = []
    contractCalls: ContractCallEvent[] = []
    contracts: Contract[] = []
    contractDays: ContractDayStat[] = []
    contractCallers: ContractCaller[] = []
    contractCallerDays: ContractCallerDay[] = []
    contractMethodDays: ContractMethodDay[] = []
    govEvents: GovEvent[] = []
    referenda = new Map<number, Referendum>()
    // the block each referendum's tally was last read at
    tallyAt = new Map<number, any>()
    deposits = new Map<string, ReferendumDeposit>()
    votes = new Map<string, Vote>()
    delegatedVotes = new Map<string, DelegatedVote>()
    delegatedVoteActions: DelegatedVoteAction[] = []
    votingActions: VotingAction[] = []
    delegationActions: DelegationAction[] = []
    metadataActions: MetadataAction[] = []
    tallySnapshots = new Map<string, ReferendumTallySnapshot>()
    preimages = new Map<string, Preimage>()
    scheduledTasks = new Map<string, ScheduledTask>()
    runtimeCodes = new Map<string, RuntimeCode>()
    // the preimage row open when a referendum event named its hash, by event id
    preimageAt = new Map<string, Preimage>()
    spends = new Map<string, TreasurySpend>()
    payouts: TreasuryPayout[] = []
    // scheduler task id to referendum index, and the spends still waiting for
    // the dispatch event that names their referendum
    enactments = new Map<string, number>()
    spendsAtHeight = new Map<number, string[]>()
    // what an enactment ran and the spends it created, matched to their calls
    // once the proposal trees of the batch are read
    enacted: {index: number; height: number; header: any; success: boolean; spends: TreasurySpend[]}[] = []
    // they point at their referendum, so they land after it
    enactedCalls: Call[] = []
    // the referendum the latest kill named, per block and extrinsic, since the
    // slashes that follow it name only the depositor
    kills = new Map<string, number>()
    // cancel and kill steps raised by an enactment, waiting for the dispatch
    // later in the block that names its referendum
    revocations: {height: number; step: any}[] = []
    validators = new Map<string, Validator>()
    validatorOffences: ValidatorOffence[] = []
    validatorPayouts: ValidatorPayout[] = []
    validatorDuties: ValidatorDuty[] = []
    validatorDays: ValidatorDay[] = []
    stallPrevotes: StallPrevote[] = []
    validatorSteps = new Map<string, ValidatorStep>()
    // the sessions this batch opened or changed
    sessions = new Map<string, Session>()
    // each account's latest step, loaded or written this batch
    latestSteps = new Map<string, ValidatorStep>()
    registrarsDirty = false
    registrarAdded = new Map<number, number>()
    seatMoves: {header: any; index: number}[] = []
    registrarRetired = new Map<number, {height: number; at: Date}>()
    judgementsGiven: {id: string; registrar: number; target: string; block: number; at: Date; header: any}[] = []
    judgements: Judgement[] = []
    registrarStats = new Map<number, {requests: number; given: number; block: number; at: Date}>()
    registrars: Registrar[] = []
    // the last event in the batch to write a judgement entry, per account and registrar
    judgementWrites = new Map<string, {event: string; kind: 'request' | 'given'; block: number; at: Date}>()
    identityJudgements: IdentityJudgement[] = []
    identityJudgementRemovals: string[] = []
    identityRefresh = new Set<string>()
    // the first IdentitySet since the last clear, per account
    identitySetAt = new Map<string, number>()
    identityCleared = new Set<string>()
    superRefresh = new Set<string>()
    subsReset = new Set<string>()
    vestingRefresh = new Set<string>()
    usernameRefresh = new Set<string>()
    usernameDrop = new Set<string>()
    usernameEvents: UsernameEvent[] = []
    usernames: Username[] = []
    usernameRemovals: string[] = []
    usernameAuthorities: UsernameAuthority[] = []
    usernameAuthorityRemovals: string[] = []
    primeChanged: number | undefined
    prime: PrimeState | undefined
    delegationRefresh = new Map<string, number>()
    delegations: Delegation[] = []
    delegationRemovals: string[] = []
    msigEvents: MsigEvent[] = []
    msigOps = new Map<string, MultisigOp>()
    msigCalls = new Map<string, {threshold: number; others: string[]}[]>()
    msigPokes: {depositor: string; callHash: string}[] = []
    proxyRefresh = new Set<string>()
    proxyRelations: ProxyRelation[] = []
    proxyRemovals: string[] = []
    bountyEvents: BountyEvent[] = []
    bounties = new Map<string, Bounty>()
    childBounties = new Map<string, ChildBounty>()
    childRefresh = new Set<string>()
    // ids the account merge found missing from the store, so the day they were
    // first touched is the day they were born
    newAccounts = new Set<string>()
    // the first block a revive runtime ran, which maps every account anew
    // without an event naming any of them
    reviveFrom: number | undefined
    dayDeltas = new Map<string, DayDelta>()
    days: DailyStat[] = []
    hourDeltas = new Map<string, HourDelta>()
    hours: HourlyStat[] = []
    minerDayDeltas = new Map<string, {day: string; account: string; blocks: number; rewards: bigint; fees: bigint}>()
    minerDays: MinerDayStat[] = []
    palletDays: PalletDayStat[] = []
    lockDays: LockDayStat[] = []
    lockDayRemovals: string[] = []
    accountDayDeltas = new Map<string, AccountDayDelta>()
    accountDays: AccountDay[] = []
    activeAccountPeriods: ActiveAccountPeriod[] = []
    // who paid each extrinsic's fee, the fee event names a substrate payer and
    // an EVM call is paid by its sender's mapped account
    feePayers = new Map<string, string>()
    // keyed owner-counterparty, a token's keys lead with the token
    transferPairDeltas = new Map<string, PairDelta>()
    transferPairs: TransferPair[] = []
    tokenPairDeltas = new Map<string, PairDelta>()
    tokenTransferPairs: TokenTransferPair[] = []

    // block mapping touches in chain order but the finalize steps touch at their
    // own event heights afterwards, so the earliest height wins
    touch(id: string, height: number): Account {
        let a = this.accounts.get(id)
        if (a == null) {
            a = new Account({id, free: 0n, reserved: 0n, balance: 0n, frozen: 0n, transferable: 0n, locked: 0n, vestingLocked: 0n, nonce: 0, firstSeenBlock: height, lastActiveBlock: null, transferInVolume: 0n, transferOutVolume: 0n, transferInCount: 0, transferOutCount: 0, feesPaid: 0n, feeTreasuryPaid: 0n, feeValidatorPotPaid: 0n, feeMinerPaid: 0n, tipPaid: 0n, minedBlocks: 0, minedRewards: 0n, minedFees: 0n, spendsReceived: 0n, bountiesReceived: 0n, childBountiesReceived: 0n, curatorFeesReceived: 0n, ownVotes: 0n, receivedVotes: 0n, delegatedVotes: 0n, directReferenda: 0, delegatedReferenda: 0})
            this.accounts.set(id, a)
        }
        a.firstSeenBlock = Math.min(a.firstSeenBlock, height)
        return a
    }

    accountDay(at: Date, account: string): AccountDayDelta {
        const day = at.toISOString().slice(0, 10)
        const id = `${day}-${account}`
        let d = this.accountDayDeltas.get(id)
        if (d == null) {
            d = {day, account, active: false, extrinsics: 0, transfersIn: 0, transfersOut: 0, transferInVolume: 0n, transferOutVolume: 0n, feeTreasury: 0n, feeValidatorPot: 0n, feeMiner: 0n, tip: 0n}
            this.accountDayDeltas.set(id, d)
        }
        return d
    }

    // signing or dispatching a call as its origin, nothing that happens to
    // an account
    act(id: string, height: number, at: Date): Account {
        const a = this.touch(id, height)
        a.lastActiveBlock = Math.max(a.lastActiveBlock ?? height, height)
        this.accountDay(at, id).active = true
        return a
    }

    // multiple passes touch EVM addresses within a batch, so the earliest block wins
    touchEvm(addr: string, height: number, txs: number): void {
        let a = this.evmAddresses.get(addr)
        if (a == null) {
            a = new EvmAddress({id: addr, txCount: 0, firstSeenBlock: height, lastActiveBlock: null, isContract: false, creator: null, deployTx: null})
            this.evmAddresses.set(addr, a)
        }
        a.firstSeenBlock = Math.min(a.firstSeenBlock, height)
        a.txCount += txs
    }

    // only sending a transaction, a contract never sends one
    actEvm(addr: string, height: number): void {
        const a = this.evmAddresses.get(addr)!
        a.lastActiveBlock = Math.max(a.lastActiveBlock ?? height, height)
    }
}
