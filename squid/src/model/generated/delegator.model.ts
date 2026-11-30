import {Entity as Entity_, Column as Column_, PrimaryColumn as PrimaryColumn_, Index as Index_, OneToOne as OneToOne_, JoinColumn as JoinColumn_, Relation as Relation_, IntColumn as IntColumn_, BigIntColumn as BigIntColumn_} from "@subsquid/typeorm-store"
import {Account} from "./account.model"

/**
 * an account that delegations currently come from, one row while any stand
 */
@Index_("idx_delegator_capital_tracks_fe58cc6a", ["capital", "tracks"], {unique: false})
@Entity_()
export class Delegator {
    constructor(props?: Partial<Delegator>) {
        Object.assign(this, props)
    }

    /**
     * the account id
     */
    @PrimaryColumn_()
    id!: string

    @Index_("idx_delegator_account_ed581e98", {unique: true})
    @OneToOne_(() => Account, {nullable: true})
    @JoinColumn_()
    account!: Relation_<Account>

    /**
     * how many delegates its delegations point to
     */
    @IntColumn_({nullable: false})
    delegates!: number

    /**
     * how many tracks its delegations cover
     */
    @IntColumn_({nullable: false})
    tracks!: number

    /**
     * its largest balance across tracks, since conviction locks overlap
     */
    @BigIntColumn_({nullable: false})
    capital!: bigint

    /**
     * its largest conviction weighted delegation on any one track
     */
    @BigIntColumn_({nullable: false})
    maxTrackVotes!: bigint
}
