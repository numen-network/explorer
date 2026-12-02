module.exports = class Data1796216460461 {
    name = 'Data1796216460461'

    async up(db) {
        await db.query(`DROP INDEX "public"."idx_extrinsic_signer_ad75509b"`)
        await db.query(`DROP INDEX "public"."idx_evm_transaction_from_539e4b13"`)
        await db.query(`CREATE INDEX "idx_extrinsic_signer_id_1437cc79" ON "extrinsic" ("signer_id", "id") `)
        await db.query(`CREATE INDEX "idx_evm_transaction_from_timestamp_tx_index_bde12306" ON "evm_transaction" ("from", "timestamp", "tx_index") `)
    }

    async down(db) {
        await db.query(`DROP INDEX "public"."idx_evm_transaction_from_timestamp_tx_index_bde12306"`)
        await db.query(`DROP INDEX "public"."idx_extrinsic_signer_id_1437cc79"`)
        await db.query(`CREATE INDEX "idx_evm_transaction_from_539e4b13" ON "evm_transaction" ("from") `)
        await db.query(`CREATE INDEX "idx_extrinsic_signer_ad75509b" ON "extrinsic" ("signer_id") `)
    }
}
