import {Entity as Entity_, Column as Column_, PrimaryColumn as PrimaryColumn_, Index as Index_, IntColumn as IntColumn_, StringColumn as StringColumn_, DateTimeColumn as DateTimeColumn_, ManyToOne as ManyToOne_, Relation as Relation_, BigIntColumn as BigIntColumn_, BooleanColumn as BooleanColumn_} from "@subsquid/typeorm-store"
import {Account} from "./account.model"

@Index_("idx_block_author_height_6a19c179", ["author", "height"], {unique: false})
@Entity_()
export class Block {
    constructor(props?: Partial<Block>) {
        Object.assign(this, props)
    }

    @PrimaryColumn_()
    id!: string

    @Index_("idx_block_height_b20720ad")
    @IntColumn_({nullable: false})
    height!: number

    @Index_("idx_block_hash_b194b635", {unique: true})
    @StringColumn_({nullable: false})
    hash!: string

    /**
     * hash the EVM side knows this block by, Frontier's post log or revive's BlockHash, null at a Frontier genesis
     */
    @Index_("idx_block_evm_hash_feb31750")
    @StringColumn_({nullable: true})
    evmHash!: string | undefined | null

    @StringColumn_({nullable: false})
    parentHash!: string

    /**
     * set by the timestamp inherent, null at genesis
     */
    @Index_("idx_block_timestamp_82806c7c")
    @DateTimeColumn_({nullable: true})
    timestamp!: Date | undefined | null

    /**
     * the runtime that ran the block, the old one in a block that sets new code
     */
    @IntColumn_({nullable: false})
    specVersion!: number

    @ManyToOne_(() => Account, {nullable: true})
    author!: Relation_<Account> | undefined | null

    @BigIntColumn_({nullable: false})
    difficulty!: bigint

    /**
     * minted for the miner on finalization
     */
    @BigIntColumn_({nullable: false})
    reward!: bigint

    /**
     * minted for the validator pot on finalization
     */
    @BigIntColumn_({nullable: false})
    validatorPotReward!: bigint

    /**
     * fee share and tips the miner collected from the extrinsics in this block
     */
    @BigIntColumn_({nullable: false})
    minerFees!: bigint

    /**
     * fee share those same extrinsics paid to the treasury
     */
    @BigIntColumn_({nullable: false})
    treasuryFees!: bigint

    /**
     * transaction fees deposited into the validator pot
     */
    @BigIntColumn_({nullable: false})
    validatorPotFees!: bigint

    @BigIntColumn_({nullable: false})
    issuanceTotal!: bigint

    @BigIntColumn_({nullable: false})
    issuanceInactive!: bigint

    @BigIntColumn_({nullable: false})
    treasuryPot!: bigint

    /**
     * total validator bonds at the end of the block, null before bonding was introduced
     */
    @BigIntColumn_({nullable: true})
    totalBondedEscrow!: bigint | undefined | null

    /**
     * the pow seal, which genesis has none of
     */
    @Index_("idx_block_nonce_17f0d27c")
    @StringColumn_({nullable: true})
    nonce!: string | undefined | null

    @Index_("idx_block_work_hash_f714f44a")
    @StringColumn_({nullable: true})
    workHash!: string | undefined | null

    @Index_("idx_block_finalized_b535c2b5")
    @BooleanColumn_({nullable: false})
    finalized!: boolean

    @IntColumn_({nullable: false})
    extrinsicCount!: number

    @IntColumn_({nullable: false})
    eventCount!: number

    /**
     * scale encoded byte length of the block, header and extrinsics
     */
    @IntColumn_({nullable: false})
    size!: number

    /**
     * System.BlockWeight ref_time and proof_size by dispatch class
     */
    @BigIntColumn_({nullable: false})
    weightNormalRefTime!: bigint

    @BigIntColumn_({nullable: false})
    weightNormalProofSize!: bigint

    @BigIntColumn_({nullable: false})
    weightOperationalRefTime!: bigint

    @BigIntColumn_({nullable: false})
    weightOperationalProofSize!: bigint

    @BigIntColumn_({nullable: false})
    weightMandatoryRefTime!: bigint

    @BigIntColumn_({nullable: false})
    weightMandatoryProofSize!: bigint

    /**
     * scale encoded digest items of the header, in header order
     */
    @StringColumn_({array: true, nullable: false})
    logs!: (string)[]

    /**
     * running total of signed extrinsics from genesis through this block
     */
    @BigIntColumn_({nullable: false})
    cumExtrinsicsSigned!: bigint

    /**
     * running total of native transfers from genesis through this block
     */
    @BigIntColumn_({nullable: false})
    cumTransfers!: bigint

    /**
     * running total of EVM transactions from genesis through this block
     */
    @BigIntColumn_({nullable: false})
    cumEvmTxs!: bigint
}
