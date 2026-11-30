module.exports = class Data1795974906050 {
    name = 'Data1795974906050'

    async up(db) {
        await db.query(`DROP INDEX "public"."idx_delegate_track_track_0e611b73"`)
        await db.query(`DROP INDEX "public"."idx_delegation_action_target_e94904f8"`)
        await db.query(`CREATE INDEX "idx_delegate_track_track_votes_capital_c91c9cfa" ON "delegate_track" ("track_id", "votes", "capital") `)
        await db.query(`CREATE INDEX "idx_delegate_max_track_votes_delegated_delegators_a8fca6e8" ON "delegate" ("max_track_votes", "delegated", "delegators") `)
        await db.query(`CREATE INDEX "idx_delegation_action_target_block_index_in_block_79591c0d" ON "delegation_action" ("target_id", "block", "index_in_block") `)
    }

    async down(db) {
        await db.query(`DROP INDEX "public"."idx_delegation_action_target_block_index_in_block_79591c0d"`)
        await db.query(`DROP INDEX "public"."idx_delegate_max_track_votes_delegated_delegators_a8fca6e8"`)
        await db.query(`DROP INDEX "public"."idx_delegate_track_track_votes_capital_c91c9cfa"`)
        await db.query(`CREATE INDEX "idx_delegation_action_target_e94904f8" ON "delegation_action" ("target_id") `)
        await db.query(`CREATE INDEX "idx_delegate_track_track_0e611b73" ON "delegate_track" ("track_id") `)
    }
}
