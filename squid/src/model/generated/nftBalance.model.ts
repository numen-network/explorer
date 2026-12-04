import {Entity as Entity_, Column as Column_, PrimaryColumn as PrimaryColumn_, Index as Index_, ManyToOne as ManyToOne_, Relation as Relation_, BigIntColumn as BigIntColumn_, StringColumn as StringColumn_, IntColumn as IntColumn_, DateTimeColumn as DateTimeColumn_} from "@subsquid/typeorm-store"
import {NftCollection} from "./nftCollection.model"
import {NftToken} from "./nftToken.model"

/**
 * one account's holding of one (collection, tokenId)
 */
@Index_("idx_nft_balance_collection_token_id_balance_f0f0c327", ["collection", "tokenId", "balance"], {unique: false})
@Index_("idx_nft_balance_collection_owner_balance_8bc700c9", ["collection", "owner", "balance"], {unique: false})
@Index_("idx_nft_balance_owner_balance_afdacb10", ["owner", "balance"], {unique: false})
@Entity_()
export class NftBalance {
    constructor(props?: Partial<NftBalance>) {
        Object.assign(this, props)
    }

    /**
     * collection address, decimal tokenId and owner address joined by dashes
     */
    @PrimaryColumn_()
    id!: string

    @ManyToOne_(() => NftCollection, {nullable: true})
    collection!: Relation_<NftCollection>

    @Index_("idx_nft_balance_token_8ae05c67")
    @ManyToOne_(() => NftToken, {nullable: true})
    token!: Relation_<NftToken>

    @Index_("idx_nft_balance_token_id_9929c922")
    @BigIntColumn_({nullable: false})
    tokenId!: bigint

    @StringColumn_({nullable: false})
    owner!: string

    /**
     * 1 or 0 from ownerOf(tokenId) for ERC721, or balanceOf(owner, tokenId) for ERC1155, null when the contract answered nothing
     */
    @BigIntColumn_({nullable: true})
    balance!: bigint | undefined | null

    @IntColumn_({nullable: false})
    lastTransferBlock!: number

    @DateTimeColumn_({nullable: false})
    lastTransferTimestamp!: Date
}
