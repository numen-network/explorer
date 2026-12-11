import {describe, expect, it} from 'vitest'
import {contractDaysFilled, contractDetailsDay} from './contractAnalysis'
import {tokenDaysFilled} from './tokenAnalysis'
import type {ContractDayStatRow, TokenDayStatRow} from './gql'

const contractRow = (day: string): ContractDayStatRow => ({
    day,
    calls: 3,
    failedCalls: 0,
    callers: 2,
    gasUsed: '21000',
    fees: '1000',
})

const tokenRow = (day: string): TokenDayStatRow => ({
    day,
    transfers: 2,
    transferVolume: '500',
    transferAccounts: 2,
    mintCount: 0,
    mintVolume: '0',
    burnCount: 0,
    burnVolume: '0',
    totalSupply: '1000',
    holderCount: 5,
})

describe('analysis day filling range bounds', () => {
    it('clamps future until dates to maxDay', () => {
        const cRows = [contractRow('2026-09-28')]
        const cFilled = contractDaysFilled(cRows, undefined, '2026-09-28', '9999-12-31', '2026-09-30')
        expect(cFilled.map(d => d.day)).toEqual(['2026-09-28', '2026-09-29', '2026-09-30'])

        const tRows = [tokenRow('2026-09-28')]
        const tFilled = tokenDaysFilled(tRows, undefined, '2026-09-28', '9999-12-31', '2026-09-30')
        expect(tFilled.map(d => d.day)).toEqual(['2026-09-28', '2026-09-29', '2026-09-30'])
    })

    it('returns empty when head day is absent even if until is set', () => {
        expect(contractDaysFilled([contractRow('2026-09-28')], undefined, '2026-09-28', '9999-12-31', '')).toEqual([])
        expect(tokenDaysFilled([tokenRow('2026-09-28')], undefined, '2026-09-28', '9999-12-31', '')).toEqual([])
        expect(contractDetailsDay('9999-12-31', '', '')).toBe('')
        expect(contractDetailsDay('9999-12-31', '2026-09-29', '2026-09-30')).toBe('2026-09-30')
    })

    it('stops cleanly at 9999-12-31 without rolling into year 10000', () => {
        const cFilled = contractDaysFilled([contractRow('9999-12-30')], undefined, '9999-12-30', '9999-12-31')
        expect(cFilled.map(d => d.day)).toEqual(['9999-12-30', '9999-12-31'])

        const tFilled = tokenDaysFilled([tokenRow('9999-12-30')], undefined, '9999-12-30', '9999-12-31')
        expect(tFilled.map(d => d.day)).toEqual(['9999-12-30', '9999-12-31'])
    })
})
