import {Entity as Entity_, Column as Column_, PrimaryColumn as PrimaryColumn_, Index as Index_, StringColumn as StringColumn_, ManyToOne as ManyToOne_, Relation as Relation_, IntColumn as IntColumn_, DateTimeColumn as DateTimeColumn_, BigIntColumn as BigIntColumn_} from "@subsquid/typeorm-store"
import {EvmTransaction} from "./evmTransaction.model"

/**
 * a contract the chain saw deployed or called
 */
@Index_("idx_contract_calls_id_c1f633be", ["calls", "id"], {unique: false})
@Index_("idx_contract_callers_id_c8e5489d", ["callers", "id"], {unique: false})
@Index_("idx_contract_fees_id_f4d24fc4", ["fees", "id"], {unique: false})
@Index_("idx_contract_gas_used_id_9e4a59a6", ["gasUsed", "id"], {unique: false})
@Entity_()
export class Contract {
    constructor(props?: Partial<Contract>) {
        Object.assign(this, props)
    }

    /**
     * lowercase H160 contract address
     */
    @PrimaryColumn_()
    id!: string

    /**
     * H160 deployer from a top-level creation or Instantiated event, null for factory or precompile contracts
     */
    @Index_("idx_contract_deployer_c0680a11")
    @StringColumn_({nullable: true})
    deployer!: string | undefined | null

    @Index_("idx_contract_deploy_tx_25178898")
    @ManyToOne_(() => EvmTransaction, {nullable: true})
    deployTx!: Relation_<EvmTransaction> | undefined | null

    @Index_("idx_contract_deploy_block_caa3fda1")
    @IntColumn_({nullable: true})
    deployBlock!: number | undefined | null

    @DateTimeColumn_({nullable: true})
    deployTimestamp!: Date | undefined | null

    @IntColumn_({nullable: false})
    calls!: number

    @IntColumn_({nullable: false})
    failedCalls!: number

    /**
     * distinct H160 callers that have called this contract since genesis
     */
    @IntColumn_({nullable: false})
    callers!: number

    /**
     * UTC days with at least one call to this contract
     */
    @IntColumn_({nullable: false})
    activeDays!: number

    @BigIntColumn_({nullable: false})
    gasUsed!: bigint

    @BigIntColumn_({nullable: false})
    fees!: bigint

    @Index_("idx_contract_last_call_block_57aacb82")
    @IntColumn_({nullable: true})
    lastCallBlock!: number | undefined | null

    @DateTimeColumn_({nullable: true})
    lastCallTimestamp!: Date | undefined | null
}
