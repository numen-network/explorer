import {Entity as Entity_, Column as Column_, PrimaryColumn as PrimaryColumn_, Index as Index_, StringColumn as StringColumn_, ManyToOne as ManyToOne_, Relation as Relation_, IntColumn as IntColumn_, BigIntColumn as BigIntColumn_} from "@subsquid/typeorm-store"
import {Token} from "./token.model"

/**
 * one token's transfers, mints, burns and closing supply and holders on one UTC day
 */
@Index_("idx_token_day_stat_token_day_8099f57d", ["token", "day"], {unique: false})
@Index_("idx_token_day_stat_day_transfers_0abeba35", ["day", "transfers"], {unique: false})
@Entity_()
export class TokenDayStat {
    constructor(props?: Partial<TokenDayStat>) {
        Object.assign(this, props)
    }

    /**
     * the UTC day and the token address joined by a dash
     */
    @PrimaryColumn_()
    id!: string

    @StringColumn_({nullable: false})
    day!: string

    @ManyToOne_(() => Token, {nullable: true})
    token!: Relation_<Token>

    @IntColumn_({nullable: false})
    transfers!: number

    @BigIntColumn_({nullable: false})
    transferVolume!: bigint

    /**
     * distinct non-zero addresses appearing as sender or recipient that day
     */
    @IntColumn_({nullable: false})
    transferAccounts!: number

    @IntColumn_({nullable: false})
    mintCount!: number

    @BigIntColumn_({nullable: false})
    mintVolume!: bigint

    @IntColumn_({nullable: false})
    burnCount!: number

    @BigIntColumn_({nullable: false})
    burnVolume!: bigint

    /**
     * what the contract answered to totalSupply at the day's last block, null when it answered nothing
     */
    @BigIntColumn_({nullable: true})
    totalSupply!: bigint | undefined | null

    /**
     * holders whose balanceOf answer was above zero at the day's last block
     */
    @IntColumn_({nullable: false})
    holderCount!: number
}
