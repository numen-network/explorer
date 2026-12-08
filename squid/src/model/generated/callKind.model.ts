import {Entity as Entity_, Column as Column_, PrimaryColumn as PrimaryColumn_, StringColumn as StringColumn_, Index as Index_, IntColumn as IntColumn_} from "@subsquid/typeorm-store"

/**
 * every pallet and method the chain has actually seen at any depth of a call tree, so a call picker offers real options instead of a hardcoded list
 */
@Entity_()
export class CallKind {
    constructor(props?: Partial<CallKind>) {
        Object.assign(this, props)
    }

    /**
     * pallet.method
     */
    @PrimaryColumn_()
    id!: string

    @Index_("idx_call_kind_pallet_97f22f04")
    @StringColumn_({nullable: false})
    pallet!: string

    @StringColumn_({nullable: false})
    method!: string

    @IntColumn_({nullable: false})
    total!: number

    @IntColumn_({nullable: false})
    rootTotal!: number

    @IntColumn_({nullable: false})
    successTotal!: number

    @IntColumn_({nullable: false})
    failedTotal!: number

    @IntColumn_({nullable: false})
    unappliedTotal!: number

    @IntColumn_({nullable: false})
    rootSuccessTotal!: number

    @IntColumn_({nullable: false})
    rootFailedTotal!: number

    @IntColumn_({nullable: false})
    rootUnappliedTotal!: number
}
