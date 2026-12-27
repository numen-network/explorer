import {Entity as Entity_, Column as Column_, PrimaryColumn as PrimaryColumn_, ManyToOne as ManyToOne_, Index as Index_, Relation as Relation_, OneToOne as OneToOne_, JoinColumn as JoinColumn_, BigIntColumn as BigIntColumn_} from "@subsquid/typeorm-store"
import {Session} from "./session.model"
import {Validator} from "./validator.model"
import {Event} from "./event.model"

/**
 * a payment from the validator pot at the end of a session
 */
@Entity_()
export class ValidatorPayout {
    constructor(props?: Partial<ValidatorPayout>) {
        Object.assign(this, props)
    }

    @PrimaryColumn_()
    id!: string

    @Index_("idx_validator_payout_session_b1cd6430")
    @ManyToOne_(() => Session, {nullable: true})
    session!: Relation_<Session>

    @Index_("idx_validator_payout_validator_dfb26bd8")
    @ManyToOne_(() => Validator, {nullable: true})
    validator!: Relation_<Validator>

    @Index_("idx_validator_payout_event_d6192ee6", {unique: true})
    @OneToOne_(() => Event, {nullable: true})
    @JoinColumn_()
    event!: Relation_<Event>

    @BigIntColumn_({nullable: false})
    amount!: bigint
}
