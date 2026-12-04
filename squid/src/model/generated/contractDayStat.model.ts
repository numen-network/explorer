import {Entity as Entity_, Column as Column_, PrimaryColumn as PrimaryColumn_, Index as Index_, StringColumn as StringColumn_, IntColumn as IntColumn_, BigIntColumn as BigIntColumn_} from "@subsquid/typeorm-store"

/**
 * one contract's calls on one UTC day, written only for a day a block called it
 */
@Index_("idx_contract_day_stat_day_calls_24e28508", ["day", "calls"], {unique: false})
@Index_("idx_contract_day_stat_contract_day_8d8d0bb6", ["contract", "day"], {unique: false})
@Entity_()
export class ContractDayStat {
    constructor(props?: Partial<ContractDayStat>) {
        Object.assign(this, props)
    }

    /**
     * the UTC day and the contract address joined by a dash
     */
    @PrimaryColumn_()
    id!: string

    @StringColumn_({nullable: false})
    day!: string

    @StringColumn_({nullable: false})
    contract!: string

    @IntColumn_({nullable: false})
    calls!: number

    @IntColumn_({nullable: false})
    failedCalls!: number

    /**
     * distinct H160 callers that called this contract that day
     */
    @IntColumn_({nullable: false})
    callers!: number

    @BigIntColumn_({nullable: false})
    gasUsed!: bigint

    @BigIntColumn_({nullable: false})
    fees!: bigint
}
