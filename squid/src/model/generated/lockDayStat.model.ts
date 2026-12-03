import {Entity as Entity_, Column as Column_, PrimaryColumn as PrimaryColumn_, Index as Index_, StringColumn as StringColumn_, BigIntColumn as BigIntColumn_, IntColumn as IntColumn_} from "@subsquid/typeorm-store"

/**
 * balances locked under one lock id at the end of one UTC day
 */
@Index_("idx_lock_day_stat_lock_id_day_230541eb", ["lockId", "day"], {unique: false})
@Entity_()
export class LockDayStat {
    constructor(props?: Partial<LockDayStat>) {
        Object.assign(this, props)
    }

    /**
     * the UTC day and the lock id joined by a dash
     */
    @PrimaryColumn_()
    id!: string

    @Index_("idx_lock_day_stat_day_d99d1afe")
    @StringColumn_({nullable: false})
    day!: string

    @StringColumn_({nullable: false})
    lockId!: string

    @BigIntColumn_({nullable: false})
    amount!: bigint

    @IntColumn_({nullable: false})
    accounts!: number
}
