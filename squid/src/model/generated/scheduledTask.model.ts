import {Entity as Entity_, Column as Column_, PrimaryColumn as PrimaryColumn_, Index as Index_, IntColumn as IntColumn_, StringColumn as StringColumn_, JSONColumn as JSONColumn_, ManyToOne as ManyToOne_, Relation as Relation_, DateTimeColumn as DateTimeColumn_, BooleanColumn as BooleanColumn_} from "@subsquid/typeorm-store"
import {Preimage} from "./preimage.model"
import {Referendum} from "./referendum.model"
import {Extrinsic} from "./extrinsic.model"
import {Event} from "./event.model"

/**
 * one row per Scheduler.Scheduled event, keyed by its event id since the chain
 * reuses a task address once the slot clears
 */
@Index_("idx_scheduled_task_status_when_index_e9bce54e", ["status", "when", "index"], {unique: false})
@Index_("idx_scheduled_task_status_call_pallet_ae93b129", ["status", "callPallet"], {unique: false})
@Index_("idx_scheduled_task_ended_block_ended_index_in_block_597817d5", ["endedBlock", "endedIndexInBlock"], {unique: false})
@Entity_()
export class ScheduledTask {
    constructor(props?: Partial<ScheduledTask>) {
        Object.assign(this, props)
    }

    /**
     * the id of the Scheduled event that placed it
     */
    @PrimaryColumn_()
    id!: string

    /**
     * block the task was scheduled to run at
     */
    @Index_("idx_scheduled_task_when_fc4f843f")
    @IntColumn_({nullable: false})
    when!: number

    /**
     * slot index in Agenda at when
     */
    @IntColumn_({nullable: false})
    index!: number

    /**
     * Scheduled while waiting in Agenda, then Canceled, Dispatched, CallUnavailable or PermanentlyOverweight
     */
    @StringColumn_({nullable: false})
    status!: string

    /**
     * task name from Agenda maybeId, null on an unnamed task or one canceled in its scheduling block
     */
    @Index_("idx_scheduled_task_name_47637d90")
    @StringColumn_({nullable: true})
    name!: string | undefined | null

    /**
     * scheduler priority from 0 to 255, lower runs first
     */
    @IntColumn_({nullable: true})
    priority!: number | undefined | null

    /**
     * OriginCaller from Agenda, whole
     */
    @JSONColumn_({nullable: true})
    origin!: unknown | undefined | null

    /**
     * Bounded call from Agenda, whole
     */
    @JSONColumn_({nullable: true})
    call!: unknown | undefined | null

    /**
     * blake2_256 of an inline call or the hash a lookup call names
     */
    @Index_("idx_scheduled_task_call_hash_e74e1f42")
    @StringColumn_({nullable: true})
    callHash!: string | undefined | null

    /**
     * stay in the preimage store a lookup call named, null for an inline call or a hash the store never held
     */
    @Index_("idx_scheduled_task_preimage_0599df32")
    @ManyToOne_(() => Preimage, {nullable: true})
    preimage!: Relation_<Preimage> | undefined | null

    /**
     * outer call read from inline bytes or a noted preimage
     */
    @Index_("idx_scheduled_task_call_pallet_a95f0b3e")
    @StringColumn_({nullable: true})
    callPallet!: string | undefined | null

    @Index_("idx_scheduled_task_call_method_62df31af")
    @StringColumn_({nullable: true})
    callMethod!: string | undefined | null

    /**
     * call tree flattened in preorder, shaped like Referendum.proposalCalls
     */
    @JSONColumn_({nullable: true})
    calls!: unknown | undefined | null

    /**
     * blocks between runs of a periodic task
     */
    @IntColumn_({nullable: true})
    period!: number | undefined | null

    /**
     * runs still left in Agenda after this one
     */
    @IntColumn_({nullable: true})
    repetitions!: number | undefined | null

    /**
     * retry ceiling from Scheduler.Retries
     */
    @IntColumn_({nullable: true})
    totalRetries!: number | undefined | null

    /**
     * retries still left in Scheduler.Retries
     */
    @IntColumn_({nullable: true})
    remainingRetries!: number | undefined | null

    /**
     * blocks before a failed run retries
     */
    @IntColumn_({nullable: true})
    retryPeriod!: number | undefined | null

    /**
     * referendum whose enactment this task runs, matched by its enactment id
     */
    @Index_("idx_scheduled_task_referendum_bd17d84a")
    @ManyToOne_(() => Referendum, {nullable: true})
    referendum!: Relation_<Referendum> | undefined | null

    @Index_("idx_scheduled_task_scheduled_block_9bd5226c")
    @IntColumn_({nullable: false})
    scheduledBlock!: number

    @DateTimeColumn_({nullable: false})
    scheduledAt!: Date

    /**
     * extrinsic that placed the task, null when a block hook or another task scheduled it
     */
    @Index_("idx_scheduled_task_extrinsic_376e8239")
    @ManyToOne_(() => Extrinsic, {nullable: true})
    extrinsic!: Relation_<Extrinsic> | undefined | null

    @IntColumn_({nullable: true})
    endedBlock!: number | undefined | null

    @IntColumn_({nullable: true})
    endedIndexInBlock!: number | undefined | null

    @DateTimeColumn_({nullable: true})
    endedAt!: Date | undefined | null

    /**
     * event that ended this task
     */
    @Index_("idx_scheduled_task_end_event_99625ec3")
    @ManyToOne_(() => Event, {nullable: true})
    endEvent!: Relation_<Event> | undefined | null

    /**
     * DispatchResult of a Dispatched task, whole
     */
    @JSONColumn_({nullable: true})
    result!: unknown | undefined | null

    /**
     * true when PeriodicFailed dropped the next run of this task
     */
    @BooleanColumn_({nullable: false})
    periodicFailed!: boolean

    /**
     * true when RetryFailed dropped the retry of this task
     */
    @BooleanColumn_({nullable: false})
    retryFailed!: boolean
}
