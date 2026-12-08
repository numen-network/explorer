import {Entity as Entity_, Column as Column_, PrimaryColumn as PrimaryColumn_, Index as Index_, OneToOne as OneToOne_, JoinColumn as JoinColumn_, Relation as Relation_, ManyToOne as ManyToOne_, IntColumn as IntColumn_, StringColumn as StringColumn_, BigIntColumn as BigIntColumn_, BytesColumn as BytesColumn_, BooleanColumn as BooleanColumn_, JSONColumn as JSONColumn_, DateTimeColumn as DateTimeColumn_, OneToMany as OneToMany_} from "@subsquid/typeorm-store"
import {Extrinsic} from "./extrinsic.model"
import {Block} from "./block.model"
import {TokenTransfer} from "./tokenTransfer.model"
import {NftTransfer} from "./nftTransfer.model"

@Index_("idx_evm_transaction_from_timestamp_tx_index_bde12306", ["from", "timestamp", "txIndex"], {unique: false})
@Index_("idx_evm_transaction_block_height_tx_index_38b76d7e", ["blockHeight", "txIndex"], {unique: false})
@Index_("idx_evm_transaction_timestamp_tx_index_304b1988", ["timestamp", "txIndex"], {unique: false})
@Entity_()
export class EvmTransaction {
    constructor(props?: Partial<EvmTransaction>) {
        Object.assign(this, props)
    }

    @PrimaryColumn_()
    id!: string

    @Index_("idx_evm_transaction_extrinsic_9cdb2599", {unique: true})
    @OneToOne_(() => Extrinsic, {nullable: true})
    @JoinColumn_()
    extrinsic!: Relation_<Extrinsic>

    @Index_("idx_evm_transaction_block_4ee56ee5")
    @ManyToOne_(() => Block, {nullable: true})
    block!: Relation_<Block>

    @IntColumn_({nullable: false})
    blockHeight!: number

    /**
     * the index the eth RPC reports, the position among the block's Ethereum transactions under Frontier and the extrinsic index under revive
     */
    @IntColumn_({nullable: false})
    txIndex!: number

    @StringColumn_({nullable: false})
    from!: string

    @Index_("idx_evm_transaction_to_ec297d22")
    @StringColumn_({nullable: true})
    to!: string | undefined | null

    /**
     * the contract a creation made, as Frontier's Executed or revive's Instantiated names it. Revive names none for a creation that failed
     */
    @Index_("idx_evm_transaction_contract_address_cd30fa26")
    @StringColumn_({nullable: true})
    contractAddress!: string | undefined | null

    @BigIntColumn_({nullable: false})
    value!: bigint

    @BytesColumn_({nullable: false})
    input!: Uint8Array

    @Index_("idx_evm_transaction_input_selector_1e46891d")
    @StringColumn_({nullable: true})
    inputSelector!: string | undefined | null

    @IntColumn_({nullable: false})
    nonce!: number

    @BigIntColumn_({nullable: false})
    gasLimit!: bigint

    /**
     * Frontier's receipt gas or revive's ReceiptInfoData gas
     */
    @BigIntColumn_({nullable: false})
    gasUsed!: bigint

    /**
     * what one gas cost the sender, from the base fee and the transaction's caps under Frontier, from ReceiptInfoData under revive
     */
    @BigIntColumn_({nullable: false})
    gasPrice!: bigint

    /**
     * EIP-2718 type as Frontier's TransactionV2 names it, Legacy, EIP2930, EIP1559 or EIP7702
     */
    @StringColumn_({nullable: false})
    txType!: string

    /**
     * whether it ran to completion, an ExitReason of Succeed under Frontier and no EthExtrinsicRevert under revive
     */
    @BooleanColumn_({nullable: false})
    success!: boolean

    /**
     * the ExitReason Frontier reported, whole, null under revive
     */
    @JSONColumn_({nullable: true})
    exitReason!: unknown | undefined | null

    /**
     * the DispatchError of the EthExtrinsicRevert revive raised for it, null when it succeeded or ran under Frontier
     */
    @JSONColumn_({nullable: true})
    dispatchError!: unknown | undefined | null

    @DateTimeColumn_({nullable: false})
    timestamp!: Date

    @OneToMany_(() => TokenTransfer, e => e.transaction)
    tokenTransfers!: Relation_<TokenTransfer[]>

    @OneToMany_(() => NftTransfer, e => e.transaction)
    nftTransfers!: Relation_<NftTransfer[]>
}
