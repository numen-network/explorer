import test from 'node:test'
import assert from 'node:assert/strict'
import {BatchData} from '../lib/batch.js'
import {TRANSFER_TOPIC, ZERO_ADDRESS} from '../lib/evm.js'
import {recordLog} from '../lib/evmLogs.js'
import {finalizeTokens} from '../lib/tokens.js'
import {Block, EvmLog, EvmTransaction, Token, TokenDayStat, TokenHolder, TokenTransferAccountDay} from '../lib/model/index.js'

const NATIVE = '0x0000000000000000000000000000000000000802'
const TOKEN = '0x1111111111111111111111111111111111111111'
const OTHER = '0x9999999999999999999999999999999999999999'
const ALICE = '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
const BOB = '0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb'
const CHARLIE = '0xcccccccccccccccccccccccccccccccccccccccc'

const word = v => BigInt(v).toString(16).padStart(64, '0')
const topicAddr = a => '0x' + a.slice(2).padStart(64, '0')

function encodeString(s) {
    const hex = Buffer.from(s, 'utf8').toString('hex')
    const padded = hex.padEnd(Math.ceil(hex.length / 64) * 64, '0')
    return '0x' + word(32) + word(hex.length / 2) + padded
}

function makeMemoryStore() {
    const tables = new Map([
        [Token, new Map()],
        [TokenHolder, new Map()],
        [TokenDayStat, new Map()],
        [TokenTransferAccountDay, new Map()],
    ])
    const matchIn = (val, cond) => (cond && typeof cond === 'object' && Array.isArray(cond._value) ? cond._value.includes(val) : val === cond)
    const findRows = (cls, where) => {
        const rows = [...(tables.get(cls)?.values() ?? [])]
        if (!where) return rows
        return rows.filter(r => Object.entries(where).every(([k, cond]) => matchIn(r[k], cond)))
    }
    return {
        tables,
        async find(cls, opts) {
            return findRows(cls, opts?.where)
        },
        async findBy(cls, where) {
            return findRows(cls, where)
        },
        persist(batch) {
            for (const t of batch.tokens) tables.get(Token).set(t.id, t)
            for (const h of batch.holders) tables.get(TokenHolder).set(h.id, h)
            for (const d of batch.tokenDays) tables.get(TokenDayStat).set(d.id, d)
            for (const a of batch.tokenTransferAccountDays) tables.get(TokenTransferAccountDay).set(a.id, a)
        },
    }
}

function makeTokenState({name = 'Orbit Dollar', symbol = 'oUSD', decimals = 6, supply = 0n, balances = {}} = {}) {
    const balMap = Object.fromEntries(Object.entries(balances).map(([k, v]) => [k.toLowerCase(), v]))
    return {
        async call(to, data) {
            if (to.toLowerCase() !== TOKEN) return null
            const sel = data.slice(0, 10).toLowerCase()
            if (sel === '0x06fdde03') return encodeString(name)
            if (sel === '0x95d89b41') return encodeString(symbol)
            if (sel === '0x313ce567') return '0x' + word(decimals)
            if (sel === '0x18160ddd') return supply === null ? null : '0x' + word(supply)
            if (sel === '0x70a08231') {
                const holder = '0x' + data.slice(34, 74).toLowerCase()
                const v = balMap[holder] ?? 0n
                return v === null ? null : '0x' + word(v)
            }
            return null
        },
        async code() {
            return '0x6080'
        },
        async storage() {
            return '0x' + '00'.repeat(32)
        },
    }
}

function bookBlock(batch, height, iso) {
    const at = new Date(iso)
    const day = at.toISOString().slice(0, 10)
    const header = {height, hash: `0x${height.toString(16).padStart(64, '0')}`}
    batch.dayDeltas.set(day, {header})
    return {block: new Block({id: `block-${height}`, height, timestamp: at}), header, at}
}

function addTransfer(batch, block, at, logIndex, from, to, amount) {
    recordLog(
        batch,
        {address: TOKEN, topics: [TRANSFER_TOPIC, topicAddr(from), topicAddr(to)], data: '0x' + word(amount)},
        {id: `${block.id}-${logIndex}`, logIndex, transaction: null, extrinsic: null, sender: from, block, at, nativeFacade: NATIVE}
    )
}

const noCreateTxs = async () => new Map()

test('same-day mint, transfer, self-transfer and burn tally exact counts, volumes and distinct accounts', async () => {
    const store = makeMemoryStore()
    const batch = new BatchData()
    const {block, header, at} = bookBlock(batch, 100, '2026-09-01T12:00:00.000Z')

    addTransfer(batch, block, at, 0, ZERO_ADDRESS, ALICE, 1000n)
    addTransfer(batch, block, at, 1, ALICE, BOB, 300n)
    addTransfer(batch, block, at, 2, BOB, BOB, 50n)
    addTransfer(batch, block, at, 3, BOB, ZERO_ADDRESS, 300n)

    const headState = makeTokenState({supply: 700n, balances: {[ALICE]: 700n, [BOB]: 0n}})
    let historicalCalls = 0
    await finalizeTokens(
        {store},
        batch,
        header,
        async () => headState,
        async () => {
            historicalCalls += 1
            return headState
        },
        noCreateTxs
    )

    assert.equal(historicalCalls, 0)
    assert.equal(batch.tokens.length, 1)
    assert.equal(batch.tokens[0].transferCount, 4)
    assert.equal(batch.tokens[0].holderCount, 1)
    assert.equal(batch.tokens[0].totalSupply, 700n)

    assert.equal(batch.tokenDays.length, 1)
    const dayRow = batch.tokenDays[0]
    assert.equal(dayRow.id, `2026-09-01-${TOKEN}`)
    assert.equal(dayRow.transfers, 4)
    assert.equal(dayRow.transferVolume, 1650n)
    assert.equal(dayRow.mintCount, 1)
    assert.equal(dayRow.mintVolume, 1000n)
    assert.equal(dayRow.burnCount, 1)
    assert.equal(dayRow.burnVolume, 300n)
    assert.equal(dayRow.transferAccounts, 2)
    assert.equal(dayRow.totalSupply, 700n)
    assert.equal(dayRow.holderCount, 1)
    assert.deepEqual(
        batch.tokenTransferAccountDays.map(a => a.account).sort(),
        [ALICE, BOB]
    )
})

test('multi-day batch snapshots closing totalSupply and holderCount chronologically per UTC day', async () => {
    const store = makeMemoryStore()
    const batch = new BatchData()
    const d1 = bookBlock(batch, 10, '2026-09-01T23:55:00.000Z')
    const d2 = bookBlock(batch, 20, '2026-09-02T00:05:00.000Z')

    addTransfer(batch, d1.block, d1.at, 0, ZERO_ADDRESS, ALICE, 1000n)
    addTransfer(batch, d2.block, d2.at, 0, ALICE, ZERO_ADDRESS, 1000n)

    const stateByHeight = new Map([
        [10, makeTokenState({supply: 1000n, balances: {[ALICE]: 1000n}})],
        [20, makeTokenState({supply: 0n, balances: {[ALICE]: 0n}})],
    ])
    const queriedHeights = []
    await finalizeTokens(
        {store},
        batch,
        d2.header,
        async () => stateByHeight.get(20),
        async h => {
            queriedHeights.push(h.height)
            return stateByHeight.get(h.height)
        },
        noCreateTxs
    )

    assert.deepEqual(queriedHeights, [10])
    const byDay = new Map(batch.tokenDays.map(r => [r.day, r]))
    assert.equal(byDay.get('2026-09-01').totalSupply, 1000n)
    assert.equal(byDay.get('2026-09-01').holderCount, 1)
    assert.equal(byDay.get('2026-09-01').mintVolume, 1000n)
    assert.equal(byDay.get('2026-09-01').burnVolume, 0n)

    assert.equal(byDay.get('2026-09-02').totalSupply, 0n)
    assert.equal(byDay.get('2026-09-02').holderCount, 0)
    assert.equal(byDay.get('2026-09-02').mintVolume, 0n)
    assert.equal(byDay.get('2026-09-02').burnVolume, 1000n)

    assert.equal(batch.tokens[0].totalSupply, 0n)
    assert.equal(batch.tokens[0].holderCount, 0)
})

test('same-day split across two batches accumulates flows without double counting transferAccounts', async () => {
    const store = makeMemoryStore()

    const b1 = new BatchData()
    const blk1 = bookBlock(b1, 100, '2026-09-01T08:00:00.000Z')
    addTransfer(b1, blk1.block, blk1.at, 0, ZERO_ADDRESS, ALICE, 500n)
    addTransfer(b1, blk1.block, blk1.at, 1, ALICE, BOB, 200n)
    const state1 = makeTokenState({supply: 500n, balances: {[ALICE]: 300n, [BOB]: 200n}})
    await finalizeTokens({store}, b1, blk1.header, async () => state1, async () => state1, noCreateTxs)
    store.persist(b1)

    const b2 = new BatchData()
    const blk2 = bookBlock(b2, 105, '2026-09-01T16:00:00.000Z')
    addTransfer(b2, blk2.block, blk2.at, 0, BOB, CHARLIE, 200n)
    const state2 = makeTokenState({supply: 500n, balances: {[ALICE]: 300n, [BOB]: 0n, [CHARLIE]: 200n}})
    await finalizeTokens({store}, b2, blk2.header, async () => state2, async () => state2, noCreateTxs)
    store.persist(b2)

    const dayRow = store.tables.get(TokenDayStat).get(`2026-09-01-${TOKEN}`)
    assert.equal(dayRow.transfers, 3)
    assert.equal(dayRow.transferVolume, 900n)
    assert.equal(dayRow.mintCount, 1)
    assert.equal(dayRow.mintVolume, 500n)
    assert.equal(dayRow.transferAccounts, 3)
    assert.equal(dayRow.holderCount, 2)
    assert.deepEqual(
        b2.tokenTransferAccountDays.map(a => a.account),
        [CHARLIE]
    )
})

test('non-transfer log on a known token snapshots updated totalSupply while unknown contracts stay ignored', async () => {
    const store = makeMemoryStore()

    const b1 = new BatchData()
    const blk1 = bookBlock(b1, 100, '2026-09-01T10:00:00.000Z')
    addTransfer(b1, blk1.block, blk1.at, 0, ZERO_ADDRESS, ALICE, 500n)
    const state1 = makeTokenState({supply: 500n, balances: {[ALICE]: 500n}})
    await finalizeTokens({store}, b1, blk1.header, async () => state1, async () => state1, noCreateTxs)
    store.persist(b1)

    const b2 = new BatchData()
    const blk2 = bookBlock(b2, 200, '2026-09-02T10:00:00.000Z')
    b2.evmLogs.push(
        new EvmLog({id: 'log-rebase', block: blk2.block, logIndex: 0, address: TOKEN, topic0: '0x1234', topics: ['0x1234'], data: Buffer.alloc(0)}),
        new EvmLog({id: 'log-other', block: blk2.block, logIndex: 1, address: OTHER, topic0: '0x1234', topics: ['0x1234'], data: Buffer.alloc(0)})
    )
    const state2 = makeTokenState({supply: 600n, balances: {[ALICE]: 500n}})
    await finalizeTokens({store}, b2, blk2.header, async () => state2, async () => state2, noCreateTxs)

    assert.equal(b2.tokenDays.length, 1)
    const dayRow = b2.tokenDays[0]
    assert.equal(dayRow.id, `2026-09-02-${TOKEN}`)
    assert.equal(dayRow.transfers, 0)
    assert.equal(dayRow.transferVolume, 0n)
    assert.equal(dayRow.transferAccounts, 0)
    assert.equal(dayRow.totalSupply, 600n)
    assert.equal(dayRow.holderCount, 1)
})

test('token reverting on totalSupply records null supply without dropping transfer and holder stats', async () => {
    const store = makeMemoryStore()
    const batch = new BatchData()
    const {block, header, at} = bookBlock(batch, 100, '2026-09-01T12:00:00.000Z')

    addTransfer(batch, block, at, 0, ZERO_ADDRESS, ALICE, 42n)
    const state = makeTokenState({supply: null, balances: {[ALICE]: 42n}})
    await finalizeTokens({store}, batch, header, async () => state, async () => state, noCreateTxs)

    assert.equal(batch.tokens[0].totalSupply, null)
    assert.equal(batch.tokenDays[0].totalSupply, null)
    assert.equal(batch.tokenDays[0].transfers, 1)
    assert.equal(batch.tokenDays[0].transferVolume, 42n)
    assert.equal(batch.tokenDays[0].holderCount, 1)
    assert.equal(batch.tokenDays[0].transferAccounts, 1)
})

test('new token anchors firstBlock to earlier deployTx block and keeps it across later batches', async () => {
    const store = makeMemoryStore()
    const deployBlock = new Block({id: 'block-99', height: 99, timestamp: new Date('2026-09-01T11:59:00.000Z')})
    const deployTx = new EvmTransaction({id: '0x' + 'a'.repeat(64), block: deployBlock})
    const createTxs = async (_ctx, _batch, ids) => new Map(ids.map(id => [id, deployTx]))

    const b1 = new BatchData()
    const blk1 = bookBlock(b1, 100, '2026-09-01T12:00:00.000Z')
    addTransfer(b1, blk1.block, blk1.at, 0, ZERO_ADDRESS, ALICE, 500n)
    const state1 = makeTokenState({supply: 500n, balances: {[ALICE]: 500n}})
    await finalizeTokens({store}, b1, blk1.header, async () => state1, async () => state1, createTxs)
    store.persist(b1)

    const token1 = store.tables.get(Token).get(TOKEN)
    assert.equal(token1.deployTx.id, deployTx.id)
    assert.equal(token1.firstBlock, 99)

    const b2 = new BatchData()
    const blk2 = bookBlock(b2, 105, '2026-09-01T12:05:00.000Z')
    addTransfer(b2, blk2.block, blk2.at, 0, ALICE, BOB, 200n)
    const state2 = makeTokenState({supply: 500n, balances: {[ALICE]: 300n, [BOB]: 200n}})
    await finalizeTokens({store}, b2, blk2.header, async () => state2, async () => state2, noCreateTxs)
    store.persist(b2)

    const token2 = store.tables.get(Token).get(TOKEN)
    assert.equal(token2.deployTx.id, deployTx.id)
    assert.equal(token2.firstBlock, 99)
    assert.equal(token2.transferCount, 2)
})

test('new token falls back to first transfer block when deployTx is absent, lacks block, or is not earlier', async () => {
    const cases = [
        {deployTx: null, expectedTxId: null},
        {deployTx: new EvmTransaction({id: '0x' + '1'.repeat(64)}), expectedTxId: '0x' + '1'.repeat(64)},
        {
            deployTx: new EvmTransaction({
                id: '0x' + '2'.repeat(64),
                block: new Block({id: 'block-100', height: 100, timestamp: new Date('2026-09-01T12:00:00.000Z')}),
            }),
            expectedTxId: '0x' + '2'.repeat(64),
        },
        {
            deployTx: new EvmTransaction({
                id: '0x' + '3'.repeat(64),
                block: new Block({id: 'block-101', height: 101, timestamp: new Date('2026-09-01T12:01:00.000Z')}),
            }),
            expectedTxId: '0x' + '3'.repeat(64),
        },
    ]

    for (const {deployTx, expectedTxId} of cases) {
        const store = makeMemoryStore()
        const batch = new BatchData()
        const {block, header, at} = bookBlock(batch, 100, '2026-09-01T12:00:00.000Z')
        addTransfer(batch, block, at, 0, ZERO_ADDRESS, ALICE, 100n)
        const state = makeTokenState({supply: 100n, balances: {[ALICE]: 100n}})
        const createTxs = deployTx ? async (_ctx, _batch, ids) => new Map(ids.map(id => [id, deployTx])) : noCreateTxs
        await finalizeTokens({store}, batch, header, async () => state, async () => state, createTxs)

        assert.equal(batch.tokens[0].firstBlock, 100)
        assert.equal(batch.tokens[0].deployTx?.id ?? null, expectedTxId)
    }
})
