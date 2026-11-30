import {Entity as Entity_, Column as Column_, PrimaryColumn as PrimaryColumn_, IntColumn as IntColumn_, BigIntColumn as BigIntColumn_} from "@subsquid/typeorm-store"

/**
 * single row summing the standing delegations across the chain, absent while none stand
 */
@Entity_()
export class DelegationSummary {
    constructor(props?: Partial<DelegationSummary>) {
        Object.assign(this, props)
    }

    @PrimaryColumn_()
    id!: string

    @IntColumn_({nullable: false})
    delegates!: number

    @IntColumn_({nullable: false})
    delegators!: number

    /**
     * each delegator's largest balance across tracks, summed, since conviction locks overlap
     */
    @BigIntColumn_({nullable: false})
    capital!: bigint

    /**
     * the most conviction weighted votes delegated on any one track
     */
    @BigIntColumn_({nullable: false})
    maxTrackVotes!: bigint
}
