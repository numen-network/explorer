import {Entity as Entity_, Column as Column_, PrimaryColumn as PrimaryColumn_, Index as Index_, ManyToOne as ManyToOne_, Relation as Relation_, BigIntColumn as BigIntColumn_, StringColumn as StringColumn_, IntColumn as IntColumn_, DateTimeColumn as DateTimeColumn_} from "@subsquid/typeorm-store"
import {NftCollection} from "./nftCollection.model"

/**
 * one distinct (collection, tokenId) item seen on chain
 */
@Index_("idx_nft_token_collection_holder_count_token_id_ed105da8", ["collection", "holderCount", "tokenId"], {unique: false})
@Index_("idx_nft_token_collection_owner_token_id_d79d1aa7", ["collection", "owner", "tokenId"], {unique: false})
@Index_("idx_nft_token_collection_last_transfer_timestamp_a9b3603a", ["collection", "lastTransferTimestamp"], {unique: false})
@Entity_()
export class NftToken {
    constructor(props?: Partial<NftToken>) {
        Object.assign(this, props)
    }

    /**
     * collection address and decimal tokenId joined by a dash
     */
    @PrimaryColumn_()
    id!: string

    @ManyToOne_(() => NftCollection, {nullable: true})
    collection!: Relation_<NftCollection>

    @Index_("idx_nft_token_token_id_33865bb8")
    @BigIntColumn_({nullable: false})
    tokenId!: bigint

    /**
     * what an ERC721 contract answered to ownerOf(tokenId) at the last block that moved it, null when burned or for ERC1155
     */
    @Index_("idx_nft_token_owner_2a16a102")
    @StringColumn_({nullable: true})
    owner!: string | undefined | null

    /**
     * what an ERC1155Supply contract answered to totalSupply(uint256) at the last block that moved it, null when unsupported or for ERC721
     */
    @BigIntColumn_({nullable: true})
    totalSupply!: bigint | undefined | null

    /**
     * accounts currently holding balance > 0 of this tokenId
     */
    @IntColumn_({nullable: false})
    holderCount!: number

    @IntColumn_({nullable: false})
    transferCount!: number

    @IntColumn_({nullable: false})
    firstBlock!: number

    @IntColumn_({nullable: false})
    lastTransferBlock!: number

    @DateTimeColumn_({nullable: false})
    lastTransferTimestamp!: Date
}
