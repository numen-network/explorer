import {Entity as Entity_, Column as Column_, PrimaryColumn as PrimaryColumn_, Index as Index_, StringColumn as StringColumn_, BigIntColumn as BigIntColumn_, BooleanColumn as BooleanColumn_, IntColumn as IntColumn_, DateTimeColumn as DateTimeColumn_, ManyToOne as ManyToOne_, Relation as Relation_} from "@subsquid/typeorm-store"
import {EvmTransaction} from "./evmTransaction.model"
import {Extrinsic} from "./extrinsic.model"

/**
 * current on-chain state of an ERC20 allowance, ERC721 token approval or ApprovalForAll grant
 */
@Index_("idx_token_approval_owner_active_last_timestamp_last_lo_9902f416", ["owner", "active", "lastTimestamp", "lastLogIndex"], {unique: false})
@Index_("idx_token_approval_owner_token_active_8b80c942", ["owner", "token", "active"], {unique: false})
@Index_("idx_token_approval_token_owner_kind_active_64570e25", ["token", "owner", "kind", "active"], {unique: false})
@Index_("idx_token_approval_token_kind_token_id_active_55f50bd8", ["token", "kind", "tokenId", "active"], {unique: false})
@Entity_()
export class TokenApproval {
    constructor(props?: Partial<TokenApproval>) {
        Object.assign(this, props)
    }

    /**
     * erc20-token-owner-spender, erc721-token-owner-spender-tokenId, or all-token-owner-spender
     */
    @PrimaryColumn_()
    id!: string

    /**
     * ERC20, ERC721, or ApprovalForAll
     */
    @Index_("idx_token_approval_kind_cb1b5fef")
    @StringColumn_({nullable: false})
    kind!: string

    /**
     * lowercase H160 of the token, NFT collection or native ERC20 facade
     */
    @StringColumn_({nullable: false})
    token!: string

    @StringColumn_({nullable: false})
    owner!: string

    @Index_("idx_token_approval_spender_f800aaa9")
    @StringColumn_({nullable: false})
    spender!: string

    /**
     * ERC721 single-token id, null for ERC20 and ApprovalForAll
     */
    @BigIntColumn_({nullable: true})
    tokenId!: bigint | undefined | null

    /**
     * what the contract answered to allowance(owner, spender) at the last block that touched it, null for non-ERC20 or when it answered nothing
     */
    @BigIntColumn_({nullable: true})
    amount!: bigint | undefined | null

    /**
     * what the contract answered to isApprovedForAll(owner, spender) at the last block that touched it, null for non-ApprovalForAll or when it answered nothing
     */
    @BooleanColumn_({nullable: true})
    approvedForAll!: boolean | undefined | null

    /**
     * whether the approval currently grants spending authority on chain
     */
    @Index_("idx_token_approval_active_00e5a3f3")
    @BooleanColumn_({nullable: false})
    active!: boolean

    /**
     * how many approval events have touched this slot
     */
    @IntColumn_({nullable: false})
    eventCount!: number

    /**
     * last Approval or ApprovalForAll event that set or changed this slot
     */
    @IntColumn_({nullable: false})
    lastBlock!: number

    @Index_("idx_token_approval_last_timestamp_c6b4f93a")
    @DateTimeColumn_({nullable: false})
    lastTimestamp!: Date

    @IntColumn_({nullable: false})
    lastLogIndex!: number

    /**
     * null when no Ethereum transaction raised the last approval event
     */
    @Index_("idx_token_approval_last_transaction_7d8791ac")
    @ManyToOne_(() => EvmTransaction, {nullable: true})
    lastTransaction!: Relation_<EvmTransaction> | undefined | null

    /**
     * the extrinsic that raised the last approval event, null when no extrinsic did
     */
    @Index_("idx_token_approval_last_extrinsic_84b0e83e")
    @ManyToOne_(() => Extrinsic, {nullable: true})
    lastExtrinsic!: Relation_<Extrinsic> | undefined | null
}
