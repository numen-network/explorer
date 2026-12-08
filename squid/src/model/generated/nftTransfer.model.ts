import {Entity as Entity_, Column as Column_, PrimaryColumn as PrimaryColumn_, Index as Index_, ManyToOne as ManyToOne_, Relation as Relation_, StringColumn as StringColumn_, BigIntColumn as BigIntColumn_, IntColumn as IntColumn_, DateTimeColumn as DateTimeColumn_} from "@subsquid/typeorm-store"
import {NftCollection} from "./nftCollection.model"
import {EvmTransaction} from "./evmTransaction.model"
import {Extrinsic} from "./extrinsic.model"
import {Block} from "./block.model"

/**
 * one ERC721 Transfer, ERC1155 TransferSingle, or one item of an ERC1155 TransferBatch
 */
@Index_("idx_nft_transfer_collection_timestamp_log_index_25654db3", ["collection", "timestamp", "logIndex"], {unique: false})
@Index_("idx_nft_transfer_collection_token_id_timestamp_log_ind_7f357de9", ["collection", "tokenId", "timestamp", "logIndex"], {unique: false})
@Index_("idx_nft_transfer_block_height_log_index_858db360", ["blockHeight", "logIndex"], {unique: false})
@Index_("idx_nft_transfer_standard_timestamp_log_index_1d21b35b", ["standard", "timestamp", "logIndex"], {unique: false})
@Index_("idx_nft_transfer_timestamp_log_index_e41df7c2", ["timestamp", "logIndex"], {unique: false})
@Entity_()
export class NftTransfer {
    constructor(props?: Partial<NftTransfer>) {
        Object.assign(this, props)
    }

    /**
     * log id for single transfers, or logId-batchIndex for TransferBatch entries
     */
    @PrimaryColumn_()
    id!: string

    @ManyToOne_(() => NftCollection, {nullable: true})
    collection!: Relation_<NftCollection>

    /**
     * ERC721 or ERC1155
     */
    @StringColumn_({nullable: false})
    standard!: string

    /**
     * ERC1155 operator (topics[1]), null for ERC721
     */
    @Index_("idx_nft_transfer_operator_c3c40d79")
    @StringColumn_({nullable: true})
    operator!: string | undefined | null

    @Index_("idx_nft_transfer_from_1606c996")
    @StringColumn_({nullable: false})
    from!: string

    @Index_("idx_nft_transfer_to_c46e4def")
    @StringColumn_({nullable: false})
    to!: string

    @Index_("idx_nft_transfer_token_id_819c6f4a")
    @BigIntColumn_({nullable: false})
    tokenId!: bigint

    @BigIntColumn_({nullable: false})
    amount!: bigint

    /**
     * zero-based index within TransferBatch, null for ERC721 Transfer and ERC1155 TransferSingle
     */
    @IntColumn_({nullable: true})
    batchIndex!: number | undefined | null

    /**
     * null for a transfer no Ethereum transaction made
     */
    @Index_("idx_nft_transfer_transaction_5cdec911")
    @ManyToOne_(() => EvmTransaction, {nullable: true})
    transaction!: Relation_<EvmTransaction> | undefined | null

    /**
     * the extrinsic that made it, null when no extrinsic did
     */
    @Index_("idx_nft_transfer_extrinsic_9b77a3a2")
    @ManyToOne_(() => Extrinsic, {nullable: true})
    extrinsic!: Relation_<Extrinsic> | undefined | null

    @Index_("idx_nft_transfer_block_e92f79b9")
    @ManyToOne_(() => Block, {nullable: true})
    block!: Relation_<Block>

    @IntColumn_({nullable: false})
    blockHeight!: number

    @IntColumn_({nullable: false})
    logIndex!: number

    @DateTimeColumn_({nullable: false})
    timestamp!: Date
}
