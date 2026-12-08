import test from 'node:test'
import assert from 'node:assert/strict'
import {BatchData} from '../lib/batch.js'
import {Block} from '../lib/model/index.js'
import {accumulateDay} from '../lib/stats.js'

const ZERO_DELTA = {
    extrinsicsSigned: 0,
    transfers: 0,
    transferVolume: 0n,
    evmTxs: 0,
    fees: 0n,
    feeTreasury: 0n,
    feeMiner: 0n,
    tip: 0n,
    evmFees: 0n,
    substrateFees: 0n,
    weightMaxRefTime: 0n,
    blockSizeMax: 0n,
    evmGasUsed: 0n,
    contractCalls: 0,
    contractsDeployed: 0,
    contractCallGas: 0n,
    contractCallFees: 0n,
    referendaNew: 0,
}

function makeBlock(height, difficulty) {
    return new Block({
        id: String(height),
        height,
        difficulty,
        reward: 0n,
        minerFees: 0n,
        weightNormalRefTime: 0n,
        weightOperationalRefTime: 0n,
        weightMandatoryRefTime: 0n,
        size: 0,
    })
}

test('accumulateDay tracks exact difficulty sum, min, max, and close per UTC day without float loss', () => {
    const batch = new BatchData()
    const hi = 1_000_000_000_000_000_009n
    const lo = 1_000_000_000_000_000_001n
    const close = 1_000_000_000_000_000_005n

    accumulateDay(batch, makeBlock(10, hi), new Date('2026-12-03T23:59:30.000Z'), {height: 10}, ZERO_DELTA)
    accumulateDay(batch, makeBlock(11, lo), new Date('2026-12-03T23:59:40.000Z'), {height: 11}, ZERO_DELTA)
    accumulateDay(batch, makeBlock(12, close), new Date('2026-12-03T23:59:50.000Z'), {height: 12}, ZERO_DELTA)
    accumulateDay(batch, makeBlock(13, 500n), new Date('2026-12-04T00:00:05.000Z'), {height: 13}, ZERO_DELTA)

    const day1 = batch.dayDeltas.get('2026-12-03')
    assert.equal(day1.blocks, 3)
    assert.equal(day1.difficultySum, hi + lo + close)
    assert.equal(day1.difficultyMin, lo)
    assert.equal(day1.difficultyMax, hi)
    assert.equal(day1.difficultyClose, close)

    const day2 = batch.dayDeltas.get('2026-12-04')
    assert.equal(day2.blocks, 1)
    assert.equal(day2.difficultySum, 500n)
    assert.equal(day2.difficultyMin, 500n)
    assert.equal(day2.difficultyMax, 500n)
    assert.equal(day2.difficultyClose, 500n)
})
