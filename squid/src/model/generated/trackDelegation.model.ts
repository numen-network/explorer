import {Entity as Entity_, Column as Column_, PrimaryColumn as PrimaryColumn_, OneToOne as OneToOne_, Index as Index_, JoinColumn as JoinColumn_, Relation as Relation_, IntColumn as IntColumn_, BigIntColumn as BigIntColumn_} from "@subsquid/typeorm-store"
import {Track} from "./track.model"

/**
 * what the delegations on a track add up to, one row while any stand
 */
@Entity_()
export class TrackDelegation {
    constructor(props?: Partial<TrackDelegation>) {
        Object.assign(this, props)
    }

    /**
     * the track id
     */
    @PrimaryColumn_()
    id!: string

    @Index_("idx_track_delegation_track_c4c88032", {unique: true})
    @OneToOne_(() => Track, {nullable: true})
    @JoinColumn_()
    track!: Relation_<Track>

    @IntColumn_({nullable: false})
    delegators!: number

    @IntColumn_({nullable: false})
    delegates!: number

    @BigIntColumn_({nullable: false})
    capital!: bigint

    @BigIntColumn_({nullable: false})
    votes!: bigint
}
