import {Entity as Entity_, Column as Column_, PrimaryColumn as PrimaryColumn_, IntColumn as IntColumn_, BooleanColumn as BooleanColumn_, Index as Index_, StringColumn as StringColumn_, ManyToOne as ManyToOne_, Relation as Relation_} from "@subsquid/typeorm-store"
import {EvmTransaction} from "./evmTransaction.model"

/**
 * an EVM address seen in a transaction, log, contract deployment, call or token transfer
 */
@Entity_()
export class EvmAddress {
    constructor(props?: Partial<EvmAddress>) {
        Object.assign(this, props)
    }

    @PrimaryColumn_()
    id!: string

    /**
     * EVM transactions it sent, received or created
     */
    @IntColumn_({nullable: false})
    txCount!: number

    /**
     * earliest block holding one of its transactions, logs, contract deployments, calls or token transfers
     */
    @IntColumn_({nullable: false})
    firstSeenBlock!: number

    /**
     * latest block where it sent an EVM transaction, null if it never sent one
     */
    @IntColumn_({nullable: true})
    lastActiveBlock!: number | undefined | null

    /**
     * whether the address held contract runtime bytecode at the last block that touched it, excluding EIP-7702 EOA delegations
     */
    @Index_("idx_evm_address_is_contract_9b46b7fc")
    @BooleanColumn_({nullable: false})
    isContract!: boolean

    /**
     * deployer address for a top-level or substrate deployment, null for factory-built contracts and EOAs
     */
    @Index_("idx_evm_address_creator_3b4a7a73")
    @StringColumn_({nullable: true})
    creator!: string | undefined | null

    /**
     * the create transaction for a top-level EVM deployment, null for factory-built contracts, substrate deployments and EOAs
     */
    @Index_("idx_evm_address_deploy_tx_1df90812")
    @ManyToOne_(() => EvmTransaction, {nullable: true})
    deployTx!: Relation_<EvmTransaction> | undefined | null
}
