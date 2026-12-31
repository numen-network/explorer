import {Entity as Entity_, Column as Column_, PrimaryColumn as PrimaryColumn_, Index as Index_, ManyToOne as ManyToOne_, Relation as Relation_, StringColumn as StringColumn_, BigIntColumn as BigIntColumn_, IntColumn as IntColumn_} from "@subsquid/typeorm-store"
import {Validator} from "./validator.model"

/**
 * Session payouts and quality results by UTC settlement day
 */
@Index_("idx_validator_day_validator_day_9ca1494e", ["validator", "day"], {unique: false})
@Entity_()
export class ValidatorDay {
    constructor(props?: Partial<ValidatorDay>) {
        Object.assign(this, props)
    }

    @PrimaryColumn_()
    id!: string

    @ManyToOne_(() => Validator, {nullable: true})
    validator!: Relation_<Validator>

    @StringColumn_({nullable: false})
    day!: string

    @BigIntColumn_({nullable: false})
    rewards!: bigint

    @IntColumn_({nullable: false})
    assessed!: number

    @IntColumn_({nullable: false})
    qualified!: number
}
