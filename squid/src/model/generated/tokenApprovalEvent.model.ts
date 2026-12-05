import {Entity as Entity_, Column as Column_, PrimaryColumn as PrimaryColumn_, Index as Index_, StringColumn as StringColumn_, BigIntColumn as BigIntColumn_, BooleanColumn as BooleanColumn_, ManyToOne as ManyToOne_, Relation as Relation_, IntColumn as IntColumn_, DateTimeColumn as DateTimeColumn_} from "@subsquid/typeorm-store"
import {EvmTransaction} from "./evmTransaction.model"
import {Extrinsic} from "./extrinsic.model"
import {Block} from "./block.model"

/**
 * one on-chain ERC20 Approval, ERC721 Approval or ERC721/ERC1155 ApprovalForAll event
 */
@Index_("idx_token_approval_event_owner_timestamp_log_index_ab6a03fc", ["owner", "timestamp", "logIndex"], {unique: false})
@Index_("idx_token_approval_event_owner_token_spender_timestamp_9cc08b72", ["owner", "token", "spender", "timestamp", "logIndex"], {unique: false})
@Index_("idx_token_approval_event_token_timestamp_log_index_fd84f562", ["token", "timestamp", "logIndex"], {unique: false})
@Entity_()
export class TokenApprovalEvent {
    constructor(props?: Partial<TokenApprovalEvent>) {
        Object.assign(this, props)
    }

    /**
     * log id
     */
    @PrimaryColumn_()
    id!: string

    /**
     * ERC20, ERC721, or ApprovalForAll
     */
    @Index_("idx_token_approval_event_kind_702eb55d")
    @StringColumn_({nullable: false})
    kind!: string

    /**
     * lowercase H160 of the token, NFT collection or native ERC20 facade
     */
    @StringColumn_({nullable: false})
    token!: string

    @StringColumn_({nullable: false})
    owner!: string

    @Index_("idx_token_approval_event_spender_33a24285")
    @StringColumn_({nullable: false})
    spender!: string

    /**
     * ERC721 single-token id, null for ERC20 and ApprovalForAll
     */
    @BigIntColumn_({nullable: true})
    tokenId!: bigint | undefined | null

    /**
     * logged uint256 value for ERC20 Approval, null for ERC721 and ApprovalForAll
     */
    @BigIntColumn_({nullable: true})
    amount!: bigint | undefined | null

    /**
     * logged bool for ApprovalForAll, null for ERC20 and ERC721
     */
    @BooleanColumn_({nullable: true})
    approvedForAll!: boolean | undefined | null

    /**
     * null for an event no Ethereum transaction raised
     */
    @Index_("idx_token_approval_event_transaction_6f5a0370")
    @ManyToOne_(() => EvmTransaction, {nullable: true})
    transaction!: Relation_<EvmTransaction> | undefined | null

    /**
     * the extrinsic that raised it, null when no extrinsic did
     */
    @Index_("idx_token_approval_event_extrinsic_c06f2af7")
    @ManyToOne_(() => Extrinsic, {nullable: true})
    extrinsic!: Relation_<Extrinsic> | undefined | null

    @Index_("idx_token_approval_event_block_50717de5")
    @ManyToOne_(() => Block, {nullable: true})
    block!: Relation_<Block>

    @IntColumn_({nullable: false})
    logIndex!: number

    @Index_("idx_token_approval_event_timestamp_b7ea490f")
    @DateTimeColumn_({nullable: false})
    timestamp!: Date
}
