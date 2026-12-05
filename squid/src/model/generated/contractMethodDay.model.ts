import {Entity as Entity_, Column as Column_, PrimaryColumn as PrimaryColumn_, Index as Index_, StringColumn as StringColumn_, IntColumn as IntColumn_} from "@subsquid/typeorm-store"

/**
 * one contract's calls to one 4-byte method selector on one UTC day, selector is null for calldata shorter than 4 bytes
 */
@Index_("idx_contract_method_day_contract_day_0a1ebce4", ["contract", "day"], {unique: false})
@Entity_()
export class ContractMethodDay {
    constructor(props?: Partial<ContractMethodDay>) {
        Object.assign(this, props)
    }

    /**
     * the UTC day, the contract address and the 4-byte selector (or empty) joined by dashes
     */
    @PrimaryColumn_()
    id!: string

    @Index_("idx_contract_method_day_day_26a5ac56")
    @StringColumn_({nullable: false})
    day!: string

    @StringColumn_({nullable: false})
    contract!: string

    /**
     * 0x-prefixed lowercase 4-byte selector, null when calldata has fewer than 4 bytes
     */
    @StringColumn_({nullable: true})
    selector!: string | undefined | null

    @IntColumn_({nullable: false})
    calls!: number

    @IntColumn_({nullable: false})
    failedCalls!: number
}
