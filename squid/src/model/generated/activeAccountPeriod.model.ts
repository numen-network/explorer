import {Entity as Entity_, Column as Column_, PrimaryColumn as PrimaryColumn_, Index as Index_, StringColumn as StringColumn_, IntColumn as IntColumn_} from "@subsquid/typeorm-store"

/**
 * distinct active accounts in one ISO week or UTC month
 */
@Index_("idx_active_account_period_granularity_period_046dca19", ["granularity", "period"], {unique: false})
@Entity_()
export class ActiveAccountPeriod {
    constructor(props?: Partial<ActiveAccountPeriod>) {
        Object.assign(this, props)
    }

    /**
     * granularity and period key joined by a dash, week-YYYY-MM-DD or month-YYYY-MM
     */
    @PrimaryColumn_()
    id!: string

    /**
     * week or month
     */
    @StringColumn_({nullable: false})
    granularity!: string

    /**
     * ISO week Monday YYYY-MM-DD or UTC month YYYY-MM
     */
    @StringColumn_({nullable: false})
    period!: string

    @IntColumn_({nullable: false})
    accountsActive!: number
}
