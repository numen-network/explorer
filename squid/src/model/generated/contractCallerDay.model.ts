import {Entity as Entity_, Column as Column_, PrimaryColumn as PrimaryColumn_, Index as Index_, StringColumn as StringColumn_, IntColumn as IntColumn_} from "@subsquid/typeorm-store"

/**
 * one caller's calls to one contract on one UTC day
 */
@Index_("idx_contract_caller_day_day_contract_c871d772", ["day", "contract"], {unique: false})
@Index_("idx_contract_caller_day_contract_day_calls_cc5ca68a", ["contract", "day", "calls"], {unique: false})
@Entity_()
export class ContractCallerDay {
    constructor(props?: Partial<ContractCallerDay>) {
        Object.assign(this, props)
    }

    /**
     * the UTC day, the contract address and the caller H160 joined by dashes
     */
    @PrimaryColumn_()
    id!: string

    @StringColumn_({nullable: false})
    day!: string

    @StringColumn_({nullable: false})
    contract!: string

    @StringColumn_({nullable: false})
    caller!: string

    @IntColumn_({nullable: false})
    calls!: number
}
