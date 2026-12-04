import {Entity as Entity_, Column as Column_, PrimaryColumn as PrimaryColumn_, Index as Index_, StringColumn as StringColumn_, IntColumn as IntColumn_} from "@subsquid/typeorm-store"

/**
 * one caller's lifetime calls to one contract
 */
@Index_("idx_contract_caller_contract_calls_614d5f66", ["contract", "calls"], {unique: false})
@Entity_()
export class ContractCaller {
    constructor(props?: Partial<ContractCaller>) {
        Object.assign(this, props)
    }

    /**
     * the contract address and the caller H160 joined by a dash
     */
    @PrimaryColumn_()
    id!: string

    @StringColumn_({nullable: false})
    contract!: string

    @Index_("idx_contract_caller_caller_7ccf318d")
    @StringColumn_({nullable: false})
    caller!: string

    @IntColumn_({nullable: false})
    calls!: number

    @IntColumn_({nullable: false})
    firstBlock!: number

    @IntColumn_({nullable: false})
    lastBlock!: number
}
