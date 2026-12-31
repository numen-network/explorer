import {beforeAll, describe, expect, it} from 'vitest'
import {readFileSync} from 'node:fs'
import {accountChartView, accountDaysFilled} from './accountCharts'
import {rankFeeDays} from './accountRankings'
import {chartBySlug, chartCsv, chartTableRows, chartView, rewardChart} from './charts'
import type {ChainProps} from './chain'
import type {DailyRow, RuntimeVersionRow} from './gql'
import {halvingAt, rewardSplit} from './halving'
import {addRuntimes, firstRewardRuntime, fundsValidatorPot, palletEvents} from './runtime'
import {annualIssuanceOf, buildSupplyProjection} from './supplyProjection'
import {stakingYield, validatorRules} from './validatorRules'

const unit = 10n ** 18n
const boundary = 1_000_001
const full = 4_799_997
const chain = {blockTime: 10, totalBondedEscrow: '0'} as ChainProps

beforeAll(() => {
    const specs = readFileSync(new URL('../../../squid/specVersions.jsonl', import.meta.url), 'utf8')
    addRuntimes(specs.trim().split('\n').map(line => {
        const row: RuntimeVersionRow & {blockNumber: number} = JSON.parse(line)
        return {...row, firstBlock: row.specVersion === 10400 ? boundary : row.blockNumber}
    }))
})

describe('Indexed reward rules', () => {
    it.each([100, 10000, 10100, 10200, 10300])('reads the original locks and rewards under spec %i', specVersion => {
        expect(validatorRules({height: boundary - 1, specVersion, timestamp: null}, chain)).toMatchObject({bonded: false, renewEvery: '1d'})
        expect(fundsValidatorPot(specVersion)).toBe(false)
        expect(palletEvents(specVersion, 'Validator')).toContain('ValidatorLocked')
        expect(firstRewardRuntime(specVersion)).toBeUndefined()
        expect(halvingAt(boundary - 1, specVersion).reward).toBe(16n * unit)
    })

    it('retains zero escrow and starts payouts at the first block running the new code', () => {
        expect(validatorRules({height: boundary, specVersion: 10400, timestamp: null}, chain)).toMatchObject({
            bonded: true, minimum: 200_000n * unit, total: '0', unbonding: '28d', offlineThreshold: 6,
        })
        expect(firstRewardRuntime(10400)?.firstBlock).toBe(boundary)
        const events = palletEvents(10400, 'Validator', 'who')
        expect(events).toContain('ValidatorBondIncreased')
        expect(events).not.toContain('SessionRewardsDistributed')
        expect(events).not.toContain('FinalityAnchored')
        expect(halvingAt(boundary, 10400, full).split).toMatchObject({miner: 20n * unit, pot: 10n * unit})
        expect(halvingAt(full - 1, 10400, full).reward).toBe(30n * unit)
        expect(halvingAt(full, 10400, full).reward).toBe(40n * unit)
        expect(halvingAt(12_500_000, 10400, full).reward).toBe(20n * unit)
        expect(halvingAt(1, 10400, 0).reward).toBe(40n * unit)
        expect(rewardSplit(7n, 2, 3)).toEqual({miner: 3n, pot: 1n})
        expect(rewardSplit(7n, 3, 3)).toEqual({miner: 3n, pot: 4n})
    })

    it('uses gross rewards for planned issuance and net rewards for projected supply', () => {
        const headHeight = boundary + 1
        const halving = halvingAt(headHeight, 10400, full)
        const history = ['2026-11-01', '2026-11-02'].map(id => ({id, blocks: 2, tsFirst: id + 'T00:00:00Z', tsLast: id + 'T00:00:10Z', issuanceTotal: String(unit)}))
        const data = buildSupplyProjection({history, halving, headHeight, blockTime: 10, decimals: 18})!
        expect(data.actualIssuance.map(p => BigInt(p.planck))).toEqual([16n, 30n, 30n].map(n => annualIssuanceOf(n * unit, 10)))
        const annual = (reward: bigint) => String(annualIssuanceOf(reward * unit, 10))
        const atHalving = data.nowTs + (halving.interval - headHeight) * 10_000
        expect(data.nextPeriod).toMatchObject({annualIssuance: annual(20n), startDay: new Date(atHalving).toISOString().slice(0, 10), reduction: '50%'})
        expect(data.plannedIssuance[0].planck).toBe(annual(40n))
        expect(data.plannedIssuance.find(p => p.ts === atHalving)?.planck).toBe(annual(20n))
        expect(data.plannedIssuance.every((p, i, points) => i === 0 || p.y <= points[i - 1].y)).toBe(true)
        const atFull = data.nowTs + (full - headHeight) * 10_000
        expect(data.plannedIssuance.find(p => p.ts === atFull)?.planck).toBe(annual(40n))
        const projected = data.projectedSupply.find(p => p.ts === atFull)!
        expect(BigInt(projected.planck)).toBe(unit + (BigInt(full - headHeight - 1) * 30n + 40n) * unit)
        const elapsed = (BigInt(boundary - 1) * 16n + 2n * 30n) * unit
        expect(BigInt(data.asymptoticCap)).toBe(unit + halving.cap - elapsed)
        expect(halving.cap).toBe(halvingAt(full, 10400, full).cap)
    })
})

it('separates the two fee recipients without adding pot funding to miner income', () => {
    const day = {fees: '107', feeTreasury: '40', feeValidatorPot: '40', feeMiner: '20', tip: '7', rewards: '20', validatorPotRewards: '10', minerFees: '27'} as DailyRow
    const view = (slug: string) => chartView(rewardChart(chartBySlug(slug)!, full)).def
    const value = (slug: string) => view(slug).values({days: [day], decimals: 18, symbol: 'NUMN'})[0][0]
    expect(view('fee-split').parts!.map(part => part.pick(day))).toEqual([20n, 40n, 40n, 7n])
    expect(value('fee-split')).toBe(107n)
    expect(value('block-rewards')).toBe(30n)
    expect(value('miner-income')).toBe(47n)
    const account = {id: 'validator', identityDisplay: null}
    const fees = [{...day, account, day: '2026-11-01'}, {...day, account, day: '2026-11-02'}]
    expect(rankFeeDays(fees).rows[0]).toMatchObject({fees: '214', feeTreasury: '80', feeValidatorPot: '80', feeMiner: '40', tip: '14'})
    const days = accountDaysFilled([{...day, day: fees[0].day, free: '0', reserved: '0', frozen: '0', transferable: '0', transfersIn: 0, transfersOut: 0, extrinsics: 0}], undefined, fees[0].day, fees[0].day, fees[0].day)
    expect(accountChartView('fees', days, 0, 'NUMN').total?.tips).toEqual(['107 NUMN'])
})

it('annualizes the opening paid weight and keeps the daily pool visible without paid seats', () => {
    const rules = {...chain, burnUntil: full}
    const head = {height: boundary, specVersion: 10400, timestamp: null}
    expect(stakingYield(head, rules, '0')).toEqual({daily: 86_400n * unit, apr: '—', burning: true})
    expect(stakingYield(head, rules, '3584078').apr).toBe('879.89%')
    expect(stakingYield({...head, height: full}, rules, '1000000')).toEqual({daily: 172_800n * unit, apr: '6307.20%', burning: false})
})

it('uses the closing bond balance and total issuance for the chart and CSV', () => {
    const def = chartBySlug('validator-bonds')!
    const days = [
        {id: '2026-12-31', issuanceTotal: '200', totalBondedEscrow: '25'},
        {id: '2026-12-30', issuanceTotal: '150', totalBondedEscrow: '15'},
    ] as DailyRow[]
    expect(chartTableRows(def, days, [], 0, 'NUMN', 'month')).toMatchObject([{bondedShare: '12.50%', csvValue: '25'}])
    expect(chartCsv(def, days, [], 0, 'NUMN')).toContain('2026-12-31,25,12.50%')
})
