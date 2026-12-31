import {Entity as Entity_, Column as Column_, PrimaryColumn as PrimaryColumn_, Index as Index_, ManyToOne as ManyToOne_, Relation as Relation_, StringColumn as StringColumn_, BigIntColumn as BigIntColumn_, BooleanColumn as BooleanColumn_, JSONColumn as JSONColumn_, DateTimeColumn as DateTimeColumn_} from "@subsquid/typeorm-store"
import {Session} from "./session.model"
import {Validator} from "./validator.model"

/**
 * Quality evidence and weights at the last indexed block of a sitting session
 */
@Index_("idx_validator_duty_validator_settled_at_daadb0c0", ["validator", "settledAt"], {unique: false})
@Entity_()
export class ValidatorDuty {
    constructor(props?: Partial<ValidatorDuty>) {
        Object.assign(this, props)
    }

    @PrimaryColumn_()
    id!: string

    @Index_("idx_validator_duty_session_4f297b97")
    @ManyToOne_(() => Session, {nullable: true})
    session!: Relation_<Session>

    @ManyToOne_(() => Validator, {nullable: true})
    validator!: Relation_<Validator>

    @StringColumn_({nullable: true})
    grandpaId!: string | undefined | null

    @BigIntColumn_({nullable: true})
    votingWeight!: bigint | undefined | null

    @BigIntColumn_({nullable: true})
    effectiveWeight!: bigint | undefined | null

    @BigIntColumn_({nullable: true})
    paidWeight!: bigint | undefined | null

    @BooleanColumn_({nullable: false})
    voted!: boolean

    @BooleanColumn_({nullable: false})
    voteExempt!: boolean

    /**
     * The two StateProofs records, including their challenge status
     */
    @JSONColumn_({nullable: true})
    proof1!: unknown | undefined | null

    @JSONColumn_({nullable: true})
    proof2!: unknown | undefined | null

    /**
     * Null while running, during migration grace or outside the assessed set
     */
    @BooleanColumn_({nullable: true})
    qualified!: boolean | undefined | null

    @DateTimeColumn_({nullable: true})
    settledAt!: Date | undefined | null
}
