import {readFileSync} from 'node:fs'
import {createServer} from 'node:http'
import {createYoga} from 'graphql-yoga'
import data from './data.js'
import {mockSchema} from './engine.js'
import {schema} from './schema.js'

const runtimeVersions = readFileSync(new URL('../squid/specVersions.jsonl', import.meta.url), 'utf8')
    .split('\n')
    .filter(Boolean)
    .map(line => {
        const v = JSON.parse(line)
        return {
            id: String(v.specVersion),
            specName: v.specName,
            specVersion: v.specVersion,
            implName: v.specName,
            implVersion: 1,
            transactionVersion: 1,
            firstBlock: v.blockNumber ?? 0,
            metadata: v.metadata,
        }
    })

const yoga = createYoga({schema: mockSchema(schema, {...data, runtimeVersions}), maskedErrors: false})

createServer(yoga).listen(4350, '127.0.0.1', () => console.log('mock graphql on http://127.0.0.1:4350/graphql'))
