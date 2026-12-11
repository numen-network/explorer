const TEXT_PREVIEW_BYTES = 4096

/** The head of a text that fits a preview, cut on a whole character. */
export function textPreview(text: string): string {
    const bytes = new TextEncoder().encode(text)
    if (bytes.length <= TEXT_PREVIEW_BYTES) return text
    return new TextDecoder('utf-8', {ignoreBOM: true}).decode(bytes.subarray(0, TEXT_PREVIEW_BYTES)).replace(/\uFFFD+$/, '')
}

const GROUP = /\B(?=(\d{3})+(?!\d))/g

export function fmtInt(n: number | string | bigint): string {
    return String(n).replace(GROUP, ',')
}

const PLURAL = new Intl.PluralRules('en')

export function fmtCount(n: number, noun: string, plural = `${noun}s`): string {
    return `${fmtInt(n)} ${PLURAL.select(n) === 'one' ? noun : plural}`
}

export const sentenceCase = (s: string) => s[0].toUpperCase() + s.slice(1)

// a chain variant or event name reads as a sentence, BountyClaimed as Bounty
// claimed. the pallets spell both BountyCanceled and Referenda.Cancelled, the
// labels stick to cancelled
export const camelLabel = (s: string) => sentenceCase(s.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase().replace('canceled', 'cancelled'))

// track names are snake_case and read as a title
export const trackLabel = (name: string) => name.split('_').map(sentenceCase).join(' ')

function planckParts(planck: string | bigint, decimals: number): {neg: boolean; v: bigint; base: bigint; whole: bigint} {
    let v = BigInt(planck)
    const neg = v < 0n
    if (neg) v = -v
    const base = 10n ** BigInt(decimals)
    return {neg, v, base, whole: v / base}
}

const signed = (neg: boolean, out: string, symbol?: string) => `${neg ? '-' : ''}${out}${symbol ? ` ${symbol}` : ''}`

const MINUS = '−'

// the direction of a move, + for a rise and the minus sign for a fall
export const signOf = (n: number | bigint) => (n > 0 ? '+' : n < 0 ? MINUS : '')

// every planck the chain holds, trailing zeros trimmed. a balance is never
// rounded for looks, the reader is owed the whole number
export function fmtBalance(planck: string | bigint, decimals: number, symbol?: string): string {
    const {neg, v, base, whole} = planckParts(planck, decimals)
    const frac = (v % base).toString().padStart(decimals, '0').replace(/0+$/, '')
    return signed(neg, fmtInt(whole) + (frac ? '.' + frac : ''), symbol)
}

export function fmtDecimal(planck: string | bigint, decimals: number): string {
    const {neg, v, base, whole} = planckParts(planck, decimals)
    const frac = (v % base).toString().padStart(decimals, '0').replace(/0+$/, '')
    return signed(neg, String(whole) + (frac ? '.' + frac : ''))
}

export function planckToNum(planck: string | bigint, decimals: number): number {
    const shift = Math.max(0, decimals - 6)
    return Number(BigInt(planck) / 10n ** BigInt(shift)) / 10 ** (decimals - shift)
}

// a part of a whole, which fmtPct prints and pctToNum draws
export type Share = [part: bigint, whole: bigint]

// a share as the float percent a bar or a line draws, the figure beside it
// comes from fmtPct. a share of nothing draws as none
export function pctToNum(part: bigint, whole: bigint): number {
    return whole > 0n ? Number((part * 10n ** 12n) / whole) / 1e10 : 0
}

// a plain number counts as the shortest decimal that round-trips to it, so
// 1.15 is 115 at two decimals and not the 1.1499… its binary holds
function planckOf(x: number | string | bigint, decimals: number): [planck: bigint, decimals: number] {
    if (typeof x !== 'number') return [BigInt(x), decimals]
    const [mantissa, exp = '0'] = String(x).split('e')
    const [int, frac = ''] = mantissa.split('.')
    const scale = frac.length - Number(exp)
    return scale < 0 ? [BigInt(int + frac) * 10n ** BigInt(-scale), 0] : [BigInt(int + frac), scale]
}

// shortening never rounds up, the reader is never shown more than there is
export function truncFixed(x: number, digits: number): string
export function truncFixed(planck: string | bigint, digits: number, decimals: number): string
export function truncFixed(x: number | string | bigint, digits: number, decimals = 0): string {
    const {neg, v, base} = planckParts(...planckOf(x, decimals))
    const cut = ((v * 10n ** BigInt(digits)) / base).toString().padStart(digits + 1, '0')
    return signed(neg, digits ? `${cut.slice(0, -digits)}.${cut.slice(-digits)}` : cut)
}

const trimZeros = (fixed: string) => fixed.replace(/\.0+$/, '').replace(/(\.\d*[1-9])0+$/, '$1')

function trimNum(planck: bigint, decimals: number): string {
    const {whole} = planckParts(planck, decimals)
    return trimZeros(truncFixed(planck, whole >= 100n ? 0 : whole >= 10n ? 1 : 2, decimals))
}

// four digits still read as a number, so K only starts at ten thousand.
// past T the suffixes are SI prefixes, as in polkadot.js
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

const unitFor = (whole: bigint): [bigint, number, string] => UNITS.find(([floor]) => whole >= floor) ?? [1n, 0, '']

// counts and difficulty, the figures that are no amount
export function fmtCompact(n: number | bigint): string {
    const [planck, scale] = planckOf(n, 0)
    const [, shift, suffix] = unitFor(planckParts(planck, scale).whole)
    return fmtInt(trimNum(planck, scale + shift)) + suffix
}

// ticks are whole multiples of the axis step, so every digit a tick has is one
// that sets it apart from its neighbours
export function fmtTick(v: number): string {
    if (!Number.isFinite(v)) return ''
    if (Math.abs(v) >= 1e28) {
        const [m, e] = Number(v.toPrecision(6)).toExponential().split('e')
        return `${m}e${Number(e)}`
    }
    const [planck, scale] = planckOf(v, 0)
    const [, shift, suffix] = unitFor(planckParts(planck, scale).whole)
    return trimZeros(truncFixed(planck, scale + shift, scale + shift)) + suffix
}

// at most two decimals in the unit the size calls for, cut and never rounded
// up, trailing zeros dropped. the figure stays exact until the cut drops a
// digit that isn't zero. an amount signs a fall, a move signs a rise too
export function approxParts(planck: string | bigint, decimals: number, symbol?: string, move = false): {exact: boolean; figure: string} {
    const {v, whole} = planckParts(planck, decimals)
    const [, shift, suffix] = unitFor(whole)
    const n = BigInt(planck)
    const sign = move ? signOf(n) : n < 0n ? MINUS : ''
    return {
        exact: (v * 100n) % 10n ** BigInt(decimals + shift) === 0n,
        figure: `${sign}${fmtInt(trimZeros(truncFixed(v, 2, decimals + shift)))}${suffix}${symbol ? ` ${symbol}` : ''}`,
    }
}

// a short amount where only text goes, a chart or a sentence, with ≈ ahead
// of a figure that isn't exact
export function fmtApprox(planck: string | bigint, decimals: number, symbol?: string): string {
    const {exact, figure} = approxParts(planck, decimals, symbol)
    return `${exact ? '' : '≈'}${figure}`
}

// a hash shows either full or as the fixed 0x4…4 split, nothing else
export function shortHash(hash: string): string {
    if (hash.length <= 11) return hash
    return `${hash.slice(0, 6)}…${hash.slice(-4)}`
}

// a float worked out by multiplying or dividing carries noise past its fifteenth digit
const decimalOf = (x: number | string | bigint) => planckOf(typeof x === 'number' ? Number(x.toPrecision(15)) : x, 0)

// part of a whole as a percent cut to two decimals, or to finer ones a caller
// asks for, and never rounded up. zeros past the second decimal drop off, a
// sliver too thin for the last decimal still reads as more than none with its
// sign after the < the way a move keeps it after the ≈, and a part of nothing
// or of an unknown whole has no figure
function pct(part: number | string | bigint, whole: number | string | bigint | null, digits: number, plus: string): string {
    if (whole === null) return '—'
    const [p, ps] = decimalOf(part)
    const [w, ws] = decimalOf(whole)
    if (w === 0n) return '—'
    const cut = (p * 10n ** BigInt(ws + digits + 2)) / (w * 10n ** BigInt(ps))
    const sign = p === 0n ? '' : p < 0n !== w < 0n ? MINUS : plus
    if (cut === 0n && p !== 0n) return `<${sign}0.${'1'.padStart(digits, '0')}%`
    return `${sign}${truncFixed(cut < 0n ? -cut : cut, digits, digits).replace(/(\.\d{2}\d*?)0+$/, '$1')}%`
}

export function fmtPct(part: number | string | bigint, whole: number | string | bigint | null, digits = 2): string {
    return pct(part, whole, digits, '')
}

// how far a share rose or fell, signed either way
export function fmtPctMove(part: number | string | bigint, whole: number | string | bigint | null): string {
    return pct(part, whole, 2, '+')
}

// difference between two shares in percentage points (pp), cut to two decimals
// and never rounded up. a non-zero move under 0.01 pp reads <+0.01 pp or <−0.01 pp
export function fmtPpMove(diff: bigint, den: bigint): string {
    if (den === 0n) return '—'
    const abs = diff < 0n ? -diff : diff
    const absDen = den < 0n ? -den : den
    const cut = (abs * 10_000n) / absDen
    const sign = diff === 0n ? '' : diff < 0n !== den < 0n ? MINUS : '+'
    if (cut === 0n && diff !== 0n) return `<${sign}0.01 pp`
    return `${sign}${truncFixed(cut, 2, 2)} pp`
}

const pad2 = (n: number) => String(n).padStart(2, '0')

export function fmtDateTime(iso: string, utc: boolean): string {
    const d = new Date(iso)
    return utc
        ? `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())} ${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}:${pad2(d.getUTCSeconds())}`
        : `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`
}

type SpanUnit = 'y' | 'mo' | 'd' | 'h' | 'm' | 's'

// a month is 30 days and a year 365, which is what anybody reading a schedule
// takes them for
const SPAN_UNITS: [seconds: number, unit: SpanUnit][] = [
    [31_536_000, 'y'],
    [2_592_000, 'mo'],
    [86_400, 'd'],
    [3_600, 'h'],
    [60, 'm'],
    [1, 's'],
]

// a stretch of time in its largest whole unit and the one below it, both cut
// and never rounded up, so a hundred hours reads 4d 4h. an axis that counts
// in days or hours caps the units at its own
export function fmtSpan(seconds: number, largest: SpanUnit = 'y'): string {
    const units = SPAN_UNITS.slice(SPAN_UNITS.findIndex(([, unit]) => unit === largest))
    const secs = Math.max(0, Math.floor(seconds))
    const i = units.findIndex(([size]) => size <= Math.max(1, secs))
    const [size, unit] = units[i]
    const [subSize, subUnit] = units[i + 1] ?? [size, '']
    const rest = Math.floor((secs % size) / subSize)
    return `${Math.floor(secs / size)}${unit}${rest ? ` ${rest}${subUnit}` : ''}`
}

// squid mints 0000069254-4a12b-000001, the url wants height and index
export function extrinsicPath(squidId: string): string {
    const p = squidId.split('-')
    if (p.length !== 3) return squidId
    const height = Number(p[0])
    const index = Number(p[2])
    return Number.isInteger(height) && Number.isInteger(index) ? `${height}-${index}` : squidId
}

export function fmtAge(iso: string | null): string {
    if (iso === null) return '—'
    const mins = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 60000))
    const hrs = Math.floor(mins / 60)
    const days = Math.floor(hrs / 24)
    const years = Math.floor(days / 365)
    if (years > 0) return `${fmtCount(years, 'yr')} ${fmtCount(days - years * 365, 'day')}`
    if (days > 0) return `${fmtCount(days, 'day')} ${fmtCount(hrs - days * 24, 'hr')}`
    if (hrs > 0) return `${fmtCount(hrs, 'hr')} ${fmtCount(mins - hrs * 60, 'min')}`
    return fmtCount(mins, 'min')
}
