import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {Runtime} from '@subsquid/substrate-runtime'
import {BatchData} from '../lib/batch.js'
import {feeShares, gasRoundUp} from '../lib/fees.js'
import {treasuryAccount} from '../lib/stats.js'
import {finalizeValidators, isRewardPayment, seedGenesisValidators, bondedEscrowAt, stakingInfo, validatorPotAccount} from '../lib/validators.js'

const specs = readFileSync(new URL('../specVersions.jsonl', import.meta.url), 'utf8').trim().split('\n').map(JSON.parse)
const who = '0x' + '11'.repeat(32)
const active = {__kind: 'Active'}
const store = {get: async () => undefined, findBy: async () => [], find: async () => []}

function block(version, parent) {
    const spec = specs.find(s => s.specVersion === version)
    const height = parent ? parent.header.height + 1 : 0
    const hash = '0x' + height.toString(16).padStart(64, '0')
    const state = new Map()
    const runtime = new Runtime(spec, spec.metadata, undefined, {
        async call(method, [key, at]) {
            assert.equal(at, hash)
            if (method === 'state_getStorageAt') return state.get(key)
            assert.equal(method, 'state_queryStorageAt')
            return [{changes: key.map(k => [k, state.get(k) ?? null])}]
        },
    })
    const header = {height, hash, timestamp: height * 1000, specVersion: version, _runtime: runtime, getParent: () => parent.header}
    const events = []
    return {
        header,
        events,
        put(name, value, ...keys) {
            const [pallet, item] = name.split('.')
            const type = runtime.description.storage[pallet].items[item].value
            const bytes = runtime.scaleCodec.encodeToBinary(type, value)
            state.set(runtime.encodeStorageKey(name, ...keys), '0x' + Buffer.from(bytes).toString('hex'))
        },
        emit(name, args, phase = 'Initialization') {
            const event = {id: `${height}-${events.length}`, block: header, name, phase, args}
            events.push(event)
            return event
        },
    }
}

function snapshot(b, index, {weight = 0n, grace = false, anchored = true, members = [who]} = {}) {
    const hash = '0x' + '33'.repeat(32)
    const startBlock = index * 60
    const voting = 200_000n
    b.put('Validator.CurrentSessionSnapshot', {
        sessionIndex: index, startBlock, seed: hash, isMigrationGrace: grace, totalPaidWeight: weight,
        totalEffectiveWeight: voting, finalityAdvanced: anchored, anchorCount: anchored ? 1 : 0,
    })
    b.put('Validator.DesiredValidators', members)
    b.put('Validator.GrandpaAuthoritySets', {
        sessionIndex: index, effectiveBlock: startBlock, enactBlock: startBlock, isForced: false,
        totalWeight: voting, members: members.map(owner => ({owner, authorityId: hash, weight: voting})),
    }, 0n)
    for (const member of members) {
        b.put('Validator.SessionValidators', {grandpaId: hash, paidWeight: weight, effectiveWeight: voting}, member)
    }
}

function proof(b, index, slot, challenged = false) {
    const hash = '0x' + '44'.repeat(32)
    b.put('Validator.StateProofs', {challengeBlock: 1, submittedAt: 1, blockHash: hash, digest: hash, challenged}, index, [slot, who])
}

function legacyGenesis(version) {
    const genesis = block(version)
    genesis.put('Session.Validators', [who])
    genesis.put('Validator.ValidatorLocks', {amount: 0n, lockBlock: 0, expiryBlock: 80, status: active}, who)
    genesis.put('Validator.StakeExemptAccounts', null, who)
    return genesis
}

for (const version of [100, 10000, 10100, 10200, 10300]) {
    test(`spec ${version} keeps the genesis lock and exemption`, async () => {
        const batch = new BatchData()
        const {header} = legacyGenesis(version)
        await seedGenesisValidators(batch, header)
        assert.equal(validatorPotAccount(header), null)
        assert.equal(await bondedEscrowAt(header), null)
        assert.equal((await stakingInfo(header)).burnUntil, null)
        assert.equal(batch.validators.get(who).lockExpiry, 80)
        assert.equal(batch.validators.get(who).bondedAmount, null)
        assert.equal(batch.latestSteps.get(who).genesisExempt, true)
    })
}

test('the first block executing 10400 reads the migrated seat without a registration event', async () => {
    const batch = new BatchData()
    const genesis = legacyGenesis(10300)
    await seedGenesisValidators(batch, genesis.header)
    const upgrade = block(10300, genesis)
    upgrade.header.specVersion = 10400
    assert.equal(validatorPotAccount(upgrade.header), null)
    assert.equal(await bondedEscrowAt(upgrade.header), null)
    const next = block(10400, upgrade)
    next.put('Validator.ValidatorBonds', {amount: 0n, status: active}, who)
    snapshot(next, 0, {grace: true})
    next.put('BlockReward.BurnUntil', 120)
    await finalizeValidators({store, blocks: [upgrade, next]}, batch)
    const validator = batch.validators.get(who)
    assert.equal(validator.active, true)
    assert.equal(validator.status, 'Active')
    assert.equal(validator.lockExpiry, null)
    assert.equal(validator.bondedAmount, 0n)
    assert.equal(validator.offlineSessionCount, 0)
    assert.equal(validator.votingWeight, 200_000n)
    assert.equal(validator.paidWeight, 0n)
    assert.equal(batch.validatorDuties[0].qualified, null)
    assert.equal(batch.latestSteps.get(who).genesisLock.expiryBlock, 80)
    assert.equal(batch.validatorSteps.size, 1)
    assert.equal((await stakingInfo(next.header)).burnUntil, 120)
    assert.equal(await bondedEscrowAt(next.header), 0n)
})

test('bond snapshots follow each block hash through deposits and refunds', async () => {
    const first = block(10400)
    const increase = block(10400, first)
    const refund = block(10400, increase)
    const amount = 520_000n * 10n ** 18n + 1n
    first.put('Validator.TotalBondedEscrow', amount)
    increase.put('Validator.TotalBondedEscrow', amount + 42n)
    refund.put('Validator.TotalBondedEscrow', 0n)
    assert.deepEqual(await Promise.all([first, increase, refund].map(b => bondedEscrowAt(b.header))), [amount, amount + 42n, 0n])
})

test('a pending validator keeps its bond through a deferred unlock until the refund', async () => {
    const batch = new BatchData()
    const genesis = block(10400)
    genesis.put('Session.Validators', [])
    await seedGenesisValidators(batch, genesis.header)
    const join = block(10400, genesis)
    join.emit('Validator.ValidatorBonded', {who, added: 100n, totalBond: 100n}, 'ApplyExtrinsic')
    join.put('Validator.ValidatorBonds', {amount: 100n, status: active}, who)
    const exit = block(10400, join)
    const bond = {amount: 100n, status: {__kind: 'ExitRequested'}, unlockBlock: 3}
    exit.emit('Validator.UnbondingScheduled', {who, amount: 100n, unlockBlock: 3}, 'ApplyExtrinsic')
    exit.emit('Validator.ValidatorExitRequested', {who}, 'ApplyExtrinsic')
    exit.put('Validator.ValidatorBonds', bond, who)
    exit.put('Validator.RejoinCooldown', 10, who)
    snapshot(exit, 0, {members: []})
    await finalizeValidators({store, blocks: [join, exit]}, batch)
    const validator = batch.validators.get(who)
    assert.equal(validator.status, 'ExitRequested')
    assert.equal(validator.unlockBlock, 3)
    assert.equal(validator.rejoinCooldown, 10)

    const deferred = block(10400, exit)
    deferred.emit('Session.NewSession', {sessionIndex: 1})
    deferred.put('Session.Validators', [])
    deferred.put('Validator.ValidatorBonds', {...bond, unlockBlock: 4}, who)
    deferred.put('Validator.RejoinCooldown', 10, who)
    snapshot(deferred, 1, {members: []})
    await finalizeValidators({store, blocks: [deferred]}, batch)
    assert.equal(validator.unlockBlock, 4)
    assert.equal(validator.bondedAmount, 100n)

    const refund = block(10400, deferred)
    refund.emit('Validator.BondRefunded', {who, amount: 100n})
    refund.put('Validator.RejoinCooldown', 10, who)
    snapshot(refund, 1, {members: []})
    await finalizeValidators({store, blocks: [refund]}, batch)
    assert.equal(validator.status, 'Released')
    assert.equal(validator.bondedAmount, null)
    assert.equal(validator.unlockBlock, null)
    assert.equal(validator.rejoinCooldown, 10)
})

test('only initialization transfers out of the pot settle the closing session', async () => {
    const batch = new BatchData()
    const genesis = block(10400)
    genesis.put('Session.Validators', [who])
    genesis.put('Validator.ValidatorBonds', {amount: 0n, status: active}, who)
    await seedGenesisValidators(batch, genesis.header)
    assert.equal(batch.latestSteps.get(who).genesisBond.amount, '0')
    assert.equal(batch.latestSteps.get(who).genesisExempt, null)
    const paid = block(10400, genesis)
    paid.put('Validator.ValidatorBonds', {amount: 100n, status: active}, who)
    paid.emit('Validator.ValidatorBondIncreased', {who, added: 100n, totalBond: 100n}, 'ApplyExtrinsic')
    const next = block(10400, paid)
    const pot = validatorPotAccount(next.header)
    const treasury = treasuryAccount(next.header)
    next.put('Session.Validators', [who])
    next.put('Validator.ValidatorBonds', {amount: 100n, status: active}, who)
    next.put('Validator.OfflineSessionCount', 1, who)
    snapshot(paid, 0, {weight: 84n})
    snapshot(next, 1, {weight: 100n})
    proof(paid, 0, 0)
    proof(paid, 0, 1)
    paid.put('Validator.VotedThisSession', null, who)
    const payout = next.emit('Balances.Transfer', {from: pot, to: who, amount: 84n})
    next.emit('Balances.Transfer', {from: pot, to: treasury, amount: 16n})
    next.emit('Validator.UnallocatedRewardsToTreasury', {sessionIndex: 0, amount: 16n})
    next.emit('Validator.SessionRewardsDistributed', {sessionIndex: 0, totalPaid: 84n, toTreasury: 16n})
    next.emit('Session.NewSession', {sessionIndex: 1})
    next.emit('Validator.FinalityAnchored', {}, 'ApplyExtrinsic')
    const ordinary = next.emit('Balances.Transfer', {from: pot, to: who, amount: 42n}, 'ApplyExtrinsic')
    const deposit = next.emit('Balances.Transfer', {from: who, to: pot, amount: 7n})
    assert.equal(isRewardPayment(payout, null), false)
    assert.equal(isRewardPayment(payout, pot), true)
    assert.equal(isRewardPayment(ordinary, pot), false)
    assert.equal(isRewardPayment(deposit, pot), false)
    await finalizeValidators({store, blocks: [genesis, paid, next]}, batch)
    assert.equal(batch.sessions.get('0').rewardsPaid, 84n)
    assert.equal(batch.sessions.get('0').qualifiedCount, 1)
    assert.equal(batch.sessions.get('0').totalPaidWeight, 84n)
    assert.equal(batch.sessions.get('0').paidCount, 1)
    assert.equal(batch.sessions.get('1').totalPaidWeight, 100n)
    assert.equal(batch.validatorDuties[0].voted, true)
    assert.equal(batch.validatorDuties[1].qualified, null)
    assert.equal(batch.validatorDays[0].rewards, 84n)
    assert.equal(batch.validatorDays[0].qualified, 1)
    assert.equal(batch.sessions.get('0').rewardsToTreasury, 16n)
    assert.equal(batch.sessions.get('1').rewardsPaid, 0n)
    assert.equal(batch.validators.get(who).rewards, 84n)
    assert.equal(batch.validators.get(who).bondedAmount, 100n)
    assert.equal(batch.validators.get(who).offlineSessionCount, 1)
    assert.equal(batch.validatorPayouts.length, 1)
    assert.equal(batch.validatorPayouts[0].event.id, payout.id)
    assert.equal(batch.validatorPayouts[0].session.index, 0)
    assert.equal(batch.validatorSteps.size, 2)
})

test('fee settlement and Revive gas rounding follow the executing runtime', () => {
    const author = 'miner'
    for (const version of [10300, 10400]) {
        const {header} = block(version)
        const treasury = treasuryAccount(header)
        const validatorPot = validatorPotAccount(header)
        const recipients = {author, treasury, validatorPot}
        const recipient = validatorPot ?? treasury
        const deposits = [
            {who: author, amount: 1n}, {who: recipient, amount: 4n}, {who, amount: 23n},
            {who: author, amount: 2n}, {who: recipient, amount: 8n}, {who: author, amount: 3n},
        ]
        const shares = feeShares('tx', 3n, deposits, recipients)
        const gas = gasRoundUp(deposits, who, recipients)
        assert.deepEqual(shares, {miner: 2n, treasury: version === 10300 ? 8n : 0n, validatorPot: version === 10400 ? 8n : 0n})
        assert.deepEqual(gas, {miner: 1n, treasury: version === 10300 ? 4n : 0n, validatorPot: version === 10400 ? 4n : 0n})
        deposits[4].who = who
        assert.throws(() => feeShares('tx', 3n, deposits, recipients), /expected fee shares/)
    }
})

for (const [name, flags, expected] of [
    ['missing vote', {}, false],
    ['enacted set change', {exempt: true}, true],
    ['challenged proof', {vote: true, challenged: true}, false],
    ['missing proof', {vote: true, missing: true}, false],
    ['migration grace', {grace: true}, null],
]) {
    test(`session qualification with ${name}`, async () => {
        const batch = new BatchData()
        const start = block(10400)
        start.put('Session.Validators', [who])
        start.put('Validator.ValidatorBonds', {amount: 0n, status: active}, who)
        await seedGenesisValidators(batch, start.header)
        const last = block(10400, start)
        snapshot(last, 0, {grace: flags.grace, anchored: false})
        last.put('Validator.ValidatorBonds', {amount: 0n, status: active}, who)
        if (flags.vote) last.put('Validator.VotedThisSession', null, who)
        if (flags.exempt) last.put('Validator.ActiveSetEnactedBlock', 1)
        proof(last, 0, 0, flags.challenged)
        if (!flags.missing) proof(last, 0, 1)
        if (flags.challenged) last.emit('Validator.StateProofFraudSlashed', {who}, 'ApplyExtrinsic')
        const next = block(10400, last)
        snapshot(next, 1, {anchored: false})
        next.put('Session.Validators', [who])
        next.put('Validator.ValidatorBonds', {amount: 0n, status: active}, who)
        const breaker = next.emit('Validator.OfflineKickCircuitBreakerTriggered', {})
        next.emit('Session.NewSession', {sessionIndex: 1})
        await finalizeValidators({store, blocks: [last, next]}, batch)
        const [closed, running] = batch.validatorDuties
        assert.equal(closed.qualified, expected)
        assert.equal(closed.voteExempt, !!flags.exempt)
        assert.equal(closed.session.finalityAdvanced, false)
        assert.equal(closed.session.kickBreaker.id, breaker.id)
        assert.equal(closed.session.proofFrauds, flags.challenged ? 1 : 0)
        assert.equal(running.qualified, null)
        assert.equal(batch.validatorDays[0].assessed, flags.grace ? 0 : 1)
        assert.equal(batch.validatorDays[0].qualified, expected ? 1 : 0)
        assert.equal(batch.validatorDays[0].rewards, 0n)
    })
}

test('stall evidence keeps the recorded set and the on-chain anchor', async () => {
    const batch = new BatchData()
    const start = block(10400)
    start.put('Session.Validators', [who])
    start.put('Validator.ValidatorBonds', {amount: 0n, status: active}, who)
    await seedGenesisValidators(batch, start.header)
    const last = block(10400, start)
    snapshot(last, 0, {anchored: false})
    const targetHash = '0x' + '88'.repeat(32)
    const vote = {round: 88n, targetNumber: 1, targetHash, isCanonical: false}
    last.put('Validator.StalledSessions', 2)
    last.put('Validator.AnchoredFinality', {blockNumber: 0, blockHash: start.header.hash, setId: 5n, round: 7n})
    last.put('Validator.StallPrevotes', {...vote, setId: 6n, recordedAt: 1}, 0, who)
    const event = last.emit('Validator.StallPrevoteRecorded', {who, sessionIndex: 0, ...vote}, 'ApplyExtrinsic')
    await finalizeValidators({store, blocks: [last]}, batch)
    const session = batch.sessions.get('0')
    assert.equal(session.anchorHash, start.header.hash)
    assert.equal(session.anchorRound, 7n)
    assert.equal(session.stalledSessions, 2)
    const [record] = batch.stallPrevotes
    assert.equal(record.id, event.id)
    assert.equal(record.setId, 6n)
    assert.equal(record.account.id, who)
    assert.equal(record.isCanonical, false)
})
