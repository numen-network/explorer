import {Entity as Entity_, Column as Column_, PrimaryColumn as PrimaryColumn_, DateTimeColumn as DateTimeColumn_, Index as Index_, IntColumn as IntColumn_, BigIntColumn as BigIntColumn_} from "@subsquid/typeorm-store"

@Entity_()
export class DailyStat {
    constructor(props?: Partial<DailyStat>) {
        Object.assign(this, props)
    }

    @PrimaryColumn_()
    id!: string

    @Index_("idx_daily_stat_date_7855a7bd")
    @DateTimeColumn_({nullable: false})
    date!: Date

    @IntColumn_({nullable: false})
    blocks!: number

    @IntColumn_({nullable: false})
    extrinsicsSigned!: number

    @IntColumn_({nullable: false})
    transfers!: number

    @BigIntColumn_({nullable: false})
    transferVolume!: bigint

    @IntColumn_({nullable: false})
    evmTxs!: number

    @BigIntColumn_({nullable: false})
    fees!: bigint

    @DateTimeColumn_({nullable: false})
    tsFirst!: Date

    @DateTimeColumn_({nullable: false})
    tsLast!: Date

    @BigIntColumn_({nullable: false})
    difficultyClose!: bigint

    /**
     * sum of block difficulties across that day's blocks
     */
    @BigIntColumn_({nullable: false})
    difficultySum!: bigint

    /**
     * lowest block difficulty in that day
     */
    @BigIntColumn_({nullable: false})
    difficultyMin!: bigint

    /**
     * highest block difficulty in that day
     */
    @BigIntColumn_({nullable: false})
    difficultyMax!: bigint

    /**
     * EVM base fee per gas in wei at the day's last block, from BaseFee under Frontier and Revive.EthereumBlock under revive
     */
    @BigIntColumn_({nullable: false})
    baseFeeClose!: bigint

    /**
     * TransactionPayment.NextFeeMultiplier FixedU128 raw value at the day's last block
     */
    @BigIntColumn_({nullable: false})
    feeMultiplierClose!: bigint

    /**
     * Validator escrow at UTC close, null before escrow staking
     */
    @BigIntColumn_({nullable: true})
    totalBondedEscrow!: bigint | undefined | null

    @BigIntColumn_({nullable: false})
    issuanceTotal!: bigint

    @BigIntColumn_({nullable: false})
    issuanceInactive!: bigint

    /**
     * every account's transferable balance summed at the day's last block, inactive issuance included
     */
    @BigIntColumn_({nullable: false})
    issuanceTransferable!: bigint

    /**
     * every account's reserved balance summed at the day's last block
     */
    @BigIntColumn_({nullable: false})
    issuanceReserved!: bigint

    /**
     * every account's frozen balance summed at the day's last block
     */
    @BigIntColumn_({nullable: false})
    issuanceFrozen!: bigint

    /**
     * accounts with a non-zero locked balance at the day's last block
     */
    @IntColumn_({nullable: false})
    lockedAccounts!: number

    /**
     * accounts with a non-zero reserved balance at the day's last block
     */
    @IntColumn_({nullable: false})
    reservedAccounts!: number

    @BigIntColumn_({nullable: false})
    treasuryPot!: bigint

    @BigIntColumn_({nullable: false})
    cumExtrinsicsSigned!: bigint

    @BigIntColumn_({nullable: false})
    cumTransfers!: bigint

    @BigIntColumn_({nullable: false})
    cumTransferVolume!: bigint

    @BigIntColumn_({nullable: false})
    cumFees!: bigint

    /**
     * accounts the chain had seen by the end of the day
     */
    @IntColumn_({nullable: false})
    accountsTotal!: number

    /**
     * accounts that signed an extrinsic, dispatched a call as origin, or sent an EVM transaction that day
     */
    @IntColumn_({nullable: false})
    accountsActive!: number

    /**
     * referenda submitted by the end of the day
     */
    @IntColumn_({nullable: false})
    referendaTotal!: number

    /**
     * accounts that sealed at least one block that day
     */
    @IntColumn_({nullable: false})
    minersActive!: number

    /**
     * minted for the miners of that day's blocks
     */
    @BigIntColumn_({nullable: false})
    rewards!: bigint

    /**
     * block rewards minted for the validator pot that day
     */
    @BigIntColumn_({nullable: false})
    validatorPotRewards!: bigint

    /**
     * fee share and tips the miners collected from that day's blocks
     */
    @BigIntColumn_({nullable: false})
    minerFees!: bigint

    /**
     * part of that day's fees that funded the treasury
     */
    @BigIntColumn_({nullable: false})
    feeTreasury!: bigint

    @BigIntColumn_({nullable: false})
    feeValidatorPot!: bigint

    /**
     * share of that day's fees the miners kept, tips left out
     */
    @BigIntColumn_({nullable: false})
    feeMiner!: bigint

    /**
     * tips senders added that day, EVM priority fees included
     */
    @BigIntColumn_({nullable: false})
    tip!: bigint

    /**
     * fees paid by Ethereum transactions that day, tips included
     */
    @BigIntColumn_({nullable: false})
    evmFees!: bigint

    /**
     * fees paid by Substrate extrinsics that day, tips included
     */
    @BigIntColumn_({nullable: false})
    substrateFees!: bigint

    /**
     * Normal dispatch class ref_time weight summed across that day's blocks
     */
    @BigIntColumn_({nullable: false})
    weightNormalRefTime!: bigint

    /**
     * Operational dispatch class ref_time weight summed across that day's blocks
     */
    @BigIntColumn_({nullable: false})
    weightOperationalRefTime!: bigint

    /**
     * Mandatory dispatch class ref_time weight summed across that day's blocks
     */
    @BigIntColumn_({nullable: false})
    weightMandatoryRefTime!: bigint

    /**
     * System.BlockWeights.maxBlock.refTime summed across that day's blocks
     */
    @BigIntColumn_({nullable: false})
    weightMaxRefTime!: bigint

    /**
     * encoded block size in bytes summed across that day's blocks
     */
    @BigIntColumn_({nullable: false})
    blockSize!: bigint

    /**
     * System.BlockLength maximum block length in bytes summed across that day's blocks
     */
    @BigIntColumn_({nullable: false})
    blockSizeMax!: bigint

    /**
     * gasUsed summed across Ethereum transactions that day
     */
    @BigIntColumn_({nullable: false})
    evmGasUsed!: bigint

    /**
     * direct contract calls that day, covering EVM transactions to contracts and Revive.call extrinsics
     */
    @IntColumn_({nullable: false})
    contractCalls!: number

    /**
     * running total of direct contract calls since genesis
     */
    @BigIntColumn_({nullable: false})
    cumContractCalls!: bigint

    /**
     * successful top-level contract deployments that day
     */
    @IntColumn_({nullable: false})
    contractsDeployed!: number

    /**
     * running total of successful top-level contract deployments since genesis
     */
    @IntColumn_({nullable: false})
    contractsTotal!: number

    /**
     * EVM gasUsed summed across direct contract calls that day
     */
    @BigIntColumn_({nullable: false})
    contractCallGas!: bigint

    /**
     * running total of EVM gasUsed across direct contract calls since genesis
     */
    @BigIntColumn_({nullable: false})
    cumContractCallGas!: bigint

    /**
     * fees paid by direct contract calls that day, tips included
     */
    @BigIntColumn_({nullable: false})
    contractCallFees!: bigint

    /**
     * running total of fees paid by direct contract calls since genesis, tips included
     */
    @BigIntColumn_({nullable: false})
    cumContractCallFees!: bigint

    /**
     * distinct H160 accounts that have called at least one contract since genesis
     */
    @IntColumn_({nullable: false})
    cumContractCallers!: number
}
