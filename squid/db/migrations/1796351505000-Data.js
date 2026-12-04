module.exports = class Data1796351505000 {
    name = 'Data1796351505000'

    async up(db) {
        await db.query(`CREATE INDEX "idx_evm_log_address_topic0_2af77c1c" ON "evm_log" ("address", "topic0") `)
    }

    async down(db) {
        await db.query(`DROP INDEX "public"."idx_evm_log_address_topic0_2af77c1c"`)
    }
}
