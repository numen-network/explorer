import test from 'node:test'
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {fileURLToPath} from 'node:url'
import {DataSource} from 'typeorm'

const require = createRequire(import.meta.url)
const storeRequire = createRequire(require.resolve('@subsquid/typeorm-store'))
const {createOrmConfig} = storeRequire('@subsquid/typeorm-config')
const projectDir = fileURLToPath(new URL('..', import.meta.url))

test('no entity scalar column collides with a relation foreign key in TypeORM metadata', async () => {
    const ds = new DataSource(createOrmConfig({projectDir}))
    await ds.buildMetadatas()
    assert.ok(ds.entityMetadatas.length > 0, 'expected compiled entity metadata')

    const collisions = []
    for (const meta of ds.entityMetadatas) {
        const seen = new Map()
        for (const col of meta.columns) {
            if (col.relationMetadata && col.propertyName !== col.relationMetadata.propertyName) {
                collisions.push(`${meta.name}.${col.propertyName} collides with relation ${col.relationMetadata.propertyName} on column "${col.databaseName}"`)
            }
            const prev = seen.get(col.databaseName)
            if (prev != null) {
                collisions.push(`${meta.name}.${col.propertyName} duplicates column "${col.databaseName}" from ${prev}`)
            }
            seen.set(col.databaseName, col.propertyName)
        }
    }
    assert.deepEqual(collisions, [])
})
