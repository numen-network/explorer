import {describe, expect, it} from 'vitest'
import {accountDaysFilled} from './accountCharts'
import type {AccountDayRow} from './gql'

const row = (day: string): AccountDayRow => ({
    day,
    free: '1000',
    reserved: '0',
    frozen: '0',
    transferable: '1000',
    extrinsics: 1,
    transfersIn: 1,
    transfersOut: 0,
    feeTreasury: '80',
    feeValidatorPot: '0',
    feeMiner: '20',
    tip: '0',
})

describe('accountDaysFilled range bounds', () => {
    it('clamps future until dates to maxDay', () => {
        const filled = accountDaysFilled([row('2026-09-28')], undefined, '2026-09-28', '9999-12-31', '2026-09-30')
        expect(filled.map(d => d.day)).toEqual(['2026-09-28', '2026-09-29', '2026-09-30'])
    })

    it('returns empty when head day is absent or range is inverted', () => {
        expect(accountDaysFilled([row('2026-09-28')], undefined, '2026-09-28', '9999-12-31', '')).toEqual([])
        expect(accountDaysFilled([row('2026-09-28')], row('2026-09-20'), '2026-09-30', '2026-09-28', '2026-09-30')).toEqual([])
    })

    it('stops cleanly at 9999-12-31 without rolling into year 10000', () => {
        const filled = accountDaysFilled([row('9999-12-30')], undefined, '9999-12-30', '9999-12-31')
        expect(filled.map(d => d.day)).toEqual(['9999-12-30', '9999-12-31'])
    })
})
