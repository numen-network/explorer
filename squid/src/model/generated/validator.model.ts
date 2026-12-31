import {Entity as Entity_, Column as Column_, PrimaryColumn as PrimaryColumn_, OneToOne as OneToOne_, Index as Index_, JoinColumn as JoinColumn_, Relation as Relation_, BooleanColumn as BooleanColumn_, StringColumn as StringColumn_, BigIntColumn as BigIntColumn_, IntColumn as IntColumn_, OneToMany as OneToMany_, JSONColumn as JSONColumn_} from "@subsquid/typeorm-store"
import {Account} from "./account.model"
import {ValidatorDuty} from "./validatorDuty.model"
import {ValidatorDay} from "./validatorDay.model"
import {ValidatorPayout} from "./validatorPayout.model"
import {ValidatorOffence} from "./validatorOffence.model"

@Entity_()
export class Validator {
    constructor(props?: Partial<Validator>) {
        Object.assign(this, props)
    }

    @PrimaryColumn_()
    id!: string

    @Index_("idx_validator_account_6c60d32a", {unique: true})
    @OneToOne_(() => Account, {nullable: true})
    @JoinColumn_()
    account!: Relation_<Account>

    @Index_("idx_validator_active_c83c422c")
    @BooleanColumn_({nullable: false})
    active!: boolean

    /**
     * status of the current lock or bond, Released once the record is removed
     */
    @StringColumn_({nullable: false})
    status!: string

    @BigIntColumn_({nullable: false})
    lockedAmount!: bigint

    @IntColumn_({nullable: true})
    lockExpiry!: number | undefined | null

    /**
     * amount in escrow, zero for a seat without stake and null without a bond record
     */
    @BigIntColumn_({nullable: true})
    bondedAmount!: bigint | undefined | null

    /**
     * scheduled refund height from the bond record
     */
    @IntColumn_({nullable: true})
    unlockBlock!: number | undefined | null

    /**
     * consecutive offline sessions reported by the validator pallet under escrow staking
     */
    @IntColumn_({nullable: true})
    offlineSessionCount!: number | undefined | null

    /**
     * GRANDPA weight in the enacted authority set, null outside the set
     */
    @BigIntColumn_({nullable: true})
    votingWeight!: bigint | undefined | null

    /**
     * Paid weight from the running session snapshot, null outside the snapshot
     */
    @BigIntColumn_({nullable: true})
    paidWeight!: bigint | undefined | null

    @OneToMany_(() => ValidatorDuty, e => e.validator)
    duties!: Relation_<ValidatorDuty[]>

    @OneToMany_(() => ValidatorDay, e => e.validator)
    days!: Relation_<ValidatorDay[]>

    /**
     * session rewards paid to this account since genesis
     */
    @BigIntColumn_({nullable: false})
    rewards!: bigint

    @OneToMany_(() => ValidatorPayout, e => e.validator)
    payouts!: Relation_<ValidatorPayout[]>

    /**
     * the full ValidatorKicked reason until the validator rejoins
     */
    @JSONColumn_({nullable: true})
    kicked!: unknown | undefined | null

    /**
     * the block at which the validator can rejoin, from RejoinCooldown
     */
    @IntColumn_({nullable: true})
    rejoinCooldown!: number | undefined | null

    @IntColumn_({nullable: false})
    firstSeenBlock!: number

    /**
     * the last session it was active in, null if it never was
     */
    @IntColumn_({nullable: true})
    lastActiveSession!: number | undefined | null

    @OneToMany_(() => ValidatorOffence, e => e.validator)
    offences!: Relation_<ValidatorOffence[]>
}
