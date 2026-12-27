import {Entity as Entity_, Column as Column_, PrimaryColumn as PrimaryColumn_, Index as Index_, StringColumn as StringColumn_, ManyToOne as ManyToOne_, Relation as Relation_, BooleanColumn as BooleanColumn_, BigIntColumn as BigIntColumn_, IntColumn as IntColumn_} from "@subsquid/typeorm-store"
import {Account} from "./account.model"

/**
 * one account's day, written only for a day a block touched it
 */
@Index_("idx_account_day_account_day_ad028897", ["account", "day"], {unique: false})
@Index_("idx_account_day_active_day_0a8221e1", ["active", "day"], {unique: false})
@Entity_()
export class AccountDay {
    constructor(props?: Partial<AccountDay>) {
        Object.assign(this, props)
    }

    @PrimaryColumn_()
    id!: string

    @Index_("idx_account_day_day_1f70b32f")
    @StringColumn_({nullable: false})
    day!: string

    @ManyToOne_(() => Account, {nullable: true})
    account!: Relation_<Account>

    /**
     * true when the account signed an extrinsic, dispatched a call as origin, or sent an EVM transaction that day
     */
    @BooleanColumn_({nullable: false})
    active!: boolean

    /**
     * balance data at the day's last block
     */
    @BigIntColumn_({nullable: false})
    free!: bigint

    @BigIntColumn_({nullable: false})
    reserved!: bigint

    @BigIntColumn_({nullable: false})
    frozen!: bigint

    /**
     * how much transfer_allow_death can move at the day's last block
     */
    @BigIntColumn_({nullable: false})
    transferable!: bigint

    /**
     * signed extrinsics
     */
    @IntColumn_({nullable: false})
    extrinsics!: number

    @IntColumn_({nullable: false})
    transfersIn!: number

    @IntColumn_({nullable: false})
    transfersOut!: number

    @BigIntColumn_({nullable: false})
    transferInVolume!: bigint

    @BigIntColumn_({nullable: false})
    transferOutVolume!: bigint

    /**
     * fees this account paid, split the way the chain deposited them
     */
    @BigIntColumn_({nullable: false})
    fees!: bigint

    @BigIntColumn_({nullable: false})
    feeTreasury!: bigint

    @BigIntColumn_({nullable: false})
    feeValidatorPot!: bigint

    @BigIntColumn_({nullable: false})
    feeMiner!: bigint

    @BigIntColumn_({nullable: false})
    tip!: bigint
}
