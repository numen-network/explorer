import {Entity as Entity_, Column as Column_, PrimaryColumn as PrimaryColumn_, Index as Index_, ManyToOne as ManyToOne_, Relation as Relation_, IntColumn as IntColumn_, StringColumn as StringColumn_, JSONColumn as JSONColumn_} from "@subsquid/typeorm-store"
import {Block} from "./block.model"
import {Extrinsic} from "./extrinsic.model"
import {Call} from "./call.model"

@Index_("idx_event_block_height_index_in_block_2ea1ba9d", ["blockHeight", "indexInBlock"], {unique: false})
@Index_("idx_event_pallet_block_height_index_in_block_dffc25f3", ["pallet", "blockHeight", "indexInBlock"], {unique: false})
@Index_("idx_event_pallet_method_block_height_index_in_block_b844d86a", ["pallet", "method", "blockHeight", "indexInBlock"], {unique: false})
@Index_("idx_event_phase_block_height_index_in_block_2a867b70", ["phase", "blockHeight", "indexInBlock"], {unique: false})
@Entity_()
export class Event {
    constructor(props?: Partial<Event>) {
        Object.assign(this, props)
    }

    @PrimaryColumn_()
    id!: string

    @Index_("idx_event_block_26900bcf")
    @ManyToOne_(() => Block, {nullable: true})
    block!: Relation_<Block>

    @IntColumn_({nullable: false})
    blockHeight!: number

    @Index_("idx_event_extrinsic_297167ec")
    @ManyToOne_(() => Extrinsic, {nullable: true})
    extrinsic!: Relation_<Extrinsic> | undefined | null

    /**
     * the call that raised it, which for a batch is one of the subcalls
     */
    @Index_("idx_event_call_a1335fcb")
    @ManyToOne_(() => Call, {nullable: true})
    call!: Relation_<Call> | undefined | null

    @IntColumn_({nullable: false})
    indexInBlock!: number

    @StringColumn_({nullable: false})
    phase!: string

    @StringColumn_({nullable: false})
    pallet!: string

    @StringColumn_({nullable: false})
    method!: string

    @JSONColumn_({nullable: true})
    args!: unknown | undefined | null
}
