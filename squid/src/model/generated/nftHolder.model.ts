import {Entity as Entity_, Column as Column_, PrimaryColumn as PrimaryColumn_, Index as Index_, ManyToOne as ManyToOne_, Relation as Relation_, StringColumn as StringColumn_, BigIntColumn as BigIntColumn_, IntColumn as IntColumn_, DateTimeColumn as DateTimeColumn_} from "@subsquid/typeorm-store"
import {NftCollection} from "./nftCollection.model"

/**
 * per-holder aggregate for a collection, powering the paginated Holders tab
 */
@Index_("idx_nft_holder_collection_balance_d21b5a43", ["collection", "balance"], {unique: false})
@Index_("idx_nft_holder_collection_token_type_count_66a09bda", ["collection", "tokenTypeCount"], {unique: false})
@Entity_()
export class NftHolder {
    constructor(props?: Partial<NftHolder>) {
        Object.assign(this, props)
    }

    /**
     * collection address and holder address joined by a dash
     */
    @PrimaryColumn_()
    id!: string

    @ManyToOne_(() => NftCollection, {nullable: true})
    collection!: Relation_<NftCollection>

    @Index_("idx_nft_holder_address_78baac45")
    @StringColumn_({nullable: false})
    address!: string

    /**
     * what an ERC721 contract answered to balanceOf(address) at the last block that moved this holder, null when unsupported or for ERC1155
     */
    @BigIntColumn_({nullable: true})
    balance!: bigint | undefined | null

    /**
     * distinct token IDs in this collection currently held with balance > 0 by this address
     */
    @IntColumn_({nullable: false})
    tokenTypeCount!: number

    @IntColumn_({nullable: false})
    lastTransferBlock!: number

    @DateTimeColumn_({nullable: false})
    lastTransferTimestamp!: Date
}
