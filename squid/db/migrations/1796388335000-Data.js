module.exports = class Data1796388335000 {
    name = 'Data1796388335000'

    async up(db) {
        await db.query(`CREATE INDEX "idx_token_token0_e2507a0f" ON "token" ("token0") `)
        await db.query(`CREATE INDEX "idx_token_token1_8cc43b47" ON "token" ("token1") `)
    }

    async down(db) {
        await db.query(`DROP INDEX "public"."idx_token_token1_8cc43b47"`)
        await db.query(`DROP INDEX "public"."idx_token_token0_e2507a0f"`)
    }
}
