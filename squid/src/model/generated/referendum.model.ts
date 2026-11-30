import {Entity as Entity_, Column as Column_, PrimaryColumn as PrimaryColumn_, IntColumn as IntColumn_, Index as Index_, ManyToOne as ManyToOne_, Relation as Relation_, JSONColumn as JSONColumn_, StringColumn as StringColumn_, BigIntColumn as BigIntColumn_, DateTimeColumn as DateTimeColumn_, BooleanColumn as BooleanColumn_, OneToMany as OneToMany_} from "@subsquid/typeorm-store"
import {Track} from "./track.model"
import {TrackParams} from "./trackParams.model"
import {RuntimeCode} from "./runtimeCode.model"
import {Preimage} from "./preimage.model"
import {Account} from "./account.model"
import {ReferendumStatus} from "./_referendumStatus"
import {ReferendumDeposit} from "./referendumDeposit.model"

@Entity_()
export class Referendum {
    constructor(props?: Partial<Referendum>) {
        Object.assign(this, props)
    }

    @PrimaryColumn_()
    id!: string

    @Index_("idx_referendum_index_feec7826", {unique: true})
    @IntColumn_({nullable: false})
    index!: number

    @Index_("idx_referendum_track_319f8fed")
    @ManyToOne_(() => Track, {nullable: true})
    track!: Relation_<Track>

    /**
     * the track the pallet last judged the referendum under
     */
    @Index_("idx_referendum_track_params_f249d239")
    @ManyToOne_(() => TrackParams, {nullable: true})
    trackParams!: Relation_<TrackParams>

    /**
     * the proposal origin as the submit call carried it, whole
     */
    @JSONColumn_({nullable: true})
    origin!: unknown | undefined | null

    @StringColumn_({nullable: true})
    proposalHash!: string | undefined | null

    /**
     * first line of the noted metadata preimage, the rest of it is the description
     */
    @StringColumn_({nullable: true})
    title!: string | undefined | null

    @StringColumn_({nullable: true})
    description!: string | undefined | null

    /**
     * the call a proposal runs, read back from the runtime whether it sits inline or behind a preimage
     */
    @Index_("idx_referendum_proposal_pallet_d027df5d")
    @StringColumn_({nullable: true})
    proposalPallet!: string | undefined | null

    @Index_("idx_referendum_proposal_method_a540185e")
    @StringColumn_({nullable: true})
    proposalMethod!: string | undefined | null

    /**
     * the proposal call tree flattened in preorder, each node with its address and args, spend nodes carrying what they pay and when
     */
    @JSONColumn_({nullable: true})
    proposalCalls!: unknown | undefined | null

    /**
     * what the proposal asks the treasury for, summed over its spends
     */
    @BigIntColumn_({nullable: true})
    proposalAmount!: bigint | undefined | null

    /**
     * the runtime the proposal installs, read from the wasm it carries
     */
    @Index_("idx_referendum_proposal_runtime_e0ceaedc")
    @ManyToOne_(() => RuntimeCode, {nullable: true})
    proposalRuntime!: Relation_<RuntimeCode> | undefined | null

    /**
     * how many spends the proposal holds, more than one makes it staged
     */
    @IntColumn_({nullable: true})
    proposalPayouts!: number | undefined | null

    /**
     * set when every spend pays one account
     */
    @StringColumn_({nullable: true})
    proposalBeneficiary!: string | undefined | null

    /**
     * bounty this referendum moves to approve, taken from the proposal call
     */
    @Index_("idx_referendum_proposal_bounty_index_d217b665")
    @IntColumn_({nullable: true})
    proposalBountyIndex!: number | undefined | null

    /**
     * the stay in the preimage store a lookup proposal named when it was submitted, null for an inline proposal or a hash nobody had noted or requested by then
     */
    @Index_("idx_referendum_proposal_preimage_dc0f5b45")
    @ManyToOne_(() => Preimage, {nullable: true})
    proposalPreimage!: Relation_<Preimage> | undefined | null

    /**
     * the origin the submit dispatched under, which pays the submission deposit
     */
    @Index_("idx_referendum_submitter_3fca5094")
    @ManyToOne_(() => Account, {nullable: true})
    submitter!: Relation_<Account> | undefined | null

    @IntColumn_({nullable: false})
    submittedAt!: number

    @Index_("idx_referendum_submitted_timestamp_f1c3e7bf")
    @DateTimeColumn_({nullable: false})
    submittedTimestamp!: Date

    /**
     * latest block timestamp among its votes, metadata changes and status changes
     */
    @Index_("idx_referendum_last_activity_at_9402dd82")
    @DateTimeColumn_({nullable: false})
    lastActivityAt!: Date

    /**
     * an ongoing one keeps its phase in decidingSince and confirmingSince
     */
    @Index_("idx_referendum_status_24792806")
    @Column_("varchar", {length: 9, nullable: false})
    status!: ReferendumStatus

    @IntColumn_({nullable: true})
    decidingSince!: number | undefined | null

    @IntColumn_({nullable: true})
    confirmingSince!: number | undefined | null

    /**
     * Ongoing in_queue flag, true while the track is full, null once ended
     */
    @BooleanColumn_({nullable: true})
    inQueue!: boolean | undefined | null

    @IntColumn_({nullable: true})
    endedAt!: number | undefined | null

    /**
     * DispatchTime the submit asked to enact at, After counting from the confirmation block
     */
    @JSONColumn_({nullable: false})
    enactment!: unknown

    /**
     * block the pallet schedules the enactment for as it confirms, the requested moment but no sooner than the track's minEnactmentPeriod allows
     */
    @IntColumn_({nullable: true})
    enactsAt!: number | undefined | null

    /**
     * method of the Scheduler event that ended the enactment, null before it runs
     */
    @Index_("idx_referendum_enactment_status_7b5be05c")
    @StringColumn_({nullable: true})
    enactmentStatus!: string | undefined | null

    /**
     * DispatchResult of a Dispatched enactment, whole
     */
    @JSONColumn_({nullable: true})
    enactmentResult!: unknown | undefined | null

    @BigIntColumn_({nullable: false})
    ayes!: bigint

    @BigIntColumn_({nullable: false})
    nays!: bigint

    @BigIntColumn_({nullable: false})
    support!: bigint

    /**
     * issuance at the block the tally is from, the support denominator is total less inactive
     */
    @BigIntColumn_({nullable: false})
    totalIssuance!: bigint

    @BigIntColumn_({nullable: false})
    inactiveIssuance!: bigint

    /**
     * accounts holding a standing direct vote on it
     */
    @IntColumn_({nullable: false})
    directVoters!: number

    /**
     * accounts whose delegation counts through a standing standard vote on it
     */
    @IntColumn_({nullable: false})
    delegatedVoters!: number

    /**
     * capital of its standing direct votes, split parts summed
     */
    @BigIntColumn_({nullable: false})
    directCapital!: bigint

    /**
     * balance of the delegations it counts
     */
    @BigIntColumn_({nullable: false})
    delegatedCapital!: bigint

    /**
     * conviction weighted votes of its standing direct votes, split parts at a tenth
     */
    @BigIntColumn_({nullable: false})
    directVotes!: bigint

    /**
     * conviction weighted votes of the delegations it counts
     */
    @BigIntColumn_({nullable: false})
    delegatedVotes!: bigint

    /**
     * one step per lifecycle event with id, qualified name, block and timestamp, Scheduler.Dispatched steps also carry the dispatch error or null, Cancelled and Killed steps raised by an enactment carry byReferendum, the index of the enacted referendum
     */
    @JSONColumn_({nullable: false})
    timeline!: unknown

    @OneToMany_(() => ReferendumDeposit, e => e.referendum)
    deposits!: Relation_<ReferendumDeposit[]>
}
