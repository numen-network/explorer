import {blocksConstant} from '@/lib/runtime'

export interface SpendPeriod {
    period: number
    elapsed: number
    blocksLeft: number
    next: number
}

export function spendPeriodAt(height: number, specVersion: number): SpendPeriod {
    const period = blocksConstant(specVersion, 'Treasury.SpendPeriod')
    const elapsed = height % period
    const blocksLeft = period - elapsed
    return {period, elapsed, blocksLeft, next: height + blocksLeft}
}
