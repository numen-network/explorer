import test from 'node:test'
import assert from 'node:assert/strict'
import {
    TRANSFER_BATCH_TOPIC,
    TRANSFER_SINGLE_TOPIC,
    TRANSFER_TOPIC,
    ZERO_ADDRESS,
    asNftTransfers,
} from '../lib/evm.js'
import {BatchData} from '../lib/batch.js'
import {recordLog} from '../lib/evmLogs.js'
import {finalizeNfts} from '../lib/nfts.js'
import {Block, EvmTransaction, NftBalance, NftCollection, NftHolder, NftToken} from '../lib/model/index.js'

const NATIVE = '0x0000000000000000000000000000000000000802'
const COL721 = '0x1111111111111111111111111111111111111111'
const COL1155 = '0x2222222222222222222222222222222222222222'
const ALICE = '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
const BOB = '0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb'
const CHARLIE = '0xcccccccccccccccccccccccccccccccccccccccc'
const OP = '0xdddddddddddddddddddddddddddddddddddddddd'
const UINT256_MAX = (1n << 256n) - 1n

const word = v => BigInt(v).toString(16).padStart(64, '0')
const topicAddr = a => '0x' + a.slice(2).padStart(64, '0')
const topicUint = v => '0x' + word(v)

function encodeString(s) {
    const hex = Buffer.from(s, 'utf8').toString('hex')
    const padded = hex.padEnd(Math.ceil(hex.length / 64) * 64, '0')
    return '0x' + word(32) + word(hex.length / 2) + padded
}

function encodeBatchData(ids, values) {
    const idsOffset = 64
    const valuesOffset = 64 + 32 * (1 + ids.length)
    return '0x' + word(idsOffset) + word(valuesOffset) + word(ids.length) + ids.map(word).join('') + word(values.length) + values.map(word).join('')
}

function makeMemoryStore() {
    const tables = new Map([
        [NftCollection, new Map()],
        [NftToken, new Map()],
        [NftBalance, new Map()],
        [NftHolder, new Map()],
    ])
    const matchIn = (val, cond) => (cond && typeof cond === 'object' && Array.isArray(cond._value) ? cond._value.includes(val) : val === cond)
    return {
        tables,
        async find(cls, opts) {
            const rows = [...(tables.get(cls)?.values() ?? [])]
            if (!opts?.where) return rows
            return rows.filter(r => Object.entries(opts.where).every(([k, cond]) => matchIn(r[k], cond)))
        },
        persist(batch) {
            for (const c of batch.nftCollections) tables.get(NftCollection).set(c.id, c)
            for (const t of batch.nftTokens) tables.get(NftToken).set(t.id, t)
            for (const b of batch.nftBalances) tables.get(NftBalance).set(b.id, b)
            for (const h of batch.nftHolders) tables.get(NftHolder).set(h.id, h)
        },
    }
}

function makeState(handlers) {
    return {
        async call(to, data) {
            return handlers.call?.(to.toLowerCase(), data.toLowerCase()) ?? null
        },
        async code() {
            return '0x6080'
        },
        async storage() {
            return '0x' + '00'.repeat(32)
        },
    }
}

function makeBlock(height, iso) {
    return new Block({id: `block-${height}`, height, timestamp: new Date(iso)})
}

test('asNftTransfers decodes ERC721 tokenId boundaries 0 and uint256 max', () => {
    for (const tokenId of [0n, UINT256_MAX]) {
        const res = asNftTransfers(
            {address: COL721, topics: [TRANSFER_TOPIC, topicAddr(ZERO_ADDRESS), topicAddr(ALICE), topicUint(tokenId)], data: '0x'},
            NATIVE
        )
        assert.deepEqual(res, [
            {collection: COL721, standard: 'ERC721', operator: null, from: ZERO_ADDRESS, to: ALICE, tokenId, amount: 1n, batchIndex: null},
        ])
    }
})

test('asNftTransfers rejects ERC20 Transfer, non-empty ERC721 data, native facade and malformed topics', () => {
    assert.equal(asNftTransfers({address: COL721, topics: [TRANSFER_TOPIC, topicAddr(ALICE), topicAddr(BOB)], data: '0x' + word(10)}, NATIVE), undefined)
    assert.equal(
        asNftTransfers({address: COL721, topics: [TRANSFER_TOPIC, topicAddr(ALICE), topicAddr(BOB), topicUint(1)], data: '0x' + word(1)}, NATIVE),
        undefined
    )
    assert.equal(
        asNftTransfers({address: NATIVE, topics: [TRANSFER_TOPIC, topicAddr(ALICE), topicAddr(BOB), topicUint(1)], data: '0x'}, NATIVE),
        undefined
    )
    assert.equal(
        asNftTransfers({address: COL721, topics: [TRANSFER_TOPIC, '0x1234', topicAddr(BOB), topicUint(1)], data: '0x'}, NATIVE),
        undefined
    )
})

test('asNftTransfers decodes ERC1155 TransferSingle including 0 and uint256 max amounts', () => {
    const res = asNftTransfers(
        {
            address: COL1155,
            topics: [TRANSFER_SINGLE_TOPIC, topicAddr(OP), topicAddr(ZERO_ADDRESS), topicAddr(ALICE)],
            data: '0x' + word(42n) + word(UINT256_MAX),
        },
        NATIVE
    )
    assert.deepEqual(res, [
        {collection: COL1155, standard: 'ERC1155', operator: OP, from: ZERO_ADDRESS, to: ALICE, tokenId: 42n, amount: UINT256_MAX, batchIndex: null},
    ])
    assert.equal(
        asNftTransfers({address: COL1155, topics: [TRANSFER_SINGLE_TOPIC, topicAddr(OP), topicAddr(ALICE), topicAddr(BOB)], data: '0x' + word(1)}, NATIVE),
        undefined
    )
})

test('asNftTransfers decodes multi-entry ERC1155 TransferBatch and ignores malformed or empty payloads', () => {
    const res = asNftTransfers(
        {
            address: COL1155,
            topics: [TRANSFER_BATCH_TOPIC, topicAddr(OP), topicAddr(ALICE), topicAddr(BOB)],
            data: encodeBatchData([0n, 7n, UINT256_MAX], [1n, 0n, 50n]),
        },
        NATIVE
    )
    assert.deepEqual(res, [
        {collection: COL1155, standard: 'ERC1155', operator: OP, from: ALICE, to: BOB, tokenId: 0n, amount: 1n, batchIndex: 0},
        {collection: COL1155, standard: 'ERC1155', operator: OP, from: ALICE, to: BOB, tokenId: 7n, amount: 0n, batchIndex: 1},
        {collection: COL1155, standard: 'ERC1155', operator: OP, from: ALICE, to: BOB, tokenId: UINT256_MAX, amount: 50n, batchIndex: 2},
    ])
    // empty batch
    assert.equal(
        asNftTransfers({address: COL1155, topics: [TRANSFER_BATCH_TOPIC, topicAddr(OP), topicAddr(ALICE), topicAddr(BOB)], data: encodeBatchData([], [])}, NATIVE),
        undefined
    )
    // mismatched lengths
    assert.equal(
        asNftTransfers({address: COL1155, topics: [TRANSFER_BATCH_TOPIC, topicAddr(OP), topicAddr(ALICE), topicAddr(BOB)], data: encodeBatchData([1n, 2n], [10n])}, NATIVE),
        undefined
    )
    // truncated data
    assert.equal(
        asNftTransfers({address: COL1155, topics: [TRANSFER_BATCH_TOPIC, topicAddr(OP), topicAddr(ALICE), topicAddr(BOB)], data: '0x1234'}, NATIVE),
        undefined
    )
})

test('finalizeNfts tracks ERC721 mint, transfer, burn, and same-batch mint-and-burn accurately', async () => {
    const store = makeMemoryStore()
    const owners = new Map()
    const balOf = new Map()
    let supply = 0n
    const state = makeState({
        call(to, data) {
            if (to !== COL721) return null
            if (data === '0x06fdde03') return encodeString('Genesis Stones')
            if (data === '0x95d89b41') return encodeString('GST')
            if (data === '0x18160ddd') return '0x' + word(supply)
            if (data.startsWith('0x6352211e')) {
                const id = BigInt('0x' + data.slice(10))
                const o = owners.get(id)
                return o ? topicAddr(o) : null
            }
            if (data.startsWith('0x70a08231')) {
                const a = '0x' + data.slice(34)
                return '0x' + word(balOf.get(a) ?? 0n)
            }
            return null
        },
    })
    const deployTx = new EvmTransaction({id: '0x' + '9'.repeat(64)})
    const createTxs = async (_ctx, _batch, ids) => new Map(ids.map(id => [id, deployTx]))

    // Batch 1: mint #0 and #1 to ALICE; also mint & burn #2 in same batch
    owners.set(0n, ALICE)
    owners.set(1n, ALICE)
    balOf.set(ALICE, 2n)
    supply = 2n
    const b1 = new BatchData()
    const blk1 = makeBlock(100, '2026-12-01T00:00:00Z')
    recordLog(b1, {address: COL721, topics: [TRANSFER_TOPIC, topicAddr(ZERO_ADDRESS), topicAddr(ALICE), topicUint(0)], data: '0x'}, {id: '100-0', logIndex: 0, transaction: null, extrinsic: null, sender: ALICE, block: blk1, at: blk1.timestamp, nativeFacade: NATIVE})
    recordLog(b1, {address: COL721, topics: [TRANSFER_TOPIC, topicAddr(ZERO_ADDRESS), topicAddr(ALICE), topicUint(1)], data: '0x'}, {id: '100-1', logIndex: 1, transaction: null, extrinsic: null, sender: ALICE, block: blk1, at: blk1.timestamp, nativeFacade: NATIVE})
    recordLog(b1, {address: COL721, topics: [TRANSFER_TOPIC, topicAddr(ZERO_ADDRESS), topicAddr(ALICE), topicUint(2)], data: '0x'}, {id: '100-2', logIndex: 2, transaction: null, extrinsic: null, sender: ALICE, block: blk1, at: blk1.timestamp, nativeFacade: NATIVE})
    recordLog(b1, {address: COL721, topics: [TRANSFER_TOPIC, topicAddr(ALICE), topicAddr(ZERO_ADDRESS), topicUint(2)], data: '0x'}, {id: '100-3', logIndex: 3, transaction: null, extrinsic: null, sender: ALICE, block: blk1, at: blk1.timestamp, nativeFacade: NATIVE})
    await finalizeNfts({store}, b1, async () => state, createTxs)
    store.persist(b1)

    const col1 = store.tables.get(NftCollection).get(COL721)
    assert.equal(col1.standard, 'ERC721')
    assert.equal(col1.name, 'Genesis Stones')
    assert.equal(col1.symbol, 'GST')
    assert.equal(col1.totalSupply, 2n)
    assert.equal(col1.tokenCount, 2)
    assert.equal(col1.holderCount, 1)
    assert.equal(col1.transferCount, 4)
    assert.equal(store.tables.get(NftToken).get(`${COL721}-2`).owner, null)
    assert.equal(store.tables.get(NftToken).get(`${COL721}-2`).holderCount, 0)
    assert.equal(store.tables.get(NftToken).get(`${COL721}-2`).transferCount, 2)

    // Batch 2: transfer #1 from ALICE to BOB, burn #0 from ALICE -> ALICE holds 0, BOB holds 1
    owners.delete(0n)
    owners.set(1n, BOB)
    balOf.set(ALICE, 0n)
    balOf.set(BOB, 1n)
    supply = 1n
    const b2 = new BatchData()
    const blk2 = makeBlock(101, '2026-12-01T00:01:00Z')
    recordLog(b2, {address: COL721, topics: [TRANSFER_TOPIC, topicAddr(ALICE), topicAddr(BOB), topicUint(1)], data: '0x'}, {id: '101-0', logIndex: 0, transaction: null, extrinsic: null, sender: ALICE, block: blk2, at: blk2.timestamp, nativeFacade: NATIVE})
    recordLog(b2, {address: COL721, topics: [TRANSFER_TOPIC, topicAddr(ALICE), topicAddr(ZERO_ADDRESS), topicUint(0)], data: '0x'}, {id: '101-1', logIndex: 1, transaction: null, extrinsic: null, sender: ALICE, block: blk2, at: blk2.timestamp, nativeFacade: NATIVE})
    await finalizeNfts({store}, b2, async () => state, createTxs)
    store.persist(b2)

    const col2 = store.tables.get(NftCollection).get(COL721)
    assert.equal(col2.totalSupply, 1n)
    assert.equal(col2.tokenCount, 1)
    assert.equal(col2.holderCount, 1)
    assert.equal(col2.transferCount, 6)
    assert.equal(col2.deployTx.id, deployTx.id)
    assert.equal(store.tables.get(NftToken).get(`${COL721}-0`).owner, null)
    assert.equal(store.tables.get(NftToken).get(`${COL721}-1`).owner, BOB)
    assert.equal(store.tables.get(NftHolder).get(`${COL721}-${ALICE}`).balance, 0n)
    assert.equal(store.tables.get(NftHolder).get(`${COL721}-${ALICE}`).tokenTypeCount, 0)
    assert.equal(store.tables.get(NftHolder).get(`${COL721}-${BOB}`).balance, 1n)
    assert.equal(store.tables.get(NftHolder).get(`${COL721}-${BOB}`).tokenTypeCount, 1)
})

test('finalizeNfts handles ERC721 without totalSupply and unexpected ownerOf target', async () => {
    const store = makeMemoryStore()
    const state = makeState({
        call(to, data) {
            if (to !== COL721) return null
            if (data === '0x06fdde03') return encodeString('NoEnum')
            if (data === '0x95d89b41') return encodeString('NE')
            if (data === '0x18160ddd') return null
            if (data.startsWith('0x6352211e')) return topicAddr(CHARLIE)
            if (data.startsWith('0x70a08231')) {
                const a = '0x' + data.slice(34)
                return '0x' + word(a === CHARLIE ? 1n : 0n)
            }
            return null
        },
    })
    const b = new BatchData()
    const blk = makeBlock(200, '2026-12-02T00:00:00Z')
    recordLog(b, {address: COL721, topics: [TRANSFER_TOPIC, topicAddr(ZERO_ADDRESS), topicAddr(ALICE), topicUint(7)], data: '0x'}, {id: '200-0', logIndex: 0, transaction: null, extrinsic: null, sender: ALICE, block: blk, at: blk.timestamp, nativeFacade: NATIVE})
    await finalizeNfts({store}, b, async () => state, async () => new Map())
    store.persist(b)

    const col = store.tables.get(NftCollection).get(COL721)
    assert.equal(col.totalSupply, null)
    assert.equal(col.tokenCount, 1)
    assert.equal(col.holderCount, 1)
    assert.equal(store.tables.get(NftToken).get(`${COL721}-7`).owner, CHARLIE)
    assert.equal(store.tables.get(NftBalance).get(`${COL721}-7-${CHARLIE}`).balance, 1n)
    assert.equal(store.tables.get(NftBalance).get(`${COL721}-7-${ALICE}`).balance, 0n)
    assert.equal(store.tables.get(NftHolder).get(`${COL721}-${CHARLIE}`).balance, 1n)
})

test('finalizeNfts tracks ERC1155 TransferBatch, holder ID Type counts and full burn transitions', async () => {
    const store = makeMemoryStore()
    const bals = new Map()
    const supplies = new Map()
    const key = (a, id) => `${a}-${id}`
    const state = makeState({
        call(to, data) {
            if (to !== COL1155) return null
            if (data === '0x06fdde03') return encodeString('Badges')
            if (data === '0x95d89b41') return encodeString('BDG')
            if (data.startsWith('0x00fdd58e')) {
                const a = '0x' + data.slice(34, 74)
                const id = BigInt('0x' + data.slice(74))
                return '0x' + word(bals.get(key(a, id)) ?? 0n)
            }
            if (data.startsWith('0xbd85b039')) {
                const id = BigInt('0x' + data.slice(10))
                return supplies.has(id) ? '0x' + word(supplies.get(id)) : null
            }
            return null
        },
    })

    // Batch 1: batch mint id=1 (100) & id=2 (50) to ALICE; only id=1 reports ERC1155Supply
    bals.set(key(ALICE, 1n), 100n)
    bals.set(key(ALICE, 2n), 50n)
    supplies.set(1n, 100n)
    const b1 = new BatchData()
    const blk1 = makeBlock(300, '2026-12-03T00:00:00Z')
    recordLog(
        b1,
        {address: COL1155, topics: [TRANSFER_BATCH_TOPIC, topicAddr(OP), topicAddr(ZERO_ADDRESS), topicAddr(ALICE)], data: encodeBatchData([1n, 2n], [100n, 50n])},
        {id: '300-0', logIndex: 0, transaction: null, extrinsic: null, sender: OP, block: blk1, at: blk1.timestamp, nativeFacade: NATIVE}
    )
    await finalizeNfts({store}, b1, async () => state, async () => new Map())
    store.persist(b1)

    const col1 = store.tables.get(NftCollection).get(COL1155)
    assert.equal(col1.standard, 'ERC1155')
    assert.equal(col1.totalSupply, null)
    assert.equal(col1.tokenCount, 2)
    assert.equal(col1.holderCount, 1)
    assert.equal(col1.transferCount, 2)
    assert.equal(b1.nftTransfers[0].id, '300-0-0')
    assert.equal(b1.nftTransfers[1].id, '300-0-1')
    assert.equal(b1.nftTransfers[1].batchIndex, 1)
    assert.equal(store.tables.get(NftToken).get(`${COL1155}-1`).totalSupply, 100n)
    assert.equal(store.tables.get(NftToken).get(`${COL1155}-2`).totalSupply, null)
    assert.equal(store.tables.get(NftHolder).get(`${COL1155}-${ALICE}`).tokenTypeCount, 2)

    // Batch 2: partial transfer id=1 (40) ALICE->BOB; full burn id=2 (50) from ALICE
    bals.set(key(ALICE, 1n), 60n)
    bals.set(key(BOB, 1n), 40n)
    bals.set(key(ALICE, 2n), 0n)
    const b2 = new BatchData()
    const blk2 = makeBlock(301, '2026-12-03T00:05:00Z')
    recordLog(
        b2,
        {address: COL1155, topics: [TRANSFER_SINGLE_TOPIC, topicAddr(ALICE), topicAddr(ALICE), topicAddr(BOB)], data: '0x' + word(1n) + word(40n)},
        {id: '301-0', logIndex: 0, transaction: null, extrinsic: null, sender: ALICE, block: blk2, at: blk2.timestamp, nativeFacade: NATIVE}
    )
    recordLog(
        b2,
        {address: COL1155, topics: [TRANSFER_SINGLE_TOPIC, topicAddr(ALICE), topicAddr(ALICE), topicAddr(ZERO_ADDRESS)], data: '0x' + word(2n) + word(50n)},
        {id: '301-1', logIndex: 1, transaction: null, extrinsic: null, sender: ALICE, block: blk2, at: blk2.timestamp, nativeFacade: NATIVE}
    )
    await finalizeNfts({store}, b2, async () => state, async () => new Map())
    store.persist(b2)

    const col2 = store.tables.get(NftCollection).get(COL1155)
    assert.equal(col2.tokenCount, 1)
    assert.equal(col2.holderCount, 2)
    assert.equal(col2.transferCount, 4)
    assert.equal(store.tables.get(NftToken).get(`${COL1155}-1`).holderCount, 2)
    assert.equal(store.tables.get(NftToken).get(`${COL1155}-2`).holderCount, 0)
    assert.equal(store.tables.get(NftHolder).get(`${COL1155}-${ALICE}`).tokenTypeCount, 1)
    assert.equal(store.tables.get(NftHolder).get(`${COL1155}-${BOB}`).tokenTypeCount, 1)
})

test('finalizeNfts anchors collection firstBlock to earlier deployTx block without changing token firstBlock', async () => {
    const store = makeMemoryStore()
    let owner = ALICE
    const state = makeState({
        call(to, data) {
            if (to !== COL721) return null
            if (data === '0x06fdde03') return encodeString('Genesis Stones')
            if (data === '0x95d89b41') return encodeString('GST')
            if (data === '0x18160ddd') return '0x' + word(1n)
            if (data.startsWith('0x6352211e')) return topicAddr(owner)
            if (data.startsWith('0x70a08231')) {
                const a = '0x' + data.slice(34)
                return '0x' + word(a === owner ? 1n : 0n)
            }
            return null
        },
    })
    const deployTx = new EvmTransaction({id: '0x' + 'a'.repeat(64), block: makeBlock(99, '2026-12-01T00:00:00Z')})
    const createTxs = async (_ctx, _batch, ids) => new Map(ids.map(id => [id, deployTx]))

    const b1 = new BatchData()
    const blk1 = makeBlock(100, '2026-12-01T00:01:00Z')
    recordLog(b1, {address: COL721, topics: [TRANSFER_TOPIC, topicAddr(ZERO_ADDRESS), topicAddr(ALICE), topicUint(0)], data: '0x'}, {id: '100-0', logIndex: 0, transaction: null, extrinsic: null, sender: ALICE, block: blk1, at: blk1.timestamp, nativeFacade: NATIVE})
    await finalizeNfts({store}, b1, async () => state, createTxs)
    store.persist(b1)

    const col1 = store.tables.get(NftCollection).get(COL721)
    assert.equal(col1.deployTx.id, deployTx.id)
    assert.equal(col1.firstBlock, 99)
    assert.equal(store.tables.get(NftToken).get(`${COL721}-0`).firstBlock, 100)

    owner = BOB
    const b2 = new BatchData()
    const blk2 = makeBlock(105, '2026-12-01T00:06:00Z')
    recordLog(b2, {address: COL721, topics: [TRANSFER_TOPIC, topicAddr(ALICE), topicAddr(BOB), topicUint(0)], data: '0x'}, {id: '105-0', logIndex: 0, transaction: null, extrinsic: null, sender: ALICE, block: blk2, at: blk2.timestamp, nativeFacade: NATIVE})
    await finalizeNfts({store}, b2, async () => state, async () => new Map())
    store.persist(b2)

    const col2 = store.tables.get(NftCollection).get(COL721)
    assert.equal(col2.deployTx.id, deployTx.id)
    assert.equal(col2.firstBlock, 99)
    assert.equal(col2.transferCount, 2)
    assert.equal(store.tables.get(NftToken).get(`${COL721}-0`).firstBlock, 100)
})

test('finalizeNfts falls back to first transfer block when deployTx is absent, lacks block, or is not earlier', async () => {
    const state = makeState({
        call(to, data) {
            if (to !== COL721) return null
            if (data === '0x06fdde03') return encodeString('Genesis Stones')
            if (data === '0x95d89b41') return encodeString('GST')
            if (data === '0x18160ddd') return '0x' + word(1n)
            if (data.startsWith('0x6352211e')) return topicAddr(ALICE)
            if (data.startsWith('0x70a08231')) {
                const a = '0x' + data.slice(34)
                return '0x' + word(a === ALICE ? 1n : 0n)
            }
            return null
        },
    })
    const cases = [
        {deployTx: null, expectedTxId: null},
        {deployTx: new EvmTransaction({id: '0x' + '1'.repeat(64)}), expectedTxId: '0x' + '1'.repeat(64)},
        {deployTx: new EvmTransaction({id: '0x' + '2'.repeat(64), block: makeBlock(100, '2026-12-01T00:01:00Z')}), expectedTxId: '0x' + '2'.repeat(64)},
        {deployTx: new EvmTransaction({id: '0x' + '3'.repeat(64), block: makeBlock(101, '2026-12-01T00:02:00Z')}), expectedTxId: '0x' + '3'.repeat(64)},
    ]

    for (const {deployTx, expectedTxId} of cases) {
        const store = makeMemoryStore()
        const b = new BatchData()
        const blk = makeBlock(100, '2026-12-01T00:01:00Z')
        recordLog(b, {address: COL721, topics: [TRANSFER_TOPIC, topicAddr(ZERO_ADDRESS), topicAddr(ALICE), topicUint(0)], data: '0x'}, {id: '100-0', logIndex: 0, transaction: null, extrinsic: null, sender: ALICE, block: blk, at: blk.timestamp, nativeFacade: NATIVE})
        const createTxs = deployTx ? async (_ctx, _batch, ids) => new Map(ids.map(id => [id, deployTx])) : async () => new Map()
        await finalizeNfts({store}, b, async () => state, createTxs)
        store.persist(b)

        const col = store.tables.get(NftCollection).get(COL721)
        assert.equal(col.firstBlock, 100)
        assert.equal(col.deployTx?.id ?? null, expectedTxId)
    }
})
