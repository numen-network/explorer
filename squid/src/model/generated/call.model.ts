import {Entity as Entity_, Column as Column_, PrimaryColumn as PrimaryColumn_, Index as Index_, ManyToOne as ManyToOne_, Relation as Relation_, IntColumn as IntColumn_, OneToMany as OneToMany_, StringColumn as StringColumn_, JSONColumn as JSONColumn_, BooleanColumn as BooleanColumn_} from "@subsquid/typeorm-store"
import {Extrinsic} from "./extrinsic.model"
import {Referendum} from "./referendum.model"
import {Block} from "./block.model"
import {Account} from "./account.model"
import {Event} from "./event.model"

/**
 * one node of an extrinsic call tree, the root included
 */
@Index_("idx_call_block_height_extrinsic_index_id_f233592a", ["blockHeight", "extrinsicIndex", "id"], {unique: false})
@Index_("idx_call_parent_block_height_a7d29e64", ["parent", "blockHeight"], {unique: false})
@Index_("idx_call_pallet_block_height_7d543d09", ["pallet", "blockHeight"], {unique: false})
@Index_("idx_call_pallet_method_block_height_25baf461", ["pallet", "method", "blockHeight"], {unique: false})
@Index_("idx_call_success_block_height_beb3d70d", ["success", "blockHeight"], {unique: false})
@Index_("idx_call_origin_block_height_36e689db", ["origin", "blockHeight"], {unique: false})
@Entity_()
export class Call {
    constructor(props?: Partial<Call>) {
        Object.assign(this, props)
    }

    @PrimaryColumn_()
    id!: string

    /**
     * null when an enacted referendum ran it, which no extrinsic did
     */
    @Index_("idx_call_extrinsic_83bd0b4e")
    @ManyToOne_(() => Extrinsic, {nullable: true})
    extrinsic!: Relation_<Extrinsic> | undefined | null

    /**
     * index of the carrying extrinsic in the block, null when an enacted referendum ran it
     */
    @IntColumn_({nullable: true})
    extrinsicIndex!: number | undefined | null

    /**
     * the referendum whose enactment ran it, null for a call an extrinsic carried
     */
    @Index_("idx_call_referendum_2838103f")
    @ManyToOne_(() => Referendum, {nullable: true})
    referendum!: Relation_<Referendum> | undefined | null

    @Index_("idx_call_block_8f3ca806")
    @ManyToOne_(() => Block, {nullable: true})
    block!: Relation_<Block>

    @IntColumn_({nullable: false})
    blockHeight!: number

    /**
     * path of subcall indexes down from the root, empty at the root
     */
    @IntColumn_({array: true, nullable: false})
    address!: (number)[]

    @ManyToOne_(() => Call, {nullable: true})
    parent!: Relation_<Call> | undefined | null

    @OneToMany_(() => Call, e => e.parent)
    subcalls!: Relation_<Call[]>

    @StringColumn_({nullable: false})
    pallet!: string

    @StringColumn_({nullable: false})
    method!: string

    @JSONColumn_({nullable: true})
    args!: unknown | undefined | null

    /**
     * null when the chain records no outcome for it, which only happens where nothing it did took effect, under a call that failed or past where its wrapper stopped, every call of an enactment carries the result of its Scheduler.Dispatched
     */
    @BooleanColumn_({nullable: true})
    success!: boolean | undefined | null

    /**
     * who the call dispatches as, which proxy and multisig move away from the signer
     */
    @ManyToOne_(() => Account, {nullable: true})
    origin!: Relation_<Account> | undefined | null

    @OneToMany_(() => Event, e => e.call)
    events!: Relation_<Event[]>
}
