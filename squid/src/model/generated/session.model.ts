import {Entity as Entity_, Column as Column_, PrimaryColumn as PrimaryColumn_, IntColumn as IntColumn_, Index as Index_, ManyToOne as ManyToOne_, Relation as Relation_, DateTimeColumn as DateTimeColumn_, StringColumn as StringColumn_, BigIntColumn as BigIntColumn_, BooleanColumn as BooleanColumn_, OneToMany as OneToMany_} from "@subsquid/typeorm-store"
import {Event} from "./event.model"
import {ValidatorDuty} from "./validatorDuty.model"
import {StallPrevote} from "./stallPrevote.model"
import {ValidatorPayout} from "./validatorPayout.model"

/**
 * one row per session from genesis on, a boundary block's events before its NewSession count toward the session it closes
 */
@Entity_()
export class Session {
    constructor(props?: Partial<Session>) {
        Object.assign(this, props)
    }

    /**
     * the session index
     */
    @PrimaryColumn_()
    id!: string

    @Index_("idx_session_index_be5ad0a6", {unique: true})
    @IntColumn_({nullable: false})
    index!: number

    /**
     * 0 for the genesis session
     */
    @IntColumn_({nullable: false})
    startBlock!: number

    /**
     * the NewSession that started it, null for the genesis session
     */
    @Index_("idx_session_start_event_579841d5")
    @ManyToOne_(() => Event, {nullable: true})
    startEvent!: Relation_<Event> | undefined | null

    /**
     * null for the genesis session, genesis has no timestamp inherent
     */
    @DateTimeColumn_({nullable: true})
    timestamp!: Date | undefined | null

    /**
     * the block before the next session starts, null while it runs
     */
    @IntColumn_({nullable: true})
    endBlock!: number | undefined | null

    /**
     * Session.Validators as its first block left it
     */
    @StringColumn_({array: true, nullable: false})
    validators!: (string)[]

    /**
     * the size of validators
     */
    @IntColumn_({nullable: false})
    validatorCount!: number

    /**
     * validators the ImOnline.SomeOffline at its end names
     */
    @IntColumn_({nullable: false})
    offline!: number

    /**
     * Validator.EquivocationReported events raised in it
     */
    @IntColumn_({nullable: false})
    equivocations!: number

    /**
     * State proof fraud slashes recorded during this session
     */
    @IntColumn_({nullable: false})
    proofFrauds!: number

    /**
     * Payout recipients, excluding the treasury
     */
    @IntColumn_({nullable: false})
    paidCount!: number

    /**
     * Null until the session settles under the quality rules
     */
    @IntColumn_({nullable: true})
    assessedCount!: number | undefined | null

    @IntColumn_({nullable: true})
    qualifiedCount!: number | undefined | null

    /**
     * The offline kick circuit breaker event, including its reported weights
     */
    @Index_("idx_session_kick_breaker_264e3a21")
    @ManyToOne_(() => Event, {nullable: true})
    kickBreaker!: Relation_<Event> | undefined | null

    /**
     * Enacted GRANDPA set and total vote weight at the last indexed block in this session
     */
    @BigIntColumn_({nullable: true})
    grandpaSetId!: bigint | undefined | null

    @BigIntColumn_({nullable: true})
    totalVotingWeight!: bigint | undefined | null

    @BigIntColumn_({nullable: true})
    totalPaidWeight!: bigint | undefined | null

    @BigIntColumn_({nullable: true})
    totalEffectiveWeight!: bigint | undefined | null

    @IntColumn_({nullable: true})
    snapshotStart!: number | undefined | null

    @BooleanColumn_({nullable: true})
    isMigrationGrace!: boolean | undefined | null

    @BooleanColumn_({nullable: true})
    finalityAdvanced!: boolean | undefined | null

    @IntColumn_({nullable: true})
    anchorCount!: number | undefined | null

    /**
     * On-chain anchor, independent of the node's local finalized head
     */
    @IntColumn_({nullable: true})
    anchorBlock!: number | undefined | null

    @StringColumn_({nullable: true})
    anchorHash!: string | undefined | null

    @BigIntColumn_({nullable: true})
    anchorSetId!: bigint | undefined | null

    @BigIntColumn_({nullable: true})
    anchorRound!: bigint | undefined | null

    @IntColumn_({nullable: true})
    stalledSessions!: number | undefined | null

    @OneToMany_(() => ValidatorDuty, e => e.session)
    duties!: Relation_<ValidatorDuty[]>

    @OneToMany_(() => StallPrevote, e => e.session)
    prevotes!: Relation_<StallPrevote[]>

    /**
     * Validator.ValidatorKicked events raised in it
     */
    @IntColumn_({nullable: false})
    kicked!: number

    /**
     * reward pot payments to validators for this session
     */
    @BigIntColumn_({nullable: false})
    rewardsPaid!: bigint

    /**
     * unallocated rewards sent to the treasury for this session
     */
    @BigIntColumn_({nullable: false})
    rewardsToTreasury!: bigint

    @OneToMany_(() => ValidatorPayout, e => e.session)
    payouts!: Relation_<ValidatorPayout[]>
}
