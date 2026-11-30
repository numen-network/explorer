import {Entity as Entity_, Column as Column_, PrimaryColumn as PrimaryColumn_, Index as Index_, ManyToOne as ManyToOne_, Relation as Relation_, IntColumn as IntColumn_, BigIntColumn as BigIntColumn_} from "@subsquid/typeorm-store"
import {Delegate} from "./delegate.model"
import {Track} from "./track.model"

/**
 * what the delegations to a delegate add up to on one track
 */
@Index_("idx_delegate_track_track_votes_capital_c91c9cfa", ["track", "votes", "capital"], {unique: false})
@Entity_()
export class DelegateTrack {
    constructor(props?: Partial<DelegateTrack>) {
        Object.assign(this, props)
    }

    /**
     * the delegate and the track
     */
    @PrimaryColumn_()
    id!: string

    @Index_("idx_delegate_track_delegate_a8f8c199")
    @ManyToOne_(() => Delegate, {nullable: true})
    delegate!: Relation_<Delegate>

    @ManyToOne_(() => Track, {nullable: true})
    track!: Relation_<Track>

    @IntColumn_({nullable: false})
    delegators!: number

    @BigIntColumn_({nullable: false})
    capital!: bigint

    @BigIntColumn_({nullable: false})
    votes!: bigint
}
