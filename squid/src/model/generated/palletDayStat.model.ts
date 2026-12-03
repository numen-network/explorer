import {Entity as Entity_, Column as Column_, PrimaryColumn as PrimaryColumn_, Index as Index_, StringColumn as StringColumn_, IntColumn as IntColumn_} from "@subsquid/typeorm-store"

/**
 * calls recorded for one pallet on one UTC day, subcalls and enacted proposal calls included
 */
@Index_("idx_pallet_day_stat_pallet_day_437367fe", ["pallet", "day"], {unique: false})
@Entity_()
export class PalletDayStat {
    constructor(props?: Partial<PalletDayStat>) {
        Object.assign(this, props)
    }

    /**
     * the UTC day and the pallet name joined by a dash
     */
    @PrimaryColumn_()
    id!: string

    @Index_("idx_pallet_day_stat_day_027d3fa0")
    @StringColumn_({nullable: false})
    day!: string

    @StringColumn_({nullable: false})
    pallet!: string

    @IntColumn_({nullable: false})
    calls!: number
}
