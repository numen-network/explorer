import test from 'node:test'
import assert from 'node:assert/strict'
import {BatchData} from '../lib/batch.js'
import {APPROVAL_FOR_ALL_TOPIC, APPROVAL_TOPIC, TRANSFER_TOPIC, ZERO_ADDRESS} from '../lib/evm.js'
import {recordLog} from '../lib/evmLogs.js'
import {finalizeApprovals} from '../lib/approvals.js'
import {Block, EvmTransaction, Extrinsic, TokenApproval, TokenApprovalEvent} from '../lib/model/index.js'

const NATIVE = '0x0000000000000000000000000000000000000802'
const TOKEN = '0x1111111111111111111111111111111111111111'
const NFT = '0x2222222222222222222222222222222222222222'
const ALICE = '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
const BOB = '0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb'
const CHARLIE = '0xcccccccccccccccccccccccccccccccccccccccc'
const UINT256_MAX = (1n << 256n) - 1n

const word = v => BigInt(v).toString(16).padStart(64, '0')
const topicAddr = a => '0x' + a.slice(2).padStart(64, '0')
const topicUint = v => '0x' + word(v)

function makeMemoryStore() {
    const tables = new Map([
        [TokenApproval, new Map()],
        [TokenApprovalEvent, new Map()],
    ])
    const match = (val, cond) => (cond && typeof cond === 'object' && Array.isArray(cond._value) ? cond._value.includes(val) : val === cond)
    const findRows = (cls, where) => {
        const rows = [...(tables.get(cls)?.values() ?? [])]
        if (!where) return rows
        return rows.filter(r => Object.entries(where).every(([k, cond]) => match(r[k], cond)))
    }
    return {
        tables,
        async find(cls, opts) {
            // clone loaded rows to mimic fresh ORM instances and verify relations survive upsert
            return findRows(cls, opts?.where).map(r => Object.assign(Object.create(Object.getPrototypeOf(r)), r))
        },
        persist(batch) {
            for (const row of batch.tokenApprovals) tables.get(TokenApproval).set(row.id, row)
            for (const ev of batch.tokenApprovalEvents) tables.get(TokenApprovalEvent).set(ev.id, ev)
        },
    }
}

function makeApprovalState({allowances = {}, erc721Owners = {}, erc721Approved = {}, forAll = {}} = {}) {
    return {
        async call(to, data) {
            const addr = to.toLowerCase()
            const sel = data.slice(0, 10).toLowerCase()
            if (sel === '0xdd62ed3e') {
                const owner = '0x' + data.slice(34, 74).toLowerCase()
                const spender = '0x' + data.slice(98, 138).toLowerCase()
                const key = `${addr}-${owner}-${spender}`
                if (!(key in allowances)) return null
                const v = allowances[key]
                return v === null ? null : '0x' + word(v)
            }
            if (sel === '0x6352211e') {
                const tokenId = BigInt('0x' + data.slice(10, 74))
                const owner = erc721Owners[`${addr}-${tokenId}`]
                return owner ? '0x' + owner.slice(2).padStart(64, '0') : null
            }
            if (sel === '0x081812fc') {
                const tokenId = BigInt('0x' + data.slice(10, 74))
                const approved = erc721Approved[`${addr}-${tokenId}`] ?? ZERO_ADDRESS
                return '0x' + approved.slice(2).padStart(64, '0')
            }
            if (sel === '0xe985e9c5') {
                const owner = '0x' + data.slice(34, 74).toLowerCase()
                const op = '0x' + data.slice(98, 138).toLowerCase()
                const key = `${addr}-${owner}-${op}`
                if (!(key in forAll)) return null
                const v = forAll[key]
                return v === null ? null : '0x' + word(v ? 1n : 0n)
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

function makeBlock(height, iso) {
    const at = new Date(iso)
    return {block: new Block({id: `block-${height}`, height, timestamp: at}), at}
}

function makeTx(id, block, at) {
    return new EvmTransaction({id, block, timestamp: at})
}

function makeExt(id, block) {
    return new Extrinsic({id, block})
}

test('ERC20 and native 0x0802 Approval events record history, update eventCount, and deactivate on zero revoke', async () => {
    const store = makeMemoryStore()

    // batch 1: approve UINT256_MAX on native 0x0802 and finite amount on TOKEN
    const b1 = new BatchData()
    const {block: blk1, at: at1} = makeBlock(100, '2026-10-01T10:00:00.000Z')
    const tx1 = makeTx('0xtx1', blk1, at1)
    const ext1 = makeExt('0000000100-000001', blk1)
    recordLog(
        b1,
        {address: NATIVE, topics: [APPROVAL_TOPIC, topicAddr(ALICE), topicAddr(BOB)], data: '0x' + word(UINT256_MAX)},
        {id: '0xtx1-0', logIndex: 0, transaction: tx1, extrinsic: ext1, sender: ALICE, block: blk1, at: at1, nativeFacade: NATIVE}
    )
    recordLog(
        b1,
        {address: TOKEN, topics: [APPROVAL_TOPIC, topicAddr(ALICE), topicAddr(BOB)], data: '0x' + word(500n)},
        {id: '0xtx1-1', logIndex: 1, transaction: tx1, extrinsic: ext1, sender: ALICE, block: blk1, at: at1, nativeFacade: NATIVE}
    )
    const state1 = makeApprovalState({
        allowances: {
            [`${NATIVE}-${ALICE}-${BOB}`]: UINT256_MAX,
            [`${TOKEN}-${ALICE}-${BOB}`]: 500n,
        },
    })
    await finalizeApprovals({store}, b1, async () => state1)
    store.persist(b1)

    const nativeRow = store.tables.get(TokenApproval).get(`erc20-${NATIVE}-${ALICE}-${BOB}`)
    assert.equal(nativeRow.kind, 'ERC20')
    assert.equal(nativeRow.amount, UINT256_MAX)
    assert.equal(nativeRow.active, true)
    assert.equal(nativeRow.eventCount, 1)
    assert.equal(nativeRow.lastTransaction.id, '0xtx1')
    assert.equal(nativeRow.lastExtrinsic.id, '0000000100-000001')
    assert.equal(b1.evmAddresses.has(ALICE), true)
    assert.equal(b1.evmAddresses.has(BOB), true)

    // batch 2: revoke TOKEN approval back to 0
    const b2 = new BatchData()
    const {block: blk2, at: at2} = makeBlock(110, '2026-10-01T10:02:00.000Z')
    const tx2 = makeTx('0xtx2', blk2, at2)
    recordLog(
        b2,
        {address: TOKEN, topics: [APPROVAL_TOPIC, topicAddr(ALICE), topicAddr(BOB)], data: '0x' + word(0n)},
        {id: '0xtx2-0', logIndex: 0, transaction: tx2, extrinsic: null, sender: ALICE, block: blk2, at: at2, nativeFacade: NATIVE}
    )
    const state2 = makeApprovalState({allowances: {[`${TOKEN}-${ALICE}-${BOB}`]: 0n}})
    await finalizeApprovals({store}, b2, async () => state2)
    store.persist(b2)

    const tokenRow = store.tables.get(TokenApproval).get(`erc20-${TOKEN}-${ALICE}-${BOB}`)
    assert.equal(tokenRow.amount, 0n)
    assert.equal(tokenRow.active, false)
    assert.equal(tokenRow.eventCount, 2)
    assert.equal(tokenRow.lastBlock, 110)
    assert.equal(tokenRow.lastTransaction.id, '0xtx2')
    assert.equal(tokenRow.lastExtrinsic, null)
    assert.equal(store.tables.get(TokenApprovalEvent).size, 3)
})

test('ERC20 and native 0x0802 Transfer without Approval refreshes spent allowance and preserves last approval tx', async () => {
    const store = makeMemoryStore()

    const b1 = new BatchData()
    const {block: blk1, at: at1} = makeBlock(200, '2026-10-02T00:00:00.000Z')
    const tx1 = makeTx('0xapprove', blk1, at1)
    recordLog(
        b1,
        {address: NATIVE, topics: [APPROVAL_TOPIC, topicAddr(ALICE), topicAddr(BOB)], data: '0x' + word(1000n)},
        {id: '0xapprove-0', logIndex: 0, transaction: tx1, extrinsic: null, sender: ALICE, block: blk1, at: at1, nativeFacade: NATIVE}
    )
    recordLog(
        b1,
        {address: TOKEN, topics: [APPROVAL_TOPIC, topicAddr(ALICE), topicAddr(BOB)], data: '0x' + word(500n)},
        {id: '0xapprove-1', logIndex: 1, transaction: tx1, extrinsic: null, sender: ALICE, block: blk1, at: at1, nativeFacade: NATIVE}
    )
    await finalizeApprovals({store}, b1, async () =>
        makeApprovalState({
            allowances: {
                [`${NATIVE}-${ALICE}-${BOB}`]: 1000n,
                [`${TOKEN}-${ALICE}-${BOB}`]: 500n,
            },
        })
    )
    store.persist(b1)

    // batch 2: transferFrom drains TOKEN to 0 and spends 400 on NATIVE with NO Approval logs
    const b2 = new BatchData()
    const {block: blk2, at: at2} = makeBlock(205, '2026-10-02T00:01:00.000Z')
    const tx2 = makeTx('0xspend', blk2, at2)
    recordLog(
        b2,
        {address: NATIVE, topics: [TRANSFER_TOPIC, topicAddr(ALICE), topicAddr(CHARLIE)], data: '0x' + word(400n)},
        {id: '0xspend-0', logIndex: 0, transaction: tx2, extrinsic: null, sender: BOB, block: blk2, at: at2, nativeFacade: NATIVE}
    )
    recordLog(
        b2,
        {address: TOKEN, topics: [TRANSFER_TOPIC, topicAddr(ALICE), topicAddr(CHARLIE)], data: '0x' + word(500n)},
        {id: '0xspend-1', logIndex: 1, transaction: tx2, extrinsic: null, sender: BOB, block: blk2, at: at2, nativeFacade: NATIVE}
    )
    await finalizeApprovals({store}, b2, async () =>
        makeApprovalState({
            allowances: {
                [`${NATIVE}-${ALICE}-${BOB}`]: 600n,
                [`${TOKEN}-${ALICE}-${BOB}`]: 0n,
            },
        })
    )
    store.persist(b2)

    const nativeRow = store.tables.get(TokenApproval).get(`erc20-${NATIVE}-${ALICE}-${BOB}`)
    assert.equal(nativeRow.amount, 600n)
    assert.equal(nativeRow.active, true)
    assert.equal(nativeRow.eventCount, 1)
    assert.equal(nativeRow.lastBlock, 200)
    assert.equal(nativeRow.lastTransaction.id, '0xapprove')

    const tokenRow = store.tables.get(TokenApproval).get(`erc20-${TOKEN}-${ALICE}-${BOB}`)
    assert.equal(tokenRow.amount, 0n)
    assert.equal(tokenRow.active, false)
    assert.equal(tokenRow.eventCount, 1)
    assert.equal(tokenRow.lastBlock, 200)
    assert.equal(tokenRow.lastTransaction.id, '0xapprove')
    assert.equal(b2.tokenApprovalEvents.length, 0)
})

test('contract that does not answer allowance() records the event but keeps approval inactive with null amount', async () => {
    const store = makeMemoryStore()
    const b = new BatchData()
    const {block, at} = makeBlock(300, '2026-10-03T00:00:00.000Z')
    recordLog(
        b,
        {address: TOKEN, topics: [APPROVAL_TOPIC, topicAddr(ALICE), topicAddr(BOB)], data: '0x' + word(999n)},
        {id: '0xbad-0', logIndex: 0, transaction: null, extrinsic: null, sender: ALICE, block, at, nativeFacade: NATIVE}
    )
    await finalizeApprovals({store}, b, async () => makeApprovalState({allowances: {}}))
    store.persist(b)

    const row = store.tables.get(TokenApproval).get(`erc20-${TOKEN}-${ALICE}-${BOB}`)
    assert.equal(row.amount, null)
    assert.equal(row.active, false)
    assert.equal(store.tables.get(TokenApprovalEvent).get('0xbad-0').amount, 999n)
})

test('ERC721 single-token Approval tracks overwrite, zero-address clear, and transfer invalidation', async () => {
    const store = makeMemoryStore()

    // batch 1: Alice approves Bob for tokenId #42
    const b1 = new BatchData()
    const {block: blk1, at: at1} = makeBlock(400, '2026-10-04T00:00:00.000Z')
    recordLog(
        b1,
        {address: NFT, topics: [APPROVAL_TOPIC, topicAddr(ALICE), topicAddr(BOB), topicUint(42n)], data: '0x'},
        {id: 'nft-1', logIndex: 0, transaction: makeTx('0xnft1', blk1, at1), extrinsic: null, sender: ALICE, block: blk1, at: at1, nativeFacade: NATIVE}
    )
    await finalizeApprovals({store}, b1, async () =>
        makeApprovalState({
            erc721Owners: {[`${NFT}-42`]: ALICE},
            erc721Approved: {[`${NFT}-42`]: BOB},
        })
    )
    store.persist(b1)

    assert.equal(store.tables.get(TokenApproval).get(`erc721-${NFT}-${ALICE}-${BOB}-42`).active, true)

    // batch 2: Alice overwrites approval to Charlie -> Bob deactivated, Charlie active
    const b2 = new BatchData()
    const {block: blk2, at: at2} = makeBlock(401, '2026-10-04T00:01:00.000Z')
    recordLog(
        b2,
        {address: NFT, topics: [APPROVAL_TOPIC, topicAddr(ALICE), topicAddr(CHARLIE), topicUint(42n)], data: '0x'},
        {id: 'nft-2', logIndex: 0, transaction: makeTx('0xnft2', blk2, at2), extrinsic: null, sender: ALICE, block: blk2, at: at2, nativeFacade: NATIVE}
    )
    await finalizeApprovals({store}, b2, async () =>
        makeApprovalState({
            erc721Owners: {[`${NFT}-42`]: ALICE},
            erc721Approved: {[`${NFT}-42`]: CHARLIE},
        })
    )
    store.persist(b2)

    assert.equal(store.tables.get(TokenApproval).get(`erc721-${NFT}-${ALICE}-${BOB}-42`).active, false)
    assert.equal(store.tables.get(TokenApproval).get(`erc721-${NFT}-${ALICE}-${CHARLIE}-42`).active, true)

    // batch 3: Alice clears approval with approve(0x0, 42) -> Charlie deactivated, no 0x0 slot created, event recorded
    const b3 = new BatchData()
    const {block: blk3, at: at3} = makeBlock(402, '2026-10-04T00:02:00.000Z')
    recordLog(
        b3,
        {address: NFT, topics: [APPROVAL_TOPIC, topicAddr(ALICE), topicAddr(ZERO_ADDRESS), topicUint(42n)], data: '0x'},
        {id: 'nft-3', logIndex: 0, transaction: makeTx('0xnft3', blk3, at3), extrinsic: null, sender: ALICE, block: blk3, at: at3, nativeFacade: NATIVE}
    )
    await finalizeApprovals({store}, b3, async () =>
        makeApprovalState({
            erc721Owners: {[`${NFT}-42`]: ALICE},
            erc721Approved: {[`${NFT}-42`]: ZERO_ADDRESS},
        })
    )
    store.persist(b3)

    assert.equal(store.tables.get(TokenApproval).get(`erc721-${NFT}-${ALICE}-${CHARLIE}-42`).active, false)
    assert.equal(store.tables.get(TokenApproval).has(`erc721-${NFT}-${ALICE}-${ZERO_ADDRESS}-42`), false)
    assert.equal(store.tables.get(TokenApprovalEvent).get('nft-3').spender, ZERO_ADDRESS)

    // batch 4: re-approve Bob then transfer token #42 in batch 5 without Approval log -> Bob deactivated
    const b4 = new BatchData()
    const {block: blk4, at: at4} = makeBlock(403, '2026-10-04T00:03:00.000Z')
    recordLog(
        b4,
        {address: NFT, topics: [APPROVAL_TOPIC, topicAddr(ALICE), topicAddr(BOB), topicUint(42n)], data: '0x'},
        {id: 'nft-4', logIndex: 0, transaction: makeTx('0xnft4', blk4, at4), extrinsic: null, sender: ALICE, block: blk4, at: at4, nativeFacade: NATIVE}
    )
    await finalizeApprovals({store}, b4, async () =>
        makeApprovalState({
            erc721Owners: {[`${NFT}-42`]: ALICE},
            erc721Approved: {[`${NFT}-42`]: BOB},
        })
    )
    store.persist(b4)
    assert.equal(store.tables.get(TokenApproval).get(`erc721-${NFT}-${ALICE}-${BOB}-42`).active, true)

    const b5 = new BatchData()
    const {block: blk5, at: at5} = makeBlock(404, '2026-10-04T00:04:00.000Z')
    recordLog(
        b5,
        {address: NFT, topics: [TRANSFER_TOPIC, topicAddr(ALICE), topicAddr(CHARLIE), topicUint(42n)], data: '0x'},
        {id: 'nft-5', logIndex: 0, transaction: makeTx('0xnft5', blk5, at5), extrinsic: null, sender: BOB, block: blk5, at: at5, nativeFacade: NATIVE}
    )
    await finalizeApprovals({store}, b5, async () =>
        makeApprovalState({
            erc721Owners: {[`${NFT}-42`]: CHARLIE},
            erc721Approved: {[`${NFT}-42`]: ZERO_ADDRESS},
        })
    )
    store.persist(b5)
    assert.equal(store.tables.get(TokenApproval).get(`erc721-${NFT}-${ALICE}-${BOB}-42`).active, false)
})

test('ApprovalForAll toggles active state from isApprovedForAll() and ignores non-boolean data words', async () => {
    const store = makeMemoryStore()
    const b1 = new BatchData()
    const {block: blk1, at: at1} = makeBlock(500, '2026-10-05T00:00:00.000Z')
    recordLog(
        b1,
        {address: NFT, topics: [APPROVAL_FOR_ALL_TOPIC, topicAddr(ALICE), topicAddr(BOB)], data: '0x' + word(1n)},
        {id: 'all-1', logIndex: 0, transaction: makeTx('0xall1', blk1, at1), extrinsic: null, sender: ALICE, block: blk1, at: at1, nativeFacade: NATIVE}
    )
    // malformed non-bool word (2) must be ignored
    recordLog(
        b1,
        {address: NFT, topics: [APPROVAL_FOR_ALL_TOPIC, topicAddr(ALICE), topicAddr(CHARLIE)], data: '0x' + word(2n)},
        {id: 'all-bad', logIndex: 1, transaction: makeTx('0xall1', blk1, at1), extrinsic: null, sender: ALICE, block: blk1, at: at1, nativeFacade: NATIVE}
    )
    await finalizeApprovals({store}, b1, async () => makeApprovalState({forAll: {[`${NFT}-${ALICE}-${BOB}`]: true}}))
    store.persist(b1)

    const row = store.tables.get(TokenApproval).get(`all-${NFT}-${ALICE}-${BOB}`)
    assert.equal(row.kind, 'ApprovalForAll')
    assert.equal(row.approvedForAll, true)
    assert.equal(row.active, true)
    assert.equal(store.tables.get(TokenApproval).has(`all-${NFT}-${ALICE}-${CHARLIE}`), false)
    assert.equal(store.tables.get(TokenApprovalEvent).has('all-bad'), false)

    const b2 = new BatchData()
    const {block: blk2, at: at2} = makeBlock(510, '2026-10-05T00:02:00.000Z')
    recordLog(
        b2,
        {address: NFT, topics: [APPROVAL_FOR_ALL_TOPIC, topicAddr(ALICE), topicAddr(BOB)], data: '0x' + word(0n)},
        {id: 'all-2', logIndex: 0, transaction: makeTx('0xall2', blk2, at2), extrinsic: null, sender: ALICE, block: blk2, at: at2, nativeFacade: NATIVE}
    )
    await finalizeApprovals({store}, b2, async () => makeApprovalState({forAll: {[`${NFT}-${ALICE}-${BOB}`]: false}}))
    store.persist(b2)

    const revoked = store.tables.get(TokenApproval).get(`all-${NFT}-${ALICE}-${BOB}`)
    assert.equal(revoked.approvedForAll, false)
    assert.equal(revoked.active, false)
    assert.equal(revoked.eventCount, 2)
    assert.equal(revoked.lastBlock, 510)
})
