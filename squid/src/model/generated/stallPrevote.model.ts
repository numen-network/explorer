import {Entity as Entity_, Column as Column_, PrimaryColumn as PrimaryColumn_, Index as Index_, OneToOne as OneToOne_, JoinColumn as JoinColumn_, Relation as Relation_, ManyToOne as ManyToOne_, BigIntColumn as BigIntColumn_, IntColumn as IntColumn_, StringColumn as StringColumn_, BooleanColumn as BooleanColumn_} from "@subsquid/typeorm-store"
import {Event} from "./event.model"
import {Session} from "./session.model"
import {Account} from "./account.model"

/**
 * Each recorded stall prevote, including replacements
 */
@Index_("idx_stall_prevote_session_account_5741ee1e", ["session", "account"], {unique: false})
@Entity_()
export class StallPrevote {
    constructor(props?: Partial<StallPrevote>) {
        Object.assign(this, props)
    }

    @PrimaryColumn_()
    id!: string

    @Index_("idx_stall_prevote_event_4944cc2d", {unique: true})
    @OneToOne_(() => Event, {nullable: true})
    @JoinColumn_()
    event!: Relation_<Event>

    @ManyToOne_(() => Session, {nullable: true})
    session!: Relation_<Session>

    @Index_("idx_stall_prevote_account_0af1af01")
    @ManyToOne_(() => Account, {nullable: true})
    account!: Relation_<Account>

    @BigIntColumn_({nullable: false})
    setId!: bigint

    @BigIntColumn_({nullable: false})
    round!: bigint

    @IntColumn_({nullable: false})
    targetNumber!: number

    @StringColumn_({nullable: false})
    targetHash!: string

    @BooleanColumn_({nullable: false})
    isCanonical!: boolean

    @IntColumn_({nullable: false})
    recordedAt!: number
}
