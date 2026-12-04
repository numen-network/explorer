import Approx from '@/components/Approx'
import {Tip} from '@/components/Tip'
import {approxParts, fmtBalance} from '@/lib/format'
import type {PoolRate} from '@/lib/poolRatio'

export const LIQUIDITY_TIP = "Liquidity on DEXs, from the pair's latest Sync log"
export const RATE_TIP = "Reserve ratio from the pair's latest Sync log"
export const LP_HOLDERS_TIP = 'Accounts holding the LP token'

// the served Inter has no ≈, so Arial draws it with trimmed line height
const APPROX_SIGN = <span className="font-[Arial,sans-serif] leading-none">≈</span>

function RateNumber({rate}: {rate: PoolRate}) {
    if (rate.subZeros != null && rate.subDigits != null) {
        return (
            <>
                0.0<sub className="text-[0.7em] leading-none">{rate.subZeros}</sub>
                {rate.subDigits}
            </>
        )
    }
    return <>{rate.figure}</>
}

function RateDetailLine({baseLabel, quoteLabel, rate, className}: {baseLabel: string; quoteLabel: string; rate: PoolRate; className?: string}) {
    return (
        <span className={className}>
            1 {baseLabel} {rate.detailExact ? '=' : APPROX_SIGN} {rate.detail} {quoteLabel}
        </span>
    )
}

export function PoolRateText({
    baseLabel,
    quoteLabel,
    rate,
    inverse,
}: {
    baseLabel: string
    quoteLabel: string
    rate: PoolRate
    inverse?: PoolRate | null
}) {
    const tip = (
        <span className="flex flex-col gap-0.5 font-mono">
            <RateDetailLine baseLabel={baseLabel} quoteLabel={quoteLabel} rate={rate} />
            {inverse && <RateDetailLine baseLabel={quoteLabel} quoteLabel={baseLabel} rate={inverse} className="opacity-80" />}
        </span>
    )
    return (
        <Tip text={tip}>
            <span>
                1 {baseLabel} {rate.exact ? '=' : APPROX_SIGN} <RateNumber rate={rate} /> {quoteLabel}
            </span>
        </Tip>
    )
}

export function ReserveAmount({
    planck,
    decimals,
    symbol,
    tipSymbol = symbol,
    breakable,
}: {
    planck: string
    decimals: number
    symbol?: string
    tipSymbol?: string
    breakable?: boolean
}) {
    const {exact} = approxParts(planck, decimals, symbol)
    const node = <Approx planck={planck} decimals={decimals} symbol={symbol} breakable={breakable} />
    if (exact) return node
    return (
        <Tip text={fmtBalance(planck, decimals, tipSymbol)}>
            <span>{node}</span>
        </Tip>
    )
}
