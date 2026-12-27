import test from 'node:test'
import assert from 'node:assert/strict'
import {BatchData} from '../lib/batch.js'
import {calldataSelector, collectBlockContracts, finalizeContracts} from '../lib/contracts.js'
import {Contract, ContractCaller, ContractCallerDay, ContractDayStat, ContractMethodDay, EvmTransaction, Extrinsic} from '../lib/model/index.js'

const CONTRACT = '0x1111111111111111111111111111111111111111'
const EOA = '0x2222222222222222222222222222222222222222'
const DELEGATED_EOA = '0x3333333333333333333333333333333333333333'
const ALICE = '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
const BOB = '0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb'
const ALICE_SUB = '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaeeeeeeeeeeeeeeeeeeeeeeee'

const SEL_TRANSFER = '0xa9059cbb'
const SEL_APPROVE = '0x095ea7b3'

function makeMemoryStore() {
    const tables = new Map([
        [Contract, new Map()],
        [ContractDayStat, new Map()],
        [ContractCaller, new Map()],
        [ContractCallerDay, new Map()],
        [ContractMethodDay, new Map()],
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
            for (const r of batch.contracts) tables.get(Contract).set(r.id, r)
            for (const r of batch.contractDays) tables.get(ContractDayStat).set(r.id, r)
            for (const r of batch.contractCallers) tables.get(ContractCaller).set(r.id, r)
            for (const r of batch.contractCallerDays) tables.get(ContractCallerDay).set(r.id, r)
            for (const r of batch.contractMethodDays) tables.get(ContractMethodDay).set(r.id, r)
        },
    }
}

function makeExtrinsic(id, {minerFee = 100n, treasuryFee = 400n, validatorPotFee = 0n, tip = 0n, leafCalls = null} = {}) {
    return new Extrinsic({id, minerFee, treasuryFee, validatorPotFee, tip, leafCalls})
}

function makeStateAt(codes) {
    const map = new Map(Object.entries(codes).map(([k, v]) => [k.toLowerCase(), v]))
    return async () => ({
        async code(addr) {
            return map.get(addr.toLowerCase()) ?? '0x'
        },
        async call() {
            return null
        },
        async storage() {
            return '0x' + '00'.repeat(32)
        },
    })
}

const CODE_STATE = makeStateAt({
    [CONTRACT]: '0x6080',
    [EOA]: '0x',
    [DELEGATED_EOA]: '0xef0100' + CONTRACT.slice(2),
})

test('calldataSelector enforces the 4-byte boundary and lowercases hex', () => {
    assert.equal(calldataSelector(undefined), null)
    assert.equal(calldataSelector(null), null)
    assert.equal(calldataSelector('0x'), null)
    assert.equal(calldataSelector('0x123456'), null)
    assert.equal(calldataSelector('0xA9059CBB'), SEL_TRANSFER)
    assert.equal(calldataSelector('0xA9059CBB' + '00'.repeat(32)), SEL_TRANSFER)
    assert.equal(calldataSelector('a9059cbb00'), null)
})

test('collectBlockContracts extracts selectors from Frontier EVM txs and EVM.call while skipping EOAs and EIP-7702 delegates', async () => {
    const batch = new BatchData()
    const at = new Date('2026-09-01T10:00:00.000Z')
    const ext1 = makeExtrinsic('ext-1')
    const ext2 = makeExtrinsic('ext-2')
    const ext3 = makeExtrinsic('ext-3')
    const ext4 = makeExtrinsic('ext-4')
    const ext5 = makeExtrinsic('ext-5')
    for (const x of [ext1, ext2, ext3, ext4, ext5]) batch.extrinsicById.set(x.id, x)

    batch.evmTxs.push(
        new EvmTransaction({id: '0x01', from: ALICE, to: CONTRACT, inputSelector: '0xA9059CBB', success: true, gasUsed: 42000n, extrinsic: ext1}),
        new EvmTransaction({id: '0x02', from: BOB, to: CONTRACT, inputSelector: undefined, success: false, gasUsed: 21000n, extrinsic: ext2}),
        new EvmTransaction({id: '0x03', from: ALICE, to: EOA, inputSelector: SEL_TRANSFER, success: true, gasUsed: 21000n, extrinsic: ext3}),
        new EvmTransaction({id: '0x04', from: ALICE, to: DELEGATED_EOA, inputSelector: SEL_TRANSFER, success: true, gasUsed: 21000n, extrinsic: ext4})
    )

    const block = {
        header: {height: 100, hash: '0x' + '01'.repeat(32)},
        events: [],
        calls: [
            {
                name: 'EVM.call',
                address: [],
                success: true,
                args: {target: CONTRACT, source: ALICE, input: SEL_APPROVE + '00'.repeat(64)},
                extrinsic: {id: ext5.id, call: {name: 'EVM.call'}},
            },
        ],
    }

    const totals = await collectBlockContracts(batch, block, 'frontier', at, 0, CODE_STATE)
    assert.equal(totals.calls, 3)
    assert.equal(totals.gasUsed, 63000n)
    assert.equal(batch.contractCalls.length, 3)
    assert.deepEqual(
        batch.contractCalls.map(c => ({contract: c.contract, caller: c.caller, selector: c.selector, failed: c.failed})),
        [
            {contract: CONTRACT, caller: ALICE, selector: SEL_TRANSFER, failed: false},
            {contract: CONTRACT, caller: BOB, selector: null, failed: true},
            {contract: CONTRACT, caller: ALICE, selector: SEL_APPROVE, failed: false},
        ]
    )
})

test('collectBlockContracts extracts selectors from Revive.call and Revive.eth_call and skips nested eth_transact calls', async () => {
    const batch = new BatchData()
    const at = new Date('2026-09-02T10:00:00.000Z')
    const ext1 = makeExtrinsic('ext-r1', {treasuryFee: 0n, validatorPotFee: 401n, tip: 2n})
    const ext2 = makeExtrinsic('ext-r2')
    const ext3 = makeExtrinsic('ext-r3')
    for (const x of [ext1, ext2, ext3]) batch.extrinsicById.set(x.id, x)

    const block = {
        header: {height: 200, hash: '0x' + '02'.repeat(32)},
        events: [],
        calls: [
            {
                name: 'Revive.call',
                address: [],
                success: true,
                origin: {__kind: 'system', value: {__kind: 'Signed', value: ALICE_SUB}},
                args: {dest: CONTRACT, data: SEL_TRANSFER + 'ff'.repeat(16)},
                extrinsic: {id: ext1.id, call: {name: 'Revive.call'}},
            },
            {
                name: 'Revive.eth_call',
                address: [],
                success: false,
                origin: {__kind: 'system', value: {__kind: 'Signed', value: ALICE_SUB}},
                args: {dest: CONTRACT, data: '0x'},
                extrinsic: {id: ext2.id, call: {name: 'Revive.eth_call'}},
            },
            {
                name: 'Revive.call',
                address: [0],
                success: true,
                origin: {__kind: 'system', value: {__kind: 'Signed', value: ALICE_SUB}},
                args: {dest: CONTRACT, data: SEL_APPROVE},
                extrinsic: {id: ext3.id, call: {name: 'Revive.eth_transact'}},
            },
        ],
    }

    const totals = await collectBlockContracts(batch, block, 'revive', at, 0, CODE_STATE)
    assert.equal(totals.calls, 2)
    assert.equal(totals.fees, 1003n)
    assert.deepEqual(
        batch.contractCalls.map(c => ({caller: c.caller, selector: c.selector, failed: c.failed})),
        [
            {caller: ALICE, selector: SEL_TRANSFER, failed: false},
            {caller: ALICE, selector: null, failed: true},
        ]
    )
})

test('finalizeContracts counts activeDays once per UTC day across batches and keeps deployed-only contracts at zero', async () => {
    const store = makeMemoryStore()

    // Batch 1: deploy only -> activeDays stays 0
    const b1 = new BatchData()
    b1.contractDeploys.push({address: CONTRACT, deployer: ALICE, deployTx: null, block: 10, timestamp: new Date('2026-09-01T00:00:00Z'), day: '2026-09-01'})
    await finalizeContracts({store}, b1)
    store.persist(b1)
    assert.equal(store.tables.get(Contract).get(CONTRACT).activeDays, 0)

    // Batch 2: two calls on the same UTC day -> activeDays becomes 1
    const b2 = new BatchData()
    b2.contractCalls.push(
        {contract: CONTRACT, caller: ALICE, selector: SEL_TRANSFER, failed: false, gasUsed: 100n, fee: 10n, block: 11, timestamp: new Date('2026-09-01T01:00:00Z'), day: '2026-09-01'},
        {contract: CONTRACT, caller: BOB, selector: SEL_APPROVE, failed: false, gasUsed: 200n, fee: 20n, block: 12, timestamp: new Date('2026-09-01T02:00:00Z'), day: '2026-09-01'}
    )
    await finalizeContracts({store}, b2)
    store.persist(b2)
    assert.equal(store.tables.get(Contract).get(CONTRACT).activeDays, 1)

    // Batch 3: another call later on the same UTC day -> activeDays stays 1 (not double-counted across batches)
    const b3 = new BatchData()
    b3.contractCalls.push(
        {contract: CONTRACT, caller: ALICE, selector: SEL_TRANSFER, failed: true, gasUsed: 50n, fee: 5n, block: 13, timestamp: new Date('2026-09-01T23:59:00Z'), day: '2026-09-01'}
    )
    await finalizeContracts({store}, b3)
    store.persist(b3)
    assert.equal(store.tables.get(Contract).get(CONTRACT).activeDays, 1)

    // Batch 4: call on next UTC day -> activeDays increments to 2
    const b4 = new BatchData()
    b4.contractCalls.push(
        {contract: CONTRACT, caller: ALICE, selector: null, failed: false, gasUsed: 80n, fee: 8n, block: 14, timestamp: new Date('2026-09-02T00:01:00Z'), day: '2026-09-02'}
    )
    await finalizeContracts({store}, b4)
    store.persist(b4)
    assert.equal(store.tables.get(Contract).get(CONTRACT).activeDays, 2)
})

test('finalizeContracts accumulates ContractMethodDay counts and failedCalls across batches and preserves null selectors', async () => {
    const store = makeMemoryStore()

    const b1 = new BatchData()
    b1.contractCalls.push(
        {contract: CONTRACT, caller: ALICE, selector: SEL_TRANSFER, failed: false, gasUsed: 100n, fee: 10n, block: 20, timestamp: new Date('2026-09-01T08:00:00Z'), day: '2026-09-01'},
        {contract: CONTRACT, caller: BOB, selector: SEL_TRANSFER, failed: true, gasUsed: 100n, fee: 10n, block: 21, timestamp: new Date('2026-09-01T09:00:00Z'), day: '2026-09-01'},
        {contract: CONTRACT, caller: ALICE, selector: null, failed: false, gasUsed: 50n, fee: 5n, block: 22, timestamp: new Date('2026-09-01T10:00:00Z'), day: '2026-09-01'}
    )
    await finalizeContracts({store}, b1)
    store.persist(b1)

    const b2 = new BatchData()
    b2.contractCalls.push(
        {contract: CONTRACT, caller: ALICE, selector: SEL_TRANSFER, failed: false, gasUsed: 100n, fee: 10n, block: 23, timestamp: new Date('2026-09-01T11:00:00Z'), day: '2026-09-01'},
        {contract: CONTRACT, caller: ALICE, selector: null, failed: true, gasUsed: 50n, fee: 5n, block: 24, timestamp: new Date('2026-09-01T12:00:00Z'), day: '2026-09-01'},
        {contract: CONTRACT, caller: ALICE, selector: SEL_TRANSFER, failed: false, gasUsed: 100n, fee: 10n, block: 25, timestamp: new Date('2026-09-02T01:00:00Z'), day: '2026-09-02'}
    )
    await finalizeContracts({store}, b2)
    store.persist(b2)

    const methods = store.tables.get(ContractMethodDay)
    const day1Transfer = methods.get(`2026-09-01-${CONTRACT}-${SEL_TRANSFER}`)
    const day1Fallback = methods.get(`2026-09-01-${CONTRACT}-`)
    const day2Transfer = methods.get(`2026-09-02-${CONTRACT}-${SEL_TRANSFER}`)

    assert.equal(day1Transfer.selector, SEL_TRANSFER)
    assert.equal(day1Transfer.calls, 3)
    assert.equal(day1Transfer.failedCalls, 1)

    assert.strictEqual(day1Fallback.selector, null)
    assert.equal(day1Fallback.calls, 2)
    assert.equal(day1Fallback.failedCalls, 1)

    assert.equal(day2Transfer.selector, SEL_TRANSFER)
    assert.equal(day2Transfer.calls, 1)
    assert.equal(day2Transfer.failedCalls, 0)
    assert.equal(methods.size, 3)
})
