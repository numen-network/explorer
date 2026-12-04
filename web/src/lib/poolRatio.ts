import {fmtInt, shortHash} from './format'
import type {TokenPair} from './gql'

// Uniswap V2 Pair Swap(address,uint256,uint256,uint256,uint256,address)
export const SWAP_TOPIC = '0xd78ad95fa46c994b6551d0da85fc275fe613ce37657fb8d5e3d130840159d822'

const UNITS: [floor: bigint, shift: number, suffix: string][] = [
    [10n ** 24n, 24, 'Y'],
    [10n ** 21n, 21, 'Z'],
    [10n ** 18n, 18, 'E'],
    [10n ** 15n, 15, 'P'],
    [10n ** 12n, 12, 'T'],
    [10n ** 9n, 9, 'B'],
    [10n ** 6n, 6, 'M'],
    [10n ** 4n, 3, 'K'],
]

const SUBSCRIPT = '₀₁₂₃₄₅₆₇₈₉'
const toSubscript = (n: number) => String(n).replace(/\d/g, d => SUBSCRIPT[Number(d)])

export interface PoolRate {
    exact: boolean
    figure: string
    subZeros?: number
    subDigits?: string
    detailExact: boolean
    detail: string
}

export interface PairSide {
    address: string
    symbol: string | null
    label: string
    decimals: number | null
    reserve: string | null
}

export function isPairToken<T extends TokenPair>(token: T): token is T & {token0: string; token1: string} {
    return token.token0 != null && token.token1 != null
}

function leadingFracZeros(num: bigint, den: bigint): [zeros: number, pow: bigint] {
    let z = Math.max(0, den.toString().length - num.toString().length - 1)
    let pow = 10n ** BigInt(z)
    while (num * pow * 10n < den) {
        z += 1
        pow *= 10n
    }
    while (z > 0 && num * pow >= den) {
        z -= 1
        pow /= 10n
    }
    return [z, pow]
}

function formatFraction(num: bigint, den: bigint, zeros: number, pow: bigint, sigDigits: number, subLimit: number) {
    const scale = pow * 10n ** BigInt(sigDigits)
    const scaled = (num * scale) / den
    const exact = (num * scale) % den === 0n
    const digits = scaled.toString().replace(/0+$/, '')
    if (zeros >= subLimit) {
        return {exact, figure: `0.0${toSubscript(zeros)}${digits}`, subZeros: zeros, subDigits: digits}
    }
    return {exact, figure: `0.${'0'.repeat(zeros)}${digits}`}
}

function formatLarge(num: bigint, den: bigint): PoolRate {
    const whole = num / den
    const [, shift, suffix] = UNITS.find(([floor]) => whole >= floor) ?? [1n, 0, '']
    const denomUnit = den * 10n ** BigInt(shift)
    const scaled = (num * 100n) / denomUnit
    const exact = (num * 100n) % denomUnit === 0n
    const intPart = scaled / 100n
    const fracPart = (scaled % 100n).toString().padStart(2, '0').replace(/0+$/, '')
    const figure = `${fmtInt(intPart)}${fracPart ? `.${fracPart}` : ''}${suffix}`

    const detailScaled = (num * 1_000_000n) / den
    const detailExact = (num * 1_000_000n) % den === 0n
    const dInt = detailScaled / 1_000_000n
    const dFrac = (detailScaled % 1_000_000n).toString().padStart(6, '0').replace(/0+$/, '')
    const detail = `${fmtInt(dInt)}${dFrac ? `.${dFrac}` : ''}`
    return {exact, figure, detailExact, detail}
}

/** Truncated reserve ratio of 1 base token in quote tokens, computed in exact BigInt arithmetic. */
export function poolRate(
    reserveBase: string | bigint | null,
    decimalsBase: number | null,
    reserveQuote: string | bigint | null,
    decimalsQuote: number | null
): PoolRate | null {
    if (reserveBase == null || reserveQuote == null || decimalsBase == null || decimalsQuote == null) return null
    const rBase = BigInt(reserveBase)
    const rQuote = BigInt(reserveQuote)
    if (rBase <= 0n || rQuote <= 0n) return null

    const diff = decimalsBase - decimalsQuote
    const num = diff >= 0 ? rQuote * 10n ** BigInt(diff) : rQuote
    const den = diff >= 0 ? rBase : rBase * 10n ** BigInt(-diff)
    if (num >= den) return formatLarge(num, den)

    const [zeros, pow] = leadingFracZeros(num, den)
    const short = formatFraction(num, den, zeros, pow, 4, 6)
    const detail = formatFraction(num, den, zeros, pow, 8, 13)
    return {
        exact: short.exact,
        figure: short.figure,
        subZeros: short.subZeros,
        subDigits: short.subDigits,
        detailExact: detail.exact,
        detail: detail.figure,
    }
}

/** Orders a pair so focusAddress sits first when given, disambiguating identical symbols. */
export function pairSides(pair: TokenPair & {token0: string; token1: string}, focusAddress?: string): {base: PairSide; quote: PairSide} {
    const s0: PairSide = {
        address: pair.token0,
        symbol: pair.token0Symbol,
        label: pair.token0Symbol ?? shortHash(pair.token0),
        decimals: pair.token0Decimals,
        reserve: pair.reserve0,
    }
    const s1: PairSide = {
        address: pair.token1,
        symbol: pair.token1Symbol,
        label: pair.token1Symbol ?? shortHash(pair.token1),
        decimals: pair.token1Decimals,
        reserve: pair.reserve1,
    }
    if (s0.symbol && s0.symbol === s1.symbol && s0.address.toLowerCase() !== s1.address.toLowerCase()) {
        s0.label = `${s0.symbol} (${shortHash(s0.address)})`
        s1.label = `${s1.symbol} (${shortHash(s1.address)})`
    }
    const flip = focusAddress != null && s1.address.toLowerCase() === focusAddress.toLowerCase() && s0.address.toLowerCase() !== focusAddress.toLowerCase()
    return flip ? {base: s1, quote: s0} : {base: s0, quote: s1}
}
