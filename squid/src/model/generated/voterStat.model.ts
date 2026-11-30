import {Entity as Entity_, Column as Column_, PrimaryColumn as PrimaryColumn_, OneToOne as OneToOne_, Index as Index_, JoinColumn as JoinColumn_, Relation as Relation_, BigIntColumn as BigIntColumn_, IntColumn as IntColumn_, ManyToOne as ManyToOne_} from "@subsquid/typeorm-store"
import {Account} from "./account.model"
import {Referendum} from "./referendum.model"

/**
 * an account that holds a standing direct or delegated vote on any referendum
 */
@Entity_()
export class VoterStat {
    constructor(props?: Partial<VoterStat>) {
        Object.assign(this, props)
    }

    /**
     * the account id
     */
    @PrimaryColumn_()
    id!: string

    @Index_("idx_voter_stat_account_94615b07", {unique: true})
    @OneToOne_(() => Account, {nullable: true})
    @JoinColumn_()
    account!: Relation_<Account>

    /**
     * the most conviction weighted votes it put on any one referendum, carried delegations included
     */
    @Index_("idx_voter_stat_max_voted_2c6a5eca")
    @BigIntColumn_({nullable: false})
    maxVoted!: bigint

    /**
     * the most conviction weighted votes one of its standing direct votes casts on an ongoing referendum
     */
    @BigIntColumn_({nullable: false})
    directVotes!: bigint

    @IntColumn_({nullable: false})
    aye!: number

    @IntColumn_({nullable: false})
    nay!: number

    @IntColumn_({nullable: false})
    split!: number

    @IntColumn_({nullable: false})
    abstain!: number

    /**
     * the referendum of its latest standing vote, direct or delegated, a tie in one block goes to the higher index
     */
    @Index_("idx_voter_stat_last_vote_cd62ecc5")
    @ManyToOne_(() => Referendum, {nullable: true})
    lastVote!: Relation_<Referendum>
}
