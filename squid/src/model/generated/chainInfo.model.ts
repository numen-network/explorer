import {Entity as Entity_, Column as Column_, PrimaryColumn as PrimaryColumn_, StringColumn as StringColumn_, IntColumn as IntColumn_, BigIntColumn as BigIntColumn_} from "@subsquid/typeorm-store"

/**
 * single row the explorer reads instead of talking to a node
 */
@Entity_()
export class ChainInfo {
    constructor(props?: Partial<ChainInfo>) {
        Object.assign(this, props)
    }

    @PrimaryColumn_()
    id!: string

    @StringColumn_({nullable: false})
    name!: string

    @StringColumn_({nullable: false})
    symbol!: string

    @IntColumn_({nullable: false})
    decimals!: number

    @IntColumn_({nullable: false})
    ss58!: number

    /**
     * target seconds per block, governance periods are counted in blocks
     */
    @IntColumn_({nullable: false})
    blockTime!: number

    @BigIntColumn_({nullable: false})
    existentialDeposit!: bigint

    /**
     * chain id the EVM side answers with
     */
    @IntColumn_({nullable: false})
    evmChainId!: number

    /**
     * EVM address of the native balance ERC20 facade
     */
    @StringColumn_({nullable: false})
    nativeErc20!: string

    /**
     * blocks per session, boundaries land on multiples of it plus the offset
     */
    @IntColumn_({nullable: false})
    sessionLength!: number

    @IntColumn_({nullable: false})
    sessionOffset!: number

    /**
     * length of one conviction period, a vote holds its balance for a multiple of it
     */
    @IntColumn_({nullable: false})
    voteLockingPeriod!: number

    /**
     * what a referendum submission reserves, the same on every track
     */
    @BigIntColumn_({nullable: false})
    submissionDeposit!: bigint

    /**
     * sovereign account built from the Treasury pallet id
     */
    @StringColumn_({nullable: false})
    treasuryAccount!: string

    /**
     * validator accounts and reward rules at the indexed head, absent before escrow staking
     */
    @StringColumn_({nullable: true})
    validatorPotAccount!: string | undefined | null

    @StringColumn_({nullable: true})
    validatorBondEscrow!: string | undefined | null

    @BigIntColumn_({nullable: true})
    totalBondedEscrow!: bigint | undefined | null

    /**
     * first block with the full validator reward, zero if no burn applies
     */
    @IntColumn_({nullable: true})
    burnUntil!: number | undefined | null

    /**
     * chain head the indexer last saw, not the indexed head
     */
    @IntColumn_({nullable: false})
    head!: number

    @IntColumn_({nullable: false})
    finalizedHead!: number
}
