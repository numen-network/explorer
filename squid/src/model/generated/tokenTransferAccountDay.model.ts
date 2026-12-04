import {Entity as Entity_, Column as Column_, PrimaryColumn as PrimaryColumn_, Index as Index_, StringColumn as StringColumn_} from "@subsquid/typeorm-store"

/**
 * one non-zero address that sent or received one token on one UTC day
 */
@Index_("idx_token_transfer_account_day_day_token_c91e3853", ["day", "token"], {unique: false})
@Entity_()
export class TokenTransferAccountDay {
    constructor(props?: Partial<TokenTransferAccountDay>) {
        Object.assign(this, props)
    }

    /**
     * the UTC day, the token address and the account H160 joined by dashes
     */
    @PrimaryColumn_()
    id!: string

    @StringColumn_({nullable: false})
    day!: string

    @Index_("idx_token_transfer_account_day_token_8bcb9f75")
    @StringColumn_({nullable: false})
    token!: string

    @StringColumn_({nullable: false})
    account!: string
}
