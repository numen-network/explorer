import {Entity as Entity_, Column as Column_, PrimaryColumn as PrimaryColumn_, Index as Index_, ManyToOne as ManyToOne_, Relation as Relation_, IntColumn as IntColumn_, StringColumn as StringColumn_, OneToMany as OneToMany_, JSONColumn as JSONColumn_, BigIntColumn as BigIntColumn_, BooleanColumn as BooleanColumn_} from "@subsquid/typeorm-store"
import {Block} from "./block.model"
import {Account} from "./account.model"
import {Call} from "./call.model"
import {Transfer} from "./transfer.model"

@Index_("idx_extrinsic_signer_id_1437cc79", ["signer", "id"], {unique: false})
@Index_("idx_extrinsic_block_height_index_in_block_90a9ae75", ["blockHeight", "indexInBlock"], {unique: false})
@Entity_()
export class Extrinsic {
    constructor(props?: Partial<Extrinsic>) {
        Object.assign(this, props)
    }

    @PrimaryColumn_()
    id!: string

    @Index_("idx_extrinsic_block_bdb25d72")
    @ManyToOne_(() => Block, {nullable: true})
    block!: Relation_<Block>

    @IntColumn_({nullable: false})
    blockHeight!: number

    @IntColumn_({nullable: false})
    indexInBlock!: number

    @Index_("idx_extrinsic_hash_fb7b0484")
    @StringColumn_({nullable: false})
    hash!: string

    /**
     * scale encoded byte length of the extrinsic
     */
    @IntColumn_({nullable: false})
    length!: number

    @Index_("idx_extrinsic_pallet_10b2b37c")
    @StringColumn_({nullable: false})
    pallet!: string

    @Index_("idx_extrinsic_method_9d338e4d")
    @StringColumn_({nullable: false})
    method!: string

    @ManyToOne_(() => Account, {nullable: true})
    signer!: Relation_<Account> | undefined | null

    @OneToMany_(() => Call, e => e.extrinsic)
    calls!: Relation_<Call[]>

    /**
     * leaf calls under the root counted by name, as pallet, method and count in preorder of first appearance, null when the root wraps no call
     */
    @JSONColumn_({nullable: true})
    leafCalls!: unknown | undefined | null

    @OneToMany_(() => Transfer, e => e.extrinsic)
    transfers!: Relation_<Transfer[]>

    /**
     * native Balances.Transfer events raised by this extrinsic
     */
    @IntColumn_({nullable: false})
    transferCount!: number

    /**
     * sum of native Balances.Transfer amounts raised by this extrinsic
     */
    @BigIntColumn_({nullable: false})
    transferVolume!: bigint

    @BooleanColumn_({nullable: false})
    success!: boolean

    @JSONColumn_({nullable: true})
    error!: unknown | undefined | null

    /**
     * post-dispatch weight from System.ExtrinsicSuccess or ExtrinsicFailed, base extrinsic weight included
     */
    @BigIntColumn_({nullable: false})
    refTime!: bigint

    @BigIntColumn_({nullable: false})
    proofSize!: bigint

    /**
     * DispatchClass variant name, Normal, Operational or Mandatory
     */
    @StringColumn_({nullable: false})
    dispatchClass!: string

    /**
     * Pays variant name from dispatchInfo, Yes or No
     */
    @StringColumn_({nullable: false})
    paysFee!: string

    /**
     * what running this extrinsic cost with the tip left out, null when it is unsigned and not an EVM call
     */
    @BigIntColumn_({nullable: true})
    fee!: bigint | undefined | null

    /**
     * tip the sender added, an EVM priority fee counted as one
     */
    @BigIntColumn_({nullable: true})
    tip!: bigint | undefined | null

    /**
     * share of the fee the miner kept, not counting the tip it also collects
     */
    @BigIntColumn_({nullable: false})
    minerFee!: bigint

    /**
     * part of the fee that funded the treasury
     */
    @BigIntColumn_({nullable: false})
    treasuryFee!: bigint

    /**
     * part of the fee that funded the validator pot
     */
    @BigIntColumn_({nullable: false})
    validatorPotFee!: bigint
}
