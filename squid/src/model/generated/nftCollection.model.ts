import {Entity as Entity_, Column as Column_, PrimaryColumn as PrimaryColumn_, Index as Index_, StringColumn as StringColumn_, BigIntColumn as BigIntColumn_, IntColumn as IntColumn_, ManyToOne as ManyToOne_, Relation as Relation_} from "@subsquid/typeorm-store"
import {EvmTransaction} from "./evmTransaction.model"

/**
 * an ERC721 or ERC1155 contract discovered from its transfer logs
 */
@Index_("idx_nft_collection_standard_holder_count_transfer_coun_f7ad787f", ["standard", "holderCount", "transferCount"], {unique: false})
@Entity_()
export class NftCollection {
    constructor(props?: Partial<NftCollection>) {
        Object.assign(this, props)
    }

    @PrimaryColumn_()
    id!: string

    /**
     * token standard observed on chain: ERC721 or ERC1155
     */
    @StringColumn_({nullable: false})
    standard!: string

    /**
     * what the contract answered to name() at the last block that moved it, null when it answered nothing
     */
    @StringColumn_({nullable: true})
    name!: string | undefined | null

    /**
     * what the contract answered to symbol() at the last block that moved it, null when it answered nothing
     */
    @Index_("idx_nft_collection_symbol_0dd453af")
    @StringColumn_({nullable: true})
    symbol!: string | undefined | null

    /**
     * what an ERC721 contract answered to totalSupply() at the last block that moved it, null when unsupported or for ERC1155
     */
    @BigIntColumn_({nullable: true})
    totalSupply!: bigint | undefined | null

    /**
     * distinct token IDs currently held with at least one holder
     */
    @Index_("idx_nft_collection_token_count_d4f616ad")
    @IntColumn_({nullable: false})
    tokenCount!: number

    /**
     * distinct accounts currently holding at least one token ID of this collection
     */
    @Index_("idx_nft_collection_holder_count_11d95172")
    @IntColumn_({nullable: false})
    holderCount!: number

    /**
     * total NFT transfer rows recorded for this collection, each TransferBatch pair counted as one
     */
    @Index_("idx_nft_collection_transfer_count_41514413")
    @IntColumn_({nullable: false})
    transferCount!: number

    /**
     * the create tx, absent for factory built contracts and for deployments older than the index range
     */
    @Index_("idx_nft_collection_deploy_tx_e435d558")
    @ManyToOne_(() => EvmTransaction, {nullable: true})
    deployTx!: Relation_<EvmTransaction> | undefined | null

    /**
     * block the collection was first seen, its create tx block when known or else the block of its first transfer
     */
    @Index_("idx_nft_collection_first_block_21b110a7")
    @IntColumn_({nullable: false})
    firstBlock!: number

    /**
     * proxy kind evm-proxy-detection recognized at the last block that moved the collection, absent when it is no proxy
     */
    @StringColumn_({nullable: true})
    proxyType!: string | undefined | null

    /**
     * what the proxy delegated to at that block, one per facet for a diamond
     */
    @StringColumn_({array: true, nullable: true})
    implementations!: (string)[] | undefined | null
}
